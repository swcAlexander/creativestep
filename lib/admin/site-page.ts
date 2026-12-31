import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { runIdempotently, WriteError } from "@/lib/points/write";
import { archiveSitePageMediaLinks, isMediaPubliclyAvailable } from "@/lib/admin/site-page-access";

type Transaction = Prisma.TransactionClient;

export type AboutDirection = { title: string; description: string; mediaIds: string[] };
export type AboutPageInput = {
  title: string;
  lead: string;
  mission: string;
  body: string;
  directions: AboutDirection[];
  mediaIds: string[];
};

export const defaultAboutPage = {
  slug: "about",
  title: "Робимо простір для зростання.",
  lead: "«Дитячий творчий крок» — спільнота людей, які вірять у дитячу допитливість і силу взаємної підтримки. Ми об’єднуємо дітей, батьків та партнерів навколо творчості й корисних ініціатив.",
  mission: "Підтримувати творчий розвиток дітей і створювати можливості діяти разом.",
  body: "",
  directions: [
    { title: "Творчі майстерні", description: "Простір, де можна пробувати нове, створювати й ділитися ідеями.", mediaIds: [] },
    { title: "Спільні події", description: "Зустрічі та ініціативи, що об’єднують дітей, родини й громаду.", mediaIds: [] },
    { title: "Добрі справи", description: "Підтримуємо одне одного та втілюємо корисні ідеї разом.", mediaIds: [] },
  ],
} satisfies Omit<AboutPageInput, "mediaIds"> & { slug: string };

const pageInclude = {
  media: {
    where: { archivedAt: null },
    orderBy: { position: "asc" as const },
    include: { mediaAsset: { select: { id: true, originalFileName: true, contentType: true, sizeBytes: true, altText: true, archivedAt: true } } },
  },
} satisfies Prisma.SitePageInclude;

export async function getAboutPage(includeArchivedMedia = false) {
  const page = await prisma.sitePage.findUnique({ where: { slug: "about" }, include: pageInclude });
  if (!page) return { ...defaultAboutPage, media: [], createdAt: null, updatedAt: null };
  const media = page.media.filter(({ mediaAsset }) => includeArchivedMedia || mediaAsset.archivedAt === null);
  const directions = (page.directions as Array<Partial<AboutDirection>>).map((direction) => ({
    title: direction.title ?? "",
    description: direction.description ?? "",
    mediaIds: Array.isArray(direction.mediaIds) ? direction.mediaIds : [],
  }));
  return { ...page, directions, media };
}

export async function listMediaAssets(input: { page: number; query?: string; includeArchived: boolean }) {
  const where: Prisma.MediaAssetWhereInput = {
    ...(input.includeArchived ? {} : { archivedAt: null }),
    ...(input.query ? { originalFileName: { contains: input.query, mode: "insensitive" } } : {}),
  };
  const pageSize = 30;
  const [total, assets] = await Promise.all([
    prisma.mediaAsset.count({ where }),
    prisma.mediaAsset.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (input.page - 1) * pageSize,
      take: pageSize,
      include: { uploadedByUser: { select: { member: { select: { firstName: true, lastName: true } } } } },
    }),
  ]);
  return { items: assets, total, page: input.page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getMediaAssetsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  return prisma.mediaAsset.findMany({
    where: { id: { in: ids }, archivedAt: null },
    select: { id: true, originalFileName: true, contentType: true, sizeBytes: true, altText: true },
  });
}

export async function getActiveMediaAsset(
  id: string,
  mediaAssets: Pick<typeof prisma.mediaAsset, "findFirst"> = prisma.mediaAsset,
) {
  const asset = await mediaAssets.findFirst({
    where: { id, archivedAt: null },
    select: {
      id: true,
      storageKey: true,
      sitePages: { where: { archivedAt: null }, select: { sitePageId: true, archivedAt: true } },
    },
  });
  const aboutPage = await prisma.sitePage.findUnique({ where: { slug: "about" }, select: { directions: true } });
  const directionMediaIds = aboutPage
    ? (aboutPage.directions as Array<Partial<AboutDirection>>).flatMap((direction) => direction.mediaIds ?? [])
    : [];
  return asset ? {
    id: asset.id,
    storageKey: asset.storageKey,
    isPublic: directionMediaIds.includes(id) || isMediaPubliclyAvailable({ assetArchivedAt: null, activePageLinks: asset.sitePages }),
  } : null;
}

