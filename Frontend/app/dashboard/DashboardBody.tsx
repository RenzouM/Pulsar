"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useActiveAccount } from "thirdweb/react";
import { sileo } from "sileo";

import { useDashboardStore } from "../store/useDashboardStore";
import { ProtocolPosition, Strategy, Integration, Asset } from "../types/types";
import TokenIcon from "../components/icons/TokenIcon";

import { useNavigationStore } from "../store/useNavigationStore";
import dynamic from "next/dynamic";

const PositionGuardiansModal = dynamic(() =>
  import("./modals/PositionGuardiansModal").then(
    (mod) => mod.PositionGuardiansModal,
  ),
);
const PositionDetailsModal = dynamic(() =>
  import("./modals/PositionDetailsModal").then(
    (mod) => mod.PositionDetailsModal,
  ),
);
const SavedGuardiansModal = dynamic(() =>
  import("./modals/SavedGuardiansModal").then((mod) => mod.SavedGuardiansModal),
);
const ProtectModal = dynamic(() =>
  import("./modals/ProtectModal").then((mod) => mod.ProtectModal),
);
const NotificationsModal = dynamic(() =>
  import("./modals/NotificationsModal").then((mod) => mod.NotificationsModal),
);
import { dashboardService } from "../services/dashboardService";

interface TransactionsTableProps {}

