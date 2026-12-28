import Link from "next/link";
import type { ReactNode } from "react";

export function PublicSiteFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Creative Step — на головну">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy"><strong>Дитячий творчий крок</strong><span>CREATIVE STEP</span></span>
        </Link>
        <nav className="main-nav" aria-label="Головна навігація">
          <Link href="/about">Про нас</Link>
          <Link href="/news">Новини</Link>
          <Link href="/articles">Статті</Link>
          <Link href="/#directions">Напрямки</Link>
          <Link href="/#contact">Контакти</Link>
          <Link href="/login">Вхід</Link>
        </nav>
      </header>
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
