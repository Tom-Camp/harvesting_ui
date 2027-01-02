import { createCookieSessionStorage, redirect, type LoaderFunctionArgs } from "react-router";
import { currentPath, submittedFrom, withReturnTo } from "~/lib/return-to";

type SessionData = {
  token: string;
};

type SessionFlash = {
  error: string;
};

const MIN_SECRET_LENGTH = 32;

/**
 * The cookie signing secrets, newest first: cookies are signed with the first
 * and accepted if any of them match. Runs on import, so a misconfigured server
 * fails to start instead of signing sessions with a missing or weak secret.
 */
function sessionSecrets(): string[] {
  const current = process.env.SESSION_SECRET;
  if (!current || current.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `SESSION_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters. Generate one with: openssl rand -hex 32`
    );
  }
  const previous = process.env.SESSION_SECRET_PREVIOUS;
  if (!previous) return [current];
  if (previous.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `SESSION_SECRET_PREVIOUS must be at least ${MIN_SECRET_LENGTH} characters, or unset.`
    );
  }
  return [current, previous];
}

const { getSession, commitSession, destroySession } =
  createCookieSessionStorage<SessionData, SessionFlash>({
    cookie: {
      name: "__hf_session",
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secrets: sessionSecrets(),
      secure: process.env.NODE_ENV === "production",
    },
  });

export { getSession, commitSession, destroySession };

export async function getToken(request: Request): Promise<string | null> {
  const session = await getSession(request.headers.get("Cookie"));
  return session.get("token") ?? null;
}

/**
 * Returns the session token, or redirects to login. After signing in the user
 * comes back to `returnTo`: by default the page they asked for or, for an action,
 * whose URL may not be a page, the page they submitted from.
 */
export async function requireToken(
  { request, url }: Pick<LoaderFunctionArgs, "request" | "url">,
  returnTo = request.method === "GET" ? currentPath(url) : submittedFrom(request)
): Promise<string> {
  const token = await getToken(request);
  if (!token) {
    throw redirect(withReturnTo("/auth/login", returnTo));
  }
  return token;
}

/**
 * Seconds until the JWT expires, or undefined if that can't be read, which makes
 * the cookie last until the browser closes. The signature isn't checked: the
 * token comes straight from the API, which verifies it on every request.
 */
function tokenMaxAge(token: string): number | undefined {
  try {
    const { exp } = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString("utf8")
    );
    if (typeof exp !== "number") return undefined;
    return Math.max(0, Math.floor(exp - Date.now() / 1000));
  } catch {
    return undefined;
  }
}

export async function createUserSession(
  token: string,
  redirectTo: string
): Promise<Response> {
  const session = await getSession();
  session.set("token", token);
  return redirect(redirectTo, {
    headers: { "Set-Cookie": await commitSession(session, { maxAge: tokenMaxAge(token) }) },
  });
}

/**
 * Clears the session and redirects to login, which brings the user back to
 * `returnTo` if it is given.
 */
export async function destroyUserSession(returnTo?: string): Promise<Response> {
  return redirect(withReturnTo("/auth/login", returnTo), {
    headers: { "Set-Cookie": await destroySession(await getSession()) },
  });
}
