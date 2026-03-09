import { ProtocolPosition, Strategy } from "../../types/types";

interface ProtectModalProps {
  position: ProtocolPosition;
  strategies: Strategy[];
  onClose: () => void;
  onProtect: (mode: "MANUAL" | "AUTOMATIC") => void;
  isSubscribing: boolean;
}

export function ProtectModal({
  position,
  strategies,
  onClose,
  onProtect,
  isSubscribing,
}: ProtectModalProps) {
  // We can render some default strategies if user has no saved guardians yet
  // However, we now display the user's actual strategies.

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center z-50 p-4">
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-md"
        onClick={!isSubscribing ? onClose : undefined}
      />
      <div className="bg-white border-t-5 grid gap-6 border-orange-400 rounded-4xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative z-50 overflow-hidden animate-in fade-in zoom-in duration-300 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-start border border-gray-100 rounded-3xl bg-gray-50/50">
          <div className="flex items-center gap-2">
            <div className="p-4 items-center">
              <img
                src={position.protocolLogo || "/globe.svg"}
                alt={position.protocol}
                className="w-12 h-12 object-contain"
              />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-gray-900">
                Protect Position
              </h3>
              <p className="text-sm font-medium text-gray-500">
                Select Guardian for {position.protocol}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <h4 className="text-sm font-bold text-gray-700 uppercase tracking-wider pb-2 border-b border-gray-100">
            Available Guardians
          </h4>

          {strategies.length > 0 ? (
            strategies.map((g, i) => (
              <div
                key={i}
                className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-3xl border border-gray-100 hover:border-orange-300 transition-all hover:shadow-md bg-white">
                <div className="mb-3 sm:mb-0">
                  <p className="font-bold text-gray-900">{g.strategyType}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <p
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full inline-block ${
                        g.thermometer === "Conservative"
                          ? "bg-green-50 text-green-600"
                          : g.thermometer === "Proactive"
                            ? "bg-orange-50 text-orange-600"
                            : "bg-red-50 text-red-600"
                      }`}>
                      {g.category}
                    </p>
                    <p className="text-xs font-semibold px-2 py-0.5 rounded-full inline-block bg-gray-50 text-gray-600">
                      {g.strategyCondition}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                  <button
                    onClick={() => onProtect("MANUAL")}
                    disabled={isSubscribing}
                    className="flex-1 sm:flex-none cursor-pointer px-4 py-2 rounded-2xl text-xs font-semibold transition-all duration-300 bg-gray-100 text-gray-700 hover:bg-gray-200 shadow-sm border border-gray-200">
                    Manual ($5)
                  </button>
                  <button
                    onClick={() => onProtect("AUTOMATIC")}
                    disabled={isSubscribing}
                    className="flex-1 sm:flex-none cursor-pointer px-4 py-2 rounded-2xl text-xs font-semibold transition-all duration-300 bg-linear-to-r from-orange-500 to-red-600 text-white hover:from-orange-600 hover:to-red-700 shadow-sm">
                    Auto (0.5%)
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="text-center p-6 text-gray-500 bg-gray-50 rounded-3xl border border-gray-100">
              <p>No guardians configured yet.</p>
              <p className="text-xs mt-1">
                Please add a New Guardian from the Dashboard.
              </p>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-gray-400 mt-2">
          {isSubscribing
            ? "Processing subscription..."
            : "Powered by Kite Agent Passport (x402)"}
        </p>
      </div>

      <button
        onClick={onClose}
        disabled={isSubscribing}
        className="mt-6 p-4 bg-white rounded-full shadow-2xl z-50 hover:scale-110 active:scale-95 transition-all text-gray-400 hover:text-gray-600 cursor-pointer border border-gray-100 animate-in fade-in slide-in-from-bottom-8 duration-500">
        <svg
          className="w-6 h-6"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2.5}
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>
  );
}
