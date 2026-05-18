"use client";

import { GuardianAlert } from "./hooks/useGuardianAlert";

interface Props {
  alert: GuardianAlert;
  onDismiss: () => void;
  onReconfigure: () => void;
}

export default function GuardianAlertBanner({ alert, onDismiss, onReconfigure }: Props) {
  return (
    <div
      role="alert"
      className="
        flex items-start gap-3
        bg-amber-50 border border-amber-300
        rounded-2xl px-4 py-3
        text-sm text-amber-900
        shadow-sm
        animate-in fade-in slide-in-from-top-2 duration-300
      "
    >
      {/* Icon */}
      <span className="text-amber-500 text-lg leading-none mt-0.5" aria-hidden>
        ⚠️
      </span>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-amber-800 mb-0.5">
          Guardian strategy incompatible with your current Aave mode
        </p>
        <p className="text-amber-700 leading-snug">
          {alert.message}
        </p>
        {alert.lendingMode === "isolation" && (
          <p className="mt-1 text-amber-600 text-xs">
            Compatible strategies:{" "}
            <span className="font-medium">S2 — Flashloan Deleverage</span> and{" "}
            <span className="font-medium">S3 — Stablecoin Shield</span>.
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-1.5 shrink-0">
        <button
          onClick={onReconfigure}
          className="
            px-3 py-1.5 rounded-xl text-xs font-semibold
            bg-amber-500 text-white
            hover:bg-amber-600 active:scale-95
            transition-all duration-150
          "
        >
          Reconfigure
        </button>
        <button
          onClick={onDismiss}
          className="
            px-3 py-1.5 rounded-xl text-xs font-medium
            bg-white text-amber-700 border border-amber-300
            hover:bg-amber-50 active:scale-95
            transition-all duration-150
          "
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
