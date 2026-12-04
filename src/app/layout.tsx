import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Blood Bank Management System", template: "%s · Blood Bank" },
  description:
    "Centralised blood bank operations — donors, donations, inventory, issuance and reports — plus a public finder for consenting blood donors.",
};

export const viewport: Viewport = {
  themeColor: "#7a1a39",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Reading request headers renders every page dynamically, which the per-request CSP nonce
  // set in proxy.ts requires (Next.js applies the nonce during server rendering).
  await headers();
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
