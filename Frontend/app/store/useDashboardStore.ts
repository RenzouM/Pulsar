import { create } from "zustand";
import {
  ProtocolPosition,
  Strategy,
  Integration,
  Network,
  DashboardState,
  NotificationPreferences,
  NotificationRule,
} from "../types/types";
import { dashboardService } from "../services/dashboardService";

const getThermometer = (trigger: number) => {
  if (trigger < 1.2) return "Critical";
  if (trigger < 1.5) return "Proactive";
  return "Conservative";
};

export const useDashboardStore = create<DashboardState>((set) => ({
  positions: [],
  strategies: [],
  protocols: [],
  networks: [],
  positionGuardians: [],
  dbStrategies: [],
  loading: false,
  error: null,

  // Notification state
  notificationPreferences: null,
  notificationRules: [],
  notificationLoading: false,

  setDashboardData: (data: {
    positions: ProtocolPosition[];
    protocols: Integration[];
    networks: Network[];
    positionGuardians?: any[];
  }) =>
    set({
      positions: data.positions,
      protocols: data.protocols,
      networks: data.networks,
      positionGuardians: data.positionGuardians || [],
      loading: false,
    }),

  setLoading: (loading: boolean) => set({ loading }),
  setError: (error: string | null) => set({ error, loading: false }),

  setNotificationData: (preferences: NotificationPreferences | null, rules: NotificationRule[]) =>
    set({
      notificationPreferences: preferences,
      notificationRules: rules,
      notificationLoading: false,
    }),

  fetchDashboardData: async (address: string) => {
    set({ loading: true, error: null });
    try {
      const data = await dashboardService.getDashboardData(address);

      const hubGuardians = data.guardians || [];
      const positionGuardians = data.positionGuardians || [];
      const dbStrategies = data.strategiesData || [];

      const transformedPositions: ProtocolPosition[] = data.positions.map(
        (p: any) => {
          const idParts = p.id.split("-");
          const chainIdStr = idParts[idParts.length - 1];
          const protectionCount = positionGuardians.filter(
            (g: any) => {
              const pName = p.protocol.toLowerCase();
              const gName = g.protocol.toLowerCase();
              return (pName.includes(gName) || gName.includes(pName)) &&
                      g.chainId?.toString() === chainIdStr;
            }
          ).length;

          return {
            id: p.id,
            protocol: p.protocol,
            protocolLogo: p.protocolLogo || "/globe.svg",
            chain: p.chain,
            chainLogo: p.chainLogo || "/globe.svg",
            collateralAssets: p.collateralAssets || [],
            borrowedAssets: p.borrowedAssets || [],
            totalCollateral: p.amountCollateral || "0",
            totalDebt: p.amountBorrowed || "0",
            netAPY: p.netAPY || "0",
            healthFactor: p.healthFactor || "0",
            status: protectionCount > 0 ? "PROTECTED" : "NOT PROTECTED",
            guardians: protectionCount.toString(),
          };
        }
      );

      const mappedStrategies: Strategy[] = hubGuardians.map((g: any) => {
        const activeConfig = g.history && g.history.length > 0
          ? g.history[g.history.length - 1].config
          : g;

        const strategyId = activeConfig.strategyId || g.strategyId;
        const hfTrigger = activeConfig.healthFactorTrigger || g.healthFactorTrigger || 1.1;
        const mode = activeConfig.mode || g.mode || "manual";

        const dbStrategy = dbStrategies.find((s: any) => s.id === strategyId) || {};

        const strategyDisplayNames: Record<string, string> = {
          S1_collateral_boost: "Static Deleverage",
          S2_flashloan_deleverage: "Flashloan Deleverage",
          S3_liquidation_protection: "Liquidation Protection",
          S4_emergency_close: "Emergency Close",
          S5_dynamic_rebalance: "Dynamic Rebalance",
          S6_multi_position: "Multi-Position Guardian",
        };

        const legacyNames: Record<string, string> = {
          S1_static_deleverage: "Static Deleverage",
          S3_liquidation_protection: "Liquidation Protection",
          S4_emergency_close: "Emergency Close",
          S5_dynamic_rebalance: "Dynamic Rebalance",
          S6_multi_position: "Multi-Position Guardian",
        };

        const protectedPositionsCount = positionGuardians.filter(
          (pg: any) => pg.id === g.id && pg.status === "alive"
        ).length;

        return {
          id: g.id,
          strategyId,
          strategyType: dbStrategy.name || strategyDisplayNames[strategyId] || legacyNames[strategyId] || "Custom Strategy",
          strategyCondition: `HF < ${hfTrigger}`,
          thermometer: getThermometer(hfTrigger),
          totalStaked: "$0.00",
          uptime: "99.9%",
          commission: "0.1%",
          mode: mode === "automatic" ? "Automatic" : "Manual",
          category: dbStrategy.type === "dynamic" ? "Dynamic" : "Static",
          protocolsCount: protectedPositionsCount,
          protocol: g.protocol,
          chainId: g.chainId,
          usesFlashloan: dbStrategy.uses_flashloan || false,
          requiresWalletFunds: dbStrategy.requires_wallet_funds || false,
          description: dbStrategy.description,
        };
      });

      set({
        positions: transformedPositions,
        strategies: mappedStrategies,
        positionGuardians: data.positionGuardians || [],
        dbStrategies: data.strategiesData || [],
        protocols: data.integrations || [],
        networks: data.networks || [],
        loading: false,
      });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  // Background fetch for notifications - non-blocking
  fetchNotificationData: async (address: string) => {
    set({ notificationLoading: true });
    try {
      // Fetch both in parallel
      const [preferences, rules] = await Promise.all([
        dashboardService.getNotificationPreferences(address),
        dashboardService.getNotificationRules(address),
      ]);

      set({
        notificationPreferences: preferences,
        notificationRules: rules,
        notificationLoading: false,
      });
    } catch (err) {
      console.error("Failed to prefetch notification data:", err);
      // Don't set error state - notifications are non-critical
      set({ notificationLoading: false });
    }
  },
}));
