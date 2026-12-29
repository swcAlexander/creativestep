import type { Metadata } from "next";
import { PublicContentDetail } from "@/app/content/public-content-detail";
import { getContentItemBySlug } from "@/lib/admin/content";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const item = await getContentItemBySlug("NEWS", slug);
  if (!item) return { title: "Новина", robots: { index: false, follow: false } };
  const canonical = `/news/${encodeURIComponent(item.slug)}`;
  return {
    title: item.title,
    description: item.excerpt ?? undefined,
    alternates: { canonical },
    openGraph: {
      type: "article",
      title: item.title,
      description: item.excerpt ?? undefined,
      url: canonical,
      publishedTime: item.publishedAt?.toISOString(),
      modifiedTime: item.updatedAt.toISOString(),
      ...(item.coverImageUrl ? { images: [{ url: item.coverImageUrl, alt: item.title }] } : {}),
    },
  };
}

export default async function NewsDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  return <PublicContentDetail type="NEWS" slug={slug} preview={query.preview === "1"} />;
}
