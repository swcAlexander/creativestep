import { NextResponse } from "next/server";
import { authorizePointsWrite, parsePointOperation, readIdempotencyKey, readJsonObject, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";
import { createPointOperationWrite, runSerializableWrite } from "@/lib/points/write";

type MemberRouteContext = { params: Promise<{ memberId: string }> };

export async function POST(request: Request, { params }: MemberRouteContext) {
  const auth = await authorizePointsWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  const operation = body && parsePointOperation(body);
  if (!operation) return NextResponse.json({ error: "Перевірте тип, кількість або баланс, дату та обов’язкову причину." }, { status: 400 });

  try {
    const { memberId } = await params;
    const result = await runSerializableWrite((tx) => createPointOperationWrite(tx, auth.user!.id, key, memberId, operation));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
