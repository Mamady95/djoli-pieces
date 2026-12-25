import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Djoli Pièces — pièces détachées livrées chez vous",
    template: "%s · Djoli Pièces",
  },
  description:
    "Portail de pièces détachées pour véhicules. Prix tout compris, port et douane inclus, livraison par le fournisseur.",
};

export const viewport: Viewport = {
  themeColor: "#101b27",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body className={`${geistSans.variable} antialiased min-h-screen flex flex-col`}>
        {children}
      </body>
    </html>
  );
}
