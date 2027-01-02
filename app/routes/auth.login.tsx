import {
  Form,
  Link,
  redirect,
  useActionData,
  useNavigation,
  useSearchParams,
} from "react-router";
import { AuthShell } from "~/components/layout/AuthShell";
import { Button } from "~/components/ui/Button";
import { FormError } from "~/components/ui/FormError";
import { Input } from "~/components/ui/Input";
import { loginUser } from "~/.server/api";
import { ApiClientError } from "~/lib/api-client";
import { createUserSession, getToken } from "~/.server/session";
import { getReturnTo } from "~/lib/return-to";
import type { Route } from "./+types/auth.login";

export function meta() {
  return [{ title: "Sign in — harvesting.food" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const token = await getToken(request);
  if (token) throw redirect(getReturnTo(request) ?? "/gardens");
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  try {
    const { access_token } = await loginUser(request, { email, password });
    return createUserSession(access_token, getReturnTo(request) ?? "/gardens");
  } catch (err) {
    if (err instanceof ApiClientError) {
      return { error: err.message };
    }
    return { error: "Something went wrong. Please try again." };
  }
}

export default function Login() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const [searchParams] = useSearchParams();
  const registered = searchParams.get("registered") === "1";

  return (
    <AuthShell title="Sign in to your account">
      {registered && (
        <p className="mb-4 rounded-md bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800">
          Your account has been created. Sign in to continue.
        </p>
      )}
      <Form method="post" className="flex flex-col gap-5">
        <FormError message={actionData?.error} />
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
        <div className="flex flex-col gap-1">
          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
          <div className="text-right">
            <Link to="/auth/forgot-password" className="text-sm text-green-700 hover:underline">
              Forgot your password?
            </Link>
          </div>
        </div>
        <Button type="submit" isLoading={isSubmitting}>
          Sign in
        </Button>
      </Form>
      <p className="mt-6 text-center text-sm text-gray-600">
        Registration is by invitation only.
      </p>
    </AuthShell>
  );
}
