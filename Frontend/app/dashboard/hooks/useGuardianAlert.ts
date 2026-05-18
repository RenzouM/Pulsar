"use client";

import { useState, useEffect, useCallback } from "react";

export interface GuardianAlert {
  type: "strategy_incompatible_with_mode";
  user: string;
  lendingMode: "isolation" | "emode" | "standard";
  affectedGuardians: string[];
  message: string;
  timestamp: number;
}

export function useGuardianAlert(address: string | undefined) {
  const [alert, setAlert] = useState<GuardianAlert | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchAlert = useCallback(async () => {
    if (!address) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/alerts/${address}`);
      if (!res.ok) return;
      const data = await res.json();
      setAlert(data.alert ?? null);
    } catch {
      // Non-critical — alerts are best-effort
    } finally {
      setLoading(false);
    }
  }, [address]);

  /** Clears the alert on the backend and removes it from local state. */
  const dismissAlert = useCallback(async () => {
    if (!address) return;
    try {
      await fetch(`/api/alerts/${address}`, { method: "DELETE" });
    } catch {
      // Ignore — idempotent, will regenerate if issue persists
    } finally {
      setAlert(null);
    }
  }, [address]);

  // Fetch on mount and whenever address changes
  useEffect(() => {
    fetchAlert();
  }, [fetchAlert]);

  return { alert, loading, dismissAlert, refetchAlert: fetchAlert };
}
