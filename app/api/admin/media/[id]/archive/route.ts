import { NextRequest } from "next/server";
import { archiveMediaAssetWrite } from "@/lib/admin/site-page";
import { authorizeSitePageAdmin } from "@/lib/admin/site-page-http";
import { runSerializableWrite } from "@/lib/points/write";
import { readIdempotencyKey, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  const auth = await authorizeSitePageAdmin();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return Response.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const { id } = await params;
  try {
    const result = await runSerializableWrite((tx) => archiveMediaAssetWrite(tx, auth.user!.id, key, id));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
