import { useState, useEffect, useMemo } from "react";
import { useActiveAccount } from "thirdweb/react";
import { dashboardService } from "../../services/dashboardService";
import { sileo } from "sileo";
import { useDashboardStore } from "../../store/useDashboardStore";

const EXECUTION_DESCRIPTIONS: Record<string, string> = {
  manual:
    "Manual execution carries a monthly fee of $5 USD. You will be notified when your threshold is reached.",
  automatic:
    "Automatic execution is free to set up. A 0.5% fee is deducted from the liquidation penalty avoided.",
};

interface SavedGuardiansModalProps {
  guardianId?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function SavedGuardiansModal({
  guardianId,
  onClose,
  onConfirm,
}: SavedGuardiansModalProps) {
  const account = useActiveAccount();
  const { strategies: hubGuardians, dbStrategies } = useDashboardStore();

  const [guardianForm, setGuardianForm] = useState({
    healthFactor: 1.1,
    authMode: "manual" as "manual" | "automatic",
    strategyMode: "static" as "static" | "predictive",
    selectedStrategy: "", // This will now hold the DB ID directly (e.g. "S1_static_deleverage")
  });
  const [isStrategyDropdownOpen, setIsStrategyDropdownOpen] = useState(false);
  const [isSigning, setIsSigning] = useState(false);

  // Source of truth: filter DB strategies (Memoized to prevent infinite loops)
  const allowedStrategies = useMemo(
    () =>
      (dbStrategies || []).map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        dynamic: s.type === "dynamic",
        requiresWalletFunds: s.requires_wallet_funds,
      })),
    [dbStrategies],
  );

  const staticStrategies = useMemo(
    () => allowedStrategies.filter((s) => !s.dynamic),
    [allowedStrategies],
  );
  const dynamicStrategies = useMemo(
    () => allowedStrategies.filter((s) => s.dynamic),
    [allowedStrategies],
  );

  const flashloanStrategies = useMemo(
    () => allowedStrategies.filter((s) => !s.requiresWalletFunds),
    [allowedStrategies],
  );

  useEffect(() => {
    if (guardianId && hubGuardians.length > 0 && allowedStrategies.length > 0) {
      const existing = hubGuardians.find((g) => g.id === guardianId);
      if (existing) {
        // Extract HF from condition string (e.g. "HF < 1.1")
        const hfMatch = existing.strategyCondition?.match(/[\d.]+/);
        const hf = hfMatch ? parseFloat(hfMatch[0]) : 1.1;

        // Try to find the matching DB strategy ID
        const matchedStrategy = allowedStrategies.find(
          (s) =>
            s.name === existing.strategyType || s.id === existing.strategyId,
        );

        const newMode = matchedStrategy?.dynamic ? "predictive" : "static";
        const newStrategy = matchedStrategy?.id || "";
        const newAuthMode =
          existing.mode === "Automatic" ? "automatic" : "manual";

        // Only update if state actually changed to avoid redundant cycles
        setGuardianForm((prev) => {
          if (
            prev.healthFactor === hf &&
            prev.authMode === newAuthMode &&
            prev.strategyMode === newMode &&
            prev.selectedStrategy === newStrategy
          ) {
            return prev;
          }
          return {
            healthFactor: hf,
            authMode: newAuthMode,
            strategyMode: newMode,
            selectedStrategy: newStrategy,
          };
        });
      }
    }
  }, [guardianId, hubGuardians, allowedStrategies]);

  const handleApprove = async () => {
    if (!account) {
      sileo.error({ title: "Please connect your wallet first." });
      return;
    }

    if (!guardianForm.selectedStrategy) {
      sileo.error({ title: "Please select a strategy." });
      return;
    }

    setIsSigning(true);
    try {
      const selectedStrategy = allowedStrategies.find(
        (s) => s.id === guardianForm.selectedStrategy,
      );
      const message = `Approve ${guardianId ? "editing" : "adding"} guardian with strategy ${selectedStrategy?.name || guardianForm.selectedStrategy} and threshold ${guardianForm.healthFactor}`;
      const signature = await account.signMessage({ message });

      const payload = {
        address: account.address,
        guardian: {
          mode: guardianForm.authMode,
          strategyId: guardianForm.selectedStrategy,
          healthFactorTrigger: parseFloat(guardianForm.healthFactor.toString()),
        },
        signature,
        message,
      };

      if (guardianId) {
        await dashboardService.updateGuardian({
          ...payload,
          guardianId,
        });
      } else {
        await dashboardService.addGuardian(payload);
      }

      sileo.success({
        title: guardianId ? "Guardian Updated" : "Guardian Created",
        description: `Your guardian has been successfully ${guardianId ? "updated" : "added"} to the hub.`,
        fill: "#f3f4f6",
        styles: { title: "text-green!", description: "text-black/75!" },
      });

      onConfirm();
    } catch (e) {
      console.error(e);
      sileo.error({
        title: guardianId
          ? "Failed to update guardian"
          : "Failed to add guardian",
        fill: "#f3f4f6",
        styles: { title: "text-red!" },
      });
    } finally {
      setIsSigning(false);
    }
  };

  const strategies =
    guardianForm.strategyMode === "static"
      ? staticStrategies
      : dynamicStrategies;

  const currentStrategy = allowedStrategies.find(
    (s) => s.id === guardianForm.selectedStrategy,
  );
  const selectedStrategyName = currentStrategy?.name || "Select Strategy";
  const selectedStrategyDescription = currentStrategy?.description;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="bg-white rounded-[2.5rem] max-w-md w-full shadow-2xl relative z-50 max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300">
        <div className="p-6 sm:pb-6 sm:p-8 overflow-y-auto flex-1">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-2xl font-bold text-gray-900">
              {guardianId ? "Edit Guardian" : "New Guardian"}
            </h3>
            <button
              onClick={onClose}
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

          <div className="space-y-6">
            {!guardianId ? (
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Execution
                </label>
                <div className="grid grid-cols-2 gap-2 bg-gray-50 p-1 rounded-3xl border border-gray-200">
                  <button
                    onClick={() =>
                      setGuardianForm((prev) => ({
                        ...prev,
                        authMode: "manual",
                      }))
                    }
                    className={`px-4 py-2 rounded-2xl text-sm font-medium transition-all ${
                      guardianForm.authMode === "manual"
                        ? "bg-white text-orange-600 shadow-sm"
                        : "text-gray-500 hover:text-gray-700"
                    }`}>
                    Manual
                  </button>
                  <button
                    disabled
                    onClick={() =>
                      setGuardianForm((prev) => ({
                        ...prev,
                        authMode: "automatic",
                      }))
                    }
                    className={`px-4 py-2 rounded-2xl text-sm font-medium transition-all ${
                      guardianForm.authMode === "automatic"
                        ? "bg-white text-orange-600 shadow-sm"
                        : "text-gray-500 hover:text-gray-700"
                    }`}>
                    Automatic
                  </button>
                </div>

                <div className="mt-2 bg-orange-50/50 rounded-2xl p-3 border border-orange-100">
                  <p className="text-xs text-gray-600 leading-relaxed">
                    {EXECUTION_DESCRIPTIONS[guardianForm.authMode]}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-3xl border border-gray-100">
                <span className="text-[10px] font-bold text-gray-600 uppercase tracking-widest">
                  Execution Mode
                </span>
                <span className="px-3 py-1 bg-white border border-gray-200 rounded-full text-xs font-bold text-orange-600 shadow-xs uppercase tracking-tight">
                  {guardianForm.authMode}
                </span>
              </div>
            )}
            {!guardianId ? (
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Strategy
                </label>
                {/* 
                <div className="grid grid-cols-2 gap-2 bg-gray-50 p-1 rounded-3xl border border-gray-200">
                  <button
                    onClick={() =>
                      setGuardianForm((prev) => ({
                        ...prev,
                        strategyMode: "static",
                        selectedStrategy: "",
                      }))
                    }
                    className={`px-4 py-2 rounded-2xl text-sm font-medium transition-all ${
                      guardianForm.strategyMode === "static"
                        ? "bg-white text-orange-600 shadow-sm"
                        : "text-gray-500 hover:text-gray-700"
                    }`}>
                    Static
                  </button>
                  <button
                    onClick={() =>
                      setGuardianForm((prev) => ({
                        ...prev,
                        strategyMode: "predictive",
                        selectedStrategy: "",
                      }))
                    }
                    className={`px-4 py-2 rounded-2xl text-sm font-medium transition-all ${
                      guardianForm.strategyMode === "predictive"
                        ? "bg-white text-orange-600 shadow-sm"
                        : "text-gray-500 hover:text-gray-700"
                    }`}>
                    Dynamic
                  </button>
                </div>

                <div className="relative mt-3">
                  <button
                    onClick={() =>
                      setIsStrategyDropdownOpen(!isStrategyDropdownOpen)
                    }
                    className="w-full flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-gray-700 hover:bg-gray-100 transition-colors focus:ring-2 focus:ring-orange-500/20 active:bg-gray-200 cursor-pointer">
                    <span className="truncate">{selectedStrategyName}</span>
                    <svg
                      className={`w-5 h-5 text-gray-400 transition-transform ${
                        isStrategyDropdownOpen ? "rotate-180" : ""
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>

                  {isStrategyDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setIsStrategyDropdownOpen(false)}
                      />
                      <div className="absolute z-20 w-full mt-1 bg-white border border-gray-100 rounded-2xl shadow-xl max-h-60 overflow-y-auto animate-in fade-in zoom-in-95 duration-100">
                        {strategies.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => {
                              setGuardianForm((prev) => ({
                                ...prev,
                                selectedStrategy: s.id,
                              }));
                              setIsStrategyDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 text-sm hover:bg-orange-50 transition-colors flex items-center justify-between cursor-pointer ${
                              guardianForm.selectedStrategy === s.id
                                ? "text-orange-600 bg-orange-50 font-medium"
                                : "text-gray-700"
                            }`}>
                            {s.name}
                            {guardianForm.selectedStrategy === s.id && (
                              <svg
                                className="w-4 h-4 text-orange-600"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor">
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
                    </>
                  )}
                </div> 
                */}

                {/* New Flashloan-only dropdown */}
                <div className="relative mt-3">
                  <button
                    onClick={() =>
                      setIsStrategyDropdownOpen(!isStrategyDropdownOpen)
                    }
                    className="w-full flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-gray-700 hover:bg-gray-100 transition-colors focus:ring-2 focus:ring-orange-500/20 active:bg-gray-200 cursor-pointer">
                    <span className="truncate">{selectedStrategyName}</span>
                    <svg
                      className={`w-5 h-5 text-gray-400 transition-transform ${
                        isStrategyDropdownOpen ? "rotate-180" : ""
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>

                  {isStrategyDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setIsStrategyDropdownOpen(false)}
                      />
                      <div className="absolute z-20 w-full mt-1 bg-white border border-gray-100 rounded-2xl shadow-xl max-h-60 overflow-y-auto animate-in fade-in zoom-in-95 duration-100">
                        {flashloanStrategies.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => {
                              setGuardianForm((prev) => ({
                                ...prev,
                                selectedStrategy: s.id,
                              }));
                              setIsStrategyDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 text-sm hover:bg-orange-50 transition-colors flex items-center justify-between cursor-pointer ${
                              guardianForm.selectedStrategy === s.id
                                ? "text-orange-600 bg-orange-50 font-medium"
                                : "text-gray-700"
                            }`}>
                            {s.name}
                            {guardianForm.selectedStrategy === s.id && (
                              <svg
                                className="w-4 h-4 text-orange-600"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor">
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
                    </>
                  )}
                </div>

                {guardianForm.selectedStrategy &&
                  selectedStrategyDescription && (
                    <div className="mt-2 bg-orange-50/50 rounded-2xl p-3 border border-orange-100">
                      <p className="text-xs text-gray-600 leading-relaxed">
                        {selectedStrategyDescription}
                      </p>
                    </div>
                  )}
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-3xl border border-gray-100">
                  <span className="text-[10px] font-bold text-gray-600 uppercase tracking-widest">
                    Strategy
                  </span>
                  <span
                    className={`px-3 py-1 bg-white border border-gray-200 rounded-full text-xs font-bold  shadow-xs uppercase tracking-tight ${
                      guardianForm.strategyMode === "predictive"
                        ? "bg-white text-orange-600 border-orange-100"
                        : "bg-white text-gray-600 border-gray-200"
                    }`}>
                    {guardianForm.strategyMode === "predictive"
                      ? "Dynamic"
                      : "Static"}
                  </span>
                </div>
                <div className="flex flex-col items-start justify-between p-4 bg-gray-50 rounded-3xl border border-gray-100">
                  <h4 className="text-sm font-bold text-gray-800 uppercase tracking-tight">
                    {selectedStrategyName}
                  </h4>
                  {selectedStrategyDescription && (
                    <p className="text-sm text-gray-500 leading-tight mt-1">
                      {selectedStrategyDescription}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="pt-1">
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                  Trigger Threshold
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                      guardianForm.healthFactor < 1.2
                        ? "bg-red-50 text-red-600 border-red-200"
                        : guardianForm.healthFactor < 1.5
                          ? "bg-orange-50 text-orange-600 border-orange-200"
                          : "bg-green-50 text-green-600 border-green-200"
                    }`}>
                    {guardianForm.healthFactor < 1.2
                      ? "Critical"
                      : guardianForm.healthFactor < 1.5
                        ? "Proactive"
                        : "Conservative"}
                  </span>
                </label>
                <span
                  className={`text-sm font-bold ${
                    guardianForm.healthFactor < 1.2
                      ? "text-red-600"
                      : guardianForm.healthFactor < 1.5
                        ? "text-orange-600"
                        : "text-green-600"
                  }`}>
                  HF: {guardianForm.healthFactor.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="1.00"
                max="5.00"
                step="0.01"
                value={guardianForm.healthFactor}
                onChange={(e) =>
                  setGuardianForm((prev) => ({
                    ...prev,
                    healthFactor: parseFloat(e.target.value),
                  }))
                }
                className={`w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer ${
                  guardianForm.healthFactor < 1.2
                    ? "accent-red-500"
                    : guardianForm.healthFactor < 1.5
                      ? "accent-orange-500"
                      : "accent-green-500"
                }`}
              />
              <div className="flex justify-between text-xs text-gray-400 mt-1">
                <span>1.00</span>
                <span>5.00</span>
              </div>
            </div>

            <button
              onClick={handleApprove}
              disabled={isSigning || !guardianForm.selectedStrategy}
              className={`w-full py-3 rounded-3xl font-semibold transition-all duration-300 shadow-lg ${
                isSigning || !guardianForm.selectedStrategy
                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-linear-to-r from-orange-500 to-red-600 text-white hover:from-orange-600 hover:to-red-700 hover:scale-105"
              }`}>
              {isSigning
                ? "Processing..."
                : guardianId
                  ? "Update Guardian"
                  : "Add Guardian"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
