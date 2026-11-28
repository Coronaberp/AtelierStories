import { forwardRef, type HTMLAttributes } from "react";
import { Slot } from "@radix-ui/react-slot";

/** The same chrome works in the app document, native dialogs and the play shadow root. */
export const ModalSurface = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { asChild?: boolean }>(
  ({ asChild, ...props }, ref) => {
    const Element = asChild ? Slot : "div";
    return <Element ref={ref} data-modal-surface="" {...props} />;
  },
);
ModalSurface.displayName = "ModalSurface";

/** Apply the common title bar while retaining the heading's semantic element. */
export const ModalHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { asChild?: boolean }>(
  ({ asChild, ...props }, ref) => {
    const Element = asChild ? Slot : "div";
    return <Element ref={ref} data-modal-heading="" {...props} />;
  },
);
ModalHeader.displayName = "ModalHeader";
