import { createHmac } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

type Transaction = Prisma.TransactionClient;
type JsonObject = Prisma.InputJsonObject;

export class WriteError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export { WriteError as PointsWriteError };

export type MemberInput = { firstName: string; lastName: string; birthYear: number };
export type MemberPatch = Partial<MemberInput>;
export type PointOperation =
  | { type: "AWARD"; amount: number; occurredAt: Date; description: string }
  | { type: "DEDUCT"; amount: number; occurredAt: Date; description: string }
  | { type: "CORRECT"; balance: number; occurredAt: Date; description: string };

export type PointEntryEdit = { amount: number; occurredAt: Date; description: string };

export type WriteResult = { status: number; body: JsonObject; replayed: boolean };

function digest(operation: string, payload: unknown) {
  const secret = process.env["SESSION_SECRET"];
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) throw new WriteError("SESSION_SECRET is not configured.", 500);
  return createHmac("sha256", secret).update(JSON.stringify([operation, payload])).digest("hex");
}

function objectValue(value: Prisma.JsonValue | null): Record<string, Prisma.JsonValue> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, Prisma.JsonValue>
    : null;
}

async function writeAudit(
  tx: Transaction,
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string,
  after: Prisma.InputJsonObject,
  before?: Prisma.InputJsonObject,
) {
  await tx.auditLog.create({
    data: {
      actorUserId,
      action,
      targetType,
      targetId,
      ...(before ? { before } : {}),
      after,
    },
  });
}

export async function runIdempotently(
  tx: Transaction,
  actorUserId: string,
  key: string,
  operation: string,
  payload: unknown,
  action: () => Promise<{ status: number; body: JsonObject }>,
): Promise<WriteResult> {
  const scopedKey = `${actorUserId}:${key}`;
  await tx.$queryRaw`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${scopedKey}, 0))) AS request_lock`;

  const previous = await tx.auditLog.findFirst({
    where: { action: "IDEMPOTENCY", targetType: "IdempotencyKey", targetId: scopedKey },
    select: { after: true },
  });
  const requestHash = digest(operation, payload);
  if (previous) {
    const stored = objectValue(previous.after);
    if (stored?.["operation"] !== operation || stored["requestHash"] !== requestHash) {
      throw new WriteError("Цей ключ запиту вже використаний для іншої операції.", 409);
    }
    const response = objectValue(stored["response"] as Prisma.JsonValue | null);
    const status = response?.["status"];
    const body = response?.["body"];
    if (typeof status !== "number" || !body || typeof body !== "object" || Array.isArray(body)) {
      throw new WriteError("Не вдалося відновити результат попереднього запиту.", 500);
    }
    return { status, body: body as JsonObject, replayed: true };
  }

  const result = await action();
  await tx.auditLog.create({
    data: {
      actorUserId,
      action: "IDEMPOTENCY",
      targetType: "IdempotencyKey",
      targetId: scopedKey,
      after: { operation, requestHash, response: { status: result.status, body: result.body } },
    },
  });
  return { ...result, replayed: false };
}

export async function runSerializableWrite(
  action: (tx: Transaction) => Promise<WriteResult>,
): Promise<WriteResult> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction((tx) => action(tx), {
        isolationLevel: "Serializable",
        maxWait: 10_000,
        timeout: 30_000,
      });
    } catch (error) {
      const retryable = error && typeof error === "object" && "code" in error && error.code === "P2034";
      if (!retryable || attempt === 2) throw error;
    }
  }
  throw new Error("Serializable transaction retry limit reached.");
}

export function createMemberWrite(tx: Transaction, actorUserId: string, key: string, input: MemberInput) {
  return runIdempotently(tx, actorUserId, key, "member.create", input, async () => {
    const member = await tx.member.create({
      data: input,
      select: { id: true, firstName: true, lastName: true, birthYear: true },
    });
    await writeAudit(tx, actorUserId, "MEMBER_CREATED", "Member", member.id, { ...member });
    return { status: 201, body: { member } };
  });
}

