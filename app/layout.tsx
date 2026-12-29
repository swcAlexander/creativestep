import type { Metadata } from "next";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Дитячий творчий крок — Creative Step",
    template: "%s — Creative Step",
  },
  description:
    "Громадська організація «Дитячий творчий крок» (Creative Step): простір для творчого розвитку дітей, спільних подій та корисних ініціатив.",
  openGraph: {
    type: "website",
    locale: "uk_UA",
    siteName: "Дитячий творчий крок — Creative Step",
    title: "Дитячий творчий крок — Creative Step",
    description:
      "Громадська організація «Дитячий творчий крок» (Creative Step): простір для творчого розвитку дітей, спільних подій та корисних ініціатив.",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "Дитячий творчий крок — Creative Step",
    description:
      "Громадська організація «Дитячий творчий крок» (Creative Step): простір для творчого розвитку дітей, спільних подій та корисних ініціатив.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uk" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
