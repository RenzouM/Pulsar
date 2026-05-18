"use client";
import Link from "next/link";
import { useState } from "react";
import Image from "next/image";

interface Session {
  user?: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}

export default function Navbar({ isScrolled }: { isScrolled: boolean }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <nav
      className={`sticky z-50 py-1 rounded-b-4xl mt-1 max-w-[1050px]  mx-auto ${
        isScrolled
          ? "bg-white top-0 border-b border-gray-200/50 shadow-sm"
          : "top-3"
      }`}>
      <div className="flex justify-between items-center h-12 max-w-[1000px] mx-auto p-4 sm:p-5 lg:p-6">
        {/* Logo Section */}
        <Link href="/" className="flex gap-2">
          <span className="font-orbitron flex items-center space-x-4 text-xl font-black pe-1 bg-linear-to-r from-orange-500 via-red-500 to-pink-700 bg-clip-text text-transparent">
            PULSAR
          </span>
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden xl:flex items-center space-x-1 text-sm font-figtree">
          <a
            href="https://pulsar-x402.gitbook.io/pulsar-x402/"
            target="_blank"
            className="px-4 py-3 text-gray-700 hover:text-orange-600 transition-all duration-300 rounded-4xl hover:bg-orange-50 font-semibold">
            About
          </a>
          <a
            href="/dashboard"
            className="px-3 bg-linear-to-r from-orange-500 to-red-600 py-2 text-white  transition-all duration-300 rounded-4xl  font-semibold">
            Use Pulsar
          </a>
        </div>

        {/* Mobile Menu Button */}
        <div className="xl:hidden">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="text-gray-700 hover:text-red-600 transition-colors duration-300 p-2 rounded-lg hover:bg-gray-100">
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d={
                  isMobileMenuOpen
                    ? "M6 18L18 6M6 6l12 12"
                    : "M4 6h16M4 12h16M4 18h16"
                }
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="xl:hidden border-t border-gray-200/50 bg-white/95 backdrop-blur-md">
          <div className="px-2 pt-2 pb-3 space-y-1">
            <a
              href="#features"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-gray-700 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all duration-300 font-medium">
              Features
            </a>
            <a
              href="#pricing"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-gray-700 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all duration-300 font-medium">
              Pricing
            </a>
            <a
              href="#roadmap"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-gray-700 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all duration-300 font-medium">
              Roadmap
            </a>
            <a
              href="#about"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-3 py-2 text-gray-700 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all duration-300 font-medium">
              About
            </a>
          </div>
        </div>
      )}
    </nav>
  );
}
