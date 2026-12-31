import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { getAboutPage, getMediaAssetsByIds } from "@/lib/admin/site-page";
import { MarkdownContent } from "@/app/content/markdown-content";
import { SiteHeader } from "@/app/components/site-header";
import { AboutMediaSlider } from "./about-media-slider";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getAboutPage();
  return {
    title: "Про нас",
    description: page.lead,
    alternates: { canonical: "/about" },
    openGraph: {
      title: `${page.title} — Creative Step`,
      description: page.lead,
      url: "/about",
    },
  };
}

export default function AboutPage() {
  return <AboutPageContent />;
}

async function AboutPageContent() {
  const page = await getAboutPage();
  const directions = page.directions;
  const directionMediaIds = directions.flatMap((direction) => direction.mediaIds);
  const directionMedia = await getMediaAssetsByIds(directionMediaIds);
  const directionMediaById = new Map(directionMedia.map((item) => [item.id, item]));
  return (
    <div className="about-page">
      <SiteHeader />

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
            <AboutMediaSlider
              variant="hero"
              label="Фотографії організації"
              items={page.media.filter(({ mediaAsset }) => mediaAsset.contentType.startsWith("image/")).map(({ mediaAsset }) => ({
                id: mediaAsset.id,
                url: `/api/media/${encodeURIComponent(mediaAsset.id)}`,
                alt: mediaAsset.altText,
              }))}
            />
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
                {direction.mediaIds.length ? (
                  <AboutMediaSlider
                    variant="direction"
                    label={`Фотографії напрямку ${direction.title}`}
                    items={direction.mediaIds.flatMap((id) => {
                      const item = directionMediaById.get(id);
                      return item ? [{ id, url: `/api/media/${encodeURIComponent(id)}`, alt: item.altText }] : [];
                    })}
                  />
                ) : null}
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer" id="contact">
        <Link className="brand brand-footer" href="/">
          <Image className="brand-mark" src="/Color_Splash_Paintbrush_Logo_v1.gif" alt="" width={38} height={38} unoptimized />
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
