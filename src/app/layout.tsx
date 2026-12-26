import type { Metadata, Viewport } from "next";
import { Geist, Newsreader } from "next/font/google";
import { getPrefs } from "@/lib/prefs-server";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-newsreader",
});

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
});

export const viewport: Viewport = {
  themeColor: "#0f0d0d",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: { default: "Our Memories", template: "%s · Our Memories" },
  description: "A private place for the two of us.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Our Memories",
  },
  robots: { index: false, follow: false, nocache: true },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { theme } = await getPrefs();
  return (
    <html
      lang="en"
      data-theme={theme}
      className={`${newsreader.variable} ${geist.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
