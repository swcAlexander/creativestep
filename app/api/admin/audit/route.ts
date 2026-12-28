import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getAuditPage } from "@/lib/audit/read";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "SUPER_ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const requestedPage = Number(request.nextUrl.searchParams.get("page") ?? "1");
  if (!Number.isInteger(requestedPage) || requestedPage < 1) {
    return NextResponse.json({ error: "Номер сторінки некоректний." }, { status: 400 });
  }

  try {
    const result = await getAuditPage(requestedPage);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Не вдалося завантажити журнал аудиту." }, { status: 500 });
  }
}
