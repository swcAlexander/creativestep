import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PointsWriteError, type WriteResult } from "@/lib/points/write";

export async function authorizePointsWrite() {
  const user = await getCurrentUser();
  if (!user) return { user: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (user.role !== "SUPER_ADMIN") {
    return { user: null, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user, response: null };
}

export { authorizePointsWrite as authorizeSuperAdminWrite };

export async function authorizeUserAdminWrite() {
  const user = await getCurrentUser();
  if (!user) return { user: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") {
    return { user: null, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user, response: null };
}

export function readIdempotencyKey(request: Request) {
  const key = request.headers.get("Idempotency-Key")?.trim() ?? "";
  return /^[A-Za-z0-9._:-]{8,64}$/.test(key) ? key : null;
}

export function writeErrorResponse(error: unknown) {
  if (error instanceof PointsWriteError) return NextResponse.json({ error: error.message }, { status: error.status });

  if (error && typeof error === "object" && "code" in error) {
    if (error.code === "P2002" || error.code === "P2034") {
      return NextResponse.json({ error: "Запит конфліктує з іншою зміною. Повторіть його з тим самим Idempotency-Key." }, { status: 409 });
    }
  }
  return NextResponse.json({ error: "Не вдалося зберегти зміни." }, { status: 500 });
}

export function writeSuccessResponse(result: WriteResult) {
  return NextResponse.json(result.body, {
    status: result.status,
    headers: {
      "Cache-Control": "private, no-store",
      "Idempotency-Replayed": String(result.replayed),
    },
  });
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function parseMemberInput(body: Record<string, unknown>, partial = false) {
  const allowed = new Set(["firstName", "lastName", "birthYear"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) return null;

  const result: { firstName?: string; lastName?: string; birthYear?: number } = {};
  for (const key of ["firstName", "lastName"] as const) {
    const value = body[key];
    if (value === undefined && partial) continue;
    if (typeof value !== "string") return null;
    const normalized = value.trim();
    if (!normalized || normalized.length > 100) return null;
    result[key] = normalized;
  }
  const birthYear = body["birthYear"];
  if (birthYear !== undefined || !partial) {
    const currentYear = new Date().getFullYear();
    if (typeof birthYear !== "number" || !Number.isInteger(birthYear) || birthYear < 1900 || birthYear > currentYear) return null;
    result.birthYear = birthYear;
  }
  if (partial && Object.keys(result).length === 0) return null;
  return result;
}

export function parsePointOperation(body: Record<string, unknown>) {
  const allowed = new Set(["type", "amount", "balance", "occurredAt", "description"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) return null;
  const type = body["type"];
  const occurredAtValue = body["occurredAt"];
  const descriptionValue = body["description"];
  if (typeof occurredAtValue !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(occurredAtValue)) return null;
  const occurredAt = new Date(`${occurredAtValue}T00:00:00.000Z`);
  if (!Number.isFinite(occurredAt.getTime()) || occurredAt.toISOString().slice(0, 10) !== occurredAtValue) return null;
  if (typeof descriptionValue !== "string" || !descriptionValue.trim() || descriptionValue.trim().length > 1000) return null;
  const description = descriptionValue.trim();
  const minPoints = -2_147_483_648;
  const maxPoints = 2_147_483_647;

  if (type === "AWARD" || type === "DEDUCT") {
    const amount = body["amount"];
    if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1 || amount > maxPoints || body["balance"] !== undefined) return null;
    return { type, amount, occurredAt, description } as const;
  }
  if (type === "CORRECT") {
    const balance = body["balance"];
    if (typeof balance !== "number" || !Number.isInteger(balance) || balance < minPoints || balance > maxPoints || body["amount"] !== undefined) return null;
    return { type, balance, occurredAt, description } as const;
  }
  return null;
}

export function parsePointEntryEdit(body: Record<string, unknown>) {
  const allowed = new Set(["amount", "occurredAt", "description"]);
  if (Object.keys(body).some((key) => !allowed.has(key)) || Object.keys(body).length !== 3) return null;
  const amount = body["amount"];
  const occurredAtValue = body["occurredAt"];
  const descriptionValue = body["description"];
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount === 0 || amount < -2_147_483_648 || amount > 2_147_483_647) return null;
  if (typeof occurredAtValue !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(occurredAtValue)) return null;
  const occurredAt = new Date(`${occurredAtValue}T00:00:00.000Z`);
  if (!Number.isFinite(occurredAt.getTime()) || occurredAt.toISOString().slice(0, 10) !== occurredAtValue) return null;
  if (typeof descriptionValue !== "string" || !descriptionValue.trim() || descriptionValue.trim().length > 1000) return null;
  return { amount, occurredAt, description: descriptionValue.trim() } as const;
}
