import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "@/app/components/site-header";

export function PublicSiteFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <footer className="site-footer">
        <Link className="brand brand-footer" href="/">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </Link>
        <p>Творимо можливості для дітей і громади.</p>
        <span className="footer-note">© {new Date().getFullYear()} Creative Step</span>
      </footer>
    </>
  );
}
