import { CroppedImage } from "@/lib/cover-crop";
import { normalizeWorldBannerCrop } from "@/lib/world-detail-media";

export function StudioBanner({ src, crop }: { src?: string | null; crop: unknown }) {
  if (!src) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <CroppedImage src={src} alt="" crop={{ ...normalizeWorldBannerCrop(crop), fit: "cover", zoom: 1 }} className="h-full w-full" />
      <div className="absolute inset-0 bg-background/75" />
    </div>
  );
}
