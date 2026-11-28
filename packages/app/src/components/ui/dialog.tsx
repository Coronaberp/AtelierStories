import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ModalHeader, ModalSurface } from "./modal-surface";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    data-vn-dialog-backdrop=""
    className={cn(
      "fixed inset-0 z-50 bg-black/70 motion-reduce:animate-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  mobileSheet?: boolean;
  showClose?: boolean;
  overlayClassName?: string;
  portalContainer?: HTMLElement | null;
  portalClassName?: string;
}

const MountedDialog = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, children, showClose = true, mobileSheet = false, ...props }, ref) => {
  const { t } = useTranslation("common");
  // React can autofocus a child before Radix dispatches onOpenAutoFocus.
  const [opener] = React.useState(() => {
    const active = typeof document === "undefined" ? null : document.activeElement;
    const view = active?.ownerDocument.defaultView;
    return view && active instanceof view.HTMLElement ? active : null;
  });
  return (
    <ModalSurface asChild>
      <DialogPrimitive.Content
        data-modal-sheet={mobileSheet ? "" : undefined}
        ref={ref}
        onCloseAutoFocus={event => {
          if (opener?.isConnected && opener !== document.body) {
            event.preventDefault();
            opener.focus({ preventScroll: true });
          }
        }}
        data-vn-dialog-surface="plain"
        className={cn(
          "fixed z-50 grid max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl duration-150 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none",
          mobileSheet
            ? "inset-x-0 bottom-0 w-full rounded-b-none pb-[calc(1.25rem+var(--mobile-safe-bottom))] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl"
            : "left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2",
          className
        )}
        {...props}
      >
        {children}
        {showClose && <DialogPrimitive.Close data-vn-dialog-close="" className="absolute right-1.5 top-1.5 inline-flex size-[44px] items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none">
          <X className="h-4 w-4" />
          <span className="sr-only">{t("action.close", "Close")}</span>
        </DialogPrimitive.Close>}
      </DialogPrimitive.Content>
    </ModalSurface>
  );
});
MountedDialog.displayName = "MountedDialog";

const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ portalContainer, portalClassName, overlayClassName, ...props }, ref) => {
  const portalContent = <>
    <DialogOverlay className={overlayClassName} />
    <MountedDialog ref={ref} {...props} />
  </>;
  return (
    <DialogPortal container={portalContainer ?? undefined}>
      {portalClassName ? <div className={portalClassName}>{portalContent}</div> : portalContent}
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

/** A dialog mounted by its caller, with a task-specific heading and controls. */
function ModalFrame({ children, onDismiss }: { children: React.ReactNode; onDismiss: () => void }) {
  return <Dialog open onOpenChange={open => { if (!open) onDismiss(); }}>{children}</Dialog>;
}

const ModalPanel = React.forwardRef<
  React.ComponentRef<typeof DialogContent>,
  DialogContentProps & { "aria-label": string }
>(({ children, ...props }, ref) => (
  <DialogContent ref={ref} data-vn-dialog-surface="structured" aria-describedby={undefined} showClose={false} {...props}>
    <DialogTitle className="sr-only">{props["aria-label"]}</DialogTitle>
    {children}
  </DialogContent>
));
ModalPanel.displayName = "ModalPanel";

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <ModalHeader asChild><div
   
    className={cn("flex flex-col gap-1.5 pr-9 text-left", className)}
    {...props}
  /></ModalHeader>
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div data-modal-footer=""
    className={cn("flex flex-col gap-2 sm:flex-row sm:justify-end", className)}
    {...props}
  />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    data-vn-dialog-title=""
    className={cn("text-lg font-semibold leading-tight tracking-tight", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  ModalFrame,
  ModalPanel,
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
