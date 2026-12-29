export type SitePageMediaAccessLink = { sitePageId: string; archivedAt: Date | null };

export function isMediaPubliclyAvailable(input: {
  assetArchivedAt: Date | null;
  activePageLinks: SitePageMediaAccessLink[];
}) {
  return input.assetArchivedAt === null && input.activePageLinks.some((link) => link.archivedAt === null);
}

type SitePageMediaUpdateMany = (args: {
  where: { sitePageId: string; mediaAssetId: { in: string[] }; archivedAt: null };
  data: { archivedAt: Date };
}) => Promise<unknown>;

export function archiveSitePageMediaLinks(
  updateMany: SitePageMediaUpdateMany,
  sitePageId: string,
  mediaAssetIds: string[],
  archivedAt: Date,
) {
  return updateMany({
    where: { sitePageId, mediaAssetId: { in: mediaAssetIds }, archivedAt: null },
    data: { archivedAt },
  });
}
