import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/password";
import { getCurrentUser } from "@/lib/auth/session";
import { listAdminUsers, createAdminUserWrite } from "@/lib/admin/users";
import { parseNewAdmin, readUserJson } from "@/lib/admin/users-http";
import { authorizeUserAdminWrite, readIdempotencyKey, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";
import { runSerializableWrite } from "@/lib/points/write";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  try {
    const users = await listAdminUsers();
    return NextResponse.json({ users }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Не вдалося завантажити користувачів." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeUserAdminWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readUserJson(request);
  const input = body && parseNewAdmin(body);
  if (!input) return NextResponse.json({ error: "Перевірте email, роль, профіль і пароль (не менше 14 символів)." }, { status: 400 });

  try {
    const passwordHash = await hashPassword(input.password);
    const result = await runSerializableWrite((tx) => createAdminUserWrite(tx, auth.user!.id, key, { ...input, passwordHash }));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
