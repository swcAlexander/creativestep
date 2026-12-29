"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
  { href: "/about", label: "Про нас" },
  { href: "/news", label: "Новини" },
  { href: "/articles", label: "Статті" },
];

const ADMIN_ITEMS: NavItem[] = [
  { href: "/points", label: "Система балів" },
  { href: "/admin/news", label: "Керування новинами" },
  { href: "/admin/articles", label: "Керування статтями" },
];

const SUPER_ADMIN_ITEMS: NavItem[] = [
  { href: "/admin/pages/about", label: "Редактор «Про нас»" },
  { href: "/admin/media", label: "Медіатека" },
  { href: "/admin/users", label: "Користувачі" },
  { href: "/admin/audit", label: "Аудит" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeaderNav({ role }: Props) {
  const pathname = usePathname() || "/";
  const isAdmin = role === "ADMIN" || role === "SUPER_ADMIN";
  const isSuperAdmin = role === "SUPER_ADMIN";

  const items: NavItem[] = [
    ...PUBLIC_ITEMS,
    ...(isAdmin ? ADMIN_ITEMS : []),
    ...(isSuperAdmin ? SUPER_ADMIN_ITEMS : []),
  ];

  return (
    <header className="site-header">
      <div className="site-header-top">
        <Link className="brand" href="/" aria-label="Creative Step — на головну">
          <span className="brand-mark" aria-hidden="true">к</span>
          <span className="brand-copy">
            <strong>Дитячий творчий крок</strong>
            <span>CREATIVE STEP</span>
          </span>
        </Link>
        <div className="site-header-auth">
          {role ? (
            <form className="site-auth-form" action={signOut}>
              <input type="hidden" name="returnTo" value={pathname} />
              <button className="site-auth-button" type="submit">Вийти</button>
            </form>
          ) : (
            <Link className="site-auth-button" href={buildLoginHref(pathname)}>Вхід</Link>
          )}
        </div>
      </div>
      <nav className="main-nav" aria-label="Головна навігація">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(pathname, item.href) ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
