import { ProtocolPosition, Strategy } from "../../types/types";

interface ProtectModalProps {
  position: ProtocolPosition;
  strategies: Strategy[];
  positionGuardians: any[];
  onClose: () => void;
  onProtect: (
    guardianId: string,
    guardianName: string,
    threshold: string,
    mode: "MANUAL" | "AUTOMATIC",
  ) => void;
  onUnprotect: (
    guardianId: string,
    guardianName: string,
    threshold: string,
  ) => void;
  isSubscribing: boolean;
}

export function ProtectModal({
  position,
  strategies,
  positionGuardians,
  onClose,
  onProtect,
  onUnprotect,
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
      <div className="bg-white border-t-5  border-orange-400 rounded-[2.5rem] max-w-lg w-full shadow-2xl relative z-50 animate-in fade-in zoom-in duration-300 max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-6 sm:p-8 overflow-y-auto flex-1">
          <div className="flex justify-between items-start border border-gray-100 rounded-3xl bg-gray-50/50 mb-6">
            <div className="flex items-center gap-3">
              <div className="p-4 items-center">
                {/* Chain logo large (primary) with protocol logo as small badge */}
                <div className="relative w-12 h-12">
                  <img
                    src={position.chainLogo || "/globe.svg"}
                    alt={position.chain}
                    className="w-12 h-12 object-contain rounded-full"
                  />
                  <img
                    src={position.protocolLogo || "/globe.svg"}
                    alt={position.protocol}
                    className="absolute -bottom-1 -right-1 w-6 h-6 object-contain rounded-full border-2 border-white shadow-sm bg-white"
                  />
                </div>
              </div>
              <div>
                <h3 className="text-2xl font-bold text-gray-900">
                  Protect Position
                </h3>
                <p className="text-sm font-medium text-gray-500">
                  {position.chain} · {position.protocol}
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
                  className="flex flex-row items-start sm:items-center justify-between p-4 rounded-3xl border border-gray-100 hover:border-orange-300 transition-all hover:shadow-md bg-white">
                  <div className="grid w-full sm:mb-0">
                    <p className="font-bold text-gray-900">{g.strategyType}</p>
                    <div className="flex gap-1.5 items-center mt-2">
                      <div className="min-w-16">
                        <p className="text-[10px] justify-center flex font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 uppercase tracking-tight border border-orange-100">
                          {g.mode?.toUpperCase() === "MANUAL"
                            ? "MANUAL"
                            : "AUTO"}
                        </p>
                      </div>
                      {/* <div className="min-w-16">
                        <p className="text-[10px] justify-center font-semibold px-2 py-0.5 rounded-full flex bg-gray-50 text-gray-600 uppercase tracking-tight border border-gray-100">
                          {g.category}
                        </p>
                      </div> */}

                      <p
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex bg-gray-50 text-gray-600 ${
                          g.thermometer === "Conservative"
                            ? "bg-green-50 text-green-600"
                            : g.thermometer === "Proactive"
                              ? "bg-orange-50 text-orange-600"
                              : "bg-red-50 text-red-600"
                        }`}>
                        {g.strategyCondition}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center my-auto w-auto">
                    {(() => {
                      const isActive = positionGuardians.some(
                        (pg) =>
                          pg.id === g.id &&
                          (position.protocol
                            .toLowerCase()
                            .includes(pg.protocol.toLowerCase()) ||
                            pg.protocol
                              .toLowerCase()
                              .includes(position.protocol.toLowerCase())) &&
                          pg.chainId?.toString() ===
                            position.id.split("-").pop(),
                      );

                      return (
                        <button
                          onClick={() =>
                            isActive
                              ? onUnprotect(
                                  g.id,
                                  g.strategyType,
                                  g.strategyCondition,
                                )
                              : onProtect(
                                  g.id,
                                  g.strategyType,
                                  g.strategyCondition,
                                  (g.mode?.toUpperCase() as
                                    | "MANUAL"
                                    | "AUTOMATIC") || "MANUAL",
                                )
                          }
                          disabled={isSubscribing}
                          className={`relative inline-flex h-8 w-13 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500/20 ${
                            isActive
                              ? "bg-orange-500"
                              : "bg-gray-200 hover:bg-gray-300 cursor-pointer"
                          } disabled:opacity-80 disabled:cursor-not-allowed`}>
                          <span
                            className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${
                              isActive ? "translate-x-6" : "translate-x-1"
                            } shadow-sm`}
                          />
                        </button>
                      );
                    })()}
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

          <p className="text-center text-xs text-gray-400 mt-6">
            {isSubscribing
              ? "Processing subscription..."
              : "Powered by Kite Agent Passport (x402)"}
          </p>
        </div>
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
