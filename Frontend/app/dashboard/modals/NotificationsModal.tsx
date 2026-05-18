"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useActiveAccount } from "thirdweb/react";
import { sileo } from "sileo";
import { dashboardService } from "../../services/dashboardService";
import { useDashboardStore } from "../../store/useDashboardStore";

interface NotificationsModalProps {
  onClose: () => void;
}

interface NotificationSettings {
  notify_on_threshold: boolean;
  notify_on_execution: boolean;
  notify_on_position_change: boolean;
  extra_alerts_enabled: boolean;
  min_frequency: number;
  telegram_chat_id?: string;
}

export function NotificationsModal({ onClose }: NotificationsModalProps) {
  const account = useActiveAccount();
  const {
    notificationPreferences,
    notificationRules,
    fetchNotificationData,
    setNotificationData,
  } = useDashboardStore();

  // Track if we've done initial load from store
  const hasLoadedFromStore = useRef(false);

  // Reset on close/unmount
  useEffect(() => {
    return () => {
      hasLoadedFromStore.current = false;
    };
  }, []);

  // State
  const [settings, setSettings] = useState<NotificationSettings>({
    notify_on_threshold: true,
    notify_on_execution: true,
    notify_on_position_change: true,
    extra_alerts_enabled: false,
    min_frequency: 1,
  });
  const [frequency, setFrequency] = useState("smart");
  const [subscriptions, setSubscriptions] = useState({
    fearGreed: true,
    aaveMetrics: true,
    whaleAlerts: false,
    gasTracker: false,
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isTestingBot, setIsTestingBot] = useState(false);

  const handleTestBot = async () => {
    if (!account?.address) {
      sileo.error({
        title: "Wallet not connected",
        fill: "#f3f4f6",
        styles: { title: "text-red!" },
      });
      return;
    }

    setIsTestingBot(true);
    try {
      await dashboardService.testNotification(account.address);
      sileo.success({
        title: "Test notification sent!",
        description: "Check your Telegram bot for the message.",
        fill: "#f3f4f6",
        styles: { title: "text-green!", description: "text-black/75!" },
      });
    } catch (err: any) {
      sileo.error({
        title: "Failed to send test",
        description: err.message || "Something went wrong",
        fill: "#f3f4f6",
        styles: { title: "text-red!", description: "text-black/75!" },
      });
    } finally {
      setIsTestingBot(false);
    }
  };

  // Check if all subscriptions are disabled
  const allSubscriptionsDisabled = useMemo(() => {
    return (
      !subscriptions.fearGreed &&
      !subscriptions.aaveMetrics &&
      !subscriptions.whaleAlerts &&
      !subscriptions.gasTracker
    );
  }, [subscriptions]);

  // Fetch fresh data from backend on mount
  useEffect(() => {
    if (!account?.address) return;
    fetchNotificationData(account.address);
  }, [account?.address, fetchNotificationData]);

  // Sync local state when store data arrives/changes
  useEffect(() => {
    if (!account?.address) return;

    // Sync preferences if we haven't yet, or if they change
    if (notificationPreferences && !hasLoadedFromStore.current) {
      setSettings({
        notify_on_threshold:
          notificationPreferences.notify_on_threshold ?? true,
        notify_on_execution:
          notificationPreferences.notify_on_execution ?? true,
        notify_on_position_change:
          notificationPreferences.notify_on_position_change ?? true,
        extra_alerts_enabled:
          notificationPreferences.extra_alerts_enabled ?? false,
        min_frequency: notificationPreferences.min_frequency ?? 1,
        telegram_chat_id: notificationPreferences.telegram_chat_id,
      });

      if (notificationPreferences.min_frequency === 1) setFrequency("smart");
      else if (notificationPreferences.min_frequency === 2)
        setFrequency("balanced");
      else if (notificationPreferences.min_frequency === 3)
        setFrequency("high");

      if (notificationPreferences.extra_alerts_enabled) {
        setShowAdvanced(true);
      }
    }

    if (
      notificationRules &&
      notificationRules.length > 0 &&
      !hasLoadedFromStore.current
    ) {
      const categoryStatus: Record<string, boolean> = {};
      for (const r of notificationRules) {
        categoryStatus[r.category] = r.enabled;
      }
      setSubscriptions({
        fearGreed: categoryStatus["fear_greed"] ?? true,
        aaveMetrics: categoryStatus["aave_metrics"] ?? true,
        whaleAlerts: categoryStatus["whale_movements"] ?? false,
        gasTracker: categoryStatus["gas_tracker"] ?? false,
      });
      
      hasLoadedFromStore.current = true;
    }
  }, [
    account?.address,
    notificationPreferences,
    notificationRules
  ]);

  // Sync frequency → min_frequency
  useEffect(() => {
    if (frequency === "smart")
      setSettings((prev) => ({ ...prev, min_frequency: 1 }));
    else if (frequency === "balanced")
      setSettings((prev) => ({ ...prev, min_frequency: 2 }));
    else if (frequency === "high")
      setSettings((prev) => ({ ...prev, min_frequency: 3 }));
  }, [frequency]);

  const toggleSubscription = (key: keyof typeof subscriptions) => {
    setSubscriptions((prev) => {
      const newValue = { ...prev, [key]: !prev[key] };
      // If all subscriptions become disabled, close the panel
      if (
        !newValue.fearGreed &&
        !newValue.aaveMetrics &&
        !newValue.whaleAlerts &&
        !newValue.gasTracker
      ) {
        setShowAdvanced(false);
        setSettings((s) => ({ ...s, extra_alerts_enabled: false }));
      }
      return newValue;
    });
  };

  const handleSave = async () => {
    if (!account?.address) {
      sileo.error({
        title: "Wallet not connected",
        fill: "#f3f4f6",
        styles: { title: "text-red!" },
      });
      return;
    }

    setIsSaving(true);

    try {
      const message = `Save notification preferences for wallet ${account.address}`;
      const signature = await account.signMessage({ message });

      // Save preferences
      const prefsResult = await dashboardService.saveNotificationPreferences({
        walletAddress: account.address,
        signature,
        message,
        ...settings,
      });

      if (!prefsResult.success) {
        throw new Error(prefsResult.error || "Failed to save preferences");
      }

      // Save rules if advanced panel is visible
      if (showAdvanced) {
        const rules = [
          { category: "fear_greed", enabled: subscriptions.fearGreed },
          { category: "aave_metrics", enabled: subscriptions.aaveMetrics },
          { category: "whale_movements", enabled: subscriptions.whaleAlerts },
          { category: "gas_tracker", enabled: subscriptions.gasTracker },
        ];

        const rulesResult = await dashboardService.saveNotificationRules({
          walletAddress: account.address,
          signature,
          message,
          rules,
        });

        if (!rulesResult.success) {
          throw new Error(
            rulesResult.error || "Failed to save notification rules",
          );
        }
      }

      sileo.success({
        title: "Notification preferences saved successfully",
        fill: "#f3f4f6",
        styles: { title: "text-green!", description: "text-black/75!" },
      });

      // Update store with new values
      setNotificationData(settings, [
        { category: "fear_greed", enabled: subscriptions.fearGreed },
        { category: "aave_metrics", enabled: subscriptions.aaveMetrics },
        { category: "whale_movements", enabled: subscriptions.whaleAlerts },
        { category: "gas_tracker", enabled: subscriptions.gasTracker },
      ]);
      // Don't close modal automatically - user can close manually
    } catch (err: any) {
      sileo.error({
        title: err.message || "Failed to save preferences",
        fill: "#f3f4f6",
        styles: { title: "text-red!" },
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="bg-white rounded-[2.5rem] max-w-md w-full shadow-2xl relative z-50 max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-300">
        <div className="p-6 sm:pb-6 sm:p-8 overflow-y-auto flex-1">
          {/* Header */}
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-2xl font-bold text-gray-900">Notifications</h3>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors cursor-pointer">
              <svg
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor">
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
            {/* Telegram Connection */}
            <div className="relative group overflow-hidden py-4 px-6 rounded-4xl bg-linear-to-br from-[#24A1DE]/10 to-[#24A1DE]/5 border border-[#24A1DE]/20">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 w-full">
                  <h4 className="text-[10px] font-bold text-[#24A1DE] uppercase tracking-widest">
                    Your Personal Bot
                  </h4>
                  <p className="text-sm text-gray-700 leading-tight">
                    Connect to receive real-time updates and execute emergency
                    maneuvers.
                  </p>
                </div>
                <div className="flex flex-col gap-2 my-auto">
                  <a
                    href={`https://t.me/${process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "PulsarProtocolBot"}?start=${account?.address}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex text-nowrap px-4 py-2.5 justify-center items-center gap-2 bg-[#24A1DE] text-white rounded-full text-sm font-bold shadow-lg hover:shadow-[#24A1DE]/30 hover:-translate-y-0.5 transition-all duration-300">
                    Join Bot
                  </a>
                  {settings.telegram_chat_id && settings.telegram_chat_id.trim() !== "" && (
                    <button
                      onClick={handleTestBot}
                      disabled={isTestingBot}
                      className="flex text-nowrap px-4 py-2.5 justify-center items-center gap-2 bg-white text-[#24A1DE] border border-[#24A1DE]/30 rounded-full text-sm font-bold shadow-sm hover:shadow-[#24A1DE]/10 hover:-translate-y-0.5 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed">
                      {isTestingBot ? "Testing..." : "Test Bot"}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Notification Toggles */}
            <div className="space-y-2.5">
              <Toggle
                label="Notify on Threshold"
                enabled={settings.notify_on_threshold}
                onChange={(v) =>
                  setSettings((s) => ({ ...s, notify_on_threshold: v }))
                }
              />
              <Toggle
                label="Notify on Execution"
                enabled={settings.notify_on_execution}
                onChange={(v) =>
                  setSettings((s) => ({ ...s, notify_on_execution: v }))
                }
              />
              <Toggle
                label="Notify on Position Change"
                enabled={settings.notify_on_position_change}
                onChange={(v) =>
                  setSettings((s) => ({ ...s, notify_on_position_change: v }))
                }
              />
            </div>

            {/* Advanced Notifications Toggle */}
            <button
              onClick={() => {
                console.log(
                  "Clicked! showAdvanced:",
                  showAdvanced,
                  "allSubscriptionsDisabled:",
                  allSubscriptionsDisabled,
                );
                if (allSubscriptionsDisabled) {
                  // If all disabled, don't toggle
                  return;
                }
                if (showAdvanced) {
                  setShowAdvanced(false);
                  setSettings((s) => ({ ...s, extra_alerts_enabled: false }));
                } else {
                  setShowAdvanced(true);
                  setSettings((s) => ({ ...s, extra_alerts_enabled: true }));
                }
              }}
              className={`w-full flex items-center justify-between p-4   transition-all duration-300 rounded-4xl cursor-pointer ${showAdvanced && !allSubscriptionsDisabled ? " border-orange-200 bg-orange-50" : "bg-gray-50/50 border-gray-100 hover:border-gray-200"}`}>
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-full transition-colors ${showAdvanced && !allSubscriptionsDisabled ? "bg-orange-100" : "bg-gray-100"}`}>
                  <svg
                    className={`w-6 h-6 transition-colors ${showAdvanced && !allSubscriptionsDisabled ? "text-orange-600" : "text-gray-400"}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
                    />
                  </svg>
                </div>
                <div>
                  <p
                    className={`text-sm font-semibold ${showAdvanced && !allSubscriptionsDisabled ? "text-orange-900" : "text-gray-600"}`}>
                    Others Notifications
                  </p>
                  <p className="text-xs text-gray-500">
                    Gas, Whale, Fear & Greed, AAVE
                  </p>
                </div>
              </div>
              <div
                className={`w-[52px] h-8 rounded-full transition-colors relative ${showAdvanced && !allSubscriptionsDisabled ? "bg-orange-500" : "bg-gray-300"}`}>
                <div
                  className={`absolute top-1 w-6 h-6 bg-white rounded-full shadow transition-all ${showAdvanced && !allSubscriptionsDisabled ? "left-6" : "left-1"}`}
                />
              </div>
            </button>

            {/* Advanced Notifications Panel */}
            {showAdvanced && (
              <div className="space-y-2.5 px-4">
                {/* Frequency inside Advanced */}
                <div className="p-4 rounded-4xl bg-gray-50/50 border border-gray-100">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3">
                    Notification Frequency
                  </p>
                  <div className="flex gap-2">
                    {["smart", "balanced", "high"].map((f) => (
                      <button
                        key={f}
                        onClick={() => setFrequency(f)}
                        className={`flex-1 py-2.5 rounded-full text-sm font-semibold transition-all ${
                          frequency === f
                            ? "bg-orange-500 text-white"
                            : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                        }`}>
                        {f.charAt(0).toUpperCase() + f.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Subscription Toggles */}
                <SubscriptionToggle
                  label="Fear & Greed Index"
                  enabled={subscriptions.fearGreed}
                  onChange={() => toggleSubscription("fearGreed")}
                />
                <SubscriptionToggle
                  label="AAVE Health Metrics"
                  enabled={subscriptions.aaveMetrics}
                  onChange={() => toggleSubscription("aaveMetrics")}
                />
                <SubscriptionToggle
                  label="Whale Movements"
                  enabled={subscriptions.whaleAlerts}
                  onChange={() => toggleSubscription("whaleAlerts")}
                />
                <SubscriptionToggle
                  label="Gas Fee Tracker"
                  enabled={subscriptions.gasTracker}
                  onChange={() => toggleSubscription("gasTracker")}
                />
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 sm:p-8 pt-0">
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="w-full bg-linear-to-r from-orange-500 to-red-600 text-white py-3 rounded-3xl font-semibold hover:from-orange-600 hover:to-red-700 transition-all duration-300 hover:scale-105 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100">
            {isSaving ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Toggle component - original style from ProtectModal
function Toggle({
  label,
  enabled,
  onChange,
}: {
  label: string;
  enabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between p-4 rounded-full bg-gray-50/50 border border-gray-100">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      <button
        onClick={() => onChange(!enabled)}
        className={`relative inline-flex h-8 w-[52px] items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500/20 ${
          enabled ? "bg-orange-500" : "bg-gray-200 hover:bg-gray-300"
        }`}>
        <span
          className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${
            enabled ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

// Subscription toggle for advanced panel - orange style
function SubscriptionToggle({
  label,
  enabled,
  onChange,
}: {
  label: string;
  enabled: boolean;
  onChange: () => void;
}) {
  return (
    <button
      onClick={onChange}
      className="w-full flex items-center justify-between p-3 rounded-4xl hover:bg-gray-50 transition-colors">
      <span className="text-sm text-gray-700">{label}</span>
      <div
        className={`relative inline-flex h-8 w-[52px] items-center rounded-full transition-colors ${enabled ? "bg-orange-500" : "bg-gray-200 hover:bg-gray-300"}`}>
        <span
          className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition-transform ${enabled ? "translate-x-6" : "translate-x-1"}`}
        />
      </div>
    </button>
  );
}
