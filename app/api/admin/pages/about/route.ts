import { NextRequest, NextResponse } from "next/server";
import { getAboutPage, updateAboutPageWrite } from "@/lib/admin/site-page";
import { parseAboutPageInput } from "@/lib/admin/site-page-http";
import { readJsonObject } from "@/lib/media/validation";
import { authorizeSitePageAdmin } from "@/lib/admin/site-page-http";
import { runSerializableWrite } from "@/lib/points/write";
import { readIdempotencyKey, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";

export async function GET() {
  const auth = await authorizeSitePageAdmin();
  if (auth.response) return auth.response;
  try {
    const page = await getAboutPage(true);
    return NextResponse.json({ page }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Не вдалося завантажити сторінку." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const auth = await authorizeSitePageAdmin();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  const input = body && parseAboutPageInput(body);
  if (!input) return NextResponse.json({ error: "Перевірте заголовок, опис, напрямки та медіафайли." }, { status: 400 });
  try {
    const result = await runSerializableWrite((tx) => updateAboutPageWrite(tx, auth.user!.id, key, input));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
