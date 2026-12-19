// Where to send the user after signing in, carried as ?redirectTo= on the auth
// routes. The value comes from the URL, so only same-site paths are allowed.

const BASE = "http://internal.invalid";

/** Returns `value` as a safe same-site path, or null if it isn't one. */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value?.startsWith("/") || !URL.canParse(value, BASE)) return null;
  // Parse as a browser would, so "//host", "/\host" and "/<tab>/host" are caught.
  const url = new URL(value, BASE);
  if (url.origin !== BASE || url.pathname.startsWith("//")) return null;
  // Returning to an auth page would loop, or sign the user straight out.
  if (url.pathname.startsWith("/auth/")) return null;
  return url.pathname + url.search;
}

/** The `redirectTo` destination in a request's URL, if it has a safe one. */
export function getReturnTo(request: Request): string | null {
  return safeReturnTo(new URL(request.url).searchParams.get("redirectTo"));
}

/** Adds `returnTo` to an auth path such as /auth/login. */
export function withReturnTo(authPath: string, returnTo?: string | null): string {
  const safe = safeReturnTo(returnTo);
  return safe ? `${authPath}?redirectTo=${encodeURIComponent(safe)}` : authPath;
}

/** The path and query a request was made for. */
export function currentPath(request: Request): string {
  const { pathname, search } = new URL(request.url);
  return pathname + search;
}
