import { getCurrentUser } from "@/lib/auth/session";
import { SiteHeaderNav } from "./site-header-nav";

export async function SiteHeader() {
  const user = await getCurrentUser();
  return <SiteHeaderNav role={user?.role ?? null} />;
}