export function updateMemberWrite(tx: Transaction, actorUserId: string, key: string, memberId: string, input: MemberPatch) {
  return runIdempotently(tx, actorUserId, key, "member.update", { memberId, input }, async () => {
    const current = await tx.member.findUnique({ where: { id: memberId } });
    if (!current) throw new WriteError("Учасника не знайдено.", 404);

    const changed = Object.fromEntries(Object.entries(input).filter(([field, value]) => current[field as keyof typeof current] !== value));
    if (Object.keys(changed).length === 0) return { status: 200, body: { memberId, changed: false } };

    const member = await tx.member.update({
      where: { id: memberId },
      data: input,
      select: { id: true, firstName: true, lastName: true, birthYear: true },
    });
    await writeAudit(
      tx,
      actorUserId,
      "MEMBER_UPDATED",
      "Member",
      member.id,
      { firstName: member.firstName, lastName: member.lastName, birthYear: member.birthYear },
      { firstName: current.firstName, lastName: current.lastName, birthYear: current.birthYear },
    );
    return { status: 200, body: { member, changed: true } };
  });
}

export function setMemberActiveWrite(tx: Transaction, actorUserId: string, key: string, memberId: string, active: boolean) {
  return runIdempotently(tx, actorUserId, key, active ? "member.activate" : "member.deactivate", { memberId, active }, async () => {
    const current = await tx.member.findUnique({ where: { id: memberId }, select: { id: true, archivedAt: true } });
    if (!current) throw new WriteError("Учасника не знайдено.", 404);
    const currentlyActive = current.archivedAt === null;
    if (currentlyActive === active) return { status: 200, body: { memberId, active, changed: false } };

    const archivedAt = active ? null : new Date();
    await tx.member.update({ where: { id: memberId }, data: { archivedAt } });
    await writeAudit(tx, actorUserId, active ? "MEMBER_ACTIVATED" : "MEMBER_DEACTIVATED", "Member", memberId,
      { active, archivedAt: archivedAt?.toISOString() ?? null },
      { active: currentlyActive, archivedAt: current.archivedAt?.toISOString() ?? null });
    return { status: 200, body: { memberId, active, changed: true } };
  });
}

export function createPointOperationWrite(
  tx: Transaction,
  actorUserId: string,
  key: string,
  memberId: string,
  operation: PointOperation,
) {
  const operationName = `points.${operation.type.toLowerCase()}`;
  return runIdempotently(tx, actorUserId, key, operationName, { memberId, ...operation }, async () => {
    const member = await tx.member.findUnique({ where: { id: memberId }, select: { id: true, archivedAt: true, user: { select: { role: true } } } });
    if (!member) throw new WriteError("Учасника не знайдено.", 404);
    if (member.user && member.user.role !== "USER") throw new WriteError("Для адміністративних облікових записів операції балів недоступні.", 409);
    if (member.archivedAt) throw new WriteError("Нараховувати або змінювати бали неактивному учаснику не можна.", 409);

    const aggregate = await tx.pointEntry.aggregate({ where: { memberId }, _sum: { amount: true } });
    const currentBalance = aggregate._sum.amount ?? 0;
    if (!Number.isSafeInteger(currentBalance) || currentBalance < -2_147_483_648 || currentBalance > 2_147_483_647) {
      throw new WriteError("Поточний баланс потребує перевірки цілісності перед зміною.", 409);
    }
    let amount: number;
    let kind: "AWARD" | "CORRECTION";
    let actionName: string;
    if (operation.type === "AWARD") {
      if (!Number.isInteger(operation.amount) || operation.amount < 1 || currentBalance + operation.amount > 2_147_483_647) {
        throw new WriteError("Нарахування виходить за допустимий діапазон балансу.", 400);
      }
      amount = operation.amount;
      kind = "AWARD";
      actionName = "POINTS_AWARDED";
    } else if (operation.type === "DEDUCT") {
      if (!Number.isInteger(operation.amount) || operation.amount < 1) throw new WriteError("Кількість списання має бути додатним цілим числом.", 400);
      if (currentBalance - operation.amount < -2_147_483_648) throw new WriteError("Списання виходить за допустимий діапазон балансу.", 400);
      amount = -operation.amount;
      kind = "CORRECTION";
      actionName = "POINTS_DEDUCTED";
    } else {
      if (!Number.isInteger(operation.balance) || operation.balance < -2_147_483_648 || operation.balance > 2_147_483_647) {
        throw new WriteError("Цільовий баланс виходить за допустимий діапазон.", 400);
      }
      amount = operation.balance - currentBalance;
      if (amount === 0) return { status: 200, body: { memberId, balance: currentBalance, changed: false } };
      kind = "CORRECTION";
      actionName = "POINTS_BALANCE_CORRECTED";
    }

    const entry = await tx.pointEntry.create({
      data: {
        memberId,
        actorUserId,
        kind,
        amount,
        occurredAt: operation.occurredAt,
        description: operation.description,
      },
      select: { id: true, kind: true, amount: true, occurredAt: true, description: true },
    });
    const responseEntry = { ...entry, occurredAt: entry.occurredAt.toISOString() };
    const balance = currentBalance + amount;
    await writeAudit(tx, actorUserId, actionName, "PointEntry", entry.id,
      { memberId, kind, amount, occurredAt: entry.occurredAt.toISOString(), description: entry.description, balance },
      { balance: currentBalance });
    return { status: 201, body: { entry: responseEntry, balance } };
  });
}

