import { NextRequest, NextResponse } from "next/server";
import { updateMediaAssetWrite } from "@/lib/admin/site-page";
import { authorizeSitePageAdmin } from "@/lib/admin/site-page-http";
import { parseAltText } from "@/lib/admin/site-page-http";
import { readJsonObject } from "@/lib/media/validation";
import { runSerializableWrite } from "@/lib/points/write";
import { readIdempotencyKey, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Context) {
  const auth = await authorizeSitePageAdmin();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  if (!body || Object.keys(body).some((field) => field !== "altText")) return NextResponse.json({ error: "Поля медіафайлу некоректні." }, { status: 400 });
  const altText = parseAltText(body.altText);
  if (altText === null) return NextResponse.json({ error: "Alt-текст має містити не більше 300 символів." }, { status: 400 });
  const { id } = await params;
  try {
    const result = await runSerializableWrite((tx) => updateMediaAssetWrite(tx, auth.user!.id, key, id, altText));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
