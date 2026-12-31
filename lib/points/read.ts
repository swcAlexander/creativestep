import "server-only";

import { prisma } from "@/lib/prisma";

export type MemberSort = "points_desc" | "points_asc" | "name_asc";

export async function listPointMembers(search: string, sort: MemberSort) {
  const terms = search.trim().split(/\s+/).filter(Boolean).slice(0, 5);
  const pointsParticipant = {
    OR: [
      { user: { is: null } },
      { user: { is: { role: "USER" as const } } },
    ],
  };
  const members = await prisma.member.findMany({
    where: {
      AND: [
        pointsParticipant,
        ...(terms.length > 0 ? terms.map((term) => ({
          OR: [
            { firstName: { contains: term, mode: "insensitive" as const } },
            { lastName: { contains: term, mode: "insensitive" as const } },
          ],
        })) : []),
      ],
    },
    select: { id: true, firstName: true, lastName: true, birthYear: true, archivedAt: true },
  });

  if (members.length === 0) return [];

  const totals = await prisma.pointEntry.groupBy({
    by: ["memberId"],
    where: { memberId: { in: members.map((member) => member.id) } },
    _sum: { amount: true },
  });
  const totalByMemberId = new Map(totals.map((total) => [total.memberId, total._sum.amount ?? 0]));
  const results = members.map(({ archivedAt, ...member }) => ({ ...member, isActive: archivedAt === null, totalPoints: totalByMemberId.get(member.id) ?? 0 }));

  results.sort((a, b) => {
    if (sort === "name_asc") return a.lastName.localeCompare(b.lastName, "uk") || a.firstName.localeCompare(b.firstName, "uk");
    const pointsOrder = sort === "points_asc" ? a.totalPoints - b.totalPoints : b.totalPoints - a.totalPoints;
    return pointsOrder || a.lastName.localeCompare(b.lastName, "uk") || a.firstName.localeCompare(b.firstName, "uk");
  });

  return results;
}

export async function getPointMemberProfile(memberId: string) {
  return prisma.member.findUnique({
    where: {
      id: memberId,
      OR: [
        { user: { is: null } },
        { user: { is: { role: "USER" } } },
      ],
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      birthYear: true,
      archivedAt: true,
      pointEntries: {
        select: { id: true, kind: true, amount: true, occurredAt: true, description: true },
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      },
    },
  });
}
