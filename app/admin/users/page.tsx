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
        <a className="brand" href="/" aria-label="Creative Step — на головну">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </a>
        <nav className="admin-nav" aria-label="Адміністрування">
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
