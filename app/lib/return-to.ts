// Where to send the user after signing in, carried as ?redirectTo= on the auth
// routes. The value comes from the URL, so only same-site paths are allowed.

const BASE = "http://internal.invalid";

/** Returns `value` as a safe same-site path, or null if it isn't one. */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value?.startsWith("/") || !URL.canParse(value, BASE)) return null;
  // Parse as a browser would, so "//host", "/\host" and "/<tab>/host" are caught.
  const url = new URL(value, BASE);
  if (url.origin !== BASE || url.pathname.startsWith("//")) return null;
  if (isAuthPath(url.pathname)) return null;
  return url.pathname + url.search;
}

/**
 * Returning to an auth page would loop, or sign the user straight out. Routes
 * match case-insensitively on the decoded path, so compare the same way. A path
 * that can't be decoded counts as one, so that it is rejected.
 */
function isAuthPath(pathname: string): boolean {
  try {
    return decodeURIComponent(pathname).toLowerCase().startsWith("/auth/");
  } catch {
    return true;
  }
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

/**
 * The path and query of the page a form was submitted from, if the browser says.
 * The Referer must match the Origin header, not `request.url`, which may lack the
 * public scheme or host behind a proxy. React Router has already refused actions
 * whose Origin is another site.
 */
export function submittedFrom(request: Request): string | undefined {
  const referer = request.headers.get("Referer");
  if (!referer || !URL.canParse(referer)) return undefined;
  const { origin, pathname, search } = new URL(referer);
  return origin === request.headers.get("Origin") ? pathname + search : undefined;
}

/**
 * The path and query of the page a request was made for. Pass the `url` argument
 * of the loader or action, not `request.url`: on client-side navigations that is
 * the data request's URL, such as /gardens.data.
 */
export function currentPath(url: URL): string {
  return url.pathname + url.search;
}
