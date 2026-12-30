import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { SiteHeader } from "@/app/components/site-header";

export function PublicSiteFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <footer className="site-footer">
        <Link className="brand brand-footer" href="/">
          <Image className="brand-mark" src="/Color_Splash_Paintbrush_Logo_v1.gif" alt="" width={38} height={38} unoptimized />
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </Link>
        <p>Творимо можливості для дітей і громади.</p>
        <span className="footer-note">© {new Date().getFullYear()} Creative Step</span>
      </footer>
    </>
  );
}
