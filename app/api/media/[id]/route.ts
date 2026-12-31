import { NextResponse } from "next/server";
import { getActiveMediaAsset } from "@/lib/admin/site-page";
import { getCurrentUser } from "@/lib/auth/session";
import { getR2Object } from "@/lib/media/r2-storage";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  try {
    const asset = await getActiveMediaAsset(id);
    if (!asset) return NextResponse.json({ error: "Медіафайл не знайдено." }, { status: 404 });
    if (!asset.isPublic) {
      const user = await getCurrentUser();
      if (!user || user.role !== "SUPER_ADMIN") return NextResponse.json({ error: "Медіафайл не знайдено." }, { status: 404 });
    }
    const object = await getR2Object(asset.storageKey);
    if (!object.Body) return NextResponse.json({ error: "Медіафайл порожній або недоступний." }, { status: 404 });
    const body = await object.Body.transformToByteArray();
    return new NextResponse(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": object.ContentType ?? "application/octet-stream",
        "Content-Length": String(body.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Не вдалося отримати медіафайл." }, { status: 503 });
  }
}
