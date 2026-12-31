import { redirect } from "next/navigation";
import { SiteHeader } from "@/app/components/site-header";
import { getCurrentUser } from "@/lib/auth/session";
import { getAboutPage, getMediaAssetsByIds, listMediaAssets, type AboutPageInput } from "@/lib/admin/site-page";
import { AboutPageEditor } from "./page-editor";

export default async function AdminAboutPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin/pages/about");
  if (user.role !== "SUPER_ADMIN") redirect("/");
  const [page, mediaPage] = await Promise.all([
    getAboutPage(true),
    listMediaAssets({ page: 1, includeArchived: false }),
  ]);
  const directionMediaIds = page.directions.flatMap((direction) => direction.mediaIds);
  const directionMedia = await getMediaAssetsByIds(directionMediaIds);
  const attachedActive = page.media.filter(({ mediaAsset }) => mediaAsset.archivedAt === null).map(({ mediaAsset }) => mediaAsset);
  const media = [...attachedActive, ...directionMedia, ...mediaPage.items]
    .filter((item, index, items) => items.findIndex((other) => other.id === item.id) === index)
    .map((item) => ({ ...item, url: `/api/media/${encodeURIComponent(item.id)}` }));
  const initial: AboutPageInput = {
    title: page.title,
    lead: page.lead,
    mission: page.mission,
    body: page.body,
    directions: page.directions,
    mediaIds: attachedActive.map((item) => item.id),
  };

  return (
    <main className="audit-page">
      <SiteHeader />
      <section className="audit-main">
        <p className="eyebrow">Керування публічною сторінкою</p>
        <h1>Про організацію</h1>
        <p className="audit-intro">Збереження оновлює публічну сторінку відразу. Усі зміни фіксуються в аудиті.</p>
        <AboutPageEditor initial={initial} media={media} />
      </section>
    </main>
  );
}
