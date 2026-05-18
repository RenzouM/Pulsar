"use client";

import { useState, useEffect } from "react";

// Inline SVG components to avoid external dependencies
const ShieldAlertIcon = ({ size = 24 }: { size?: number }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
    <path d="M12 8v4" />
    <path d="M12 16h.01" />
  </svg>
);

const InfoIcon = ({ size = 24 }: { size?: number }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </svg>
);

const CheckCircleIcon = ({ size = 24 }: { size?: number }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <polyline points="22 4 12 14.01 9 11.01" />
  </svg>
);

export default function BetaDisclaimerModal() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const hasAccepted = localStorage.getItem("pulsar_beta_accepted");
    if (!hasAccepted) {
      setIsOpen(true);
    }
  }, []);

  const handleAccept = () => {
    localStorage.setItem("pulsar_beta_accepted", "true");
    setIsOpen(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center p-4  bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
      <div className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden  border-orange-100 animate-in zoom-in-95 duration-300 max-h-[95vh] sm:max-h-[90vh] flex flex-col">
        {/* Header with gradient */}
        <div className="bg-linear-to-br from-orange-400 to-red-600 p-8 text-white relative shrink-0">
          <div className="absolute top-0 right-0 p-8 opacity-10">
            <ShieldAlertIcon size={120} />
          </div>
          <div className="relative z-10">
            <h2 className="text-3xl font-black tracking-tight mb-2">
              Welcome to Pulsar
            </h2>
            <div className="flex w-fit my-auto items-center px-3 py-1 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-xs font-bold uppercase tracking-widest mb-4">
              Beta Version
            </div>
            <p className="text-orange-50 font-medium leading-relaxed">
              Please read this security disclaimer before proceeding to the
              dashboard.
            </p>
          </div>
        </div>

        {/* Content */}
        <div className="px-4 sm:px-6 pt-8 pb-6 space-y-6 overflow-y-auto flex-1 custom-scrollbar">
          <div className="space-y-4 px-2">
            <div className="flex gap-4 items-start">
              <div className="mt-1 bg-orange-100 p-2 rounded-full text-orange-600 shrink-0">
                <InfoIcon size={20} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 mb-1">
                  Alpha/Beta Protocol
                </h3>
                <p className="text-gray-500 text-sm leading-relaxed">
                  Pulsar is currently in a Beta testing phase. The smart
                  contracts and agent logic are experimental and may contain
                  undiscovered vulnerabilities.
                </p>
              </div>
            </div>

            <div className="flex gap-4 items-start">
              <div className="mt-1 bg-red-100 p-2 rounded-full text-red-600 shrink-0">
                <ShieldAlertIcon size={20} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 mb-1">Financial Risk</h3>
                <p className="text-gray-500 text-sm leading-relaxed">
                  DeFi involves significant risk. Pulsar is not responsible for
                  any loss of funds due to smart contract bugs, market
                  volatility, liquidation failure, or user error.
                </p>
              </div>
            </div>

            <div className="flex gap-4 items-start">
              <div className="mt-1 bg-amber-100 p-2 rounded-full text-amber-600 shrink-0">
                <InfoIcon size={20} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 mb-1">Start Small</h3>
                <p className="text-gray-500 text-sm leading-relaxed">
                  We strongly recommend beginning with small amounts of capital
                  during this beta phase to familiarize yourself with how the
                  agents operate.
                </p>
              </div>
            </div>

            <div className="flex gap-4 items-start">
              <div className="mt-1 bg-blue-100 p-2 rounded-full text-blue-600 shrink-0">
                <CheckCircleIcon size={20} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 mb-1">No Warranty</h3>
                <p className="text-gray-500 text-sm leading-relaxed">
                  The software is provided "as is", without warranty of any
                  kind. By using Pulsar, you acknowledge you understand the
                  risks involved.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4">
            <button
              onClick={handleAccept}
              className="w-full bg-linear-to-r from-orange-500 to-red-600 text-white py-4 rounded-4xl text-lg font-bold hover:from-orange-600 hover:to-red-700 transition-all duration-200 hover:scale-[101%] cursor-pointer shadow-lg shadow-orange-200">
              I Understand & Accept Risks
            </button>
            <p className="text-center text-gray-400 text-[10px] mt-4 uppercase tracking-widest font-bold">
              Securely powered by Avalanche & x402
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
