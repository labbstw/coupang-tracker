import type { Metadata, Viewport } from "next";
import { DotGothic16, Noto_Sans_TC, Press_Start_2P } from "next/font/google";
import "./globals.css";

// Pixel fonts for headings / numbers / buttons; Noto Sans TC keeps product names easy to read.
const dot = DotGothic16({ weight: "400", subsets: ["latin"], variable: "--font-dot", display: "swap" });
const press = Press_Start_2P({ weight: "400", subsets: ["latin"], variable: "--font-press", display: "swap" });
const noto = Noto_Sans_TC({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  variable: "--font-noto",
  display: "swap",
});

export const metadata: Metadata = {
  title: "COUPANG QUEST｜酷澎史低搜查屋",
  description: "每天自動追蹤酷澎特價與熱銷商品，低於參考價或創本站新低價時第一時間提醒你。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf8f5",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" className={`${dot.variable} ${press.variable} ${noto.variable}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
