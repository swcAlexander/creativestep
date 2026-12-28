import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Дитячий творчий крок — Creative Step",
  description:
    "Громадська організація, що підтримує творчий розвиток дітей та молоді.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
