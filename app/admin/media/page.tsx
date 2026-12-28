import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { listMediaAssets } from "@/lib/admin/site-page";
import { MediaManager } from "./media-manager";

export default async function AdminMediaPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") redirect("/");
  const initial = await listMediaAssets({ page: 1, includeArchived: false });

  return (
    <main className="audit-page">
      <header className="points-header">
        <Link className="brand" href="/" aria-label="Creative Step — на головну">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </Link>
        <nav className="admin-nav" aria-label="Адміністрування">
          <Link href="/admin/pages/about">Про нас</Link>
          <Link href="/admin/media" aria-current="page">Медіатека</Link>
          <Link href="/admin/news">Новини</Link>
          <Link href="/admin/articles">Статті</Link>
          <Link href="/points">Система балів</Link>
          {user.role === "SUPER_ADMIN" ? <><Link href="/admin/users">Користувачі</Link><Link href="/admin/audit">Аудит</Link></> : null}
        </nav>
      </header>
      <section className="audit-main">
        <p className="eyebrow">Зображення, документи й відео</p>
        <h1>Медіатека</h1>
        <p className="audit-intro">Файли зберігаються в Cloudflare R2. Архівування прибирає доступ із сайту, файл у R2 лишається.</p>
        <MediaManager initial={{
          ...initial,
          items: initial.items.map((item) => ({ ...item, url: `/api/media/${encodeURIComponent(item.id)}`, archivedAt: item.archivedAt?.toISOString() ?? null, createdAt: item.createdAt.toISOString() })),
        }} />
      </section>
    </main>
  );
}
