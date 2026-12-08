import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Site-Specific Network Monitoring | SIH26178",
  description:
    "AI-driven diurnal Median/MAD baseline anomaly detection for Indian environmental monitoring stations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0b1120] text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
