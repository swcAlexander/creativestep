import type { Prisma, UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { runIdempotently, WriteError } from "@/lib/points/write";

type Transaction = Prisma.TransactionClient;
export type AdminRole = UserRole;

async function actorCanManageUser(tx: Transaction, actorUserId: string, targetUserId: string) {
  const [actor, target] = await Promise.all([
    tx.user.findUnique({ where: { id: actorUserId }, select: { id: true, role: true } }),
    tx.user.findUnique({ where: { id: targetUserId }, select: { id: true, role: true } }),
  ]);
  if (!actor || !target) throw new WriteError("Користувача не знайдено.", 404);
  if (actor.role === "SUPER_ADMIN") return;
  if (actor.role !== "ADMIN") throw new WriteError("Недостатньо прав для редагування користувачів.", 403);
  if (target.role === "USER" || target.id === actor.id) return;
  throw new WriteError("Адміністратор може редагувати лише звичайних користувачів або власний обліковий запис.", 403);
}

async function actorCanCreateRole(tx: Transaction, actorUserId: string, role: UserRole) {
  const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { role: true } });
  if (!actor) throw new WriteError("Користувача не знайдено.", 404);
  if (actor.role === "SUPER_ADMIN") return;
  if (actor.role === "ADMIN" && role === "USER") return;
  throw new WriteError("Адміністратор може створювати лише звичайних користувачів.", 403);
}

async function audit(
  tx: Transaction,
  actorUserId: string,
  action: string,
  targetId: string,
  after: Prisma.InputJsonObject,
  before?: Prisma.InputJsonObject,
) {
  await tx.auditLog.create({
    data: {
      actorUserId,
      action,
      targetType: "User",
      targetId,
      ...(before ? { before } : {}),
      after,
    },
  });
}

export async function listAdminUsers() {
  return prisma.user.findMany({
    orderBy: [{ disabledAt: "desc" }, { email: "asc" }],
    select: {
      id: true,
      email: true,
      role: true,
      disabledAt: true,
      createdAt: true,
      member: { select: { firstName: true, lastName: true, birthYear: true } },
    },
  });
}

export function createAdminUserWrite(
  tx: Transaction,
  actorUserId: string,
  key: string,
  input: { email: string; role: AdminRole; firstName: string; lastName: string; birthYear: number; password: string; passwordHash: string },
) {
  const payload = { email: input.email, role: input.role, firstName: input.firstName, lastName: input.lastName, birthYear: input.birthYear, password: input.password };
  return runIdempotently(tx, actorUserId, key, "user.create", payload, async () => {
    await actorCanCreateRole(tx, actorUserId, input.role);
    const member = await tx.member.create({
      data: { firstName: input.firstName, lastName: input.lastName, birthYear: input.birthYear },
      select: { id: true, firstName: true, lastName: true, birthYear: true },
    });
    const user = await tx.user.create({
      data: { email: input.email, role: input.role, passwordHash: input.passwordHash, memberId: member.id },
      select: { id: true, email: true, role: true, disabledAt: true, createdAt: true },
    });
    const userResult = { ...user, createdAt: user.createdAt.toISOString() };
    await audit(tx, actorUserId, "USER_CREATED", user.id, {
      email: user.email,
      role: user.role,
      member: { id: member.id, firstName: member.firstName, lastName: member.lastName, birthYear: member.birthYear },
    });
    return { status: 201, body: { user: { ...userResult, member } } };
  });
}

