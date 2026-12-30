import type { Metadata } from "next";
import Image from "next/image";
import { SiteHeader } from "@/app/components/site-header";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const directions = [
  {
    number: "01",
    title: "Творчі майстерні",
    description: "Простір, де можна пробувати нове, створювати й ділитися ідеями.",
  },
  {
    number: "02",
    title: "Спільні події",
    description: "Зустрічі та ініціативи, що об’єднують дітей, родини й громаду.",
  },
  {
    number: "03",
    title: "Добрі справи",
    description: "Вчимося підтримувати одне одного та змінювати громаду разом.",
  },
];

export default function HomePage() {
  const siteUrl = getSiteUrl();
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Дитячий творчий крок",
    alternateName: "Creative Step",
    url: siteUrl,
    description:
      "Громадська організація, що створює простір для творчого розвитку дітей, спільних подій та добрих справ.",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }}
      />
      <SiteHeader />

      <main id="home">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-content">
            <p className="eyebrow"><span /> Громадська організація</p>
            <h1 id="hero-title">Кожен крок<br />починається <em>з ідеї.</em></h1>
            <p className="hero-description">
              Створюємо середовище, у якому діти розкривають таланти,
              знаходять друзів і втілюють добрі задуми.
            </p>
            <a className="button button-primary" href="#about">Дізнатися про нас <span aria-hidden="true">↗</span></a>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="sun-shape" />
            <div className="paper-card paper-card-back" />
            <div className="paper-card paper-card-front">
              <span className="art-spark art-spark-one">✳</span>
              <span className="art-word">творимо<br /><i>разом</i></span>
              <span className="art-spark art-spark-two">✦</span>
              <span className="art-line" />
            </div>
            <span className="art-note">Ідеї мають силу</span>
          </div>
          <div className="hero-index" aria-hidden="true"><span>01</span> / 03</div>
        </section>

        <section className="intro section-wrap" id="about">
          <p className="eyebrow">Про організацію</p>
          <div className="intro-grid">
            <h2>Робимо простір<br />для <em>зростання.</em></h2>
            <p>
              «Дитячий творчий крок» — спільнота людей, які вірять у дитячу
              допитливість і силу взаємної підтримки. Ми об’єднуємо дітей,
              батьків та партнерів навколо творчості й корисних ініціатив.
            </p>
          </div>
        </section>

        <section className="directions section-wrap" id="directions">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Що нас об’єднує</p>
              <h2>Рухаємося <em>разом.</em></h2>
            </div>
            <p>Маленькі кроки складаються у великі зміни.</p>
          </div>
          <div className="direction-grid">
            {directions.map((direction) => (
              <article className="direction-card" key={direction.number}>
                <span className="direction-number">{direction.number}</span>
                <div className="direction-symbol" aria-hidden="true">✳</div>
                <h3>{direction.title}</h3>
                <p>{direction.description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer" id="contact">
        <a className="brand brand-footer" href="#home">
          <Image className="brand-mark" src="/Color_Splash_Paintbrush_Logo_v1.gif" alt="" width={38} height={38} unoptimized />
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </a>
        <p>Творимо можливості для дітей і громади.</p>
        <span className="footer-note">© {new Date().getFullYear()} Creative Step</span>
      </footer>
    </>
  );
}
