import { NextRequest, NextResponse } from "next/server";
import { authorizeSitePageAdmin } from "@/lib/admin/site-page-http";
import { uploadR2Object } from "@/lib/media/r2-storage";
import { createMediaStorageKey, parseMediaUploadInput } from "@/lib/media/validation";
import { readIdempotencyKey } from "@/lib/points/write-http";

export async function POST(request: NextRequest) {
  const auth = await authorizeSitePageAdmin();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });

  const formData = await request.formData();
  const file = formData.get("file");
  const altText = String(formData.get("altText") ?? "");
  const checksumSha256 = String(formData.get("checksumSha256") ?? "");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Оберіть файл для завантаження." }, { status: 400 });
  }

  const input = parseMediaUploadInput({
    originalFileName: file.name,
    contentType: file.type,
    sizeBytes: file.size,
    altText,
    checksumSha256,
  });
  if (!input) return NextResponse.json({ error: "Тип, розмір, назва або alt-текст файлу некоректні." }, { status: 400 });

  try {
    const storageKey = createMediaStorageKey(auth.user!.id, key, input);
    await uploadR2Object({
      storageKey,
      contentType: input.contentType,
      checksumSha256: input.checksumSha256,
      body: new Uint8Array(await file.arrayBuffer()),
    });
    return NextResponse.json({ storageKey }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("R2 media upload failed", error);
    return NextResponse.json({ error: "Не вдалося завантажити файл у R2." }, { status: 502 });
  }
}
