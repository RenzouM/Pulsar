import { useState } from "react";
import { useActiveAccount } from "thirdweb/react";
import { dashboardService } from "../../services/dashboardService";
import { sileo } from "sileo";

const STATIC_STRATEGIES = [
  { id: "mean-reversion", name: "Mean Reversion (Collateral Boost)" },
  { id: "flashloan-deleverage", name: "Flashloan Deleverage (Autosave)" },
  { id: "stablecoin-shield", name: "Stablecoin Shield (Panic Button)" },
  { id: "debt-repayment", name: "Debt Repayment (Profit Taker)" },
  { id: "delta-neutralizer", name: "Delta Neutralizer (The Flip)" },
];

const DYNAMIC_STRATEGIES = [
  { id: "maverick-chaser", name: "Maverick Chaser (Momentum Switch)" },
];

const STRATEGY_DESCRIPTIONS: Record<string, string> = {
  "mean-reversion":
    "Buys the dip of your collateral asset to lower entry price.",
  "flashloan-deleverage":
    "Sells part of collateral to repay debt without external funds.",
  "stablecoin-shield":
    "Swaps volatile collateral to USDC/USDT to freeze value.",
  "debt-repayment": "Uses profits from other assets to pay down debt.",
  "delta-neutralizer":
    "Hedges price risk by balancing debt and collateral exposure.",
  "maverick-chaser":
    "Aggressively swaps to high-momentum assets to outpace debt growth.",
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
  const [guardianForm, setGuardianForm] = useState({
    healthFactor: 1.1,
    authMode: "manual" as "manual" | "automatic",
    strategyMode: "static" as "static" | "predictive",
    selectedStrategy: "mean-reversion",
  });
  const [isStrategyDropdownOpen, setIsStrategyDropdownOpen] = useState(false);
  const [isSigning, setIsSigning] = useState(false);

  const handleApprove = async () => {
    if (!account) {
      sileo.error({ title: "Please connect your wallet first." });
      return;
    }

    setIsSigning(true);
    try {
      const message = `Approve ${guardianId ? "editing" : "adding"} guardian with strategy ${guardianForm.selectedStrategy} and threshold ${guardianForm.healthFactor}`;
      const signature = await account.signMessage({ message });

      await dashboardService.addGuardian({
        guardianId: guardianId || undefined,
        walletAddress: account.address,
        positionId: "global-position",
        protocol: "General",
        network: "All",
        amountCollateral: "0",
        amountBorrowed: "0",
        healthFactor: guardianForm.healthFactor,
        condition: {
          mode: guardianForm.authMode,
          strategy:
            guardianForm.strategyMode === "static" ? "Static" : "Dinamic",
          strategyType: "emergency",
          healthFactorTrigger: guardianForm.healthFactor,
          action: "repay",
        },
        signature,
        message,
      });

      sileo.success({
        title: guardianId ? "Guardian Updated" : "Guardian Created",
        description: `Your guardian has been successfully ${guardianId ? "updated" : "added"}.`,
        fill: "#f3f4f6",
        styles: { title: "text-green!", description: "text-black/75!" },
      });

      onConfirm();
    } catch (e) {
      console.error(e);
      sileo.error({
        title: "Failed to add guardian",
        fill: "#f3f4f6",
        styles: { title: "text-red!" },
      });
    } finally {
      setIsSigning(false);
    }
  };

  const strategies =
    guardianForm.strategyMode === "static"
      ? STATIC_STRATEGIES
      : DYNAMIC_STRATEGIES;

  const selectedStrategyName =
    strategies.find((s) => s.id === guardianForm.selectedStrategy)?.name ||
    "Select Strategy";

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="bg-white rounded-4xl p-8 max-w-md w-full shadow-2xl relative z-50">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-2xl font-bold text-gray-900">New Guardian</h3>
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
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Strategy
            </label>
            <div className="grid grid-cols-2 gap-2 bg-gray-50 p-1 rounded-3xl border border-gray-200">
              <button
                onClick={() =>
                  setGuardianForm((prev) => ({
                    ...prev,
                    strategyMode: "static",
                    selectedStrategy: "mean-reversion",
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
                    selectedStrategy: "maverick-chaser",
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

            <div className="mt-2 bg-orange-50/50 rounded-2xl p-3 border border-orange-100">
              <p className="text-xs text-gray-600 leading-relaxed">
                {STRATEGY_DESCRIPTIONS[guardianForm.selectedStrategy] ||
                  "Select a strategy"}
              </p>
            </div>
          </div>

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
            disabled={isSigning}
            className="w-full py-3 rounded-3xl font-semibold transition-all duration-300 bg-linear-to-r from-orange-500 to-red-600 text-white hover:from-orange-600 hover:to-red-700 hover:scale-105 shadow-lg">
            {isSigning ? "Processing..." : "Approve"}
          </button>
        </div>
      </div>
    </div>
  );
}
