import { randomBytes } from "node:crypto";

const isDev = process.env.NODE_ENV === "development";

export function createNonce() {
  return randomBytes(16).toString("base64");
}

function contentSecurityPolicy(nonce: string) {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", `'nonce-${nonce}'`],
    // React `style` props and Recharts render inline style attributes.
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    "font-src": ["'self'", "https://fonts.gstatic.com"],
    // Vite inlines small assets as data: URIs.
    "img-src": ["'self'", "data:"],
    // Vite's HMR client connects over a websocket in development.
    "connect-src": isDev ? ["'self'", "ws:"] : ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

/** Headers for every response, document or data. */
export function applyBaseSecurityHeaders(headers: Headers) {
  headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  // Sends only the origin cross-site, so tokens in URLs (e.g. reset-password) never leak.
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
}

/** Headers for HTML document responses. */
export function applyDocumentSecurityHeaders(headers: Headers, nonce: string) {
  applyBaseSecurityHeaders(headers);
  headers.set("Content-Security-Policy", contentSecurityPolicy(nonce));
}
