import { useCallback, useRef, useState } from "react";

type UseControllableStateOptions<T> = {
  prop?: T;
  defaultProp?: T;
  onChange?: (value: T) => void;
};

/**
 * Support both controlled and uncontrolled usage without duplicating state in
 * every interactive component (tabs, dialogs, quantity selectors, ...).
 */
export function useControllableState<T>({
  prop,
  defaultProp,
  onChange,
}: UseControllableStateOptions<T>): [T, (value: T | ((previous: T) => T)) => void] {
  const [internal, setInternal] = useState<T>(defaultProp as T);
  const isControlled = prop !== undefined;
  const value = isControlled ? (prop as T) : internal;
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const setValue = useCallback(
    (next: T | ((previous: T) => T)) => {
      const resolved =
        typeof next === "function" ? (next as (previous: T) => T)(valueRef.current) : next;
      if (!isControlled) {
        valueRef.current = resolved;
        setInternal(resolved);
      }
      onChangeRef.current?.(resolved);
    },
    [isControlled],
  );

  return [value, setValue];
}
