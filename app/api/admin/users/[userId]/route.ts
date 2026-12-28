import { NextResponse } from "next/server";
import { updateAdminUserWrite } from "@/lib/admin/users";
import { parseAdminUpdate, readUserJson } from "@/lib/admin/users-http";
import { authorizeSuperAdminWrite, readIdempotencyKey, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";
import { runSerializableWrite } from "@/lib/points/write";

type UserRouteContext = { params: Promise<{ userId: string }> };

export async function PATCH(request: Request, { params }: UserRouteContext) {
  const auth = await authorizeSuperAdminWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readUserJson(request);
  const input = body && parseAdminUpdate(body);
  if (!input) return NextResponse.json({ error: "Перевірте email та роль." }, { status: 400 });

  try {
    const { userId } = await params;
    const result = await runSerializableWrite((tx) => updateAdminUserWrite(tx, auth.user!.id, key, userId, input));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