export default function TransactionsTable({}: TransactionsTableProps) {
  const { activeTab, selectedChain } = useNavigationStore();
  const {
    positions,
    strategies,
    positionGuardians,
    protocols: storedProtocols,
    loading,
    fetchDashboardData,
  } = useDashboardStore();

  const formatUSD = (value: string | number) => {
    const num = typeof value === "string" ? parseFloat(value || "0") : value;
    if (isNaN(num)) return "$0.00";
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  };

  const formatNumber = (value: string | number) => {
    const num = typeof value === "string" ? parseFloat(value || "0") : value;
    if (isNaN(num)) return "0.00";
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  };
  const account = useActiveAccount();
  const [newGuardianModal, setNewGuardianModal] = useState(false);
  const [showRemoveGuardianModal, setShowRemoveGuardianModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showProtectModal, setShowProtectModal] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState<string | null>(null);
  const [editingGuardianId, setEditingGuardianId] = useState<string | null>(
    null,
  );
  const [infoGuardian, setInfoGuardian] = useState<Strategy | null>(null);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);

  // Protocol Filter State
  const [selectedProtocol, setSelectedProtocol] = useState("All Protocols");
  const [isProtocolDropdownOpen, setIsProtocolDropdownOpen] = useState(false);

  // Reset selected protocol when network changes
  useEffect(() => {
    setSelectedProtocol("All Protocols");
  }, [selectedChain]);

  // Refresh Cooldown Logic
  const [refreshCooldown, setRefreshCooldown] = useState(0);

  useEffect(() => {
    if (refreshCooldown <= 0) return;
    const timer = setTimeout(
      () => setRefreshCooldown(refreshCooldown - 1),
      1000,
    );
    return () => clearTimeout(timer);
  }, [refreshCooldown]);

  const handleStake = async () => {
    console.log(`Staking process initiated`);
    setNewGuardianModal(false);
    if (account?.address) {
      await fetchDashboardData(account.address);
    }
  };

  const handleRestake = async (positionId: string | null) => {
    if (!positionId) return;
    console.log(`Restaking position ${positionId}`);
    setShowRemoveGuardianModal(false);
  };

  const [isSubscribing, setIsSubscribing] = useState(false);

  const handleProtectMode = async (
    guardianId: string,
    guardianName: string,
    threshold: string,
    positionId: string,
    mode: "MANUAL" | "AUTOMATIC",
  ) => {
    try {
      if (!account?.address) {
        sileo.error({ title: "Please connect wallet first" });
        return;
      }
      setIsSubscribing(true);

      // Parse positionId upfront (format: "protocol-version-chainId" e.g. "aave-v3-43114")
      const lastHyphenIndex = positionId.lastIndexOf("-");
      if (lastHyphenIndex === -1) {
        sileo.error({ title: "Invalid position ID format." });
        return;
      }
      let protocol = positionId.substring(0, lastHyphenIndex);
      const chainId = positionId.substring(lastHyphenIndex + 1);
      protocol = protocol.replace(/-v\d+$/, "").toUpperCase();
      if (!protocol.startsWith("AAVE")) protocol = "AAVE";

      console.log(
        `Step 1: Requesting ${mode} subscription for guardian ${guardianId}...`,
      );

      // Step 1: Check if payment is required
      let response = await fetch("/api/kite/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userAddress: account.address,
          mode,
          guardianId,
          protocol,
          chainId,
        }),
      });

      // Step 2: x402 Payment Required — request ONE single signature for both payment + assignment
      if (response.status === 402) {
        const errorData = await response.json();
        console.warn(
          `Step 2: Received 402. Requesting single signature for payment + assignment...`,
          errorData.payment,
        );

        // Helper to shorten address for aesthetics
        const shortenAddr = (addr: string) =>
          `${addr.slice(0, 14)}...${addr.slice(-6)}`;

        // Single unified operation: 1 signature covers both x402 payment AND guardian assignment
        const unifiedMessage = [
          `Authorize Guardian Activation`,
          ``,
          `Guardian Assignment`,
          `  Guardian: ${guardianName}`,
          `  Threshold: ${threshold}`,
          `  Position: ${protocol} on chain ${chainId}`,
          `  Mode: ${mode}`,
          ``,
          `Payment Authorization`,
          `  Amount: $${errorData.payment.amount} USD`,
          `  Payee: ${shortenAddr(errorData.payment.payee)}`,
          `  Reason: ${errorData.payment.reason}`,
        ].join("\n");

        const operationPromise = new Promise(async (resolve, reject) => {
          try {
            // ONE signature for both operations
            let signature: string;
            try {
              signature = await account.signMessage({
                message: unifiedMessage,
              });
            } catch {
              return reject(new Error("User rejected the signature."));
            }

            const paymentPayload = JSON.stringify({
              signature,
              amount: errorData.payment.amount,
              payee: errorData.payment.payee,
            });
            const signedToken =
              typeof window !== "undefined"
                ? btoa(paymentPayload)
                : Buffer.from(paymentPayload).toString("base64");

            console.log("Step 3: Submitting payment with X-Payment header...");

            // Step 3: Settle x402 payment
            const settleResponse = await fetch("/api/kite/subscribe", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Payment": signedToken,
              },
              body: JSON.stringify({
                userAddress: account.address,
                mode,
                guardianId,
                protocol,
                chainId,
              }),
            });

            if (!settleResponse.ok) {
              return reject(
                new Error("Subscription failed even after payment."),
              );
            }

            console.log("Step 4: Payment confirmed. Assigning guardian...");

            // Step 4: Assign guardian using the SAME signature (no extra sign popup)
            await dashboardService.assignGuardianToPosition({
              address: account.address,
              guardianId,
              protocol,
              chainId,
              mode,
              signature,
              message: unifiedMessage,
            });

            resolve(true);
          } catch (error) {
            reject(error);
          }
        });

        sileo.promise(operationPromise, {
          loading: {
            title: "Awaiting Signature",
            description: `Sign once to authorize payment & activate guardian...`,
            fill: "#f3f4f6",
            styles: { title: "text-orange!", description: "text-black/75!" },
          },
          success: () => ({
            title: "Guardian Activated",
            description:
              "Payment processed and guardian is now protecting this position.",
            fill: "#f3f4f6",
            styles: { title: "text-green!", description: "text-black/75!" },
          }),
          error: (err: any) => ({
            title: "Activation Failed",
            description: err?.message
              ? String(err.message)
              : "Could not activate guardian.",
            fill: "#f3f4f6",
            styles: { title: "text-red!", description: "text-black/75!" },
          }),
        });

        await operationPromise;
        await fetchDashboardData(account.address);
      } else if (!response.ok) {
        throw new Error("Subscription failed.");
      } else {
        // No payment required (free or already subscribed) — still need 1 signature for assignment
        const unifiedMessage = [
          `Assign Guardian`,
          ``,
          `  Guardian: ${guardianName}`,
          `  Threshold: ${threshold}`,
          `  Position: ${protocol} on chain ${chainId}`,
          `  Mode: ${mode}`,
        ].join("\n");

        let signature: string;
        try {
          signature = await account.signMessage({ message: unifiedMessage });
        } catch {
          sileo.error({ title: "Signature rejected." });
          return;
        }

        await dashboardService.assignGuardianToPosition({
          address: account.address,
          guardianId,
          protocol,
          chainId,
          mode,
          signature,
          message: unifiedMessage,
        });

        await fetchDashboardData(account.address);

        sileo.success({
          title: "Guardian Activated",
          description: "Your guardian is now protecting this position.",
          duration: 4500,
          fill: "#f3f4f6",
          styles: { title: "text-green!", description: "text-black/75!" },
        });
      }
    } catch (error: any) {
      console.error(error);
      if (
        !error.message?.includes("x402 payment") &&
        !error.message?.includes("User rejected")
      ) {
        sileo.error({
          title: "Activation Failed",
          fill: "#f3f4f6",
          styles: { title: "text-red!", description: "text-black/75!" },
        });
      }
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleUnprotectMode = async (
    guardianId: string,
    guardianName: string,
    threshold: string,
    positionId: string,
  ) => {
    try {
      if (!account?.address) {
        sileo.error({ title: "Please connect wallet first" });
        return;
      }
      setIsSubscribing(true);

      const lastHyphenIndex = positionId.lastIndexOf("-");
      if (lastHyphenIndex === -1) {
        sileo.error({ title: "Invalid position ID format." });
        return;
      }
      let protocol = positionId.substring(0, lastHyphenIndex);
      const chainId = positionId.substring(lastHyphenIndex + 1);
      protocol = protocol.replace(/-v\d+$/, "").toUpperCase();
      if (!protocol.startsWith("AAVE")) protocol = "AAVE";

      const unifiedMessage = [
        `Remove Guardian Protection`,
        ``,
        `  Guardian: ${guardianName}`,
        `  Threshold: ${threshold}`,
        `  Position: ${protocol} on chain ${chainId}`,
      ].join("\n");

      const operationPromise = new Promise(async (resolve, reject) => {
        try {
          let signature: string;
          try {
            signature = await account.signMessage({ message: unifiedMessage });
          } catch {
            return reject(new Error("User rejected the signature."));
          }

          await dashboardService.unassignGuardianFromPosition(
            guardianId,
            account.address,
            protocol,
            chainId,
            signature,
            unifiedMessage,
          );

          resolve(true);
        } catch (error) {
          reject(error);
        }
      });

      sileo.promise(operationPromise, {
        loading: {
          title: "Awaiting Signature",
          description: `Sign to remove guardian from this position...`,
          fill: "#f3f4f6",
          styles: { title: "text-orange!", description: "text-black/75!" },
        },
        success: () => ({
          title: "Guardian Removed",
          description: "Guardian is no longer protecting this position.",
          fill: "#f3f4f6",
          styles: { title: "text-green!", description: "text-black/75!" },
        }),
        error: (err: any) => ({
          title: "Removal Failed",
          description: err?.message
            ? String(err.message)
            : "Could not remove guardian.",
          fill: "#f3f4f6",
          styles: { title: "text-red!", description: "text-black/75!" },
        }),
      });

      await operationPromise;
      await fetchDashboardData(account.address);
    } catch (error: any) {
      console.error(error);
      sileo.error({ title: "Error removing guardian" });
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleUnstake = async (positionId: string) => {
    console.log(`Unstaking position ${positionId}`);
  };

  const handleRemoveGuardian = async (guardianId: string) => {
    if (!account) {
      sileo.error({ title: "Please connect your wallet first." });
      return;
    }

    const guardian = strategies.find((s) => s.id === guardianId);
    const guardianName = guardian?.strategyType || "Unknown Guardian";
    const guardianCondition = guardian?.strategyCondition || "";

    // Find all positions this guardian is currently protecting (alive only)
    const protectedPositionLinks = positionGuardians.filter(
      (pg: any) => pg.id === guardianId && pg.status === "alive",
    );
    const protectedCount = protectedPositionLinks.length;

    const protectionWarning =
      protectedCount > 0
        ? ` ⚠️ This guardian is currently protecting ${protectedCount} position${protectedCount > 1 ? "s" : ""}. Removing it will also deactivate that protection.`
        : "";

    sileo.warning({
      title: "Remove Guardian",
      description: `Are you sure you want to remove ${guardianName} (${guardianCondition}) from the hub?${protectionWarning}`,
      fill: "#f3f4f6",
      styles: { title: "text-yellow!", description: "text-black/75!" },
      button: {
        title: "Accept",
        onClick: async () => {
          try {
            const message = [
              `Approve removing guardian`,
              ``,
              `  Guardian: ${guardianName}`,
              `  Condition: ${guardianCondition}`,
              `  ID: ${guardianId}`,
            ].join("\n");

            const signature = await account.signMessage({ message });

            // Step 1: Unprotect all positions this guardian is assigned to
            for (const link of protectedPositionLinks) {
              await dashboardService.unassignGuardianFromPosition(
                guardianId,
                account.address,
                link.protocol,
                link.chainId?.toString(),
                signature,
                message,
              );
            }

            // Step 2: Remove from hub
            await dashboardService.removeGuardian(
              guardianId,
              account.address,
              signature,
              message,
            );

            if (account?.address) {
              await fetchDashboardData(account.address);
            }

            sileo.success({
              title: "Guardian Removed",
              description:
                protectedCount > 0
                  ? `Guardian removed and ${protectedCount} position${protectedCount > 1 ? "s" : ""} deprotected.`
                  : "The guardian has been successfully removed from the hub.",
              fill: "#f3f4f6",
              styles: { title: "text-green!", description: "text-black/75!" },
            });
          } catch (error) {
            console.error("Failed to remove guardian:", error);
            sileo.error({
              title: "Failed to remove guardian.",
              fill: "#f3f4f6",
              styles: { title: "text-red!" },
            });
          }
        },
      },
    });
  };

  const activePositionObj = positions.find(
    (p: ProtocolPosition) => p.id === selectedPosition,
  );

  const handleRefresh = async () => {
    if (refreshCooldown > 0 || loading) return;
    setRefreshCooldown(7);
    if (account?.address) {
      await fetchDashboardData(account?.address);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "PROTECTED":
        return "bg-green-100 text-green-800";
      case "NOT PROTECTED":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  // Filter positions based on selected chain (passed from parent) AND selected protocol
  const filteredPositions = useMemo(() => {
    return positions.filter((p: ProtocolPosition) => {
      // 1. Filter by Chain
      if (selectedChain !== "All Networks" && p.chain !== selectedChain) {
        return false;
      }

      // 2. Filter by Protocol
      switch (selectedProtocol) {
        case "All Protocols":
          return true;
        default:
          // Check for exact match first, then fallback to partial match for flexibility
          // This covers cases where "Aave" might match "Aave V3"
          return (
            p.protocol === selectedProtocol ||
            p.protocol.toLowerCase().includes(selectedProtocol.toLowerCase())
          );
      }
    });
  }, [positions, selectedChain, selectedProtocol]);

  const totalCollateralValue = useMemo(() => {
    return filteredPositions.reduce(
      (acc: number, pos: ProtocolPosition) =>
        acc + parseFloat(pos.totalCollateral),
      0,
    );
  }, [filteredPositions]);

  const totalDebtValue = useMemo(() => {
    return filteredPositions.reduce(
      (acc: number, pos: ProtocolPosition) => acc + parseFloat(pos.totalDebt),
      0,
    );
  }, [filteredPositions]);

  const { networks } = useDashboardStore();
  const selectedNetwork = networks.find(
    (n: { name: string; chainId: number }) => n.name === selectedChain,
  );
  const selectedChainId = selectedNetwork ? selectedNetwork.chainId : null;

  const protocols = [
    { name: "All Protocols", icon: "/globe.svg" },
    ...storedProtocols
      .filter(
        (p: Integration) =>
          selectedChain === "All Networks" ||
          (selectedChainId && p.supportedChainIds?.includes(selectedChainId)),
      )
      .map((p: Integration) => ({
        name: p.name,
        icon: p.logoUrl,
      })),
  ];

  const currentProtocolObj =
    protocols.find(
      (p: { name: string; icon: string }) => p.name === selectedProtocol,
    ) || protocols[0];

  const renderProtocolIcon = (
    protocol: (typeof protocols)[0],
    sizeClass: string = "w-6 h-6",
  ) => (
    <img
      src={protocol.icon}
      alt={protocol.name}
      width={24}
      height={24}
      className={`${sizeClass} object-contain rounded-full`}
    />
  );

  return (
    <div className="flex flex-col flex-1 h-full space-y-4">
      {activeTab === "positions" && account && (
        <>
          {/* Stats Cards */}
          <div className="border backdrop-blur-md bg-gray-100 border-white py-3 p-1 rounded-[2.5rem] flex flex-col gap-4 text-xs text-gray-500 text-center font-medium">
            <p className=" font-semibold uppercase tracking-wide">
              Across{" "}
              <span
                className={`${
                  selectedChain === "All Networks"
                    ? "text-gray-500"
                    : "text-red-600"
                }`}>
                {selectedChain === "All Networks" ? "all" : selectedChain}{" "}
                {selectedChain === "All Networks" ? "Networks" : "Network"}
              </span>
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-1 sm:gap-3 px-1">
              <div className="relative overflow-hidden group bg-orange-200/50 py-4 px-6 rounded-4xl border border-white/70 hover:border-orange-200/70 hover:bg-orange-100/60 transition-all duration-500 hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                {/* Decorative Glow */}

                <div className="flex items-center justify-between mb-3 relative z-10">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Total Collateral
                  </span>
                  <div className="w-8 h-8 flex items-center justify-center text-orange-600">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-5 h-5">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                    </svg>
                  </div>
                </div>
                <div className="relative z-10">
                  <p className="text-2xl font-black text-gray-900 tracking-tight">
                    {formatUSD(totalCollateralValue)}
                  </p>
                </div>
              </div>

              <div className="relative overflow-hidden group bg-red-100/50 backdrop-blur-md py-4 px-6 rounded-4xl border border-white/70 hover:border-red-200/70 hover:bg-red-100/60 transition-all duration-500 hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                {/* Decorative Glow */}

                <div className="flex items-center justify-between mb-3 relative z-10">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Total Borrowed
                  </span>
                  <div className="w-8 h-8 flex items-center justify-center text-red-600">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-5 h-5">
                      <line x1="12" y1="1" x2="12" y2="23" />
                      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                    </svg>
                  </div>
                </div>
                <div className="relative z-10">
                  <p className="text-2xl font-black text-gray-900 tracking-tight">
                    {formatUSD(totalDebtValue)}
                  </p>
                </div>
              </div>

              <div className="relative overflow-hidden group bg-purple-100/50 backdrop-blur-md py-4 px-6 rounded-4xl border border-white/70 hover:border-purple-200/70 hover:bg-purple-100/60 transition-all duration-500 hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                {/* Decorative Glow */}

                <div className="flex items-center justify-between mb-3 relative z-10">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Active Positions
                  </span>
                  <div className="w-8 h-8 flex items-center justify-center text-purple-600">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-5 h-5">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                  </div>
                </div>
                <div className="relative z-10">
                  <p className="text-2xl font-black text-gray-900 tracking-tight">
                    {filteredPositions.length}
                  </p>
                </div>
              </div>

              <div className="relative overflow-hidden group bg-green-100/50 backdrop-blur-md py-4 px-6 rounded-4xl border border-white/70 hover:border-green-200/70 hover:bg-green-100/60 transition-all duration-500 hover:shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                {/* Decorative Glow */}

                <div className="flex items-center justify-between mb-3 relative z-10">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Protected Positions
                  </span>
                  <div className="w-8 h-8 flex items-center justify-center text-green-600">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-5 h-5">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </div>
                </div>
                <div className="relative z-10">
                  <p className="text-2xl font-black text-gray-900 tracking-tight">
                    {
                      filteredPositions.filter(
                        (p: ProtocolPosition) => p.status === "PROTECTED",
                      ).length
                    }
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full px-1">
            {/* PROTOCOL DROPDOWN */}
            <div className="relative w-full max-w-44 text-sm">
              <button
                onClick={() =>
                  setIsProtocolDropdownOpen(!isProtocolDropdownOpen)
                }
                disabled={!account}
                className={`flex w-full items-center gap-2 bg-white border border-gray-100/70 rounded-full p-3 shadow-xs transition-all duration-200 justify-center hover:bg-gray-50 cursor-pointer ${
                  !account
                    ? "opacity-50 cursor-not-allowed grayscale"
                    : "hover:bg-gray-50 cursor-pointer"
                }`}
                title={
                  !account
                    ? "Connect wallet to filter protocols"
                    : selectedProtocol
                }>
                <div className="flex items-center justify-center gap-2">
                  {renderProtocolIcon(currentProtocolObj)}
                  <span className="font-medium text-gray-700 whitespace-nowrap">
                    {currentProtocolObj.name}
                  </span>
                </div>
                {account && (
                  <svg
                    className={`w-4 h-4 text-gray-400 transition-transform duration-200  ${
                      isProtocolDropdownOpen ? "transform rotate-180" : ""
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
                )}
              </button>

              {isProtocolDropdownOpen && (
                <>
                  {/* Invisible Overlay to close dropdown */}
                  <div
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setIsProtocolDropdownOpen(false)}
                  />
                  <div className="absolute w-48 left-0 top-full mt-2 bg-white rounded-4xl shadow-xl border border-gray-100 overflow-hidden z-50 animate-in fade-in zoom-in duration-200">
                    <div className="px-2 py-2.5 space-y-0.5">
                      {protocols.map((protocol) => (
                        <button
                          key={protocol.name}
                          onClick={() => {
                            setSelectedProtocol(protocol.name);
                            setIsProtocolDropdownOpen(false);
                          }}
                          className={`w-full flex items-center gap-2 px-2 rounded-4xl py-2 font-medium transition-colors ${
                            selectedProtocol === protocol.name
                              ? "bg-orange-50 text-orange-700"
                              : "text-gray-700 hover:bg-gray-50"
                          }`}>
                          {renderProtocolIcon(protocol, "w-6 h-6")}
                          <span className="text-sm">{protocol.name}</span>
                          {selectedProtocol === protocol.name && (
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
            <div className="w-full h-px bg-orange-400/30" />
          </div>
          <div className="flex-1 min-h-0 flex flex-col bg-white/70 backdrop-blur-xl rounded-t-3xl rounded-b-4xl border border-white/50 overflow-hidden">
            <div className="px-4 py-3 rounded-t-3xl   bg-gray-100 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">
                Active Positions
              </h3>
              <button
                onClick={handleRefresh}
                disabled={loading || refreshCooldown > 0}
                className="p-1.5 rounded-full hover:bg-orange-50 transition-all duration-300 text-gray-400 hover:text-orange-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed group relative"
                title={
                  refreshCooldown > 0
                    ? `Wait ${refreshCooldown}s`
                    : "Refresh positions"
                }>
                {refreshCooldown > 0 ? (
                  <div className="relative flex items-center justify-center w-5 h-5">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="10"
                        cy="10"
                        r="8"
                        stroke="#e5e7eb"
                        strokeWidth="2.5"
                        fill="none"
                      />
                      <circle
                        cx="10"
                        cy="10"
                        r="8"
                        stroke="#F54A00"
                        strokeWidth="2.5"
                        fill="none"
                        strokeDasharray={50}
                        strokeDashoffset={57 * ((7 - refreshCooldown) / 7)}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-linear"
                      />
                    </svg>
                  </div>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-5 h-5 `}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                )}
              </button>
            </div>

            <div className="flex flex-col flex-1 min-h-0  space-y-2 overflow-y-auto p-2 bg-gray-100">
              {loading ? (
                <div className="flex-1 flex flex-col space-y-2 w-full">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="animate-pulse bg-white/40 backdrop-blur-md p-4 rounded-3xl border border-white/50 shadow-sm w-full flex flex-col justify-center">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-full bg-gray-200"></div>
                        <div className="flex-1">
                          <div className="h-5 bg-gray-200 rounded-sm w-32 mb-2"></div>
                          <div className="h-3 bg-gray-200 rounded-sm w-24"></div>
                        </div>
                        <div className="w-24 h-6 rounded-full bg-gray-200"></div>
                      </div>
                      <div className="w-full h-px bg-gray-200 mb-4"></div>
                      <div className="grid grid-cols-2 md:grid-cols-5 lg:grid-cols-6 gap-3">
                        <div className="h-10 bg-gray-200 rounded-sm w-full hidden sm:block"></div>
                        <div className="h-10 bg-gray-200 rounded-sm w-full hidden sm:block"></div>
                        <div className="h-10 bg-gray-200 rounded-sm w-full hidden sm:block"></div>
                        <div className="h-10 bg-gray-200 rounded-sm w-full"></div>
                        <div className="h-10 bg-gray-200 rounded-sm w-full"></div>
                        <div className="h-10 bg-gray-200 rounded-sm w-full col-span-2 sm:col-span-5 lg:col-span-1 mt-4 lg:mt-0"></div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredPositions.length > 0 ? (
                filteredPositions.map((position: ProtocolPosition) => (
                  <div
                    key={position.id}
                    className={`bg-white/40 backdrop-blur-md p-4 rounded-3xl border ${
                      parseFloat(position.healthFactor) < 1.1
                        ? "border-red-300/50 bg-red-50/20"
                        : "border-white/50"
                    } shadow-sm hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] hover:bg-white/50 transition-all duration-300`}>
                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
                      <div className="w-full">
                        <div className="flex items-center gap-3 mb-2">
                          <div className="rounded-full overflow-hidden">
                            <img
                              src={position.protocolLogo || "/globe.svg"}
                              alt={position.protocol}
                              width={40}
                              height={40}
                              className="w-10 h-10 object-contain"
                            />
                          </div>

                          <div>
                            <h4 className="text-lg font-bold text-gray-900">
                              {position.protocol}
                            </h4>
                            <p className="text-xs text-gray-600 flex items-center gap-1">
                              {position.chainLogo ? (
                                <img
                                  src={position.chainLogo}
                                  alt={position.chain}
                                  width={16}
                                  height={16}
                                  className="w-4 h-4 object-contain"
                                />
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>
                              )}
                              {position.chain}
                            </p>
                          </div>
                          <span
                            className={`ms-auto px-3 py-1.5 text-xs font-semibold rounded-full ${getStatusColor(
                              position.status,
                            )}`}>
                            {position.status}
                          </span>
                        </div>
                        <hr className="w-full h-px bg-gray-200 my-4" />
                        <div className="grid grid-cols-2 md:grid-cols-5 lg:grid-cols-6 gap-3 text-sm text-center items-start">
                          <div className="items-center space-y-1.5 hidden sm:block">
                            <p className="text-gray-500 text-xs">Collateral</p>
                            <div className="flex gap-1 justify-center">
                              {position.collateralAssets.map(
                                (asset: Asset, idx: number) => (
                                  <div key={idx} className="flex">
                                    <TokenIcon
                                      src={asset.icon}
                                      symbol={asset.symbol}
                                      className="w-6 h-6 rounded-full bg-white/50 backdrop-blur-sm shadow-xs"
                                    />
                                  </div>
                                ),
                              )}
                            </div>
                            <p className="flex text-xs text-gray-950 border-t border-gray-100 pt-1 justify-center">
                              {"≈ "}
                              {formatUSD(position.totalCollateral)}
                            </p>
                          </div>
                          <div className="items-center space-y-1.5 hidden sm:block">
                            <p className="text-gray-500 text-xs">Borrowed</p>
                            <div className="flex gap-1 justify-center">
                              {position.borrowedAssets.map(
                                (asset: Asset, idx: number) => (
                                  <div key={idx} className="flex">
                                    <TokenIcon
                                      src={asset.icon}
                                      symbol={asset.symbol}
                                      className="w-6 h-6 rounded-full bg-white/50 backdrop-blur-sm shadow-xs"
                                    />
                                  </div>
                                ),
                              )}
                            </div>
                            <p className="text-xs text-red-600 border-t border-gray-100 pt-1  block  justify-center">
                              {"≈ "}
                              {formatUSD(position.totalDebt)}
                            </p>
                          </div>
                          <div className="items-center space-y-1.5 hidden sm:block">
                            <p className="text-gray-500 text-xs">Net APY</p>
                            <p
                              className={`font-bold text-xl ${
                                position.netAPY < 0
                                  ? "text-red-500"
                                  : "text-green-600"
                              }`}>
                              {formatNumber(position.netAPY)}%
                            </p>
                            <p className="text-xs text-gray-400">
                              Yield - Cost
                            </p>
                          </div>{" "}
                          <div className="items-center space-y-1.5">
                            <p className="text-gray-500 text-xs">
                              Health Factor
                            </p>
                            <div className="flex flex-col">
                              <p
                                className={`font-bold text-xl ${
                                  parseFloat(position.healthFactor) < 1.1
                                    ? "text-red-500"
                                    : "text-green-600"
                                }`}>
                                {formatNumber(position.healthFactor)}
                              </p>
                            </div>
                            <p className="text-xs text-gray-400">
                              Liquidation at 1.0
                            </p>
                          </div>
                          <div className="items-center space-y-1.5">
                            <p className="text-gray-500 text-xs">Protection</p>
                            <p
                              className={`font-bold text-xl ${
                                position.guardians === "0"
                                  ? "text-red-600"
                                  : "text-green-600"
                              }`}>
                              {position.guardians}
                            </p>
                            <p className="text-xs text-gray-400">
                              Guardian{position.guardians === "1" ? "" : "s"}
                            </p>
                          </div>
                          <div className="flex lg:h-full lg:grid col-span-2 sm:col-span-5 lg:col-span-1 gap-2 w-full justify-evenly sm:justify-end mt-4 lg:mt-0">
                            <button
                              onClick={() => {
                                setSelectedPosition(position.id);
                                setShowDetailsModal(true);
                              }}
                              className="px-3 py-1.5 rounded-3xl text-xs font-bold transition-all duration-300 cursor-pointer bg-linear-to-r from-orange-500 to-red-600 text-white hover:from-orange-600 hover:to-red-700 hover:scale-105 shadow-md">
                              Details
                            </button>
                            <button
                              onClick={() => {
                                setSelectedPosition(position.id);
                                setShowProtectModal(true);
                              }}
                              disabled={
                                isSubscribing &&
                                selectedPosition === position.id
                              }
                              className={`cursor-pointer px-3 py-1.5 rounded-3xl text-xs font-bold transition-all duration-300 bg-linear-to-r from-green-500 to-green-600 text-white hover:from-green-600 hover:to-green-700 hover:scale-105 shadow-md`}>
                              {isSubscribing && selectedPosition === position.id
                                ? "Waiting..."
                                : "Protect"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center py-12 text-gray-500">
                  <p>No positions found for this wallet.</p>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {activeTab === "guardians" && account && (
        <>
          <div className="flex items-end gap-2 w-full px-1">
            <button
              onClick={() => {
                setEditingGuardianId(null);
                setNewGuardianModal(true);
              }}
              className="bg-linear-to-r self-start cursor-pointer from-orange-500 to-red-600 text-white p-3 rounded-3xl text-sm font-semibold hover:from-orange-600 hover:to-red-700 transition-all duration-200 transform hover:scale-105 shadow-lg hover:shadow-xl flex items-center gap-2 whitespace-nowrap">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 4v16m8-8H4"
                />
              </svg>
              New Guardian
            </button>
            <button
              onClick={() => setShowNotificationsModal(true)}
              className="flex p-3 self-start cursor-pointer items-center gap-2 bg-white text-gray-600 rounded-3xl text-sm font-medium border border-gray-200 shadow-xs hover:bg-gray-50 transition-all duration-200 transform hover:scale-105">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-5 h-5">
                <path stroke="none" d="M0 0h24v24H0z" fill="none" />
                <path d="M14.647 4.081a.724 .724 0 0 0 1.08 .448c2.439 -1.485 5.23 1.305 3.745 3.744a.724 .724 0 0 0 .447 1.08c2.775 .673 2.775 4.62 0 5.294a.724 .724 0 0 0 -.448 1.08c1.485 2.439 -1.305 5.23 -3.744 3.745a.724 .724 0 0 0 -1.08 .447c-.673 2.775 -4.62 2.775 -5.294 0a.724 .724 0 0 0 -1.08 -.448c-2.439 1.485 -5.23 -1.305 -3.745 -3.744a.724 .724 0 0 0 -.447 -1.08c-2.775 -.673 -2.775 -4.62 0 -5.294a.724 .724 0 0 0 .448 -1.08c-1.485 -2.439 1.305 -5.23 3.744 -3.745a.722 .722 0 0 0 1.08 -.447c.673 -2.775 4.62 -2.775 5.294 0zm-2.647 4.919a3 3 0 1 0 0 6a3 3 0 0 0 0 -6" />
              </svg>
              Notifications
            </button>
          </div>
          <div className="flex flex-col flex-1 bg-white/70 backdrop-blur-xl rounded-t-3xl rounded-b-4xl border border-white/50 overflow-hidden">
            <div className="bg-gray-100 rounded-t-3xl border-b border-gray-200">
              <h3 className="text-base px-4 py-3 font-semibold text-gray-900">
                Saved Guardians
              </h3>
            </div>

            <div className="p-2  bg-gray-100 pt-4 overflow-y-scroll h-full rounded-b-4xl shadow-sm">
              {loading ? (
                <div className="grid sm:grid-cols-2 gap-3 w-full h-full">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div
                      key={i}
                      className="animate-pulse bg-white/40 backdrop-blur-md p-4 rounded-4xl border border-white/50 shadow-sm h-46">
                      <div className="h-6 bg-gray-200 rounded-sm w-1/2 mb-4"></div>
                      <div className="h-4 bg-gray-200 rounded-sm w-full mb-2"></div>
                      <div className="h-4 bg-gray-200 rounded-sm w-3/4 mb-3"></div>
                      <div className="h-6 bg-gray-200 rounded-sm w-full mt-2"></div>
                    </div>
                  ))}
                </div>
              ) : strategies.length > 0 ? (
                <div className="grid sm:grid-cols-2 gap-3">
                  {strategies.map((strategy: Strategy) => (
                    <div
                      key={strategy.id}
                      className="bg-white/40 backdrop-blur-md p-4 pb-3 rounded-4xl border border-white/50 shadow-sm hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] hover:bg-white/50 transition-all duration-200 hover:border-orange-300/50">
                      <div className="flex items-start justify-between border-b">
                        <div className="grid w-full items-center gap-1 text-md  pb-2">
                          <h4 className="text-lg text-gray-900 flex items-center gap-2">
                            {strategy.strategyType}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setInfoGuardian(strategy);
                              }}
                              className="p-1 hover:bg-gray-100 rounded-full transition-colors cursor-pointer group">
                              <svg
                                className="w-4 h-4 text-gray-400 group-hover:text-orange-500"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24">
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                />
                              </svg>
                            </button>
                          </h4>
                          <div
                            className={`text-lg flex items-center gap-2 font-semibold ${
                              strategy.thermometer === "Conservative"
                                ? "text-green-600"
                                : strategy.thermometer === "Proactive"
                                  ? "text-orange-600"
                                  : "text-red-600"
                            }`}>
                            <p>{strategy.thermometer}</p>
                            <p
                              className={`text-sm flex items-center gap-2 px-2 py-0.5 font-bold ${
                                strategy.thermometer === "Conservative"
                                  ? "text-green-600 bg-green-100 border border-green-100  rounded-4xl w-fit"
                                  : strategy.thermometer === "Proactive"
                                    ? "text-orange-600 bg-orange-100 border border-orange-100  rounded-4xl w-fit"
                                    : "text-red-600 bg-red-100 border border-red-100  rounded-4xl w-fit"
                              }`}>
                              {strategy.strategyCondition}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveGuardian(strategy.id)}
                          className="cursor-pointer absolute top-4.5 right-4.5 hover:bg-red-50 p-1.5 rounded-full transition-colors active:scale-95 group">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="24"
                            height="24"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="w-4 h-4 text-red-400 group-hover:text-red-600 transition-colors">
                            <path d="M3 6h18"></path>
                            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                          </svg>
                        </button>
                      </div>

                      <div className="flex justify-evenly items-center gap-2 text-xs text-center my-2.5">
                        <div className="flex justify-center items-center">
                          <p className="flex items-center h-full  font-bold px-2 py-0.5 rounded-full bg-gray-100 text-orange-600 uppercase tracking-tight">
                            {strategy.mode}
                          </p>
                        </div>

                        {/* <div className="flex justify-center items-center">
                          <p className="flex items-center h-full  font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 uppercase tracking-tight">
                            {strategy.category}
                          </p>
                        </div>*/}
                        <div className="flex justify-center items-center">
                          <p
                            className={`flex items-center h-full font-bold px-2 py-0.5 rounded-full uppercase tracking-tight transition-colors ${
                              (strategy.protocolsCount ?? 0) > 0
                                ? "bg-green-100 text-green-700 border border-green-200"
                                : "bg-gray-100 text-gray-400 border border-gray-200"
                            }`}>
                            {strategy.protocolsCount ?? 0} In Use
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          setEditingGuardianId(strategy.id);
                          setNewGuardianModal(true);
                        }}
                        className="w-full bg-linear-to-r from-orange-500 to-red-600 text-white py-2 rounded-full text-sm font-semibold hover:from-orange-600 hover:to-red-700 transition-all duration-200 hover:scale-[101%]  cursor-pointer shadow-sm">
                        Edit Guardian
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex-1 h-full flex flex-col items-center justify-center text-gray-500">
                  <p>No guardians found for this wallet.</p>
                </div>
              )}
            </div>
          </div>
        </>
      )}
      {activeTab === "bridge" && account && (
        <div className="flex flex-col flex-1 min-h-0 space-y-6 ">
          <div className="flex flex-col gap-4 sm:flex-row">
            <div className="flex px-12 justify-center gap-3 items-center">
              <div className="w-15 h-15 rounded-full bg-white border border-gray-100 shadow-xs flex items-center justify-center overflow-hidden p-1.5">
                <img
                  src={
                    networks?.find((n) => n.name === "Ethereum")?.logoUrl ||
                    "https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/info/logo.png"
                  }
                  alt="Ethereum"
                  className="w-full h-full object-contain"
                />
              </div>
              <svg
                className="w-7 h-7 text-gray-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M14 5l7 7m0 0l-7 7m7-7H3"
                />
              </svg>
              <div className="w-15 h-15 rounded-full bg-white border border-gray-100 shadow-xs flex items-center justify-center overflow-hidden p-1.5">
                <img
                  src={
                    networks?.find((n) => n.name === "Avalanche")?.logoUrl ||
                    "https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/avalanchec/info/logo.png"
                  }
                  alt="Avalanche"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
            {/* Bridge Section */}
            <div className="bg-white/80 backdrop-blur-xl rounded-4xl shadow-sm border border-gray-100 overflow-hidden relative group">
              <div className="absolute inset-0 bg-linear-to-r from-blue-100/40 via-purple-100/40 to-red-100/40 opacity-50 group-hover:opacity-100 transition-opacity duration-500" />

              <div className="p-2 md:p-4 relative z-10">
                <div className="grid items-start md:items-center justify-between gap-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-2xl font-bold text-gray-900 ml-2">
                        Ethereum to Avalanche
                      </h3>
                    </div>
                    <p className="text-gray-500 max-w-xl text-sm leading-relaxed">
                      Bridge your assets seamlessly from Ethereum Mainnet to
                      Avalanche C-Chain. Activate our 1-click DeFi strategies
                      with low fees and high speeds.
                    </p>
                  </div>
                  <button className="cursor-pointer whitespace-nowrap px-8 py-3.5 bg-gray-900 text-white rounded-full text-sm font-bold shadow-lg hover:shadow-xl hover:bg-gray-800 hover:-translate-y-0.5 transition-all duration-300">
                    Bridge Tokens
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* AI Strategy Agents */}
          <div className="flex flex-1 flex-col bg-white/80 backdrop-blur-xl rounded-4xl shadow-xs border border-gray-100 p-2 md:p-4">
            <div className="flex items-center gap-3 mb-6">
              <div className="ms-4">
                <h3 className="text-xl font-bold text-gray-900">
                  One-Click Agent Strategies
                </h3>
                <p className="text-sm text-gray-500">
                  Automated AI loops designed to balance risk and reward.
                </p>
              </div>
            </div>

            <div className="flex flex-1 flex-col space-y-4 justify-between">
              {/* Strat 1: Conservative */}
              <div className="group p-5 rounded-3xl border border-white/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 bg-white/40 backdrop-blur-md shadow-sm hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] hover:bg-white/50 hover:border-emerald-200/50 transition-all duration-300">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold uppercase tracking-wider">
                      Passive
                    </span>
                    <h4 className="text-lg font-bold text-gray-900">
                      Stablecoin Yield Farming
                    </h4>
                  </div>
                  <p className="text-sm text-gray-600">
                    Supplies GHO to earn interest, strictly borrowing minimal
                    AVAX to farm extra rewards safely without liquidation risk.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-8 bg-white/60 p-3 rounded-2xl border border-emerald-100/50">
                  <div className="text-center">
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-0.5">
                      Net APY
                    </p>
                    <p className="text-xl font-black text-emerald-600">5.2%</p>
                  </div>
                  <div className="w-px h-8 bg-gray-200 hidden md:block" />
                  <div className="text-center">
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-0.5">
                      Risk Level
                    </p>
                    <p className="text-xl font-black text-emerald-500">Low</p>
                  </div>
                  <button className="cursor-pointer px-6 py-2.5 bg-linear-to-r from-emerald-500 to-green-600 text-white rounded-full text-sm font-bold shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300">
                    1-Click Play
                  </button>
                </div>
              </div>

              {/* Strat 2: Balanced */}
              <div className="group p-5 rounded-3xl border border-white/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 bg-white/40 backdrop-blur-md shadow-sm hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] hover:bg-white/50 hover:border-orange-200/50 transition-all duration-300">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-1 bg-orange-100 text-orange-700 rounded-lg text-xs font-bold uppercase tracking-wider">
                      Balanced
                    </span>
                    <h4 className="text-lg font-bold text-gray-900">
                      Delta-Neutral Looping
                    </h4>
                  </div>
                  <p className="text-sm text-gray-600">
                    Supplies WBTC & WETH, borrowing stables to loop and amplify
                    yield. Agent automatically manages health factor.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-8 bg-white/60 p-3 rounded-2xl border border-orange-100/50">
                  <div className="text-center">
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-0.5">
                      Net APY
                    </p>
                    <p className="text-xl font-black text-orange-600">14.8%</p>
                  </div>
                  <div className="w-px h-8 bg-gray-200 hidden md:block" />
                  <div className="text-center">
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-0.5">
                      Risk Level
                    </p>
                    <p className="text-xl font-black text-orange-500">Med</p>
                  </div>
                  <button className="cursor-pointer px-6 py-2.5 bg-linear-to-r from-orange-500 to-red-600 text-white rounded-full text-sm font-bold shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300">
                    1-Click Play
                  </button>
                </div>
              </div>

              {/* Strat 3: Aggressive */}
              <div className="group p-5 rounded-3xl border border-white/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 bg-white/40 backdrop-blur-md shadow-sm hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] hover:bg-white/50 hover:border-red-200/50 transition-all duration-300">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-1 bg-red-100 text-red-700 rounded-lg text-xs font-bold uppercase tracking-wider">
                      Aggressive
                    </span>
                    <h4 className="text-lg font-bold text-gray-900">
                      Max AVAX Leverage
                    </h4>
                  </div>
                  <p className="text-sm text-gray-600">
                    Recursive borrowing of native AVAX against liquid staking
                    tokens. Highest yield potential with active agent
                    monitoring.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-8 bg-white/60 p-3 rounded-2xl border border-red-100/50">
                  <div className="text-center">
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-0.5">
                      Net APY
                    </p>
                    <p className="text-xl font-black text-red-600">32.4%</p>
                  </div>
                  <div className="w-px h-8 bg-gray-200 hidden md:block" />
                  <div className="text-center">
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-0.5">
                      Risk Level
                    </p>
                    <p className="text-xl font-black text-red-500">High</p>
                  </div>
                  <button className="cursor-pointer px-6 py-2.5 bg-linear-to-r from-red-500 to-red-600 text-white rounded-full text-sm font-bold shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300">
                    1-Click Play
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {!account && (
        <div className="flex-1 flex flex-col items-center justify-center bg-white/70 backdrop-blur-xl rounded-4xl shadow-sm border border-white/20 p-12 text-center space-y-8 animate-in fade-in zoom-in duration-700 min-h-[400px]">
          <div className="grid  max-w-md space-y-2 items-center py-6 px-4 rounded-3xl">
            <h2 className="text-xl text-gray-600">Wallet Disconnected</h2>
            <p className="text-gray-500 leading-relaxed font-thin">
              Connect your wallet to access your PULSAR dashboard and manage
              your DeFi guardians.
            </p>
          </div>
        </div>
      )}

      {newGuardianModal && (
        <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setNewGuardianModal(false)}
          />
          <div className="bg-white rounded-4xl p-8 max-w-md w-full shadow-2xl relative z-50">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-bold text-gray-900">
                {editingGuardianId ? "Edit Guardian" : "New Guardian"}
              </h3>
              <button
                onClick={() => setNewGuardianModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors">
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

            <SavedGuardiansModal
              guardianId={editingGuardianId}
              onClose={() => setNewGuardianModal(false)}
              onConfirm={handleStake}
            />
          </div>
        </div>
      )}

      {showRemoveGuardianModal && activePositionObj && (
        <PositionGuardiansModal
          position={activePositionObj}
          onClose={() => setShowRemoveGuardianModal(false)}
          onConfirm={() => handleRestake(selectedPosition)}
        />
      )}

      {showDetailsModal && activePositionObj && (
        <PositionDetailsModal
          position={activePositionObj}
          onClose={() => setShowDetailsModal(false)}
          formatUSD={formatUSD}
          formatNumber={formatNumber}
        />
      )}

      {showProtectModal && activePositionObj && (
        <ProtectModal
          position={activePositionObj}
          strategies={strategies}
          positionGuardians={positionGuardians}
          onClose={() => setShowProtectModal(false)}
          onProtect={(guardianId, guardianName, threshold, mode) => {
            // Don't close here — handleProtectMode closes the modal after all operations complete
            handleProtectMode(
              guardianId,
              guardianName,
              threshold,
              activePositionObj.id,
              mode,
            );
          }}
          onUnprotect={(guardianId, guardianName, threshold) => {
            handleUnprotectMode(
              guardianId,
              guardianName,
              threshold,
              activePositionObj.id,
            );
          }}
          isSubscribing={isSubscribing}
        />
      )}

      {showNotificationsModal && (
        <NotificationsModal onClose={() => setShowNotificationsModal(false)} />
      )}

      {infoGuardian && (
        <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setInfoGuardian(null)}
          />
          <div className="bg-white rounded-[2.5rem] max-w-md w-full shadow-2xl relative z-50 max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300">
            <div className="overflow-y-auto flex-1">
              {/* Header with image */}
              <div className="relative h-40 w-full overflow-hidden bg-linear-to-br from-orange-500 to-red-600">
                <img
                  src="/guardian_info.png"
                  alt="Guardian"
                  className="w-full h-full object-cover opacity-80 mix-blend-overlay scale-110 hover:scale-100 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/60 to-transparent" />
                <button
                  onClick={() => setInfoGuardian(null)}
                  className="absolute top-6 right-6 p-2 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-full text-white transition-all cursor-pointer">
                  <svg
                    className="w-5 h-5"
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
                <div className="absolute bottom-6 left-8 right-8">
                  {/* 
       <span className="px-2.5 py-1 bg-white/20 backdrop-blur-md border border-white/30 text-white rounded-lg text-[10px] font-bold uppercase tracking-widest mb-2 inline-block">
                    {infoGuardian.category || "Guardian Details"}
                  </span>*/}
                  <h3 className="text-2xl font-black text-white leading-tight">
                    {infoGuardian.strategyType}
                  </h3>
                </div>
              </div>

              {/* Content */}
              <div className="p-6 sm:px-8 sm:pb-6 space-y-6">
                <div className="flex justify-evenly">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      Execution Mode
                    </p>
                    <p className="text-sm font-bold text-gray-900 flex items-center justify-center">
                      {infoGuardian.mode}
                    </p>
                  </div>
                  <div className="space-y-1 text-center">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      Risk Profile
                    </p>
                    <p
                      className={`text-sm font-bold ${
                        infoGuardian.thermometer === "Conservative"
                          ? "text-emerald-600"
                          : infoGuardian.thermometer === "Proactive"
                            ? "text-orange-600"
                            : "text-red-600"
                      }`}>
                      {infoGuardian.thermometer}
                    </p>
                  </div>
                </div>

                <div className="p-4 bg-gray-50 rounded-3xl border border-gray-100">
                  <p className="text-sm leading-relaxed text-gray-600 italic">
                    {infoGuardian.description ||
                      (infoGuardian.strategyType.includes("Flashloan")
                        ? "This guardian uses atomic flashloans to instantly rebalance your position without requiring external liquidity. Highly efficient for sudden market drops."
                        : infoGuardian.strategyType.includes("Collateral")
                          ? "Automatically adds collateral to your position from your available wallet balance when the Health Factor drops below your defined threshold."
                          : "A specialized security layer that monitors your position's health in real-time, executing defense maneuvers to prevent liquidations.")}
                  </p>
                </div>

                <div className="flex items-center gap-3 p-4 bg-emerald-50/50 rounded-3xl border border-emerald-100 text-emerald-700">
                  <svg
                    className="w-5 h-5 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.040L3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622l-.382-3.016z"
                    />
                  </svg>
                  <span className="text-xs font-bold uppercase tracking-tight">
                    Real-time protection active
                  </span>
                </div>

                <button
                  onClick={() => setInfoGuardian(null)}
                  className="w-full py-4 bg-linear-to-r from-orange-500 to-red-600 text-white rounded-3xl font-bold shadow-lg hover:from-orange-600 hover:to-red-700 hover:scale-105 transition-all duration-300 cursor-pointer">
                  Got it
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
