import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { listAdminContentItems } from "@/lib/admin/content";
import { ContentManager } from "@/app/admin/content/content-manager";

export default async function AdminArticlesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") redirect("/");
  const initial = await listAdminContentItems({ type: "ARTICLE", page: 1, pageSize: 30 });

  return (
    <main className="audit-page">
      <header className="points-header">
        <Link className="brand" href="/" aria-label="Creative Step — на головну">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </Link>
        <nav className="admin-nav" aria-label="Адміністрування">
          <Link href="/admin/pages/about">Про нас</Link>
          <Link href="/admin/media">Медіатека</Link>
          <Link href="/admin/news">Новини</Link>
          <Link href="/admin/articles" aria-current="page">Статті</Link>
          <Link href="/points">Система балів</Link>
          {user.role === "SUPER_ADMIN" ? <><Link href="/admin/users">Користувачі</Link><Link href="/admin/audit">Аудит</Link></> : null}
        </nav>
      </header>
      <section className="audit-main">
        <p className="eyebrow">Керування публікаціями</p>
        <h1>Статті</h1>
        <p className="audit-intro">Створюйте чернетки, публікуйте статті або переміщуйте їх в архів.</p>
        <ContentManager type="ARTICLE" isSuperAdmin={user.role === "SUPER_ADMIN"} initial={{
          ...initial,
          items: initial.items.map((item) => ({
            ...item,
            publishedAt: item.publishedAt?.toISOString() ?? null,
            updatedAt: item.updatedAt.toISOString(),
          })),
        }} />
      </section>
    </main>
  );
}
