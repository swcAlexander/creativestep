import type { Metadata } from "next";
import { PublicContentList } from "@/app/content/public-content-list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Статті — Creative Step",
  description: "Статті та корисні матеріали спільноти Creative Step.",
};

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; page?: string }> }) {
  return <PublicContentList type="ARTICLE" searchParams={await searchParams} />;
}
