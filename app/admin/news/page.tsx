import { redirect } from "next/navigation";
import { SiteHeader } from "@/app/components/site-header";
import { getCurrentUser } from "@/lib/auth/session";
import { listAdminContentItems } from "@/lib/admin/content";
import { ContentManager } from "@/app/admin/content/content-manager";

export default async function AdminNewsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin/news");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") redirect("/");
  const initial = await listAdminContentItems({ type: "NEWS", page: 1, pageSize: 30 });

  return (
    <main className="audit-page">
      <SiteHeader />
      <section className="audit-main">
        <p className="eyebrow">Керування публікаціями</p>
        <h1>Новини</h1>
        <p className="audit-intro">Створюйте чернетки, публікуйте новини або переміщуйте їх в архів.</p>
        <ContentManager type="NEWS" isSuperAdmin={user.role === "SUPER_ADMIN"} initial={{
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
