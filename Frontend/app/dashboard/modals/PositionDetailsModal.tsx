import { ProtocolPosition, Asset } from "../../types/types";
import TokenIcon from "../../components/icons/TokenIcon";

interface PositionDetailsModalProps {
  position: ProtocolPosition;
  onClose: () => void;
  formatUSD: (value: string | number) => string;
  formatNumber: (value: string | number) => string;
}

export function PositionDetailsModal({
  position,
  onClose,
  formatUSD,
  formatNumber,
}: PositionDetailsModalProps) {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center z-50 p-4">
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-md"
        onClick={onClose}
      />
      <div className="bg-white border-t-5 grid gap-8 border-orange-400 rounded-[2.5rem] p-6 pb-8 max-w-lg w-full shadow-2xl relative z-50 overflow-hidden animate-in fade-in zoom-in duration-300">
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
                {position.protocol}
              </h3>
              <div className="flex items-center gap-2 mt-0.5">
                {position.chainLogo && (
                  <img
                    src={position.chainLogo}
                    alt={position.chain}
                    className="w-4 h-4 object-contain"
                  />
                )}
                <p className="text-sm font-medium text-gray-500">
                  {position.chain} Network
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid pe-3 sm:pe-0 grid-cols-1 sm:grid-cols-2 gap-10  max-h-[400px] overflow-y-auto">
          <div>
            <h4 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
              Supplied
            </h4>
            <div className="space-y-3">
              {position.collateralAssets.map((asset: Asset, i: number) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-2 hover:bg-gray-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <TokenIcon
                      src={asset.icon}
                      symbol={asset.symbol}
                      className="w-8 h-8 rounded-full shadow-sm"
                    />
                    <div>
                      <p className="font-bold text-gray-900">{asset.symbol}</p>
                      <p className="text-xs text-gray-500">
                        Balance: {formatNumber(asset.amount)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-gray-900">
                      {formatUSD(asset.value)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="text-md text-end mt-2 pt-3 justify-end pe-2 border-t border-gray-100 flex gap-4">
              <span className="font-semibold text-gray-500">TOTAL</span>
              <span className="font-bold text-gray-900">
                {formatUSD(position.totalCollateral)}
              </span>
            </div>
          </div>
          <div>
            <h4 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-3 pb-2 border-b border-gray-100">
              Borrowed
            </h4>
            <div className="space-y-3">
              {position.borrowedAssets.map((asset: Asset, i: number) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-2 hover:bg-gray-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <TokenIcon
                      src={asset.icon}
                      symbol={asset.symbol}
                      className="w-8 h-8 rounded-full shadow-sm"
                    />
                    <div>
                      <p className="font-bold text-gray-900">{asset.symbol}</p>
                      <p className="text-xs text-gray-500">
                        Borrowed: {formatNumber(asset.amount)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-red-600">
                      -{formatUSD(asset.value)}
                    </p>
                    <p className="text-[10px] text-orange-500">APY: 4.5%</p>{" "}
                    {/* Mock APY for now */}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 pt-3 px-2 text-md border-t border-gray-100 flex justify-end gap-4">
              <span className="font-semibold text-gray-500">TOTAL</span>
              <span className="font-bold text-red-600">
                -{formatUSD(position.totalDebt)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-gray-50 rounded-3xl p-4 flex justify-evenly items-center text-sm">
          <div className="flex flex-col text-center">
            <span className="text-gray-500">Net APY</span>
            <span
              className={`font-bold text-lg ${
                position.netAPY < 0 ? "text-red-600" : "text-green-600"
              }`}>
              {formatNumber(position.netAPY)}%
            </span>
          </div>
          <div className="flex flex-col text-center">
            <span className="text-gray-500">Health Factor</span>
            <span
              className={`font-bold text-lg ${
                parseFloat(position.healthFactor) < 1.1
                  ? "text-red-600"
                  : "text-green-600"
              }`}>
              {formatNumber(position.healthFactor)}
            </span>
          </div>
        </div>
      </div>
      <button
        onClick={onClose}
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
