import { redirect } from "react-router";
import type { Route } from "./+types/reset-password-redirect";

export async function loader({ request }: Route.LoaderArgs) {
  const { search } = new URL(request.url);
  throw redirect(`/auth/reset-password${search}`);
}
