import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter, Orbitron, Figtree } from "next/font/google";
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

export const metadata: Metadata = {
  title: "Pulsar",
  description:
    "Pulsar is an AI-powered anti-liquidation DeFi protocol. Automate risk management and prevent liquidations with intelligent autonomous agents and seamless x402 micro-payments.",
  keywords: [
    "DeFi",
    "Avalanche",
    "Anti-Liquidation",
    "x402",
    "Autonomous Agents",
    "Risk Management",
    "Crypto",
    "Aave",
  ],
  authors: [{ name: "Pulsar Team" }],
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://www.usepulsar.xyz",
    title: "Pulsar",
    description:
      "Automate your DeFi risk management and prevent liquidations with intelligent autonomous agents and seamless x402 micro-payments.",
    siteName: "Pulsar",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Pulsar Protocol",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Pulsar",
    description: "Automate your DeFi risk management and prevent liquidations.",
    images: ["/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} ${orbitron.variable} ${figtree.variable} antialiased`}
        suppressHydrationWarning={true}>
        <ThirdwebProvider>
          <Toaster position="bottom-center" theme="light" />
          {children}
        </ThirdwebProvider>
      </body>
    </html>
  );
}
