import { NextResponse } from "next/server";
import { authorizePointsWrite, parsePointEntryEdit, readIdempotencyKey, readJsonObject, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";
import { deletePointEntryWrite, runSerializableWrite, updatePointEntryWrite } from "@/lib/points/write";

type Context = { params: Promise<{ memberId: string; entryId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const auth = await authorizePointsWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  const edit = body && parsePointEntryEdit(body);
  if (!edit) return NextResponse.json({ error: "Перевірте суму, дату та обов’язкову причину запису." }, { status: 400 });

  try {
    const { memberId, entryId } = await params;
    const result = await runSerializableWrite((tx) => updatePointEntryWrite(tx, auth.user!.id, key, memberId, entryId, edit));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const auth = await authorizePointsWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  try {
    const { memberId, entryId } = await params;
    const result = await runSerializableWrite((tx) => deletePointEntryWrite(tx, auth.user!.id, key, memberId, entryId));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
