import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { getAboutPage } from "@/lib/admin/site-page";
import { MarkdownContent } from "@/app/content/markdown-content";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getAboutPage();
  return { title: `${page.title} — Creative Step`, description: page.lead };
}

export default function AboutPage() {
  return <AboutPageContent />;
}

async function AboutPageContent() {
  const page = await getAboutPage();
  const directions = page.directions;
  return (
    <div className="about-page">
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Creative Step — на головну">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy">
            <strong>Дитячий творчий крок</strong>
            <span>CREATIVE STEP</span>
          </span>
        </Link>
        <nav className="main-nav" aria-label="Головна навігація">
          <Link href="/">Головна</Link>
          <Link href="/news">Новини</Link>
          <Link href="/articles">Статті</Link>
          <a href="#directions">Напрямки</a>
          <a href="#contact">Контакти</a>
          <a href="/login">Вхід</a>
        </nav>
      </header>

      <main className="about-main">
        <section className="about-hero" aria-labelledby="about-title">
          <div>
            <p className="eyebrow"><span /> Про організацію</p>
            <h1 id="about-title">{page.title}</h1>
            <p className="about-lead">{page.lead}</p>
          </div>
          <aside className="about-note" aria-label="Наш підхід">
            <span aria-hidden="true">✳</span>
            <p>Кожен крок починається з ідеї. Разом допомагаємо їй стати дією.</p>
          </aside>
        </section>

        <section className="about-principle" aria-labelledby="principle-title">
          <p className="eyebrow">Наше завдання</p>
          <h2 id="principle-title">{page.mission}</h2>
        </section>

        {page.body ? <section className="about-custom-body section-wrap"><MarkdownContent source={page.body} /></section> : null}

        {page.media.length ? (
          <section className="about-media-gallery section-wrap" aria-label="Фотографії та медіафайли організації">
            {page.media.map(({ mediaAsset }) => {
              const url = `/api/media/${encodeURIComponent(mediaAsset.id)}`;
              if (mediaAsset.contentType.startsWith("image/")) return <figure key={mediaAsset.id}><Image src={url} alt={mediaAsset.altText} width={900} height={650} unoptimized /></figure>;
              if (mediaAsset.contentType.startsWith("video/")) return <figure key={mediaAsset.id}><video src={url} controls preload="metadata" aria-label={mediaAsset.altText || mediaAsset.originalFileName} /></figure>;
              return <p key={mediaAsset.id}><Link href={url} target="_blank" rel="noopener noreferrer">{mediaAsset.originalFileName}</Link></p>;
            })}
          </section>
        ) : null}

        <section className="about-directions" id="directions">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Що нас об’єднує</p>
              <h2>Рухаємось <em>разом.</em></h2>
            </div>
            <p>Малі кроки складаються у великі зміни.</p>
          </div>
          <div className="direction-grid">
            {directions.map((direction, index) => (
              <article className="direction-card" key={`${direction.title}-${index}`}>
                <span className="direction-number">{String(index + 1).padStart(2, "0")}</span>
                <div className="direction-symbol" aria-hidden="true">✳</div>
                <h3>{direction.title}</h3>
                <p>{direction.description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer" id="contact">
        <Link className="brand brand-footer" href="/">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy">
            <strong>Дитячий творчий крок</strong>
            <span>CREATIVE STEP</span>
          </span>
        </Link>
        <p>Творимо можливості для дітей і громади.</p>
        <Link className="about-home-link" href="/">На головну <span aria-hidden="true">↗</span></Link>
      </footer>
    </div>
  );
}
