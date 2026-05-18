"use client";

import { useEffect, useRef } from "react";
import { useDashboardStore } from "../store/useDashboardStore";
import { useActiveAccount } from "thirdweb/react";
import DashboardHeader from "./DashboardHeader";
import DashboardTabs from "./DashboardTabs";
import DashboardBody from "./DashboardBody";
import GuardianAlertBanner from "./GuardianAlertBanner";
import { useGuardianAlert } from "./hooks/useGuardianAlert";
import BetaDisclaimerModal from "./modals/BetaDisclaimerModal";

export default function Vaults() {
  const account = useActiveAccount();
  const { loading, error, fetchDashboardData, fetchNotificationData, protocols, networks } =
    useDashboardStore();

  const { alert, dismissAlert } = useGuardianAlert(account?.address);

  // Ref to the strategies section so we can scroll to it on "Reconfigure"
  const strategiesSectionRef = useRef<HTMLDivElement>(null);

  const handleReconfigure = () => {
    strategiesSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  // Fetch initial data
  useEffect(() => {
    if (account?.address) {
      fetchDashboardData(account.address);
      // Prefetch notifications in background (non-blocking)
      fetchNotificationData(account.address);
    }
  }, [account?.address, fetchDashboardData, fetchNotificationData]);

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
      <div className="bg-linear-to-br from-gray-50 to-gray-100 w-full max-w-[1000px] mx-auto bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border border-gray-200 font-inter relative h-full p-3 py-3.5 sm:p-4 gap-4 flex flex-col z-10">
        {/* Header Section */}
        <DashboardHeader />

        {/* Incompatibility Alert — shown when user's strategy is invalid for their Aave mode */}
        {alert && (
          <GuardianAlertBanner
            alert={alert}
            onDismiss={dismissAlert}
            onReconfigure={handleReconfigure}
          />
        )}

        {/* Tabs */}
        <DashboardTabs />

        {/* Main Content (Table) */}
        {/* ref attached here so "Reconfigure" scrolls to the strategies area */}
        <div ref={strategiesSectionRef} className="flex-1 min-h-0">
          <DashboardBody />
        </div>
      </div>
      <BetaDisclaimerModal />
    </div>
  );
}
