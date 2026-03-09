"use client";

import { useState, useEffect } from "react";
import { TokenIconProps } from "../../types/types";

/**
 * Robust TokenIcon component.
 * Uses a state-based fallback to avoid manual DOM manipulation.
 */
export default function TokenIcon({
  src,
  symbol,
  className = "w-6 h-6 rounded-full",
}: TokenIconProps) {
  const [hasError, setHasError] = useState(false);

  // Reset error state if src changes
  useEffect(() => {
    setHasError(false);
  }, [src]);

  const isInvalid =
    !src || src === "/file.svg" || src.includes("undefined") || hasError;

  if (isInvalid) {
    return (
      <div
        className={`${className} flex items-center text-center justify-center bg-linear-to-br from-orange-400 to-orange-600 text-white font-bold text-[8px] uppercase tracking-tighter border border-white/20 shadow-sm transition-all duration-300`}
        title={symbol}>
        {symbol.slice(0, 4)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={symbol}
      className={`${className} object-contain transition-opacity duration-300`}
      onError={() => setHasError(true)}
      title={symbol}
    />
  );
}
