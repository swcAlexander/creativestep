import "server-only";

import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 40;

export async function getAuditPage(page: number) {
  const requestedPage = Math.max(1, Math.min(page, 10_000));
  const where = { action: { not: "IDEMPOTENCY" } };
  const total = await prisma.auditLog.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(requestedPage, totalPages);
  const records = await prisma.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (safePage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      action: true,
      targetType: true,
      targetId: true,
      before: true,
      after: true,
      createdAt: true,
      actorUser: { select: { email: true, role: true } },
    },
  });

  return {
    page: safePage,
    pageSize: PAGE_SIZE,
    total,
    totalPages,
    records: records.map((record) => ({ ...record, createdAt: record.createdAt.toISOString() })),
  };
}
