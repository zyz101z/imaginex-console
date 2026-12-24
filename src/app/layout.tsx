import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import ArrivalTracker from "./ArrivalTracker";
import { gameSeo } from "@/lib/gameSeo";

// the number of launched games, so the descriptions below never go stale when one is added
const N = gameSeo.length;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.imaginex.games"),
  // Google Search Console: set NEXT_PUBLIC_GSC_TOKEN in Vercel to the content= value of the HTML-tag verification method.
  verification: process.env.NEXT_PUBLIC_GSC_TOKEN ? { google: process.env.NEXT_PUBLIC_GSC_TOKEN } : undefined,
  title: "ImagineX — Free Browser Games, No Download",
  alternates: { canonical: "https://www.imaginex.games" },
  description:
    `ImagineX is a free web gaming console with ${N} original games that play instantly in your browser: Gridiron GM football franchise sim, Last Bastion tower defense, Dugout Dynasty baseball, Crown of the Heartland fantasy RPG, Tank Wars, Crazy Golf Kingdom 3D mini golf, Pig Merge Tycoon, Divided States, Freight Nation, Creature Cove, X-Bros and more. No download, no account.`,
  openGraph: {
    type: "website",
    url: "https://www.imaginex.games",
    siteName: "ImagineX",
    title: "ImagineX — Free Browser Games, No Download",
    description:
      `${N} free browser games: Gridiron GM, Last Bastion, Tank Wars, Crazy Golf Kingdom, Pig Merge Tycoon, Divided States, Freight Nation, Creature Cove, X-Bros and more. No downloads.`,
    images: [
      { url: "/og-image.png", width: 1200, height: 630, alt: "ImagineX — web gaming console" },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ImagineX — Free Browser Games, No Download",
    description:
      `${N} free browser games: Gridiron GM, Last Bastion, Tank Wars, Crazy Golf Kingdom, Pig Merge Tycoon, Divided States and more. No downloads.`,
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-screen overflow-hidden flex flex-col">
        {children}
        <Analytics />
        <ArrivalTracker />
      </body>
    </html>
  );
}