function pageSnapshot(page: AboutPageInput & { id: string; updatedByUserId: string }) {
  return {
    id: page.id,
    slug: "about",
    title: page.title,
    lead: page.lead,
    mission: page.mission,
    body: page.body,
    directions: page.directions,
    mediaIds: page.mediaIds,
    updatedByUserId: page.updatedByUserId,
  } satisfies Prisma.InputJsonObject;
}

export function updateAboutPageWrite(tx: Transaction, actorUserId: string, key: string, input: AboutPageInput) {
  return runIdempotently(tx, actorUserId, key, "site-page.about.update", input, async () => {
    const mediaIds = [...new Set(input.mediaIds)];
    if (mediaIds.length !== input.mediaIds.length) throw new WriteError("Список медіафайлів містить повтори.", 400);
    if (mediaIds.length > 40) throw new WriteError("До сторінки можна прив’язати не більше 40 медіафайлів.", 400);
    if (mediaIds.length) {
      const activeCount = await tx.mediaAsset.count({ where: { id: { in: mediaIds }, archivedAt: null } });
      if (activeCount !== mediaIds.length) throw new WriteError("Один або кілька медіафайлів недоступні.", 404);
    }
    const directionMediaIds = [...new Set(input.directions.flatMap((direction) => direction.mediaIds))];
    if (directionMediaIds.length > 40) throw new WriteError("До напрямків можна додати не більше 40 фотографій.", 400);
    if (directionMediaIds.length) {
      const activeImages = await tx.mediaAsset.count({
        where: { id: { in: directionMediaIds }, archivedAt: null, contentType: { startsWith: "image/" } },
      });
      if (activeImages !== directionMediaIds.length) throw new WriteError("До напрямків можна додати лише доступні фотографії.", 400);
    }

    const current = await tx.sitePage.findUnique({ where: { slug: "about" }, include: { media: { orderBy: { position: "asc" } } } });
    const currentIds = current?.media.filter((link) => link.archivedAt === null).map((link) => link.mediaAssetId) ?? [];
    const page = current
      ? await tx.sitePage.update({ where: { id: current.id }, data: {
        title: input.title,
        lead: input.lead,
        mission: input.mission,
        body: input.body,
        directions: input.directions as Prisma.InputJsonArray,
        updatedByUserId: actorUserId,
      } })
      : await tx.sitePage.create({ data: {
        slug: "about",
        title: input.title,
        lead: input.lead,
        mission: input.mission,
        body: input.body,
        directions: input.directions as Prisma.InputJsonArray,
        updatedByUserId: actorUserId,
      } });

    const nextIds = new Set(mediaIds);
    const removedIds = currentIds.filter((id) => !nextIds.has(id));
    if (removedIds.length) {
      await archiveSitePageMediaLinks((args) => tx.sitePageMedia.updateMany(args), page.id, removedIds, new Date());
    }
    for (const [position, mediaAssetId] of mediaIds.entries()) {
      const existingLink = current?.media.find((link) => link.mediaAssetId === mediaAssetId);
      if (existingLink) {
        await tx.sitePageMedia.update({ where: { sitePageId_mediaAssetId: { sitePageId: page.id, mediaAssetId } }, data: { position, archivedAt: null } });
      } else {
        await tx.sitePageMedia.create({ data: { sitePageId: page.id, mediaAssetId, position } });
      }
    }

    const previous = current ? pageSnapshot({ ...current, directions: current.directions as AboutDirection[], mediaIds: currentIds }) : undefined;
    const after = pageSnapshot({ ...page, directions: input.directions, mediaIds, updatedByUserId: actorUserId });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: current ? "SITE_PAGE_UPDATED" : "SITE_PAGE_CREATED",
        targetType: "SitePage",
        targetId: page.id,
        ...(previous ? { before: previous } : {}),
        after,
      },
    });
    return { status: 200, body: { pageId: page.id, changed: true } };
  });
}

