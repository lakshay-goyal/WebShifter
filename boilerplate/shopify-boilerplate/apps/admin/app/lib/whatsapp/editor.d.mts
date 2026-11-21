import type { Bundle } from "./core.mjs";
export function mountEditor(
  root: HTMLElement,
  initial: Bundle,
  onChange?: (bundle: Bundle) => void,
): { destroy(): void; getBundle(): Bundle };
