import Link from "next/link";
import Image from "next/image";
import type { ContentType } from "@/generated/prisma/client";
import { listPublicContentItems } from "@/lib/admin/content";
import { PublicSiteFrame } from "./public-site-frame";

type SearchParams = { q?: string; category?: string; page?: string };

function parsePage(value: string | undefined) {
  const page = Number(value ?? "1");
  return Number.isInteger(page) && page > 0 ? Math.min(page, 100_000) : 1;
}

function dateLabel(value: Date | null) {
  return value ? new Intl.DateTimeFormat("uk-UA", { dateStyle: "long", timeZone: "Europe/Kyiv" }).format(value) : "";
}

export async function PublicContentList({ type, searchParams }: { type: ContentType; searchParams: SearchParams }) {
  const isNews = type === "NEWS";
  const basePath = isNews ? "/news" : "/articles";
  const query = (searchParams.q ?? "").trim().slice(0, 100);
  const category = (searchParams.category ?? "").trim().slice(0, 100);
  const page = parsePage(searchParams.page);
  const result = await listPublicContentItems({
    type,
    page,
    pageSize: 10,
    ...(query ? { query } : {}),
    ...(category ? { category } : {}),
  });
  const listHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (category) params.set("category", category);
    params.set("page", String(nextPage));
    return `${basePath}?${params}`;
  };

  return (
    <PublicSiteFrame><main className="public-content-main">
      <p className="eyebrow">Creative Step</p>
      <h1>{isNews ? "Новини" : "Статті"}</h1>
      <p className="public-content-intro">{isNews ? "Події та новини нашої спільноти." : "Історії, думки й корисні матеріали."}</p>

      <form className="public-content-filters" action={basePath} method="get">
        <label>Пошук за заголовком або описом<input type="search" name="q" defaultValue={query} maxLength={100} /></label>
        <label>Категорія<select name="category" defaultValue={category}>
          <option value="">Усі категорії</option>
          {result.categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select></label>
        <button className="button button-primary" type="submit">Знайти</button>
      </form>

      <p className="public-content-count">Знайдено матеріалів: {result.total}</p>
      {result.items.length === 0 ? <p className="public-content-empty">За цими умовами матеріалів немає.</p> : (
        <ul className="public-content-list">
          {result.items.map((item) => (
            <li className="public-content-card" key={item.id}>
              {item.coverImageUrl ? <Image className="public-content-cover" src={item.coverImageUrl} alt={item.title} width={640} height={480} unoptimized /> : null}
              <div className="public-content-card-copy">
                <div className="public-content-meta">
                  <time dateTime={item.publishedAt?.toISOString()}>{dateLabel(item.publishedAt)}</time>
                  {item.category ? <span>{item.category}</span> : null}
                </div>
                <h2><Link href={`${basePath}/${encodeURIComponent(item.slug)}`}>{item.title}</Link></h2>
                {item.excerpt ? <p>{item.excerpt}</p> : null}
                <Link className="public-content-read" href={`${basePath}/${encodeURIComponent(item.slug)}`}>Читати далі <span aria-hidden="true">↗</span></Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      {result.totalPages > 1 ? (
        <nav className="public-content-pagination" aria-label="Сторінки матеріалів">
          {page > 1 ? <Link className="button button-secondary" href={listHref(page - 1)}>← Назад</Link> : <span />}
          <span>Сторінка {Math.min(page, result.totalPages)} з {result.totalPages}</span>
          {page < result.totalPages ? <Link className="button button-secondary" href={listHref(page + 1)}>Далі →</Link> : <span />}
        </nav>
      ) : null}
    </main></PublicSiteFrame>
  );
}
