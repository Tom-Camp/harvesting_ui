import {
  type RouteConfig,
  index,
  layout,
  prefix,
  route,
} from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),

  // Redirect /register?token=... → /auth/register?token=... (backend email links)
  route("register", "routes/register-redirect.tsx"),

  // Old paths in garden invite and password reset emails sent before
  // harvesting_api#146. Keep until those links (7-day tokens) have expired.
  route("accept-invitation/:token", "routes/accept-invitation-redirect.tsx"),
  route("reset-password", "routes/reset-password-redirect.tsx"),

  // Auth (no app shell)
  route("auth/login", "routes/auth.login.tsx"),
  route("auth/register", "routes/auth.register.tsx"),
  route("auth/logout", "routes/auth.logout.tsx"),
  route("auth/forgot-password", "routes/auth.forgot-password.tsx"),
  route("auth/reset-password", "routes/auth.reset-password.tsx"),

  // Authenticated routes
  layout("routes/_app.tsx", [
    route("settings", "routes/_app.settings.tsx"),
    route("feedback", "routes/_app.feedback.tsx"),
    route("help", "routes/_app.help.tsx", [
      index("routes/_app.help._index.tsx"),
      route("gardens", "routes/_app.help.gardens.tsx"),
      route("plants", "routes/_app.help.plants.tsx"),
      route("notes", "routes/_app.help.notes.tsx"),
      route("harvests", "routes/_app.help.harvests.tsx"),
      route("ai-tips", "routes/_app.help.ai-tips.tsx"),
      route("account", "routes/_app.help.account.tsx"),
    ]),
    ...prefix("admin", [
      layout("routes/_app.admin.tsx", [
        index("routes/_app.admin._index.tsx"),
        route("users", "routes/_app.admin.users.tsx"),
        route("gardens", "routes/_app.admin.gardens.tsx"),
        route("invitations", "routes/_app.admin.invitations.tsx"),
      ]),
    ]),
    route("invitations/:token", "routes/_app.invitations.$token.tsx"),
    ...prefix("gardens", [
      index("routes/_app.gardens.tsx"),
      route("new", "routes/_app.gardens.new.tsx"),
      route(":gardenSlug", "routes/_app.gardens.$gardenSlug.tsx", [
        index("routes/_app.gardens.$gardenSlug._index.tsx"),
        route("edit", "routes/_app.gardens.$gardenSlug.edit.tsx"),
        route("members", "routes/_app.gardens.$gardenSlug.members.tsx"),
        route(
          "plants/:plantId",
          "routes/_app.gardens.$gardenSlug.plants.$plantId.tsx"
        ),
      ]),
    ]),
  ]),
] satisfies RouteConfig;
