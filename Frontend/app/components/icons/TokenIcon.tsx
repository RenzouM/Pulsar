"use client";

import { useState } from "react";
import { TokenIconProps } from "../../types/types";

/**
 * TokenIcon - shows logo from URL, falls back to colored initials on 404/error
 */
export default function TokenIcon({ src, symbol, className = "w-6 h-6 rounded-full" }: TokenIconProps) {
  const [fallbackState, setFallbackState] = useState<"none" | "ethereum" | "initials">("none");

  const getColor = (s: string) => {
    const palette = [
      "from-blue-400 to-blue-600",
      "from-green-400 to-green-600",
      "from-purple-400 to-purple-600",
      "from-orange-400 to-orange-600",
      "from-red-400 to-red-600",
      "from-pink-400 to-pink-600",
    ];
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h << 5) - h + s.charCodeAt(i);
    return palette[Math.abs(h) % palette.length];
  };

  const initials = (symbol || "???").slice(0, 4).toUpperCase();
  const colorClass = getColor(symbol || "???");

  // Show initials
  if (fallbackState === "initials" || !src) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-linear-to-br ${colorClass} text-white font-bold text-[8px] uppercase border border-white/20 shadow-sm`}
        title={symbol}>
        {initials}
      </div>
    );
  }

  // Show Ethereum fallback if native chain failed
  if (fallbackState === "ethereum") {
    // Extract address from src
    const match = src.match(/0x[a-fA-F0-9]+/);
    if (match) {
      const ethSrc = `https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/${match[0]}/logo.png`;
      return (
        <img
          src={ethSrc}
          alt={symbol}
          className={className}
          width={24}
          height={24}
          onError={() => setFallbackState("initials")}
          title={symbol}
        />
      );
    }
    return (
      <div
        className={`${className} flex items-center justify-center bg-linear-to-br ${colorClass} text-white font-bold text-[8px] uppercase border border-white/20 shadow-sm`}
        title={symbol}>
        {initials}
      </div>
    );
  }

  // Try native chain first
  return (
    <img
      src={src}
      alt={symbol}
      className={className}
      width={24}
      height={24}
      onError={() => setFallbackState("ethereum")}
      title={symbol}
    />
  );
}
