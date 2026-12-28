import { NextRequest, NextResponse } from "next/server";
import { createMediaAssetWrite } from "@/lib/admin/site-page";
import { authorizeContentWrite } from "@/lib/admin/content-http";
import { createMediaStorageKey, parseMediaUploadInput, readJsonObject } from "@/lib/media/validation";
import { verifyR2Upload } from "@/lib/media/r2-storage";
import { runSerializableWrite } from "@/lib/points/write";
import { readIdempotencyKey, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";

export async function POST(request: NextRequest) {
  const auth = await authorizeContentWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  const input = body && parseMediaUploadInput(body);
  if (!input) return NextResponse.json({ error: "Метадані медіафайлу некоректні." }, { status: 400 });
  const storageKey = createMediaStorageKey(auth.user!.id, key, input);
  try {
    const verified = await verifyR2Upload({ storageKey, contentType: input.contentType, sizeBytes: input.sizeBytes });
    if (!verified) return NextResponse.json({ error: "Завантажений файл не відповідає заявленим типу й розміру." }, { status: 400 });
    const result = await runSerializableWrite((tx) => createMediaAssetWrite(tx, auth.user!.id, key, { ...input, storageKey }));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
