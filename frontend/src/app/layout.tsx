import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "Wealth AI India — Personal Wealth, NSE/BSE Quant & Finfluencer Reality Check",
  description:
    "Local-first Indian personal wealth management, FY 2025-26 tax comparator, NSE/BSE quantitative forecasting, and YouTube finfluencer reality check lab.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="font-sans antialiased" suppressHydrationWarning>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
