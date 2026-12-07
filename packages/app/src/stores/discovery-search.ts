import { create } from "zustand";

type DiscoverySort = "recent" | "popular";

interface DiscoverySearchState {
  query: string;
  tag: string | null;
  sort: DiscoverySort;
  setQuery: (query: string) => void;
  setTag: (tag: string | null) => void;
  setSort: (sort: DiscoverySort) => void;
}

export const useDiscoverySearchStore = create<DiscoverySearchState>((set) => ({
  query: "",
  tag: null,
  sort: "recent",
  setQuery: (query) => set({ query }),
  setTag: (tag) => set({ tag }),
  setSort: (sort) => set({ sort }),
}));
