import { redirect } from "next/navigation";
import { SiteHeader } from "@/app/components/site-header";
import { getCurrentUser } from "@/lib/auth/session";
import { listAdminContentItems } from "@/lib/admin/content";
import { ContentManager } from "@/app/admin/content/content-manager";

export default async function AdminArticlesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin/articles");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") redirect("/");
  const initial = await listAdminContentItems({ type: "ARTICLE", page: 1, pageSize: 30 });

  return (
    <main className="audit-page">
      <SiteHeader />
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
