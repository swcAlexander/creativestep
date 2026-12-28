import { NextResponse } from "next/server";
import { authorizePointsWrite, readIdempotencyKey, readJsonObject, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";
import { runSerializableWrite, setMemberActiveWrite } from "@/lib/points/write";

type MemberRouteContext = { params: Promise<{ memberId: string }> };

export async function PATCH(request: Request, { params }: MemberRouteContext) {
  const auth = await authorizePointsWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  if (!body || typeof body.active !== "boolean" || Object.keys(body).some((field) => field !== "active")) {
    return NextResponse.json({ error: "Поле active має бути логічним значенням." }, { status: 400 });
  }

  try {
    const { memberId } = await params;
    const result = await runSerializableWrite((tx) => setMemberActiveWrite(tx, auth.user!.id, key, memberId, body.active as boolean));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
