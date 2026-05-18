"use client";

import Link from "next/link";
import WalletButton from "../walletButton";
import Image from "next/image";

export default function DashboardHeader() {
  return (
    <div className="border-b border-gray-200 pb-4 items-center">
      <div className="flex justify-between items-center h-[50px] px-1">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => window.history.back()}
            className="flex items-center justify-center cursor-pointer w-10 h-10 bg-gray-100 hover:bg-gray-200 rounded-full transition-colors duration-200 shadow-sm hover:shadow-md"
            title="Go back">
            <svg
              className="w-5 h-5 text-gray-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
          <Link href="/" className="flex relative">
            <span className="font-orbitron flex items-center text-xl font-black bg-linear-to-r from-orange-500 via-red-500 to-pink-700 bg-clip-text text-transparent">
              PULSAR
            </span>
            <span className="absolute -bottom-4 left-0 px-1.5 py-0.5 rounded-full bg-orange-100 text-[8px] font-black text-orange-600 border border-orange-200 self-center">
              BETA
            </span>
          </Link>
        </div>

        <div className="text-right">
          <WalletButton />
        </div>
      </div>
    </div>
  );
}
