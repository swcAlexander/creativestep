import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getPointMemberProfile } from "@/lib/points/read";
import { runSerializableWrite, updateMemberWrite, type MemberPatch } from "@/lib/points/write";
import { authorizePointsWrite, parseMemberInput, readIdempotencyKey, readJsonObject, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";

type MemberRouteContext = { params: Promise<{ memberId: string }> };

export async function GET(_request: Request, { params }: MemberRouteContext) {
  const user = await getCurrentUser();
  if (!user || !["ADMIN", "SUPER_ADMIN"].includes(user.role)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { memberId } = await params;
  try {
    const member = await getPointMemberProfile(memberId);
    if (!member) return NextResponse.json({ error: "Учасника не знайдено." }, { status: 404 });

    const totalPoints = member.pointEntries.reduce((total, entry) => total + entry.amount, 0);
    const { archivedAt, ...profile } = member;
    return NextResponse.json({ member: { ...profile, isActive: archivedAt === null, totalPoints } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Не вдалося завантажити профіль учасника." }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: MemberRouteContext) {
  const auth = await authorizePointsWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  const parsed = body && parseMemberInput(body, true);
  if (!parsed) return NextResponse.json({ error: "Надайте коректні поля для редагування." }, { status: 400 });

  try {
    const { memberId } = await params;
    const result = await runSerializableWrite((tx) => updateMemberWrite(tx, auth.user!.id, key, memberId, parsed as MemberPatch));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
