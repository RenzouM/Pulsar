"use client";

import React, { useState } from "react";

type LegalDocType = "privacy" | "terms" | "cookies";

export default function FooterLegalLinks() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeDoc, setActiveDoc] = useState<LegalDocType>("privacy");

  const openDoc = (type: LegalDocType) => {
    setActiveDoc(type);
    setIsOpen(true);
  };

  return (
    <>
      <div className="flex space-x-6 mt-4 md:mt-0">
        <button
          onClick={() => openDoc("privacy")}
          className="text-gray-400 hover:text-gray-800 text-sm cursor-pointer transition-colors focus:outline-hidden font-medium"
        >
          Privacy Policy
        </button>
        <button
          onClick={() => openDoc("terms")}
          className="text-gray-400 hover:text-gray-800 text-sm cursor-pointer transition-colors focus:outline-hidden font-medium"
        >
          Terms of Service
        </button>
        <button
          onClick={() => openDoc("cookies")}
          className="text-gray-400 hover:text-gray-800 text-sm cursor-pointer transition-colors focus:outline-hidden font-medium"
        >
          Cookies
        </button>
      </div>

      <LegalModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        activeDoc={activeDoc}
      />
    </>
  );
}

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeDoc: LegalDocType;
}

function LegalModal({ isOpen, onClose, activeDoc }: LegalModalProps) {
  if (!isOpen) return null;

  const contentMap: Record<
    LegalDocType,
    { title: string; subtitle: string; sections: Array<{ title: string; text: string }> }
  > = {
    privacy: {
      title: "Privacy Policy",
      subtitle: "Last updated: May 2026",
      sections: [
        {
          title: "1. Web3 Privacy First Principles",
          text: "Pulsar is built on decentralization. We do not require or collect personal identity metrics, real names, physical addresses, IP mappings, or email coordinates. Your public cryptographic wallet address is your singular identifier across the system.",
        },
        {
          title: "2. Telemetry & Public On-Chain Data",
          text: "To coordinate liquidation protection, Pulsar indexes publicly broadcast on-chain smart contract interactions from the Aave v3 pool. This encompasses borrowing events, Health Factor shifts, and transaction hashes. Telemetry is purely utilized for execution calculations.",
        },
        {
          title: "3. Local State Storage",
          text: "Technical interface preferences (such as selected networks, default RPC providers, and local interface settings) are cached on your local device storage. They are never transmitted to third-party databases.",
        },
        {
          title: "4. Future Communications",
          text: "If you choose to opt-in to our early access waitlist or configure Telegram notification guardians, you willingly share those respective credentials. Your contact parameters are encrypted and exclusively used to deliver automated protocol status alerts.",
        },
      ],
    },
    terms: {
      title: "Terms of Service",
      subtitle: "Last updated: May 2026",
      sections: [
        {
          title: "1. Autonomous Deflationary Protection",
          text: "Pulsar is an autonomous liquidation defense tool built on top of decentralized money markets. Pulsar acts under pre-signed, customized parameters set by you. You retain ultimate control over your funds at all times.",
        },
        {
          title: "2. System Beta & Capital Risks",
          text: "The Pulsar protocol (including its custom x402 subscription mechanics) is in active Beta testing. Smart contracts are experimental. You explicitly acknowledge that utilizing DeFi protocols carries inherent systemic risks, smart contract vulnerabilities, and financial exposures. We recommend testing the features with conservative capital allocations.",
        },
        {
          title: "3. No Guarantee of Perfect Protection",
          text: "While Pulsar operates highly performant automated triggers to defend against liquidations, extremely volatile market conditions, chain congestion, low oracle feed speeds, or network infrastructure lag might delay execution. Pulsar does not guarantee protection against all theoretical liquidation events.",
        },
        {
          title: "4. Protocol Service Charges",
          text: "Manual guardians are free to configure. Automatic execution modes, when fully active, are subject to a nominal protocol execution fee of 0.5% deducted exclusively from the collateral asset pool protected during defense events.",
        },
      ],
    },
    cookies: {
      title: "Cookies Policy",
      subtitle: "Last updated: May 2026",
      sections: [
        {
          title: "1. No Marketing Tracking",
          text: "Pulsar operates with absolute respect for your browsing autonomy. We do not use third-party advertising cookies, retargeting mechanisms, or tracking pixels to analyze your online behavior.",
        },
        {
          title: "2. Essential Technical Cookies Only",
          text: "We utilize minimal local storage keys on your device browser to secure technical configurations. This includes keeping your wallet connection state alive, indexing active chains, and keeping your standard interface theme settings preserved between site visits.",
        },
        {
          title: "3. Controlling Caching Storage",
          text: "You can purge your browser's local cache or disable local storage features anytime in your device browser settings. Note that doing so will require you to re-verify wallet linkages and reset interface choices on subsequent visits.",
        },
      ],
    },
  };

  const doc = contentMap[activeDoc];

  return (
    <div className="fixed inset-0 flex items-center justify-center z-100 p-4">
      {/* Backdrop overlay with premium blur */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-md animate-in fade-in duration-300"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="bg-white rounded-[2.5rem] max-w-lg w-full shadow-2xl relative z-101 overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[85vh]">
        
        {/* Header containing premium custom gradient matching waitlist modal */}
        <div className="bg-linear-to-br from-orange-400 to-red-600 p-8 text-white relative shrink-0">
          <h2 className="text-3xl font-black tracking-tight">{doc.title}</h2>
          <p className="text-white/80 text-sm mt-1 font-semibold">{doc.subtitle}</p>

          {/* Top-Right Close X Button */}
          <button
            onClick={onClose}
            className="absolute top-6 right-6 text-white/80 hover:text-white transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.5}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Scrollable Contents viewport */}
        <div className="p-8 overflow-y-auto space-y-6 flex-1 scrollbar-thin scrollbar-thumb-gray-200">
          {doc.sections.map((section, idx) => (
            <div key={idx} className="space-y-2">
              <h4 className="text-md font-bold text-gray-800 tracking-tight">
                {section.title}
              </h4>
              <p className="text-sm text-gray-500 leading-relaxed font-medium">
                {section.text}
              </p>
            </div>
          ))}
        </div>

        {/* Footer actions bar */}
        <div className="px-8 pb-8 pt-4 bg-gray-50/50 border-t border-gray-100 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-6 py-3 bg-gray-900 hover:bg-gray-800 text-white rounded-3xl font-bold text-sm transition-all duration-300 hover:scale-[102%] cursor-pointer shadow-md shadow-gray-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
