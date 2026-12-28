import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { listAdminUsers } from "@/lib/admin/users";
import { UsersManager } from "./users-manager";

export default async function AdminUsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "SUPER_ADMIN") redirect("/");
  const users = await listAdminUsers();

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
          <Link href="/admin/articles">Статті</Link>
          <a href="/points">Система балів</a>
          <a href="/admin/audit">Журнал аудиту</a>
        </nav>
      </header>
      <section className="audit-main">
        <p className="eyebrow">Доступно лише суперадміністратору</p>
        <h1>Користувачі та ролі</h1>
        <p className="audit-intro">Кожен адміністративний обліковий запис має окремий пов’язаний профіль учасника.</p>
        <UsersManager initialUsers={users.map((item) => ({
          ...item,
          createdAt: item.createdAt.toISOString(),
          disabledAt: item.disabledAt?.toISOString() ?? null,
        }))} currentUserId={user.id} />
      </section>
    </main>
  );
}
