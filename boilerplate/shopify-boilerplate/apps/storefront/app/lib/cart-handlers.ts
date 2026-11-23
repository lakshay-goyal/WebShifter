import { createContext } from "react-router";
import { createCartServerHandlers } from "@shopify/hydrogen";

export const cartHandlers = createCartServerHandlers();

// Middleware binds the selected customer-aware handler to this request.
export const cartReaderContext = createContext<() => ReturnType<typeof cartHandlers.get>>();
