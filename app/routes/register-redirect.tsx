import { redirect } from "react-router";
import type { Route } from "./+types/register-redirect";

export async function loader({ url }: Route.LoaderArgs) {
  const token = url.searchParams.get("token");
  const destination = token
    ? `/auth/register?token=${encodeURIComponent(token)}`
    : "/auth/register";
  throw redirect(destination, 301);
}
