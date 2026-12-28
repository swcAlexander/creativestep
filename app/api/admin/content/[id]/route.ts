import { NextRequest, NextResponse } from "next/server";
import type { ContentPatch } from "@/lib/admin/content";
import { getAdminContentItem, updateContentItemWrite } from "@/lib/admin/content";
import { authorizeContentWrite, contentErrorResponse, parseContentInput, readContentJson } from "@/lib/admin/content-http";
import { runSerializableWrite } from "@/lib/points/write";
import { readIdempotencyKey, writeSuccessResponse } from "@/lib/points/write-http";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
  const auth = await authorizeContentWrite();
  if (auth.response) return auth.response;
  const { id } = await params;
  try {
    const item = await getAdminContentItem(id);
    if (!item) return NextResponse.json({ error: "Матеріал не знайдено." }, { status: 404 });
    return NextResponse.json({ item }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Не вдалося завантажити матеріал." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const auth = await authorizeContentWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readContentJson(request);
  const input = body && parseContentInput(body, true);
  if (!input) return NextResponse.json({ error: "Перевірте поля матеріалу." }, { status: 400 });
  if ("type" in input) return NextResponse.json({ error: "Тип матеріалу не можна змінювати." }, { status: 400 });
  const { id } = await params;
  try {
    const result = await runSerializableWrite((tx) => updateContentItemWrite(tx, auth.user!.id, key, id, input as ContentPatch));
    return writeSuccessResponse(result);
  } catch (error) {
    return contentErrorResponse(error);
  }
}
