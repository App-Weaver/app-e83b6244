import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Crimson_Pro, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { UpdateNotice } from "@/components/update-notice";
import "./globals.css";

const serifFont = Crimson_Pro({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const sansFont = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const monoFont = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Crown & Chronicle — Western History Trivia",
  description:
    "20-question daily and practice trivia across Ancient, Medieval, Early Modern, Modern, and US Space Race history. Ascend the English Peerage from Villein to Sovereign.",
};

export const viewport: Viewport = {
  themeColor: "#7C1D2E",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${serifFont.variable} ${sansFont.variable} ${monoFont.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground selection:bg-primary/15 selection:text-primary">
        {children}
        <UpdateNotice />
        <Analytics />
      </body>
    </html>
  );
}
