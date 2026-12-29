import { NextRequest, NextResponse } from "next/server";
import { listMediaAssets } from "@/lib/admin/site-page";
import { authorizeSitePageAdmin } from "@/lib/admin/site-page-http";

export async function GET(request: NextRequest) {
  const auth = await authorizeSitePageAdmin();
  if (auth.response) return auth.response;
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 100) ?? "";
  const pageValue = Number(request.nextUrl.searchParams.get("page") ?? "1");
  const includeArchived = request.nextUrl.searchParams.get("archived") === "true";
  if (!Number.isInteger(pageValue) || pageValue < 1) return NextResponse.json({ error: "Номер сторінки некоректний." }, { status: 400 });
  try {
    const result = await listMediaAssets({ page: pageValue, ...(query ? { query } : {}), includeArchived });
    return NextResponse.json({ ...result, items: result.items.map((item) => ({ ...item, url: `/api/media/${encodeURIComponent(item.id)}` })) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Не вдалося завантажити медіатеку." }, { status: 500 });
  }
}
