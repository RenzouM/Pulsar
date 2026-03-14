"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useFetchWithPayment, useActiveAccount } from "thirdweb/react";
import { client } from "../thirdwebClient";
import { sileo } from "sileo";

import { useDashboardStore } from "../store/useDashboardStore";
import { ProtocolPosition, Strategy, Integration, Asset } from "../types/types";
import TokenIcon from "../components/icons/TokenIcon";

import { useNavigationStore } from "../store/useNavigationStore";
import { PositionGuardiansModal } from "./modals/PositionGuardiansModal";
import { PositionDetailsModal } from "./modals/PositionDetailsModal";
import { SavedGuardiansModal } from "./modals/SavedGuardiansModal";
import { ProtectModal } from "./modals/ProtectModal";
import { dashboardService } from "../services/dashboardService";

interface TransactionsTableProps {}

export default function TransactionsTable({}: TransactionsTableProps) {
  const { activeTab, selectedChain } = useNavigationStore();
  const {
    positions,
    strategies,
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

  // Simulation state
  // x402 payment integration
  const { fetchWithPayment, isPending: isPaymentPending } =
    useFetchWithPayment(client);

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
    positionId: string,
    mode: "MANUAL" | "AUTOMATIC",
  ) => {
    try {
      if (!account?.address) {
        sileo.error({ title: "Please connect wallet first" });
        return;
      }
      setIsSubscribing(true);
      console.log(`Step 1: Requesting ${mode} subscription...`);

      // 1. Initial Request (Will return 402 Payment Required)
      let response = await fetch("/api/kite/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userAddress: account.address, mode }),
      });

      // 2. Intercept x402 Payment Required
      if (response.status === 402) {
        const errorData = await response.json();
        console.warn(
          `Step 2: Received 402 Payment Required from Backend. Info:`,
          errorData.payment,
        );

        // 3. Trigger Wallet Signature and settle via a Promise to show loading toast
        const paymentPromise = new Promise(async (resolve, reject) => {
          try {
            const messageToSign = `Approve x402 Payment Authorization\n\nAmount: $${errorData.payment.amount}\nPayee: ${errorData.payment.payee}\nReason: ${errorData.payment.reason}`;
            let signature;
            try {
              signature = await account.signMessage({ message: messageToSign });
            } catch (signError) {
              return reject(new Error("User rejected the payment signature."));
            }

            const paymentPayload = JSON.stringify({
              signature: signature,
              amount: errorData.payment.amount,
              payee: errorData.payment.payee,
            });

            const signedToken =
              typeof window !== "undefined"
                ? btoa(paymentPayload)
                : Buffer.from(paymentPayload).toString("base64");

            console.log(
              "Step 3: Signature generated. Resending request with X-Payment header...",
            );

            // 4. Resend request with X-Payment header attached
            const settleResponse = await fetch("/api/kite/subscribe", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Payment": signedToken,
              },
              body: JSON.stringify({ userAddress: account.address, mode }),
            });

            if (!settleResponse.ok) {
              return reject(
                new Error("Subscription failed even after payment."),
              );
            }

            const data = await settleResponse.json();
            resolve(data);
          } catch (error) {
            reject(error);
          }
        });

        sileo.promise(paymentPromise, {
          loading: {
            title: "x402 Payment Required",
            description: `Awaiting wallet signature for ${errorData.payment.reason.toLowerCase()}...`,
            fill: "#f3f4f6",
            styles: { title: "text-orange!", description: "text-black/75!" },
          },
          success: (data: any) => ({
            title: "Subscription Active",
            description: data.message,
            fill: "#f3f4f6",
            styles: { title: "text-green!", description: "text-black/75!" },
          }),
          error: (err: any) => ({
            title: "Subscription Failed",
            description: err.message || "Failed to complete x402 payment.",
            fill: "#f3f4f6",
            styles: { title: "text-red!", description: "text-black/75!" },
          }),
        });

        await paymentPromise;
        setShowProtectModal(false);
      } else if (!response.ok) {
        throw new Error("Subscription failed.");
      } else {
        // Handle cases where no payment was required (e.g. valid free token)
        const data = await response.json();
        sileo.success({
          title: "Subscription Active",
          description: data.message,
          duration: 4500,
          fill: "#f3f4f6",
          styles: { title: "text-green!", description: "text-black/75!" },
        });
        setShowProtectModal(false);
      }
    } catch (error: any) {
      console.error(error);
      if (
        !error.message?.includes("x402 payment") &&
        !error.message?.includes("User rejected")
      ) {
        sileo.error({
          title: "Subscription Failed",
          fill: "#f3f4f6",
          styles: {
            title: "text-red!",
            description: "text-black/75!",
          },
        });
      }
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

    sileo.warning({
      title: "Remove Guardian",
      description: "Are you sure you want to remove this guardian?",
      fill: "#f3f4f6",
      styles: { title: "text-yellow!", description: "text-black/75!" },
      button: {
        title: "Accept",
        onClick: async () => {
          try {
            const message = `Approve removing guardian ${guardianId}`;
            const signature = await account.signMessage({ message });

            await dashboardService.removeGuardian(guardianId, {
              walletAddress: account.address,
              signature,
              message,
            });

            if (account?.address) {
              await fetchDashboardData(account.address);
            }
            sileo.success({
              title: "Guardian Removed",
              description: "The guardian has been successfully deleted.",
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
      className={`${sizeClass} object-contain rounded-full`}
    />
  );

  return (
    <div className="flex flex-col flex-1 h-full overflow-hidden space-y-4 p-1 ">
      {activeTab === "positions" && account && (
        <>
          {/* Stats Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 sm:gap-3">
            <div className="bg-linear-to-br  from-orange-50 to-orange-100 p-4 rounded-3xl border border-orange-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">
                  Total Collateral
                </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="200"
                  height="200"
                  viewBox="0 0 24 24"
                  fill="#000000"
                  className="w-5 h-5 hidden sm:block">
                  <g fill="none" fillRule="evenodd">
                    <path d="M24 0v24H0V0h24ZM12.593 23.258l-.011.002l-.071.035l-.02.004l-.014-.004l-.071-.035c-.01-.004-.019-.001-.024.005l-.004.01l-.017.428l.005.02l.01.013l.104.074l.015.004l.012-.004l.104-.074l.012-.016l.004-.017l-.017-.427c-.002-.01-.009-.017-.017-.018Zm.265-.113l-.013.002l-.185.093l-.01.01l-.003.011l.018.43l.005.012l.008.007l.201.093c.012.004.023 0 .029-.008l.004-.014l-.034-.614c-.003-.012-.01-.02-.02-.022Zm-.715.002a.023.023 0 0 0-.027.006l-.006.014l-.034.614c0 .012.007.02.017.024l.015-.002l.201-.093l.01-.008l.004-.011l.017-.43l-.003-.012l-.01-.01l-.184-.092Z"></path>
                    <path
                      fill="#555555"
                      d="M11.298 2.195a2 2 0 0 1 1.404 0l7 2.625A2 2 0 0 1 21 6.693v5.363a9 9 0 0 1-4.975 8.05l-3.354 1.676a1.5 1.5 0 0 1-1.342 0l-3.354-1.677A9 9 0 0 1 3 12.055V6.694A2 2 0 0 1 4.298 4.82l7-2.625ZM13 11.732A2 2 0 0 0 12 8a2 2 0 0 0-1 3.732V15a1 1 0 1 0 2 0v-3.268Z"></path>
                  </g>
                </svg>
              </div>
              <p className="text-2xl font-bold text-gray-900">
                {formatUSD(totalCollateralValue)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Across{" "}
                {selectedChain === "All Networks"
                  ? "all protocols"
                  : selectedChain}
              </p>
            </div>

            <div className="bg-linear-to-br from-red-50 to-red-100 p-4 rounded-3xl border border-red-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">
                  Total Borrowed
                </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="200"
                  height="200"
                  viewBox="0 0 750 710"
                  className="w-5 h-5 hidden sm:block">
                  <path
                    fill="#555555"
                    d="M713 39q11-3 20 4t8 18v369q0 8-4 14t-12 9q-58 17-116 18t-116-5t-116-18t-116-18t-116-7t-116 16q-11 3-20-5t-9-18V48q0-18 16-23Q74 8 132 6t116 6t117 17l116 18q57 9 116 7t116-15zM371 355q17 0 32-9t26-25t18-37t6-45t-6-45t-18-37t-26-25t-32-9t-32 9t-27 25t-17 37l-7 45q-4 24 7 45t17 37t27 25t32 9z"></path>
                </svg>
              </div>
              <p className="text-2xl font-bold text-gray-900">
                {formatUSD(totalDebtValue)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Across{" "}
                {selectedChain === "All Networks"
                  ? "all protocols"
                  : selectedChain}
              </p>
            </div>

            <div className="bg-linear-to-br col-span-2 sm:col-span-1 from-purple-50 to-purple-100 p-4 rounded-3xl border border-purple-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">
                  Active Positions
                </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="200"
                  height="200"
                  viewBox="0 0 512 512"
                  className="w-5 h-5 hidden sm:block">
                  <path
                    fill="#555555"
                    d="M256 17.108c-75.73 0-137.122 61.392-137.122 137.122c.055 23.25 6.022 46.107 11.58 56.262L256 494.892l119.982-274.244h-.063a137.131 137.131 0 0 0 17.202-66.418C393.122 78.5 331.73 17.108 256 17.108zm0 68.56a68.56 68.56 0 0 1 68.56 68.562A68.56 68.56 0 0 1 256 222.79a68.56 68.56 0 0 1-68.56-68.56A68.56 68.56 0 0 1 256 85.67z"></path>
                </svg>
              </div>
              <div className="flex items-center gap-2">
                <p className="text-2xl font-bold text-gray-900">
                  {filteredPositions.length}
                </p>
                <p className="text-xs text-gray-500">
                  {"("}
                  {
                    filteredPositions.filter(
                      (p: ProtocolPosition) => p.status === "PROTECTED",
                    ).length
                  }{" "}
                  protected{")"}
                </p>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Across{" "}
                {selectedChain === "All Networks"
                  ? "all protocols"
                  : selectedChain}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full">
            {/* PROTOCOL DROPDOWN */}
            <div className="relative w-full max-w-46">
              <button
                onClick={() =>
                  setIsProtocolDropdownOpen(!isProtocolDropdownOpen)
                }
                disabled={!account}
                className={`flex w-full items-center gap-2 bg-white border border-gray-200 rounded-full p-3 shadow-xs transition-all duration-200 justify-center hover:bg-gray-50 cursor-pointer ${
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
          <div className="flex-1 min-h-0 flex flex-col bg-white/70 backdrop-blur-xl rounded-4xl shadow-sm border border-white/20">
            <div className="px-4 py-3 bg-linear-to-r rounded-t-3xl from-gray-50 to-gray-100 border-b border-gray-200 flex items-center justify-between">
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

            <div className="flex flex-col flex-1 min-h-0 space-y-2 overflow-y-auto p-2">
              {loading ? (
                <div className="flex-1 flex items-center justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500"></div>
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
                                  className="w-4 h-4 object-contain"
                                />
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>
                              )}
                              {position.chain}
                            </p>
                          </div>
                          <span
                            className={`ms-auto px-3 py-1 text-xs font-semibold rounded-full ${getStatusColor(
                              position.status,
                            )}`}>
                            {position.status}
                          </span>
                        </div>
                        <hr className="w-full h-px bg-gray-200 my-4" />
                        <div className="grid grid-cols-2 md:grid-cols-5 lg:grid-cols-6 gap-3 text-sm text-center items-start">
                          <div className="flex flex-col gap-1.5">
                            <p className="text-gray-500 text-xs">Collateral</p>
                            <div className="flex gap-1 mx-auto">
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
                            <span className="flex text-xs text-gray-950 border-t border-gray-100 pt-1 justify-center">
                              {"≈ "}
                              {formatUSD(position.totalCollateral)}
                            </span>
                          </div>
                          <div className="flex flex-col gap-1.5">
                            <p className="text-gray-500 text-xs">Borrowed</p>
                            <div className="flex gap-1 mx-auto">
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
                            <span className="text-xs text-red-600 border-t border-gray-100 pt-1  block  justify-center">
                              {"≈ "}
                              {formatUSD(position.totalDebt)}
                            </span>
                          </div>
                          <div className="flex flex-col gap-1.5">
                            <p className="text-gray-500 text-xs">Net APY</p>
                            <p
                              className={`font-bold text-xl ${
                                position.netAPY < 0
                                  ? "text-red-500"
                                  : "text-green-600"
                              }`}>
                              {formatNumber(position.netAPY)}%
                            </p>
                            <span className="text-xs text-gray-400">
                              Yield - Cost
                            </span>
                          </div>{" "}
                          <div className="flex flex-col gap-1.5">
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
                            <span className="text-xs text-gray-400">
                              Liquidation at 1.0
                            </span>
                          </div>
                          <div className="flex flex-col gap-1.5">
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
                                setShowProtectModal(true);
                              }}
                              disabled={
                                isSubscribing &&
                                selectedPosition === position.id
                              }
                              className={`cursor-pointer px-3 py-1.5 rounded-3xl text-xs font-semibold transition-all duration-300 bg-linear-to-r from-green-500 to-green-600 text-white hover:from-green-600 hover:to-green-700 hover:scale-105 shadow-md`}>
                              {isSubscribing && selectedPosition === position.id
                                ? "Waiting..."
                                : "Protect"}
                            </button>

                            <button
                              onClick={() => {
                                setSelectedPosition(position.id);
                                setShowDetailsModal(true);
                              }}
                              className="px-3 py-1.5 rounded-3xl text-xs font-semibold transition-all duration-300 cursor-pointer bg-linear-to-r from-orange-500 to-red-600 text-white hover:from-orange-600 hover:to-red-700 hover:scale-105 shadow-md">
                              Details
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
          <div className="flex  items-end gap-2 w-full">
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
            <a
              href="https://t.me/Pulsar_Protocol"
              target="_blank"
              rel="noopener noreferrer"
              className="flex p-3 self-start items-center gap-2 bg-white text-gray-600 rounded-3xl text-sm font-medium border border-gray-200 shadow-xs hover:bg-gray-50 transition-all duration-200 transform hover:scale-105">
              <svg
                className="w-5 h-5 text-[#24A1DE]"
                fill="currentColor"
                viewBox="0 0 24 24">
                <path d="M12 2C6.477 2 2 6.477 2 12c0 5.523 4.477 10 10 10s10-4.477 10-10c0-5.523-4.477-10-10-10zm5.891 6.146l-1.897 8.943c-.144.634-.519.789-1.05.492l-2.887-2.126-1.392 1.339c-.154.154-.284.284-.582.284l.207-2.937 5.344-4.828c.232-.207-.051-.322-.36-.117l-6.605 4.156-2.846-.889c-.619-.193-.631-.619.129-.916l11.127-4.29c.515-.193.966.115.708.884z" />
              </svg>
              Notifications
            </a>
          </div>
          <div className="flex flex-col flex-1 min-h-0 bg-white/70 backdrop-blur-xl rounded-3xl shadow-sm border border-white/20 overflow-hidden">
            <div className="px-4 py-3 bg-linear-to-r from-gray-50 to-gray-100 border-b border-gray-200">
              <h3 className="text-base font-semibold text-gray-900">
                Saved Guardians
              </h3>
            </div>

            <div className="flex h-full overflow-y-scroll">
              {loading ? (
                <div className="flex w-full h-full items-center justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500"></div>
                </div>
              ) : strategies.length > 0 ? (
                <div className="grid sm:grid-cols-2 gap-3 p-2 w-full h-full">
                  {strategies.map((strategy: Strategy) => (
                    <div
                      key={strategy.id}
                      className="mb-auto bg-white/40 backdrop-blur-md p-4 rounded-3xl border border-white/50 shadow-sm hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] hover:bg-white/50 transition-all duration-200 hover:border-orange-300/50">
                      <div className="flex items-start justify-between gap-1 mb-3">
                        <div className="grid w-full items-center gap-1 text-md border-b pb-2">
                          <h4 className="text-xl text-gray-900">
                            {strategy.strategyType}
                          </h4>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-xl font-medium text-${
                                strategy.thermometer === "Conservative"
                                  ? "green"
                                  : strategy.thermometer === "Proactive"
                                    ? "orange"
                                    : "red"
                              }-600`}>
                              {strategy.thermometer}
                            </span>
                            <h4 className="font-semibold text-gray-700 border py-1 px-3 rounded-4xl border-gray-100 bg-gray-50 me-auto">
                              {strategy.strategyCondition}
                            </h4>
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveGuardian(strategy.id)}
                          className="cursor-pointer hover:bg-gray-100 p-1.5 rounded-full transition-colors active:scale-95">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="200"
                            height="200"
                            viewBox="0 0 14 14"
                            className="w-3 h-3 text-red-500">
                            <path
                              fill="currentColor"
                              fillRule="evenodd"
                              d="M1.707.293A1 1 0 0 0 .293 1.707L5.586 7L.293 12.293a1 1 0 1 0 1.414 1.414L7 8.414l5.293 5.293a1 1 0 0 0 1.414-1.414L8.414 7l5.293-5.293A1 1 0 0 0 12.293.293L7 5.586z"
                              clipRule="evenodd"></path>
                          </svg>
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs text-center mb-3">
                        <div>
                          <p className="text-gray-500">S. Rate</p>
                          <p className="font-semibold text-green-600">
                            {strategy.uptime}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-500">Strategy</p>
                          <p className="font-semibold text-gray-900">
                            {strategy.category || "Static"}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-500">Protocols</p>
                          <p className="font-semibold text-gray-900">
                            {strategy.protocolsCount || 1} Position
                            {strategy.protocolsCount &&
                            strategy.protocolsCount > 1
                              ? "s"
                              : ""}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          setEditingGuardianId(strategy.id);
                          setNewGuardianModal(true);
                        }}
                        className="w-full bg-linear-to-r from-orange-500 to-red-600 text-white py-2 rounded-3xl text-sm font-semibold hover:from-orange-600 hover:to-red-700 transition-all duration-200 hover:scale-[101%]  cursor-pointer shadow-sm">
                        Edit Guardian
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-500">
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
          onClose={() => setShowProtectModal(false)}
          onProtect={(mode) => {
            handleProtectMode(activePositionObj.id, mode);
            setShowProtectModal(false);
          }}
          isSubscribing={isSubscribing}
        />
      )}
    </div>
  );
}
