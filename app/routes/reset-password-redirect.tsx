import { redirect } from "react-router";
import type { Route } from "./+types/reset-password-redirect";

export async function loader({ url }: Route.LoaderArgs) {
  throw redirect(`/auth/reset-password${url.search}`);
}
