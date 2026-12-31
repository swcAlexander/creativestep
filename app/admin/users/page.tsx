import { redirect } from "next/navigation";
import { SiteHeader } from "@/app/components/site-header";
import { getCurrentUser } from "@/lib/auth/session";
import { listAdminUsers } from "@/lib/admin/users";
import { UsersManager } from "./users-manager";

export default async function AdminUsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin/users");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") redirect("/");
  const users = await listAdminUsers();

  return (
    <main className="audit-page">
      <SiteHeader />
      <section className="audit-main">
        <p className="eyebrow">Керування користувачами</p>
        <h1>Користувачі та ролі</h1>
        <p className="audit-intro">Кожен адміністративний обліковий запис має окремий пов’язаний профіль учасника.</p>
        <UsersManager initialUsers={users.map((item) => ({
          ...item,
          createdAt: item.createdAt.toISOString(),
          disabledAt: item.disabledAt?.toISOString() ?? null,
        }))} currentUserId={user.id} currentUserRole={user.role} />
      </section>
    </main>
  );
}
