import type { Metadata } from "next";
import "./globals.css";
import { IntelligenceProvider } from "@/context/IntelligenceContext";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "Ford Intelligence | Automotive Market Intelligence & Pricing Decision Support",
  description:
    "Commercial-grade automotive market analytics, interactive 3D showroom, comparable-vehicle benchmarking, and ML asking-price decision support.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <IntelligenceProvider>
          <AppShell>{children}</AppShell>
        </IntelligenceProvider>
      </body>
    </html>
  );
}
