export function sanitizeReturnTo(value: string | null | undefined, fallback = "/"): string {
  if (!value || typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) return fallback;
  if (trimmed === "/login" || trimmed.startsWith("/login?") || trimmed.startsWith("/login/")) return fallback;
  return trimmed;
}

export function buildLoginHref(pathname: string | null | undefined): string {
  const safePath = sanitizeReturnTo(pathname, "/");
  return safePath === "/" ? "/login" : `/login?next=${encodeURIComponent(safePath)}`;
}

export function sanitizeSignOutRedirect(value: string | null | undefined): string {
  const safePath = sanitizeReturnTo(value, "/");
  if (
    safePath === "/points" ||
    safePath.startsWith("/points/") ||
    safePath.startsWith("/points?") ||
    safePath === "/admin" ||
    safePath.startsWith("/admin/") ||
    safePath.startsWith("/admin?")
  ) {
    return "/";
  }
  return safePath;
}
