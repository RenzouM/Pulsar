export interface Asset {
  symbol: string;
  amount: string;
  value: string; // USD Value
  icon?: string; // Optional custom icon path
}

export interface ProtocolPosition {
  id: string;
  protocol: string; // e.g., "AAVE V3", "Compound"
  protocolLogo?: string;
  chain: string; // e.g., "Avalanche", "Ethereum"
  chainLogo?: string;

  collateralAssets: Asset[];
  borrowedAssets: Asset[];

  totalCollateral: string; // In USD
  totalDebt: string; // In USD
  netAPY: number; // Percentage value (e.g. 2.5)

  healthFactor: string;
  status: "PROTECTED" | "NOT PROTECTED";
  guardians: string;
}

// Temporary alias removal if possible, but kept to avoid immediate breakages if referenced elsewhere
export type StakingPosition = ProtocolPosition;

export interface Strategy {
  id: string;
  strategyType: string;
  strategyCondition: string;
  thermometer: string;
  totalStaked: string;
  uptime: string;
  commission: string;
  mode: string;
  category?: string;
  protocolsCount?: number;
}

export interface Integration {
  name: string;
  logoUrl: string;
  supportedChains: string[];
  supportedChainIds: number[];
}

export interface Network {
  name: string;
  logoUrl: string;
  chainId: number;
}

export interface DashboardState {
  // Data
  positions: ProtocolPosition[];
  strategies: Strategy[];
  protocols: Integration[];
  networks: Network[];

  // Status
  loading: boolean;
  error: string | null;

  // Actions
  setDashboardData: (data: {
    positions: ProtocolPosition[];
    protocols: Integration[];
    networks: Network[];
  }) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;

  // Fetch Actions
  fetchDashboardData: (address: string) => Promise<void>;
}

export type TabId = "positions" | "guardians" | "bridge";

export interface TokenIconProps {
  src?: string;
  symbol: string;
  className?: string;
}
