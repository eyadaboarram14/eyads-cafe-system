import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Cairo } from "next/font/google";
import { Toaster } from "@/components/ui";
import "./globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-cairo",
});

export const metadata: Metadata = {
  title: "Eyad's System | منصة إدارة المقاهي",
  description: "نظام كاشير ومنيو QR ومخزون وولاء وتقارير للمقاهي، يعمل أونلاين وأوفلاين.",
};

export const viewport: Viewport = { themeColor: "#4f46e5" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className={`${cairo.variable} antialiased`}>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
