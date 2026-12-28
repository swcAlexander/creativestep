import type { ContentItem, ContentStatus, ContentType, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { runIdempotently, WriteError } from "@/lib/points/write";

type Transaction = Prisma.TransactionClient;
export type ContentInput = {
  type: ContentType;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  category: string | null;
  coverImageUrl: string | null;
};
export type ContentPatch = Partial<Omit<ContentInput, "type">>;

function snapshot(item: Pick<ContentItem,
  "id" | "type" | "slug" | "title" | "excerpt" | "body" | "category" | "coverImageUrl" | "status" | "publishedAt" | "authorUserId"
>) {
  return {
    id: item.id,
    type: item.type,
    slug: item.slug,
    title: item.title,
    excerpt: item.excerpt,
    body: item.body,
    category: item.category,
    coverImageUrl: item.coverImageUrl,
    status: item.status,
    publishedAt: item.publishedAt?.toISOString() ?? null,
    authorUserId: item.authorUserId,
  } satisfies Prisma.InputJsonObject;
}

async function audit(
  tx: Transaction,
  actorUserId: string,
  action: string,
  item: ContentItem,
  after: Prisma.InputJsonObject,
  before?: Prisma.InputJsonObject,
) {
  await tx.auditLog.create({
    data: {
      actorUserId,
      action,
      targetType: "ContentItem",
      targetId: item.id,
      ...(before ? { before } : {}),
      after,
    },
  });
}

export async function listAdminContentItems(input: {
  type: ContentType;
  page: number;
  pageSize: number;
  status?: ContentStatus;
  query?: string;
}) {
  const where: Prisma.ContentItemWhereInput = {
    type: input.type,
    ...(input.status ? { status: input.status } : {}),
    ...(input.query ? {
      OR: [
        { title: { contains: input.query, mode: "insensitive" } },
        { slug: { contains: input.query, mode: "insensitive" } },
      ],
    } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.contentItem.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
      include: { authorUser: { select: { member: { select: { firstName: true, lastName: true } } } } },
    }),
    prisma.contentItem.count({ where }),
  ]);
  return { items, total, page: input.page, pageSize: input.pageSize, totalPages: Math.max(1, Math.ceil(total / input.pageSize)) };
}

export async function getAdminContentItem(id: string) {
  return prisma.contentItem.findUnique({
    where: { id },
    include: { authorUser: { select: { member: { select: { firstName: true, lastName: true } } } } },
  });
}

export async function listPublicContentItems(input: {
  type: ContentType;
  page: number;
  pageSize: number;
  category?: string;
  query?: string;
}) {
  const now = new Date();
  const where: Prisma.ContentItemWhereInput = {
    type: input.type,
    status: "PUBLISHED",
    publishedAt: { lte: now },
    ...(input.category ? { category: input.category } : {}),
    ...(input.query ? {
      OR: [
        { title: { contains: input.query, mode: "insensitive" } },
        { excerpt: { contains: input.query, mode: "insensitive" } },
      ],
    } : {}),
  };
  const [total, categoryRows] = await Promise.all([
    prisma.contentItem.count({ where }),
    prisma.contentItem.findMany({
      where: { type: input.type, status: "PUBLISHED", publishedAt: { lte: now }, category: { not: null } },
      distinct: ["category"],
      orderBy: { category: "asc" },
      select: { category: true },
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / input.pageSize));
  const page = Math.min(input.page, totalPages);
  const items = await prisma.contentItem.findMany({
    where,
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * input.pageSize,
    take: input.pageSize,
    select: {
      id: true,
      type: true,
      slug: true,
      title: true,
      excerpt: true,
      category: true,
      coverImageUrl: true,
      publishedAt: true,
      authorUser: { select: { member: { select: { firstName: true, lastName: true } } } },
    },
  });
  return {
    items,
    categories: categoryRows.flatMap((row) => row.category ? [row.category] : []),
    total,
    page,
    pageSize: input.pageSize,
    totalPages,
  };
}

export async function getContentItemBySlug(type: ContentType, slug: string, includeUnpublished = false) {
  return prisma.contentItem.findFirst({
    where: {
      type,
      slug,
      ...(includeUnpublished ? {} : { status: "PUBLISHED", publishedAt: { lte: new Date() } }),
    },
    include: { authorUser: { select: { member: { select: { firstName: true, lastName: true } } } } },
  });
}

export function createContentItemWrite(tx: Transaction, actorUserId: string, key: string, input: ContentInput) {
  return runIdempotently(tx, actorUserId, key, "content.create", input, async () => {
    const item = await tx.contentItem.create({ data: { ...input, authorUserId: actorUserId } });
    await audit(tx, actorUserId, "CONTENT_CREATED", item, snapshot(item));
    return { status: 201, body: { itemId: item.id, type: item.type, slug: item.slug, status: item.status } };
  });
}

export function updateContentItemWrite(
  tx: Transaction,
  actorUserId: string,
  key: string,
  itemId: string,
  input: ContentPatch,
) {
  return runIdempotently(tx, actorUserId, key, "content.update", { itemId, input }, async () => {
    const current = await tx.contentItem.findUnique({ where: { id: itemId } });
    if (!current) throw new WriteError("Матеріал не знайдено.", 404);
    const changed = Object.entries(input).some(([field, value]) => current[field as keyof ContentItem] !== value);
    if (!changed) return { status: 200, body: { itemId, changed: false } };
    const updated = await tx.contentItem.update({ where: { id: itemId }, data: input });
    await audit(tx, actorUserId, "CONTENT_UPDATED", updated, snapshot(updated), snapshot(current));
    return { status: 200, body: { itemId, changed: true } };
  });
}

export function changeContentStatusWrite(
  tx: Transaction,
  actorUserId: string,
  key: string,
  itemId: string,
  action: "publish" | "unpublish" | "archive",
) {
  return runIdempotently(tx, actorUserId, key, `content.${action}`, { itemId }, async () => {
    const current = await tx.contentItem.findUnique({ where: { id: itemId } });
    if (!current) throw new WriteError("Матеріал не знайдено.", 404);
    if (action === "publish" && (!current.title.trim() || !current.slug.trim() || !current.body.trim())) {
      throw new WriteError("Для публікації потрібні заголовок, slug і текст.", 409);
    }

    const nextStatus: ContentStatus = action === "publish" ? "PUBLISHED" : action === "unpublish" ? "DRAFT" : "ARCHIVED";
    const publishedAt = action === "publish" ? new Date() : action === "unpublish" ? null : current.publishedAt;
    if (current.status === nextStatus && (action !== "publish" || current.publishedAt !== null)) {
      return { status: 200, body: { itemId, status: current.status, changed: false } };
    }
    const updated = await tx.contentItem.update({ where: { id: itemId }, data: { status: nextStatus, publishedAt } });
    const auditAction = action === "publish" ? "CONTENT_PUBLISHED" : action === "unpublish" ? "CONTENT_UNPUBLISHED" : "CONTENT_ARCHIVED";
    await audit(tx, actorUserId, auditAction, updated, snapshot(updated), snapshot(current));
    return { status: 200, body: { itemId, status: updated.status, changed: true } };
  });
}
