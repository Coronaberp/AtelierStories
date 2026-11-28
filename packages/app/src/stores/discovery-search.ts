import { create } from "zustand";

interface DiscoverySearchState {
  query: string;
  setQuery: (query: string) => void;
}

/** Shared by the Discover page and the app's existing top-bar search field. */
export const useDiscoverySearchStore = create<DiscoverySearchState>((set) => ({
  query: "",
  setQuery: (query) => set({ query }),
}));
