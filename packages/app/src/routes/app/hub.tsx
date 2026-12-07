import { Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { lazyRouteComponent } from "@/lib/lazy-route-component";
import { RouteFallback } from "@/components/route-fallback";

const DiscoveryPage = lazyRouteComponent(
  () => import("@/features/discovery/discovery-page"),
  (module) => module.DiscoveryPage,
);

export const Route = createFileRoute("/app/hub")({
  validateSearch: (search: Record<string, unknown>) => ({
    previewStory: typeof search.previewStory === "string" ? search.previewStory : undefined,
    previewOpening: typeof search.previewOpening === "string" ? search.previewOpening : undefined,
  }),
  component: () => (
    <Suspense fallback={<RouteFallback />}>
      <DiscoveryPage />
    </Suspense>
  ),
});
