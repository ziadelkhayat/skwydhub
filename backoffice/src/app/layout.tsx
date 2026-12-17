import type { Metadata, Viewport } from "next";
import { Shell } from "./_shell/client";
import "./globals.css";

// from ta/index.html: the icons, the fonts (Inter, Tajawal for Arabic, Outfit for the logo) and the body's classes
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";   // metadata links don't get the base path on their own
export const metadata: Metadata = {
  title: "skwyd portal",
  icons: { icon: BASE + "/favicon.png", apple: [{ url: BASE + "/portal-icon-180.png" }] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- one layout for every page */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400..700&family=Outfit:wght@600&family=Tajawal:wght@400;500;700&display=swap" rel="stylesheet" />
      </head>
      <body className="relative dark:bg-gray-900">
        {/* the frame (sign-in, menu, header) stays while the page inside changes */}
        <div id="root" className="isolate"><Shell>{children}</Shell></div>
      </body>
    </html>
  );
}
