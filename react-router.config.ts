import type { Config } from "@react-router/dev/config";

export default {
  // Config options...
  // Server-side render by default, to enable SPA mode set this to `false`
  ssr: true,
  future: {
    v8_middleware: true,
    v8_splitRouteModules: true,
    v8_viteEnvironmentApi: true,
    v8_passThroughRequests: true,
    v8_trailingSlashAwareDataRequests: true,
  },
  // nginx terminates TLS, so the server sees http:// requests while browsers send
  // `Origin: https://harvesting.food`. Without this, React Router's CSRF check
  // rejects every form submission in production with a 400.
  allowedActionOrigins: ["harvesting.food"],
} satisfies Config;
