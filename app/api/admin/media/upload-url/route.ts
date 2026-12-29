import { NextRequest, NextResponse } from "next/server";
import { authorizeSitePageAdmin } from "@/lib/admin/site-page-http";
import { createMediaStorageKey, parseMediaUploadInput, readJsonObject } from "@/lib/media/validation";
import { createR2UploadUrl } from "@/lib/media/r2-storage";
import { readIdempotencyKey } from "@/lib/points/write-http";

export async function POST(request: NextRequest) {
  const auth = await authorizeSitePageAdmin();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  const input = body && parseMediaUploadInput(body);
  if (!input) return NextResponse.json({ error: "Тип, розмір, назва або alt-текст файлу некоректні." }, { status: 400 });
  try {
    const storageKey = createMediaStorageKey(auth.user!.id, key, input);
    const uploadUrl = await createR2UploadUrl({ storageKey, contentType: input.contentType, checksumSha256: input.checksumSha256 });
    return NextResponse.json({ uploadUrl, storageKey, expiresIn: 300 }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "R2 storage не налаштовано або не вдалося підписати upload URL." }, { status: 503 });
  }
}
