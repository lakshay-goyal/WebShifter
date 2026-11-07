import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  useState,
  type DragEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Loader, Upload } from "../icons";
import { cn } from "../lib/cn";

const fileInputVariants = cva(
  "w-full min-w-0 rounded-[var(--ui-radius-input)] text-[var(--ui-foreground)] transition-colors",
  {
    variants: {
      variant: {
        outline:
          "border border-[var(--ui-input)] bg-[var(--ui-card)] px-4 py-2 text-base ui-focus-ring file:me-3 file:cursor-pointer file:rounded-[var(--ui-radius-sm)] file:border file:border-[var(--ui-border)] file:bg-[var(--ui-muted)] file:px-3 file:py-1.5 file:font-medium file:text-[var(--ui-foreground)] hover:file:bg-[var(--ui-card)] focus-visible:border-[var(--ui-primary)]",
        minimal:
          "border-0 border-b border-[var(--ui-input)] bg-transparent px-0 py-1 text-base ui-focus-ring file:me-2 file:cursor-pointer file:border-0 file:bg-transparent file:p-0 file:font-semibold file:text-[var(--ui-primary)] file:underline file:underline-offset-4 focus-visible:border-[var(--ui-primary)]",
        panel: "",
      },
    },
    defaultVariants: { variant: "outline" },
  },
);

export interface FileInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "defaultValue" | "onChange" | "onDrop" | "onDragOver" | "onDragEnter" | "onDragLeave"
  >,
    VariantProps<typeof fileInputVariants> {
  accept?: string;
  multiple?: boolean;
  /** Controlled paint for the drop target. Live drag state is merged internally. */
  dragover?: boolean;
  state?: "default" | "uploading" | "rejected";
  invalid?: boolean;
  onFilesChange?: (files: File[]) => void;
  label?: ReactNode;
  hint?: ReactNode;
  help?: ReactNode;
  wrapperClassName?: string;
}

export const FileInput = forwardRef<HTMLInputElement, FileInputProps>(
  (
    {
      className,
      wrapperClassName,
      variant,
      accept,
      multiple = false,
      dragover = false,
      state = "default",
      invalid = false,
      onFilesChange,
      label,
      hint,
      help,
      disabled,
      id,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    forwardedRef,
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const helpId = `${generatedId}-help`;
    const [isDragging, setIsDragging] = useState(false);

    const isInvalid = invalid || state === "rejected";
    const isPanel = variant === "panel";
    const showDragover = dragover || isDragging;
    const describedBy =
      [ariaDescribedBy, help !== undefined ? helpId : null].filter(Boolean).join(" ") ||
      undefined;

    const setRefs = (node: HTMLInputElement | null) => {
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    };

    const emitFiles = (files: FileList | null) => {
      if (!files) return;
      onFilesChange?.(Array.from(files));
    };

    const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
      if (disabled) return;
      event.preventDefault();
      setIsDragging(false);
      emitFiles(event.dataTransfer.files);
    };

    const handleDragEnter = (event: DragEvent<HTMLLabelElement>) => {
      if (disabled) return;
      event.preventDefault();
      setIsDragging(true);
    };

    const handleDragLeave = (event: DragEvent<HTMLLabelElement>) => {
      if (disabled) return;
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
        setIsDragging(false);
      }
    };

    const input = (
      <input
        ref={setRefs}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy}
        data-slot="file-input-field"
        className={
          isPanel
            ? "sr-only"
            : cn(
                fileInputVariants({ variant }),
                isInvalid &&
                  "border-[var(--ui-danger)] focus-visible:border-[var(--ui-danger)]",
                state === "uploading" && "cursor-progress",
                className,
              )
        }
        onChange={(event) => emitFiles(event.target.files)}
        {...props}
      />
    );

    if (isPanel) {
      return (
        <div
          data-slot="file-input"
          data-variant="panel"
          data-state={state}
          data-dragover={showDragover || undefined}
          aria-busy={state === "uploading" || undefined}
          className={cn("grid min-w-0 gap-3", wrapperClassName)}
        >
          <label
            htmlFor={inputId}
            data-slot="file-input-dropzone"
            data-dragover={showDragover || undefined}
            className={cn(
              "grid cursor-pointer justify-items-center gap-2 rounded-[var(--ui-radius-card)] border border-dashed border-[var(--ui-border)] bg-[var(--ui-subtle)] px-4 py-6 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--ui-ring)] hover:bg-[var(--ui-card)]",
              showDragover &&
                "border-[var(--ui-primary)] bg-[var(--ui-accent)]",
              isInvalid && "border-[var(--ui-danger)]",
              disabled && "cursor-not-allowed opacity-55",
              state === "uploading" && "cursor-progress",
              className,
            )}
            onDragEnter={handleDragEnter}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <span className="inline-flex size-6 items-center justify-center text-[var(--ui-muted-foreground)]">
              {state === "uploading" ? (
                <Loader className="size-6 ui-spin" />
              ) : (
                <Upload className="size-6" />
              )}
            </span>
            <span
              data-slot="file-input-title"
              className="font-semibold text-[var(--ui-foreground)]"
            >
              {label ?? "Choose a file"}
            </span>
            {hint !== undefined ? (
              <span
                data-slot="file-input-hint"
                className="text-sm text-[var(--ui-muted-foreground)]"
              >
                {hint}
              </span>
            ) : null}
            {input}
          </label>

          {help !== undefined ? (
            <p
              id={helpId}
              data-slot="file-input-help"
              className={cn(
                "m-0 text-sm text-[var(--ui-muted-foreground)]",
                isInvalid && "text-[var(--ui-danger)]",
              )}
            >
              {help}
            </p>
          ) : null}
        </div>
      );
    }

    return (
      <div
        data-slot="file-input"
        data-variant={variant ?? "outline"}
        data-state={state}
        aria-busy={state === "uploading" || undefined}
        className={cn("grid min-w-0 gap-2", wrapperClassName)}
      >
        {label !== undefined ? (
          <label
            htmlFor={inputId}
            data-slot="file-input-label"
            className={cn(
              "text-sm font-semibold text-[var(--ui-foreground)]",
              isInvalid && "text-[var(--ui-danger)]",
              disabled && "text-[var(--ui-muted-foreground)]",
            )}
          >
            {label}
          </label>
        ) : null}
        {input}
        {help !== undefined ? (
          <p
            id={helpId}
            data-slot="file-input-help"
            className={cn(
              "m-0 text-sm text-[var(--ui-muted-foreground)]",
              isInvalid && "text-[var(--ui-danger)]",
            )}
          >
            {help}
          </p>
        ) : null}
      </div>
    );
  },
);
FileInput.displayName = "FileInput";

export { fileInputVariants };
export type FileInputVariant = NonNullable<
  VariantProps<typeof fileInputVariants>["variant"]
>;
