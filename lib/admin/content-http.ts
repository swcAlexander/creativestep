import { NextResponse } from "next/server";
import type { ContentType } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/auth/session";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function authorizeContentWrite() {
  const user = await getCurrentUser();
  if (!user) return { user: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") {
    return { user: null, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user, response: null };
}

export async function readContentJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function optionalText(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : undefined;
}

export function parseContentInput(body: Record<string, unknown>, partial = false) {
  const allowed = new Set(["type", "slug", "title", "excerpt", "body", "category", "coverImageUrl"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) return null;

  const result: {
    type?: ContentType;
    slug?: string;
    title?: string;
    excerpt?: string | null;
    body?: string;
    category?: string | null;
    coverImageUrl?: string | null;
  } = {};

  if (body.type !== undefined || !partial) {
    if (body.type !== "NEWS" && body.type !== "ARTICLE") return null;
    result.type = body.type;
  }
  if (body.slug !== undefined || !partial) {
    if (typeof body.slug !== "string") return null;
    const slug = body.slug.trim().toLowerCase();
    if (slug.length > 180 || !slugPattern.test(slug)) return null;
    result.slug = slug;
  }
  if (body.title !== undefined || !partial) {
    if (typeof body.title !== "string") return null;
    const title = body.title.trim();
    if (!title || title.length > 200) return null;
    result.title = title;
  }
  if (body.body !== undefined || !partial) {
    if (typeof body.body !== "string") return null;
    const content = body.body.trim();
    if (!content || content.length > 100_000 || /<\/?[a-z][^>]*>|<!--/i.test(content)) return null;
    result.body = content;
  }

  if (body.excerpt !== undefined || !partial) {
    const excerpt = optionalText(body.excerpt, 500);
    if (excerpt === undefined) return null;
    result.excerpt = excerpt;
  }
  if (body.category !== undefined || !partial) {
    const category = optionalText(body.category, 100);
    if (category === undefined) return null;
    result.category = category;
  }
  if (body.coverImageUrl !== undefined || !partial) {
    const coverImageUrl = optionalText(body.coverImageUrl, 2048);
    if (coverImageUrl === undefined) return null;
    if (coverImageUrl) {
      try {
        if (new URL(coverImageUrl).protocol !== "https:") return null;
      } catch {
        return null;
      }
    }
    result.coverImageUrl = coverImageUrl;
  }
  if (partial && Object.keys(result).length === 0) return null;
  return result;
}

export function parseContentType(value: string | null): ContentType | null {
  return value === "NEWS" || value === "ARTICLE" ? value : null;
}

export function contentErrorResponse(error: unknown) {
  if (error && typeof error === "object" && "status" in error && "message" in error && typeof error.status === "number") {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
    return NextResponse.json({ error: "Такий slug вже використовується." }, { status: 409 });
  }
  if (error && typeof error === "object" && "code" in error && error.code === "P2034") {
    return NextResponse.json({ error: "Запит конфліктує з іншою зміною. Повторіть його з тим самим Idempotency-Key." }, { status: 409 });
  }
  return NextResponse.json({ error: "Не вдалося виконати операцію з матеріалом." }, { status: 500 });
}
