import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { listPointMembers, type MemberSort } from "@/lib/points/read";
import { createMemberWrite, runSerializableWrite, type MemberInput } from "@/lib/points/write";
import { authorizePointsWrite, parseMemberInput, readIdempotencyKey, readJsonObject, writeErrorResponse, writeSuccessResponse } from "@/lib/points/write-http";

const SORTS = new Set<MemberSort>(["points_desc", "points_asc", "name_asc"]);

export async function GET(request: NextRequest) {
  const user = await requireRole(["ADMIN", "SUPER_ADMIN"]);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const search = (request.nextUrl.searchParams.get("search") ?? "").slice(0, 100);
  const requestedSort = request.nextUrl.searchParams.get("sort") ?? "points_desc";
  const sort: MemberSort = SORTS.has(requestedSort as MemberSort) ? requestedSort as MemberSort : "points_desc";

  try {
    const members = await listPointMembers(search, sort);
    return NextResponse.json({ members }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Не вдалося завантажити список учасників." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizePointsWrite();
  if (auth.response) return auth.response;
  const key = readIdempotencyKey(request);
  if (!key) return NextResponse.json({ error: "Потрібен коректний Idempotency-Key." }, { status: 400 });
  const body = await readJsonObject(request);
  const parsed = body && parseMemberInput(body);
  if (!parsed || !parsed.firstName || !parsed.lastName || parsed.birthYear === undefined) {
    return NextResponse.json({ error: "Перевірте ім’я, прізвище та рік народження." }, { status: 400 });
  }

  try {
    const result = await runSerializableWrite((tx) => createMemberWrite(tx, auth.user!.id, key, parsed as MemberInput));
    return writeSuccessResponse(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