export function createMediaAssetWrite(
  tx: Transaction,
  actorUserId: string,
  key: string,
  input: { storageKey: string; originalFileName: string; contentType: string; sizeBytes: number; altText: string },
) {
  const data = {
    storageKey: input.storageKey,
    originalFileName: input.originalFileName,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    altText: input.altText,
  };
  return runIdempotently(tx, actorUserId, key, "media.create", data, async () => {
    const asset = await tx.mediaAsset.create({ data: { ...data, uploadedByUserId: actorUserId } });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: "MEDIA_CREATED",
        targetType: "MediaAsset",
        targetId: asset.id,
        after: {
          originalFileName: asset.originalFileName,
          contentType: asset.contentType,
          sizeBytes: asset.sizeBytes,
          altText: asset.altText,
          archivedAt: null,
        },
      },
    });
    return { status: 201, body: { mediaId: asset.id } };
  });
}

export function updateMediaAssetWrite(tx: Transaction, actorUserId: string, key: string, mediaId: string, altText: string) {
  return runIdempotently(tx, actorUserId, key, "media.update", { mediaId, altText }, async () => {
    const current = await tx.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!current) throw new WriteError("Медіафайл не знайдено.", 404);
    if (current.archivedAt) throw new WriteError("Архівний медіафайл не можна редагувати.", 409);
    if (current.contentType.startsWith("image/") && !altText) throw new WriteError("Для зображення потрібен alt-текст.", 400);
    if (current.altText === altText) return { status: 200, body: { mediaId, changed: false } };
    const updated = await tx.mediaAsset.update({ where: { id: mediaId }, data: { altText } });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: "MEDIA_UPDATED",
        targetType: "MediaAsset",
        targetId: mediaId,
        before: { altText: current.altText },
        after: { altText: updated.altText },
      },
    });
    return { status: 200, body: { mediaId, changed: true } };
  });
}

export function archiveMediaAssetWrite(tx: Transaction, actorUserId: string, key: string, mediaId: string) {
  return runIdempotently(tx, actorUserId, key, "media.archive", { mediaId }, async () => {
    const current = await tx.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!current) throw new WriteError("Медіафайл не знайдено.", 404);
    if (current.archivedAt) return { status: 200, body: { mediaId, archived: true, changed: false } };
    const archivedAt = new Date();
    await tx.mediaAsset.update({ where: { id: mediaId }, data: { archivedAt } });
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: "MEDIA_ARCHIVED",
        targetType: "MediaAsset",
        targetId: mediaId,
        before: { archivedAt: null },
        after: { archivedAt: archivedAt.toISOString() },
      },
    });
    return { status: 200, body: { mediaId, archived: true, changed: true } };
  });
}

export function deleteMediaAssetWrite(tx: Transaction, actorUserId: string, key: string, mediaId: string) {
  return runIdempotently(tx, actorUserId, key, "media.delete", { mediaId }, async () => {
    const current = await tx.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!current) throw new WriteError("Медіафайл не знайдено.", 404);
    await tx.auditLog.create({
      data: {
        actorUserId,
        action: "MEDIA_DELETED",
        targetType: "MediaAsset",
        targetId: mediaId,
        before: {
          originalFileName: current.originalFileName,
          contentType: current.contentType,
          sizeBytes: current.sizeBytes,
          altText: current.altText,
          storageKey: current.storageKey,
          archivedAt: current.archivedAt?.toISOString() ?? null,
        },
      },
    });
    await tx.sitePageMedia.deleteMany({ where: { mediaAssetId: mediaId } });
    await tx.mediaAsset.delete({ where: { id: mediaId } });
    return { status: 200, body: { mediaId, storageKey: current.storageKey, deleted: true } };
  });
}
