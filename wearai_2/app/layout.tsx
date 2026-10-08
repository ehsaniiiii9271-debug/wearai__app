import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "لینک فروشنده",
  description: "ساخت لینک اختصاصی فروشنده",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  );
}