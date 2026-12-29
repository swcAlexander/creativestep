import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import type { ContentType } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/auth/session";
import { getContentItemBySlug } from "@/lib/admin/content";
import { MarkdownContent } from "./markdown-content";
import { PublicSiteFrame } from "./public-site-frame";

function dateLabel(value: Date | null) {
  return value ? new Intl.DateTimeFormat("uk-UA", { dateStyle: "long", timeZone: "Europe/Kyiv" }).format(value) : "";
}

export async function PublicContentDetail({ type, slug, preview = false }: { type: ContentType; slug: string; preview?: boolean }) {
  let item;
  if (preview) {
    const user = await getCurrentUser();
    if (!user) {
      const previewPath = `${type === "NEWS" ? "/news" : "/articles"}/${slug}?preview=1`;
      redirect(`/login?next=${encodeURIComponent(previewPath)}`);
    }
    if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") notFound();
    item = await getContentItemBySlug(type, slug, true);
  } else {
    item = await getContentItemBySlug(type, slug);
  }
  if (!item) notFound();

  const isNews = type === "NEWS";
  const basePath = isNews ? "/news" : "/articles";
  const author = `${item.authorUser.member.firstName} ${item.authorUser.member.lastName}`;
  return (
    <PublicSiteFrame><main className="public-content-detail">
      <Link className="public-content-back" href={basePath}>← До розділу «{isNews ? "Новини" : "Статті"}»</Link>
      {preview ? <p className="content-preview-banner">Попередній перегляд для адміністратора · статус: {item.status === "DRAFT" ? "чернетка" : item.status === "ARCHIVED" ? "архів" : "опубліковано"}</p> : null}
      {item.coverImageUrl ? <Image className="public-content-detail-cover" src={item.coverImageUrl} alt={item.title} width={1200} height={800} unoptimized /> : null}
      <header className="public-content-detail-heading">
        <div className="public-content-meta">
          <time dateTime={item.publishedAt?.toISOString()}>{item.publishedAt ? dateLabel(item.publishedAt) : "Попередній перегляд"}</time>
          {item.category ? <span>{item.category}</span> : null}
        </div>
        <h1>{item.title}</h1>
        {item.excerpt ? <p className="public-content-lead">{item.excerpt}</p> : null}
        <p className="public-content-author">Автор: {author}</p>
      </header>
      <MarkdownContent source={item.body} />
    </main></PublicSiteFrame>
  );
}
