import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getAboutPage, listMediaAssets, type AboutPageInput } from "@/lib/admin/site-page";
import { AboutPageEditor } from "./page-editor";

export default async function AdminAboutPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") redirect("/");
  const [page, mediaPage] = await Promise.all([
    getAboutPage(true),
    listMediaAssets({ page: 1, includeArchived: false }),
  ]);
  const attachedActive = page.media.filter(({ mediaAsset }) => mediaAsset.archivedAt === null).map(({ mediaAsset }) => mediaAsset);
  const media = [...attachedActive, ...mediaPage.items]
    .filter((item, index, items) => items.findIndex((other) => other.id === item.id) === index)
    .map((item) => ({ ...item, url: `/api/media/${encodeURIComponent(item.id)}` }));
  const initial: AboutPageInput = {
    title: page.title,
    lead: page.lead,
    mission: page.mission,
    body: page.body,
    directions: page.directions,
    mediaIds: attachedActive.map((item) => item.id),
  };

  return (
    <main className="audit-page">
      <header className="points-header">
        <Link className="brand" href="/" aria-label="Creative Step — на головну">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </Link>
        <nav className="admin-nav" aria-label="Адміністрування">
          <Link href="/admin/pages/about" aria-current="page">Про нас</Link>
          <Link href="/admin/media">Медіатека</Link>
          <Link href="/admin/news">Новини</Link>
          <Link href="/admin/articles">Статті</Link>
          <Link href="/points">Система балів</Link>
          {user.role === "SUPER_ADMIN" ? <><Link href="/admin/users">Користувачі</Link><Link href="/admin/audit">Аудит</Link></> : null}
        </nav>
      </header>
      <section className="audit-main">
        <p className="eyebrow">Керування публічною сторінкою</p>
        <h1>Про організацію</h1>
        <p className="audit-intro">Збереження оновлює публічну сторінку відразу. Усі зміни фіксуються в аудиті.</p>
        <AboutPageEditor initial={initial} media={media} />
      </section>
    </main>
  );
}
