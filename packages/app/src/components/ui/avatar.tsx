import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cn } from "@/lib/utils";
import { resolveImageUrl, cardImageUrl } from "@/lib/asset-url";

const Avatar = React.forwardRef<
  React.ComponentRef<typeof AvatarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full",
      className
    )}
    {...props}
  />
));
Avatar.displayName = AvatarPrimitive.Root.displayName;

const AvatarImage = React.forwardRef<
  React.ComponentRef<typeof AvatarPrimitive.Image>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Image> & { unoptimized?: boolean }
>(({ className, src, unoptimized, onLoadingStatusChange, ...props }, ref) => {
  const originalSrc = resolveImageUrl(src);
  const sizedSrc = unoptimized ? originalSrc : cardImageUrl(src, 128) ?? originalSrc;
  const [failedTransform, setFailedTransform] = React.useState<string>();
  const imageSrc = sizedSrc === failedTransform ? originalSrc : sizedSrc;

  return (
    <AvatarPrimitive.Image
      key={imageSrc}
      ref={ref}
      src={imageSrc}
      decoding="async"
      className={cn("aspect-square h-full w-full", className)}
      onLoadingStatusChange={(status) => {
        // Radix preloads before mounting the img. Handle transform failures
        // here so the original gets a chance before showing the initials.
        if (status === "error" && imageSrc !== originalSrc) {
          setFailedTransform(imageSrc);
          return;
        }
        onLoadingStatusChange?.(status);
      }}
      {...props}
    />
  );
});
AvatarImage.displayName = AvatarPrimitive.Image.displayName;

const AvatarFallback = React.forwardRef<
  React.ComponentRef<typeof AvatarPrimitive.Fallback>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Fallback
    ref={ref}
    className={cn(
      "flex h-full w-full items-center justify-center rounded-full bg-muted",
      className
    )}
    {...props}
  />
));
AvatarFallback.displayName = AvatarPrimitive.Fallback.displayName;

export { Avatar, AvatarImage, AvatarFallback };
