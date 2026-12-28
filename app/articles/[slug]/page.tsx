import type { Metadata } from "next";
import { PublicContentDetail } from "@/app/content/public-content-detail";
import { getContentItemBySlug } from "@/lib/admin/content";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const item = await getContentItemBySlug("ARTICLE", slug);
  return { title: item ? `${item.title} — Creative Step` : "Стаття — Creative Step", description: item?.excerpt ?? undefined };
}

export default async function ArticleDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  return <PublicContentDetail type="ARTICLE" slug={slug} preview={query.preview === "1"} />;
}
