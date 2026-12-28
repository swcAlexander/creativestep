import { NextRequest, NextResponse } from "next/server";
import type { ContentInput } from "@/lib/admin/content";
import { createContentItemWrite, listAdminContentItems } from "@/lib/admin/content";
import { authorizeContentWrite, contentErrorResponse, parseContentInput, parseContentType, readContentJson } from "@/lib/admin/content-http";
import { runSerializableWrite } from "@/lib/points/write";
import { readIdempotencyKey, writeSuccessResponse } from "@/lib/points/write-http";
import type { ContentStatus } from "@/generated/prisma/client";

const pageSize = 30;

export async function GET(request: NextRequest) {
  const auth = await authorizeContentWrite();
  if (auth.response) return auth.response;

  const params = request.nextUrl.searchParams;
  const type = parseContentType(params.get("type"));
  const page = Number(params.get("page") ?? "1");
  const statusValue = params.get("status");
  const status = statusValue === "DRAFT" || statusValue === "PUBLISHED" || statusValue === "ARCHIVED"
    ? statusValue as ContentStatus
    : undefined;
  const query = params.get("q")?.trim().slice(0, 100) ?? "";
  if (!type || !Number.isInteger(page) || page < 1 || (statusValue && !status)) {
    return NextResponse.json({ error: "Параметри списку матеріалів некоректні." }, { status: 400 });
  }

  try {
    const result = await listAdminContentItems({ type, page, pageSize, ...(status ? { status } : {}), ...(query ? { query } : {}) });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Не вдалося завантажити матеріали." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeContentWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readContentJson(request);
  const input = body && parseContentInput(body);
  if (!input || !input.type || !input.slug || !input.title || !input.body) {
    return NextResponse.json({ error: "Перевірте тип, slug, заголовок і текст матеріалу." }, { status: 400 });
  }

  try {
    const result = await runSerializableWrite((tx) => createContentItemWrite(tx, auth.user!.id, key, input as ContentInput));
    return writeSuccessResponse(result);
  } catch (error) {
    return contentErrorResponse(error);
  }
}
