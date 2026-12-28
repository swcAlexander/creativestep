import type { Metadata } from "next";
import { PublicContentDetail } from "@/app/content/public-content-detail";
import { getContentItemBySlug } from "@/lib/admin/content";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const item = await getContentItemBySlug("NEWS", slug);
  return { title: item ? `${item.title} — Creative Step` : "Новина — Creative Step", description: item?.excerpt ?? undefined };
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
