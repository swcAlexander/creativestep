import { NextResponse } from "next/server";
import { setAdminUserActiveWrite } from "@/lib/admin/users";
import { authorizeSuperAdminWrite, readIdempotencyKey, readJsonObject, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";
import { runSerializableWrite } from "@/lib/points/write";

type UserRouteContext = { params: Promise<{ userId: string }> };

export async function PATCH(request: Request, { params }: UserRouteContext) {
  const auth = await authorizeSuperAdminWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  if (!body || typeof body.active !== "boolean" || Object.keys(body).some((field) => field !== "active")) {
    return NextResponse.json({ error: "Поле active має бути логічним значенням." }, { status: 400 });
  }

  try {
    const { userId } = await params;
    const result = await runSerializableWrite((tx) => setAdminUserActiveWrite(tx, auth.user!.id, key, userId, body.active as boolean));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
