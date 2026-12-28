import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/password";
import { resetAdminUserPasswordWrite } from "@/lib/admin/users";
import { parsePassword, readUserJson } from "@/lib/admin/users-http";
import { authorizeSuperAdminWrite, readIdempotencyKey, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";
import { runSerializableWrite } from "@/lib/points/write";

type UserRouteContext = { params: Promise<{ userId: string }> };

export async function POST(request: Request, { params }: UserRouteContext) {
  const auth = await authorizeSuperAdminWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readUserJson(request);
  const password = body && parsePassword(body);
  if (!password) return NextResponse.json({ error: "Пароль має містити від 14 до 1024 символів." }, { status: 400 });

  try {
    const { userId } = await params;
    const passwordHash = await hashPassword(password);
    const result = await runSerializableWrite((tx) => resetAdminUserPasswordWrite(tx, auth.user!.id, key, userId, password, passwordHash));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
