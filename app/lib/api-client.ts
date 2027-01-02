import { data } from "react-router";
import type { ApiError } from "./types";

class ApiClientError extends Error implements ApiError {
  status: number;
  message: string;

  constructor(message: string, status: number) {
    super(message);
    this.message = message;
    this.status = status;
  }
}

/**
 * Turns an error's `detail` into text to show the user: a string as it is, and a 422's
 * list of `{ loc, msg }` as "First name: String should have at most 100 characters".
 * Uses only the field name and message: `input` can echo back a password. Returns ""
 * if there is nothing readable.
 */
function formatDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (!Array.isArray(detail)) return "";

  return detail
    .filter((error) => typeof error?.msg === "string")
    .map(({ loc, msg }) => {
      // Pydantic puts this before the message of every custom validator.
      const text = msg.replace(/^Value error, /, "");
      const field = Array.isArray(loc) ? loc.at(-1) : undefined;
      // Not a field: an index, or "body" when the whole body is at fault.
      if (typeof field !== "string" || field === "body") return text;

      const label = field.charAt(0).toUpperCase() + field.slice(1).replaceAll("_", " ");
      // Some messages already start with the name: "Username must be 3–30 characters".
      return text.startsWith(`${label} `) ? text : `${label}: ${text}`;
    })
    .join("; ");
}

async function request<T>(
  baseUrl: string,
  path: string,
  options: RequestInit & { token?: string }
): Promise<T> {
  const { token, ...init } = options;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, { ...init, headers });

  if (!response.ok) {
    let message = response.statusText;
    try {
      const body = await response.json();
      if (body?.detail) {
        message = formatDetail(body.detail) || message;
      }
    } catch {
      // keep statusText
    }
    throw new ApiClientError(message, response.status);
  }

  // 204 No Content
  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function createApiClient(
  baseUrl: string,
  token?: string,
  headers?: Record<string, string>
) {
  const opts = { token, headers };

  return {
    get<T>(path: string): Promise<T> {
      return request<T>(baseUrl, path, { method: "GET", ...opts });
    },
    post<T>(path: string, body?: unknown): Promise<T> {
      return request<T>(baseUrl, path, {
        method: "POST",
        body: JSON.stringify(body),
        ...opts,
      });
    },
    patch<T>(path: string, body: unknown): Promise<T> {
      return request<T>(baseUrl, path, {
        method: "PATCH",
        body: JSON.stringify(body),
        ...opts,
      });
    },
    delete(path: string): Promise<void> {
      return request<void>(baseUrl, path, { method: "DELETE", ...opts });
    },
  };
}

/**
 * For a loader's `.catch()`: turns an API 404 into a route error response, which
 * is what error boundaries check for to show "not found". Rethrows the rest.
 */
export function throwNotFound(err: unknown): never {
  if (err instanceof ApiClientError && err.status === 404) {
    throw data(null, { status: 404 });
  }
  throw err;
}

export { ApiClientError };
