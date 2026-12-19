import { createCookieSessionStorage, redirect } from "react-router";
import { currentPath, getReturnTo, withReturnTo } from "~/lib/return-to";

type SessionData = {
  token: string;
  userId: string;
};

type SessionFlash = {
  error: string;
};

const { getSession, commitSession, destroySession } =
  createCookieSessionStorage<SessionData, SessionFlash>({
    cookie: {
      name: "__hf_session",
      httpOnly: true,
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: "/",
      sameSite: "lax",
      secrets: [process.env.SESSION_SECRET!],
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
 * comes back to `returnTo`: by default the page they asked for. An action's URL
 * may not be a page, so actions only come back if they pass `returnTo`.
 */
export async function requireToken(
  request: Request,
  returnTo = request.method === "GET" ? currentPath(request) : undefined
): Promise<string> {
  const token = await getToken(request);
  if (!token) {
    throw redirect(withReturnTo("/auth/login", returnTo));
  }
  return token;
}

export async function createUserSession(
  token: string,
  userId: string,
  redirectTo: string
): Promise<Response> {
  const session = await getSession();
  session.set("token", token);
  session.set("userId", userId);
  return redirect(redirectTo, {
    headers: { "Set-Cookie": await commitSession(session) },
  });
}

export async function destroyUserSession(request: Request): Promise<Response> {
  const session = await getSession(request.headers.get("Cookie"));
  return redirect(withReturnTo("/auth/login", getReturnTo(request)), {
    headers: { "Set-Cookie": await destroySession(session) },
  });
}
