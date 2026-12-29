import { NextRequest, NextResponse } from "next/server";
import { createMediaAssetWrite } from "@/lib/admin/site-page";
import { authorizeSitePageAdmin } from "@/lib/admin/site-page-http";
import { createMediaStorageKey, parseMediaUploadInput, readJsonObject } from "@/lib/media/validation";
import { verifyR2Upload } from "@/lib/media/r2-storage";
import { runSerializableWrite } from "@/lib/points/write";
import { readIdempotencyKey, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";

export async function POST(request: NextRequest) {
  const auth = await authorizeSitePageAdmin();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  const input = body && parseMediaUploadInput(body);
  if (!input) return NextResponse.json({ error: "Метадані медіафайлу некоректні." }, { status: 400 });
  try {
    const storageKey = createMediaStorageKey(auth.user!.id, key, input);
    const verified = await verifyR2Upload({ storageKey, contentType: input.contentType, sizeBytes: input.sizeBytes });
    if (!verified) return NextResponse.json({ error: "Завантажений файл не відповідає заявленим типу й розміру." }, { status: 400 });
    const result = await runSerializableWrite((tx) => createMediaAssetWrite(tx, auth.user!.id, key, {
      storageKey,
      originalFileName: input.originalFileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      altText: input.altText,
    }));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
