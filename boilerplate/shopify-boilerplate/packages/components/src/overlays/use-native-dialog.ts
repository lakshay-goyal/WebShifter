import {
  useCallback,
  useEffect,
  useRef,
  type MouseEvent,
  type RefObject,
  type SyntheticEvent,
} from "react";

export interface UseNativeDialogOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  closeOnBackdrop?: boolean;
}

export interface NativeDialogHandlers {
  onCancel: (event: SyntheticEvent<HTMLDialogElement>) => void;
  onClose: () => void;
  onClick: (event: MouseEvent<HTMLDialogElement>) => void;
}

/**
 * Bridge React's controlled state to a native `<dialog>`.
 *
 * `showModal()` owns focus containment, the top layer, Escape and focus
 * restoration. This hook only synchronises the `open` prop, treats
 * backdrop/Escape dismissal as an `onOpenChange(false)` request and locks
 * page scroll while the dialog is open. Every browser API is touched inside
 * an effect or event handler so the closed path stays server-renderable.
 */
export function useNativeDialog({
  open,
  onOpenChange,
  closeOnBackdrop = true,
}: UseNativeDialogOptions): {
  dialogRef: RefObject<HTMLDialogElement | null>;
  handlers: NativeDialogHandlers;
} {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const programmaticCloseRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      if (typeof dialog.showModal === "function") {
        try {
          dialog.showModal();
        } catch {
          // A dialog already promoted to the top layer cannot be opened
          // twice; reflect the requested state without throwing at runtime.
          dialog.setAttribute("open", "");
        }
      } else {
        dialog.setAttribute("open", "");
      }
    } else if (!open && dialog.open) {
      programmaticCloseRef.current = true;
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (typeof document === "undefined") return;

    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPaddingRight = body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPaddingRight;
    };
  }, [open]);

  const onCancel = useCallback((event: SyntheticEvent<HTMLDialogElement>) => {
    // Keep the native close from racing the controlled state machine; the
    // show/close effect below performs the actual close once state settles.
    event.preventDefault();
    onOpenChangeRef.current(false);
  }, []);

  const onClose = useCallback(() => {
    if (programmaticCloseRef.current) {
      programmaticCloseRef.current = false;
      return;
    }
    onOpenChangeRef.current(false);
  }, []);

  const onClick = useCallback(
    (event: MouseEvent<HTMLDialogElement>) => {
      if (!closeOnBackdrop) return;
      // A click whose target is the dialog element itself came from the
      // ::backdrop; clicks inside the panel have an inner target.
      if (event.target === event.currentTarget) {
        onOpenChangeRef.current(false);
      }
    },
    [closeOnBackdrop],
  );

  return { dialogRef, handlers: { onCancel, onClose, onClick } };
}
