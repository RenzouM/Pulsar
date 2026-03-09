import { ProtocolPosition } from "../../types/types";

interface PositionGuardiansModalProps {
  position: ProtocolPosition;
  onClose: () => void;
  onConfirm: () => void;
}

export function PositionGuardiansModal({
  position,
  onClose,
  onConfirm,
}: PositionGuardiansModalProps) {
  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="bg-white rounded-4xl p-8 max-w-md w-full shadow-2xl relative z-50">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-2xl font-bold text-gray-900">Remove Guardian</h3>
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

        <div className="space-y-4">
          <div className="bg-linear-to-br from-orange-50 to-red-50 p-6 rounded-3xl border border-orange-200">
            <p className="text-sm text-gray-600 mb-2">Current Position</p>
            <p className="text-2xl font-bold text-gray-900 mb-1">
              {position.protocol} ({position.chain})
            </p>
            <p className="text-sm text-gray-600">HF: {position.healthFactor}</p>
          </div>

          <div className="bg-blue-50 p-4 rounded-3xl border border-blue-200">
            <p className="text-sm text-gray-700">
              Removing your guardian allows your position to be liquidated.
            </p>
          </div>

          <button
            onClick={onConfirm}
            className="w-full bg-linear-to-r from-orange-500 to-red-600 text-white py-3 rounded-3xl font-semibold hover:from-orange-600 hover:to-red-700 transition-all duration-300 hover:scale-105 shadow-lg">
            Remove Guardian
          </button>
        </div>
      </div>
    </div>
  );
}