export function updateAdminUserWrite(
  tx: Transaction,
  actorUserId: string,
  key: string,
  userId: string,
  input: { email: string; role: AdminRole; firstName?: string; lastName?: string; birthYear?: number },
) {
  return runIdempotently(tx, actorUserId, key, "user.update", { userId, ...input }, async () => {
    await actorCanManageUser(tx, actorUserId, userId);
    const current = await tx.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true, disabledAt: true, memberId: true } });
    if (!current) throw new WriteError("Користувача не знайдено.", 404);
    const effectiveRole = current.role === "SUPER_ADMIN" && actorUserId === userId ? "SUPER_ADMIN" : input.role;
    if (actorUserId === userId) {
      const actor = await tx.user.findUniqueOrThrow({ where: { id: actorUserId }, select: { role: true } });
      if (actor.role === "ADMIN" && effectiveRole !== "ADMIN") throw new WriteError("Адміністратор не може змінювати власну роль.", 403);
    }
    if (current.email === input.email && current.role === effectiveRole) {
      const member = await tx.member.findUnique({ where: { id: current.memberId }, select: { firstName: true, lastName: true, birthYear: true } });
      if (member && input.firstName === member.firstName && input.lastName === member.lastName && input.birthYear === member.birthYear) {
        return { status: 200, body: { userId, changed: false } };
      }
    }

    if (current.role === "SUPER_ADMIN" && current.disabledAt === null && effectiveRole !== "SUPER_ADMIN") {
      const activeSuperAdmins = await tx.user.count({ where: { role: "SUPER_ADMIN", disabledAt: null } });
      if (activeSuperAdmins <= 1) throw new WriteError("Не можна знизити роль останнього активного SUPER_ADMIN.", 409);
    }

    const updated = await tx.user.update({ where: { id: userId }, data: { email: input.email, role: effectiveRole }, select: { id: true, email: true, role: true, disabledAt: true } });
    if (input.firstName !== undefined || input.lastName !== undefined || input.birthYear !== undefined) {
      await tx.member.update({
        where: { id: current.memberId },
        data: {
          ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
          ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
          ...(input.birthYear !== undefined ? { birthYear: input.birthYear } : {}),
        },
      });
    }
    const userResult = { ...updated, disabledAt: updated.disabledAt?.toISOString() ?? null };
    await audit(tx, actorUserId, "USER_UPDATED", userId,
      { email: updated.email, role: updated.role, disabledAt: updated.disabledAt?.toISOString() ?? null },
      { email: current.email, role: current.role, disabledAt: current.disabledAt?.toISOString() ?? null });
    return { status: 200, body: { user: userResult, changed: true } };
  });
}

export function setAdminUserActiveWrite(tx: Transaction, actorUserId: string, key: string, userId: string, active: boolean) {
  return runIdempotently(tx, actorUserId, key, active ? "user.activate" : "user.deactivate", { userId, active }, async () => {
    await actorCanManageUser(tx, actorUserId, userId);
    const current = await tx.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true, disabledAt: true } });
    if (!current) throw new WriteError("Користувача не знайдено.", 404);
    const currentlyActive = current.disabledAt === null;
    if (userId === actorUserId && !active) throw new WriteError("Не можна деактивувати власний обліковий запис.", 409);
    if (currentlyActive === active) return { status: 200, body: { userId, active, changed: false } };

    if (!active && current.role === "SUPER_ADMIN") {
      const activeSuperAdmins = await tx.user.count({ where: { role: "SUPER_ADMIN", disabledAt: null } });
      if (activeSuperAdmins <= 1) throw new WriteError("Не можна деактивувати останнього активного SUPER_ADMIN.", 409);
    }

    const disabledAt = active ? null : new Date();
    await tx.user.update({ where: { id: userId }, data: { disabledAt } });
    await audit(tx, actorUserId, active ? "USER_ACTIVATED" : "USER_DEACTIVATED", userId,
      { email: current.email, role: current.role, active, disabledAt: disabledAt?.toISOString() ?? null },
      { email: current.email, role: current.role, active: currentlyActive, disabledAt: current.disabledAt?.toISOString() ?? null });
    return { status: 200, body: { userId, active, changed: true } };
  });
}

export function resetAdminUserPasswordWrite(
  tx: Transaction,
  actorUserId: string,
  key: string,
  userId: string,
  password: string,
  passwordHash: string,
) {
  return runIdempotently(tx, actorUserId, key, "user.password.reset", { userId, password }, async () => {
    await actorCanManageUser(tx, actorUserId, userId);
    const current = await tx.user.findUnique({ where: { id: userId }, select: { id: true, email: true, role: true } });
    if (!current) throw new WriteError("Користувача не знайдено.", 404);
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await audit(tx, actorUserId, "USER_PASSWORD_RESET", userId, { email: current.email, role: current.role, passwordUpdated: true });
    return { status: 200, body: { userId, passwordUpdated: true } };
  });
}
