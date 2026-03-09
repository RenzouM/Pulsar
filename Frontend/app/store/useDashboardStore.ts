import { create } from "zustand";
import {
  ProtocolPosition,
  Strategy,
  Integration,
  Network,
  DashboardState,
} from "../types/types";
import { dashboardService } from "../services/dashboardService";

export const useDashboardStore = create<DashboardState>((set) => ({
  positions: [],
  strategies: [],
  protocols: [],
  networks: [],
  loading: false,
  error: null,

  setDashboardData: (data: {
    positions: ProtocolPosition[];
    protocols: Integration[];
    networks: Network[];
  }) =>
    set({
      positions: data.positions,
      protocols: data.protocols,
      networks: data.networks,
      loading: false,
    }),

  setLoading: (loading: boolean) => set({ loading }),
  setError: (error: string | null) => set({ error, loading: false }),

  fetchDashboardData: async (address: string) => {
    set({ loading: true, error: null });
    try {
      // 1. Ahora solo necesitamos UNA llamada que trae todo (Incluso guardianes)
      const data = await dashboardService.getDashboardData(address);

      const guardians = data.guardians || [];

      console.log("useDashboardStore:", address, data);

      // 2. Transformamos y cruzamos los datos
      const transformedPositions: ProtocolPosition[] = data.positions.map(
        (p: any) => {
          // Buscamos si hay guardianes para esta posición específica
          const positionGuardians = guardians.filter(
            (g: any) => g.positionId === p.id,
          );

          return {
            id: p.id,
            protocol: p.protocol,
            protocolLogo: p.protocolLogo || "/globe.svg",
            chain: p.chain,
            chainLogo: p.chainLogo,
            collateralAssets: p.collateralAssets || [],
            borrowedAssets: p.borrowedAssets || [],
            totalCollateral: p.amountCollateral || "0",
            totalDebt: p.amountBorrowed || "0",
            netAPY: p.netAPY || "0",
            healthFactor: p.healthFactor || "0",
            status:
              positionGuardians.length > 0 ? "PROTECTED" : "NOT PROTECTED",
            guardians: positionGuardians.length.toString(),
          };
        },
      );

      // 3. Mapeamos los guardianes a "Strategies" para la UI
      const mappedStrategies: Strategy[] = guardians.map((g: any) => {
        let typeName = "Custom Strategy";
        if (g.action === "addCollateral") typeName = "Mean Reversion";
        else if (g.action === "repay" && g.repayUsingFlashLoan)
          typeName = "Flashloan Deleverage";
        else if (g.action === "closePosition") typeName = "Stablecoin Shield";
        else if (g.action === "repay") typeName = "Debt Repayment";

        let thermometer = "Conservative";
        if (g.healthFactorTrigger < 1.2) thermometer = "Critical";
        else if (g.healthFactorTrigger < 1.5) thermometer = "Proactive";

        return {
          id: g.id,
          strategyType: typeName,
          strategyCondition: `HF < ${g.healthFactorTrigger}`,
          thermometer: thermometer,
          totalStaked: "$0.00",
          uptime: "99.9%",
          commission: "0.1%",
          mode: g.mode === "automatic" ? "Automatic" : "Manual",
          category: typeName === "Maverick Chaser" ? "Dynamic" : "Static",
          protocolsCount: 1,
        };
      });

      set({
        positions: transformedPositions,
        strategies: mappedStrategies,
        protocols: data.integrations || [],
        networks: data.networks || [],
        loading: false,
      });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },
}));
