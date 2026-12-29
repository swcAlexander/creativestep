import { redirect } from "next/navigation";
import { SiteHeader } from "@/app/components/site-header";
import { getCurrentUser } from "@/lib/auth/session";
import { listMediaAssets } from "@/lib/admin/site-page";
import { MediaManager } from "./media-manager";

export default async function AdminMediaPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin/media");
  if (user.role !== "SUPER_ADMIN") redirect("/");
  const initial = await listMediaAssets({ page: 1, includeArchived: false });

  return (
    <main className="audit-page">
      <SiteHeader />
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
