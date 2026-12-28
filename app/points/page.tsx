import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, requireRole } from "@/lib/auth/session";
import { signOut } from "@/app/login/actions";
import { listPointMembers } from "@/lib/points/read";
import { PointsBrowser } from "./points-browser";

export default async function PointsPage() {
  const user = await requireRole(["ADMIN", "SUPER_ADMIN"]);
  if (!user) {
    const currentUser = await getCurrentUser();
    if (!currentUser) redirect("/login");
    redirect("/");
  }
  const members = await listPointMembers("", "points_desc");

  return (
    <main className="points-page">
      <header className="points-header">
        <Link className="brand" href="/" aria-label="Creative Step — на головну">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </Link>
        <div className="points-account">
          <span>Внутрішній кабінет</span>
          {user.role === "SUPER_ADMIN" ? <a href="/admin/audit">Журнал аудиту</a> : null}
          {user.role === "SUPER_ADMIN" ? <a href="/admin/users">Користувачі</a> : null}
          <form action={signOut}><button type="submit">Вийти</button></form>
        </div>
      </header>
      <div className="points-main">
        <div className="points-title-block">
          <p className="eyebrow">Внутрішня система · учасники організації</p>
          <h1 id="points-title">Система балів</h1>
          <p>Перегляд профілів, поточного балансу та повної історії.</p>
        </div>
        <PointsBrowser initialMembers={members} isSuperAdmin={user.role === "SUPER_ADMIN"} />
      </div>
    </main>
  );
}
