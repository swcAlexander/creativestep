export function getSiteUrl(): string {
  const raw = process.env["NEXT_PUBLIC_SITE_URL"]?.trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // Fall back to localhost when NEXT_PUBLIC_SITE_URL is invalid.
    }
  }
  return "http://localhost:3000";
}