export function updatePointEntryWrite(
  tx: Transaction,
  actorUserId: string,
  key: string,
  memberId: string,
  entryId: string,
  edit: PointEntryEdit,
) {
  return runIdempotently(tx, actorUserId, key, "points.entry.update", { memberId, entryId, ...edit }, async () => {
    const entry = await tx.pointEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new WriteError("Запис історії не знайдено.", 404);
    if (entry.memberId !== memberId) throw new WriteError("Запис історії належить іншому учаснику.", 409);
    if (edit.amount === 0) throw new WriteError("Сума запису не може дорівнювати нулю.", 400);
    const aggregate = await tx.pointEntry.aggregate({
      where: { memberId },
      _sum: { amount: true },
    });
    const currentBalance = aggregate._sum.amount ?? 0;
    const updatedBalance = currentBalance - entry.amount + edit.amount;
    if (!Number.isSafeInteger(updatedBalance) || updatedBalance < -2_147_483_648 || updatedBalance > 2_147_483_647) {
      throw new WriteError("Після редагування загальний баланс виходить за допустимий діапазон.", 400);
    }
    if (entry.amount === edit.amount && entry.occurredAt.getTime() === edit.occurredAt.getTime() && entry.description === edit.description) {
      return { status: 200, body: { entryId, balance: updatedBalance, changed: false } };
    }

    await tx.pointEntry.update({
      where: { id: entryId },
      data: { amount: edit.amount, occurredAt: edit.occurredAt, description: edit.description },
    });
    await writeAudit(tx, actorUserId, "POINTS_ENTRY_UPDATED", "PointEntry", entryId,
      { memberId, kind: entry.kind, amount: edit.amount, occurredAt: edit.occurredAt.toISOString(), description: edit.description, balance: updatedBalance },
      { amount: entry.amount, occurredAt: entry.occurredAt.toISOString(), description: entry.description, balance: currentBalance });
    return { status: 200, body: { entryId, balance: updatedBalance, changed: true } };
  });
}

export function deletePointEntryWrite(
  tx: Transaction,
  actorUserId: string,
  key: string,
  memberId: string,
  entryId: string,
) {
  return runIdempotently(tx, actorUserId, key, "points.entry.delete", { memberId, entryId }, async () => {
    const entry = await tx.pointEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new WriteError("Запис історії не знайдено.", 404);
    if (entry.memberId !== memberId) throw new WriteError("Запис історії належить іншому учаснику.", 409);
    const aggregate = await tx.pointEntry.aggregate({ where: { memberId }, _sum: { amount: true } });
    const currentBalance = aggregate._sum.amount ?? 0;
    const balance = currentBalance - entry.amount;
    if (!Number.isSafeInteger(balance) || balance < -2_147_483_648 || balance > 2_147_483_647) {
      throw new WriteError("Після видалення загальний баланс виходить за допустимий діапазон.", 400);
    }
    await tx.pointEntry.delete({ where: { id: entryId } });
    await writeAudit(tx, actorUserId, "POINTS_ENTRY_DELETED", "PointEntry", entryId,
      { memberId, kind: entry.kind, amount: entry.amount, occurredAt: entry.occurredAt.toISOString(), description: entry.description, balance },
      { memberId, kind: entry.kind, amount: entry.amount, occurredAt: entry.occurredAt.toISOString(), description: entry.description, balance: currentBalance });
    return { status: 200, body: { entryId, balance, deleted: true } };
  });
}

