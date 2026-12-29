import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, changeFrequency: "weekly", priority: 1.0 },
    { url: `${siteUrl}/about`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/news`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/articles`, changeFrequency: "weekly", priority: 0.8 },
  ];

  try {
    const items = await prisma.contentItem.findMany({
      where: {
        status: "PUBLISHED",
        publishedAt: { lte: new Date() },
      },
      select: {
        type: true,
        slug: true,
        updatedAt: true,
        publishedAt: true,
      },
      orderBy: { publishedAt: "desc" },
      take: 1000,
    });

    const contentEntries: MetadataRoute.Sitemap = items.map((item) => ({
      url: `${siteUrl}/${item.type === "NEWS" ? "news" : "articles"}/${encodeURIComponent(item.slug)}`,
      lastModified: item.updatedAt ?? item.publishedAt ?? undefined,
      changeFrequency: item.type === "NEWS" ? "weekly" : "monthly",
      priority: 0.7,
    }));

    return [...staticEntries, ...contentEntries];
  } catch {
    return staticEntries;
  }
}
