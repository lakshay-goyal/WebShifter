import { createContext } from "react-router";

export type Env = {
  MOCK_SHOP?: string;
  PRIVATE_STOREFRONT_API_TOKEN?: string;
  PUBLIC_CHECKOUT_DOMAIN?: string;
  PUBLIC_STORE_DOMAIN?: string;
  PUBLIC_STOREFRONT_ID?: string;
  PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID?: string;
  SESSION_SECRET?: string;
  SHOP_ID?: string;
  EMAIL_AUTOMATION_APP_URL?: string;
  EMAIL_AUTOMATION_BRIDGE_SECRET?: string;
  EMAIL_AUTOMATION_SHOP?: string;
  /** "1" exposes /design-preview in a production build (private staging review); "0" disables it. */
  DESIGN_PREVIEW?: string;
};

export const envContext = createContext<Env>();
