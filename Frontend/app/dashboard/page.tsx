"use client";

import { useEffect } from "react";
import { useDashboardStore } from "../store/useDashboardStore";
import { useActiveAccount } from "thirdweb/react";
import DashboardHeader from "./DashboardHeader";
import DashboardTabs from "./DashboardTabs";
import DashboardBody from "./DashboardBody";

export default function Vaults() {
  const account = useActiveAccount();
  const { loading, error, fetchDashboardData, protocols, networks } =
    useDashboardStore();

  // Fetch initial data
  useEffect(() => {
    if (account?.address) {
      fetchDashboardData(account.address);
    }
  }, [account?.address, fetchDashboardData]);

  // Pre-carga de logos vía JS
  useEffect(() => {
    const allItems = [...protocols, ...networks];
    allItems.forEach((item) => {
      if (item.logoUrl) {
        const img = new Image();
        img.src = item.logoUrl;
      }
    });
  }, [protocols, networks]);

  if (error) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50 text-red-500">
        <p>Error: {error}</p>
      </div>
    );
  }

  return (
    <div className="h-screen bg-linear-to-br from-gray-50 to-gray-100 py-1.5 px-2 relative overflow-hidden">
      {/* Background Grid Pattern */}
      <div className="absolute inset-0 h-full w-full bg-transparent bg-[linear-gradient(to_right,#f0f0f0_1px,transparent_1px),linear-gradient(to_bottom,#f0f0f0_1px,transparent_1px)] bg-size-[6rem_4rem]"></div>

      {/* Dashboard Main Container */}
      <div className="bg-linear-to-br from-gray-50 to-gray-100 w-full max-w-[1000px] mx-auto bg-white rounded-4xl shadow-2xl overflow-hidden border border-gray-200 font-inter relative h-full p-4 gap-4 flex flex-col z-10">
        {/* Header Section */}
        <DashboardHeader />

        {/* Tabs */}
        <DashboardTabs />

        {/* Main Content (Table) */}
        <DashboardBody />
      </div>
    </div>
  );
}
