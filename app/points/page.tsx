import { redirect } from "next/navigation";
import { getCurrentUser, requireRole } from "@/lib/auth/session";
import { SiteHeader } from "@/app/components/site-header";
import { listPointMembers } from "@/lib/points/read";
import { PointsBrowser } from "./points-browser";

export default async function PointsPage() {
  const user = await requireRole(["ADMIN", "SUPER_ADMIN"]);
  if (!user) {
    const currentUser = await getCurrentUser();
    if (!currentUser) redirect("/login?next=/points");
    redirect("/");
  }
  const members = await listPointMembers("", "points_desc");

  return (
    <main className="points-page">
      <SiteHeader />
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
