import { redirect } from "react-router";
import type { Route } from "./+types/accept-invitation-redirect";

export async function loader({ url, params }: Route.LoaderArgs) {
  throw redirect(`/invitations/${encodeURIComponent(params.token)}${url.search}`);
}
