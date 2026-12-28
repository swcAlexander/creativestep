import { NextResponse } from "next/server";
import { getActiveMediaAsset } from "@/lib/admin/site-page";
import { createR2DownloadUrl } from "@/lib/media/r2-storage";
import { getCurrentUser } from "@/lib/auth/session";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  try {
    const asset = await getActiveMediaAsset(id);
    if (!asset) return NextResponse.json({ error: "Медіафайл не знайдено." }, { status: 404 });
    if (!asset.isPublic) {
      const user = await getCurrentUser();
      if (!user || (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN")) return NextResponse.json({ error: "Медіафайл не знайдено." }, { status: 404 });
    }
    const url = await createR2DownloadUrl(asset.storageKey);
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Не вдалося отримати медіафайл." }, { status: 503 });
  }
}
