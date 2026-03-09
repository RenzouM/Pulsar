import type { Metadata } from "next";
import {
  Geist,
  Geist_Mono,
  Inter,
  Orbitron,
  Figtree,
  Michroma,
  Sour_Gummy,
} from "next/font/google";
import { ThirdwebProvider } from "thirdweb/react";
import "./globals.css";
import { Toaster } from "sileo";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-inter",
});

const orbitron = Orbitron({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-orbitron",
});

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-figtree",
});

const sourGummy = Sour_Gummy({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-sour-gummy",
});

const michroma = Michroma({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-michroma",
});

export const metadata: Metadata = {
  title: "Pulsar",
  description:
    "Pulsar is an AI-powered anti-liquidation DeFi protocol. Automate risk management and prevent liquidations with intelligent autonomous agents and seamless x402 micro-payments.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} ${orbitron.variable} ${sourGummy.variable} ${michroma.variable} ${figtree.variable} antialiased`}
        suppressHydrationWarning={true}>
        <ThirdwebProvider>
          <Toaster position="bottom-center" theme="light" />
          {children}
        </ThirdwebProvider>
      </body>
    </html>
  );
}
