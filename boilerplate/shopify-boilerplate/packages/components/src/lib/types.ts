import type { ReactNode } from "react";

/** Shared size scale used across controls, badges and commerce surfaces. */
export type Size = "xs" | "sm" | "md" | "lg" | "xl";

/** Semantic status paint used by badges, alerts, toasts and feedback. */
export type Tone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "sale"
  | "rating";

/** A key/value option used by select, radio, tabs and variant pickers. */
export type Option = {
  value: string;
  label: string;
  disabled?: boolean;
  description?: string;
};

/** Common slot that accepts rendered content instead of plain strings. */
export type SlotContent = ReactNode;
