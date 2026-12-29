import type { Metadata } from "next";
import { PublicContentList } from "@/app/content/public-content-list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Новини",
  description: "Новини, події та ініціативи спільноти Creative Step.",
  alternates: { canonical: "/news" },
  openGraph: {
    title: "Новини — Creative Step",
    description: "Новини, події та ініціативи спільноти Creative Step.",
    url: "/news",
  },
};

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; page?: string }> }) {
  return <PublicContentList type="NEWS" searchParams={await searchParams} />;
}
