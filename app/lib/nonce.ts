import { createContext, useContext } from "react";

/**
 * Per-request CSP nonce. Provided by `entry.server.tsx` during SSR; undefined on the
 * client, which is fine because browsers hide nonce values from the DOM and React
 * Router's inline scripts suppress the resulting hydration difference.
 */
export const NonceContext = createContext<string | undefined>(undefined);

export function useNonce() {
  return useContext(NonceContext);
}
