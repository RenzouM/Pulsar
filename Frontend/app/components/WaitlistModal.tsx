"use client";

import { useState } from "react";
import { sileo } from "sileo";

interface WaitlistModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MailIcon = ({ size = 24 }: { size?: number }) => (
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
    <rect width="20" height="16" x="2" y="4" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
);

export function WaitlistModal({ isOpen, onClose }: WaitlistModalProps) {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      sileo.error({
        title: "Invalid Email",
        description: "Please enter a valid email address.",
        fill: "#f3f4f6",
        styles: { title: "text-red!" },
      });
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to join waitlist");
      }

      sileo.success({
        title: "You joined the waitlist!",
        description:
          "You will receive free early access and updates about Pulsar.",
        fill: "#f3f4f6",
        styles: { title: "text-green!", description: "text-black/75!" },
      });

      setEmail("");
      onClose();
    } catch (error: any) {
      console.error("Waitlist error:", error);
      sileo.error({
        title: "Registration Error",
        description:
          error.message || "There was a problem registering your email. Please try again later.",
        fill: "#f3f4f6",
        styles: { title: "text-red!" },
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center z-100 p-4">
      {/* Background Overlay */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-md animate-in fade-in duration-300"
        onClick={onClose}
      />

      {/* Modal Container */}
      <div className="bg-white rounded-[2.5rem] max-w-md w-full shadow-2xl relative z-101 overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col">
        {/* Header with Orange/Red Gradient to match Pulsar */}
        <div className="bg-linear-to-br from-orange-400 to-red-600 p-8 text-white relative shrink-0">
          <div className="absolute top-0 right-0 p-8 opacity-10">
            <MailIcon size={120} />
          </div>
          <div className="relative z-10">
            <h2 className="text-3xl font-black tracking-tight mb-2">
              Waitlist
            </h2>
            <div className="flex w-fit my-auto items-center px-3 py-1 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-xs font-bold uppercase tracking-widest">
              Early Access
            </div>
          </div>
          {/* Close Button on Header */}
          <button
            onClick={onClose}
            className="absolute top-6 right-6 text-white/80 hover:text-white transition-colors cursor-pointer">
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Form Body */}
        <div className="p-8 space-y-6">
          <div className="space-y-4">
            <p className="text-gray-600 font-semibold leading-relaxed text-sm">
              Enter your email to receive free early access and updates about
              Pulsar.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center bg-gray-50 border border-gray-200 rounded-4xl p-1.5 focus-within:ring-2 focus-within:ring-orange-500/20 focus-within:border-orange-500 transition-all gap-2">
                <input
                  type="email"
                  required
                  disabled={isLoading}
                  placeholder="Your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent px-4 py-3 text-gray-800 placeholder-gray-400 focus:outline-hidden font-medium text-base border-none"
                />

                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-6 py-3.5 bg-linear-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 text-white rounded-3xl font-bold text-sm transition-all duration-300 hover:scale-[102%] cursor-pointer shrink-0 shadow-md shadow-orange-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                  {isLoading ? (
                    <>
                      <svg
                        className="animate-spin h-4 w-4 text-white"
                        fill="none"
                        viewBox="0 0 24 24">
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                      </svg>
                      Registering...
                    </>
                  ) : (
                    "Join"
                  )}
                </button>
              </div>
            </form>
          </div>

          <p className="text-center text-gray-400 text-[10px] uppercase tracking-widest font-bold pt-2">
            Securely powered by Avalanche & x402
          </p>
        </div>
      </div>
    </div>
  );
}
