"use client";

import React, { useState } from "react";
import { useDashboardStore } from "../store/useDashboardStore";
import { useActiveAccount } from "thirdweb/react";
import { useNavigationStore } from "../store/useNavigationStore";
import { TabId, Network } from "../types/types";

export default function VaultTabs() {
  const { activeTab, setActiveTab, selectedChain, setSelectedChain } =
    useNavigationStore();
  const onTabChange = setActiveTab;
  const onChainChange = setSelectedChain;
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const { networks } = useDashboardStore();
  const account = useActiveAccount();

  const tabs: { id: TabId; label: string; icon: React.JSX.Element }[] = [
    { id: "positions", label: "Positions", icon: <></> },
    { id: "guardians", label: "Hub", icon: <></> },
    // { id: "bridge", label: "Bridge", icon: <></> },
  ];

  const chains = [
    { name: "All Networks", icon: "/globe.svg" },
    ...networks.map((net: Network) => ({
      name: net.name,
      icon: net.logoUrl,
    })),
  ];

  const currentChainObj = chains.find((c) => c.name === selectedChain) ||
    chains[0] || { name: "Network", icon: "/globe.svg" };

  const renderChainIcon = (
    chain: { name: string; icon?: string },
    sizeClass: string = "w-5 h-5",
  ) => {
    return (
      <img
        src={chain.icon || "/globe.svg"}
        alt={chain.name}
        className={`${sizeClass} object-contain`}
      />
    );
  };

  return (
    <div className="flex justify-between border border-white/50 items-center bg-gray-100 p-1 rounded-full relative h-[58px]">
      <div className="flex space-x-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`px-6 py-3 rounded-full cursor-pointer font-semibold transition-all duration-200 flex items-center ${
              activeTab === tab.id
                ? `bg-white text-${
                    tab.id === "positions"
                      ? "orange"
                      : tab.id === "guardians"
                        ? "red"
                        : "purple"
                  }-600 shadow-sm`
                : "text-gray-600 hover:text-gray-800 hover:bg-gray-50"
            }`}>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {activeTab === "positions" && account && (
        <div className="relative">
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className={`hidden sm:flex items-center text-md gap-2 bg-white border border-gray-200 rounded-full p-3 shadow-xs transition-all duration-200 justify-center hover:bg-gray-50 cursor-pointer`}>
            <div className="flex items-center justify-center gap-2">
              {renderChainIcon(currentChainObj)}
              <span className="text-gray-700 hidden sm:block">
                {currentChainObj.name}
              </span>
            </div>
            <svg
              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                isDropdownOpen ? "rotate-180" : ""
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>

          {isDropdownOpen && (
            <>
              {/* Invisible Overlay to close dropdown */}
              <div
                className="fixed inset-0 z-40 cursor-default"
                onClick={() => setIsDropdownOpen(false)}
              />
              <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-4xl shadow-xl border border-gray-100 overflow-hidden z-50 animate-in fade-in zoom-in duration-200">
                <div className="p-2 text-nowrap space-y-0.5">
                  {chains.map((chain) => (
                    <button
                      key={chain.name}
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onChainChange(chain.name);
                      }}
                      className={`w-full flex items-center gap-2 rounded-4xl px-2 py-2 font-medium transition-colors ${
                        selectedChain === chain.name
                          ? "bg-orange-50 text-orange-700"
                          : "text-gray-700 hover:bg-gray-50"
                      }`}>
                      {renderChainIcon(chain, "w-6 h-6")}
                      <span className="text-sm">{chain.name}</span>
                      {selectedChain === chain.name && (
                        <svg
                          className="w-4 h-4 ml-auto text-orange-600"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
