import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ma Gestion WiFi — Gestion des abonnements",
  description:
    "Application privée de gestion des abonnements Internet Starlink — clients, échéances, paiements, impayés et recettes.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Ma Gestion WiFi",
  },
};

export const viewport: Viewport = {
  themeColor: "#1f4e78",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
