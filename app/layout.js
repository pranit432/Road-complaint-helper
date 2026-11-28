import { Noto_Sans, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

// Self-hosted by next/font at build time, so nothing is fetched from a CDN at runtime.
const latin = Noto_Sans({ subsets: ["latin"], weight: ["400", "600", "700"], display: "swap", variable: "--font-latin" });
const devanagari = Noto_Sans_Devanagari({ subsets: ["devanagari"], weight: ["400", "600", "700"], display: "swap", variable: "--font-devanagari" });

export const metadata = {
  title: "Road Complaint Helper",
  description: "Report road and street problems by speaking Hindi, English or Hinglish.",
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${latin.variable} ${devanagari.variable}`}>
      <body>{children}</body>
    </html>
  );
}
