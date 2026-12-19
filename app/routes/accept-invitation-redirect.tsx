import { redirect } from "react-router";
import type { Route } from "./+types/accept-invitation-redirect";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { search } = new URL(request.url);
  throw redirect(`/invitations/${encodeURIComponent(params.token)}${search}`);
}
