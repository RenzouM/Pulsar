"use client";

import React, { useState } from "react";
import { sileo } from "sileo";

export default function ContactButton() {
  const [copied, setCopied] = useState(false);
  const email = "protocolpulsar@gmail.com";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      
      // Trigger a premium sileo toast notification
      sileo.success({
        title: "Email Copied!",
        description: `${email} has been copied to your clipboard.`,
        fill: "#f3f4f6",
        styles: { title: "text-green!", description: "text-black/75!" },
      });

      // Reset copied state after 2 seconds
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy email:", err);
      // Fallback: Open email client
      window.location.href = `mailto:${email}`;
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="text-gray-400 hover:text-gray-800 transition-colors cursor-pointer text-left focus:outline-hidden font-medium relative group flex items-center gap-1.5"
      title="Click to copy email"
    >
      <span>Contact</span>
      
      {/* Premium modern tooltip/popover above the link */}
      <span className="absolute bottom-full left-0 mb-2 px-3 py-1.5 bg-gray-900 text-white text-xs font-bold rounded-xl opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none whitespace-nowrap shadow-lg translate-y-1 group-hover:translate-y-0">
        {copied ? "Copied to Clipboard! ✨" : "Click to copy email 📋"}
      </span>
    </button>
  );
}
