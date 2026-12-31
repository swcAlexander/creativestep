import type { AboutDirection, AboutPageInput } from "@/lib/admin/site-page";
import type { AuthenticatedUser } from "@/lib/auth/session";

export async function authorizeSitePageAdmin(loadUser?: () => Promise<AuthenticatedUser | null>) {
  const user = loadUser
    ? await loadUser()
    : await (await import("@/lib/auth/session")).getCurrentUser();
  if (!user) return { user: null, response: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  if (user.role !== "SUPER_ADMIN") {
    return { user: null, response: Response.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user, response: null };
}

export function parseAboutPageInput(value: Record<string, unknown>): AboutPageInput | null {
  const allowed = new Set(["title", "lead", "mission", "body", "directions", "mediaIds"]);
  if (Object.keys(value).some((key) => !allowed.has(key))) return null;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const lead = typeof value.lead === "string" ? value.lead.trim() : "";
  const mission = typeof value.mission === "string" ? value.mission.trim() : "";
  const body = typeof value.body === "string" ? value.body.trim() : "";
  if (!title || title.length > 200 || !lead || lead.length > 20_000 || !mission || mission.length > 20_000) return null;
  if (body.length > 100_000 || /<\/?[a-z][^>]*>|<!--/i.test(body)) return null;
  if (!Array.isArray(value.directions) || value.directions.length > 12) return null;
  const directions: AboutDirection[] = [];
  for (const item of value.directions) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const direction = item as Record<string, unknown>;
    if (Object.keys(direction).some((key) => key !== "title" && key !== "description" && key !== "mediaIds")) return null;
    const directionTitle = typeof direction.title === "string" ? direction.title.trim() : "";
    const description = typeof direction.description === "string" ? direction.description.trim() : "";
    if (!directionTitle || directionTitle.length > 150 || !description || description.length > 1000) return null;
    if (!Array.isArray(direction.mediaIds)) return null;
    const mediaIds: string[] = [];
    for (const mediaId of direction.mediaIds) {
      if (typeof mediaId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(mediaId)) return null;
      mediaIds.push(mediaId);
    }
    if (mediaIds.length !== new Set(mediaIds).size || mediaIds.length > 40) return null;
    directions.push({ title: directionTitle, description, mediaIds });
  }
  if (!Array.isArray(value.mediaIds) || value.mediaIds.length > 40) return null;
  const mediaIds: string[] = [];
  for (const mediaId of value.mediaIds) {
    if (typeof mediaId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(mediaId)) return null;
    mediaIds.push(mediaId);
  }
  return { title, lead, mission, body, directions, mediaIds };
}

export function parseAltText(value: unknown) {
  if (typeof value !== "string") return null;
  const altText = value.trim();
  return altText.length <= 300 ? altText : null;
}
