"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/login/actions";
import { buildLoginHref } from "@/lib/auth/return-to";
import type { UserRole } from "@/generated/prisma/client";

type Props = {
  role: UserRole | null;
};

type NavItem = {
  href: string;
  label: string;
};

const PUBLIC_ITEMS: NavItem[] = [
  { href: "/", label: "Головна" },
  { href: "/news", label: "Новини" },
  { href: "/articles", label: "Статті" },
  { href: "/about", label: "Про нас" },
];

const EDITOR_ITEMS_ADMIN: NavItem[] = [
  { href: "/admin/news", label: "Новини" },
  { href: "/admin/articles", label: "Статті" },
];

const EDITOR_ITEM_ABOUT: NavItem = { href: "/admin/pages/about", label: "Про нас" };

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeaderNav({ role }: Props) {
  const pathname = usePathname() || "/";
  const isAdmin = role === "ADMIN" || role === "SUPER_ADMIN";
  const isSuperAdmin = role === "SUPER_ADMIN";
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const menuOpen = openForPath === pathname;
  const dropdownRef = useRef<HTMLDivElement>(null);

  const editorItems: NavItem[] = isAdmin
    ? [...EDITOR_ITEMS_ADMIN, ...(isSuperAdmin ? [EDITOR_ITEM_ABOUT] : [])]
    : [];
  const editorActive = editorItems.some((item) => isActive(pathname, item.href));

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpenForPath(null);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenForPath(null);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="site-header">
      <div className="site-header-left">
        <Link className="brand" href="/" aria-label="Creative Step — на головну">
          <Image className="brand-mark" src="/Color_Splash_Paintbrush_Logo_v1.gif" alt="" width={38} height={38} unoptimized />
          <span className="brand-copy">
            <strong>Дитячий творчий крок</strong>
            <span>CREATIVE STEP</span>
          </span>
        </Link>

        <nav className="main-nav" aria-label="Головна навігація">
          {PUBLIC_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(pathname, item.href) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="site-header-right">
        {isAdmin ? (
          <nav className="admin-header-nav" aria-label="Адміністрування">
            <div className="nav-dropdown" ref={dropdownRef}>
              <button
                type="button"
                className={`nav-dropdown-trigger${editorActive ? " is-active" : ""}`}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setOpenForPath((current) => (current === pathname ? null : pathname))}
              >
                Редактор сторінок <span className="nav-caret" aria-hidden="true">▾</span>
              </button>
              {menuOpen ? (
                <div className="nav-dropdown-menu" role="menu">
                  {editorItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      aria-current={isActive(pathname, item.href) ? "page" : undefined}
                      onClick={() => setOpenForPath(null)}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
            {isSuperAdmin ? (
              <>
                <Link
                  href="/admin/media"
                  aria-current={isActive(pathname, "/admin/media") ? "page" : undefined}
                >
                  Медіатека
                </Link>
              </>
            ) : null}
            {isAdmin ? (
              <Link
                href="/admin/users"
                aria-current={isActive(pathname, "/admin/users") ? "page" : undefined}
              >
                Користувачі
              </Link>
            ) : null}
            <Link
              href="/points"
              aria-current={isActive(pathname, "/points") ? "page" : undefined}
            >
              Система балів
            </Link>
          </nav>
        ) : null}

        {role ? (
          <form className="site-auth-form" action={signOut}>
            <input type="hidden" name="returnTo" value={pathname} />
            <button className="site-auth-button" type="submit">Вийти</button>
          </form>
        ) : (
          <Link className="site-auth-button" href={buildLoginHref(pathname)}>Вхід</Link>
        )}
      </div>
    </header>
  );
}
