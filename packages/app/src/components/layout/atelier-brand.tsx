import { cn } from "@/lib/utils";

export function AtelierBrand({ className }: { className?: string }) {
  return (
    <span className={cn("atelier-brand", className)}>
      <img src="/atelierstories-mark.svg" alt="" width={34} height={30} />
      <span>AtelierStories</span>
    </span>
  );
}
