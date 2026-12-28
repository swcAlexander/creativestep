import { NextRequest, NextResponse } from "next/server";
import { changeContentStatusWrite } from "@/lib/admin/content";
import { authorizeContentWrite, contentErrorResponse } from "@/lib/admin/content-http";
import { runSerializableWrite } from "@/lib/points/write";
import { readIdempotencyKey, writeSuccessResponse } from "@/lib/points/write-http";

type Context = { params: Promise<{ id: string; action: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  const auth = await authorizeContentWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const { id, action } = await params;
  if (action !== "publish" && action !== "unpublish" && action !== "archive") {
    return NextResponse.json({ error: "Невідома операція з матеріалом." }, { status: 404 });
  }
  try {
    const result = await runSerializableWrite((tx) => changeContentStatusWrite(tx, auth.user!.id, key, id, action));
    return writeSuccessResponse(result);
  } catch (error) {
    return contentErrorResponse(error);
  }
}
