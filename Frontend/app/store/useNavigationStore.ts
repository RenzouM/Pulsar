import { create } from "zustand";
import { TabId } from "../types/types";

interface NavigationState {
  activeTab: TabId;
  selectedChain: string;
  setActiveTab: (tab: TabId) => void;
  setSelectedChain: (chain: string) => void;
}

export const useNavigationStore = create<NavigationState>((set) => ({
  activeTab: "positions",
  selectedChain: "Avalanche",
  setActiveTab: (tab) => set({ activeTab: tab }),
  setSelectedChain: (chain) => set({ selectedChain: chain }),
}));
