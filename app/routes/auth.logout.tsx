import { Form, Link, redirect, useNavigation } from "react-router";
import { AuthShell } from "~/components/layout/AuthShell";
import { Button } from "~/components/ui/Button";
import { destroyUserSession, getToken } from "~/.server/session";
import type { Route } from "./+types/auth.logout";

export function meta() {
  return [{ title: "Sign out — harvesting.food" }];
}

// A GET must not sign the user out: any site can trigger one, for example with
// an <img>. Ask first, and let the action do it.
export async function loader({ request }: Route.LoaderArgs) {
  if (!(await getToken(request))) throw redirect("/auth/login");
  return null;
}

export async function action() {
  return destroyUserSession();
}

export default function Logout() {
  const navigation = useNavigation();

  return (
    <AuthShell title="Sign out of your account?">
      <Form method="post" className="flex flex-col gap-5">
        <Button type="submit" isLoading={navigation.state === "submitting"}>
          Sign out
        </Button>
      </Form>
      <p className="mt-6 text-center text-sm text-gray-600">
        <Link to="/gardens" className="text-green-700 hover:underline">
          Back to My Gardens
        </Link>
      </p>
    </AuthShell>
  );
}
