// Production server (`npm start`). Does what `react-router-serve` does, but keeps
// tokens out of the request log: that CLI logs full URLs and can't be configured.
import "./env.js"; // must stay first

import { BlockList, isIP } from "node:net";
import os from "node:os";
import path from "node:path";

import { createRequestHandler } from "@react-router/express";
import compression from "compression";
import express from "express";
import morgan from "morgan";

import * as build from "./build/server/index.js";

const TOKEN_ROUTES = new Set(["invitations", "accept-invitation"]);
// A slash or backslash, plain or percent-encoded (more than once, too)
const SEPARATOR = /\/|%(?:25)*(?:2f|5c)/gi;

/** The path to log: no query string, and no token from `/invitations/{token}` links. */
function loggedPath(originalUrl) {
  let pathname;
  try {
    // Parse as the router does, after dropping the host some clients send in the request line.
    const target = originalUrl.replace(/^[a-z][a-z\d+.-]*:\/\/[^/?#]*/i, "");
    pathname = new URL(`http://localhost${target}`).pathname;
  } catch {
    return "[invalid url]";
  }

  // Look for the route name in every segment, to catch links that were mangled on the way.
  let start = 0;
  for (const separator of pathname.matchAll(SEPARATOR)) {
    const end = separator.index;
    const segment = decode(pathname.slice(start, end)).trim().toLowerCase();
    const rest = pathname.slice(end);
    if (TOKEN_ROUTES.has(segment) && rest.replace(SEPARATOR, "")) {
      return `${pathname.slice(0, end)}/[redacted]${rest.endsWith(".data") ? ".data" : ""}`;
    }
    start = end + separator[0].length;
  }
  return pathname;
}

function decode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

const loopback = new BlockList();
loopback.addSubnet("127.0.0.0", 8);
loopback.addAddress("::1", "ipv6");

/**
 * The visitor's IP. Our reverse proxy runs on this machine and appends the address it saw
 * to X-Forwarded-For, so only the last entry counts, and only on a loopback connection:
 * anything else in the header came from the client, who can put anything there.
 */
function clientIp(req) {
  const peer = req.socket.remoteAddress?.replace(/^::ffff:(?=\d+\.)/i, "");
  if (!peer || !loopback.check(peer, isIP(peer) === 6 ? "ipv6" : "ipv4")) return peer;
  const forwarded = req.headers["x-forwarded-for"]?.split(",").at(-1).trim();
  return forwarded && isIP(forwarded) ? forwarded : peer;
}

// The "tiny" format, with the path in place of the full URL.
morgan.token("path", (req) => loggedPath(req.originalUrl));
const logFormat = ":method :path :status :res[content-length] - :response-time ms";

const app = express();
app.disable("x-powered-by");
app.use(compression());
app.use(
  path.posix.join(build.publicPath, "assets"),
  express.static(path.join(build.assetsBuildDirectory, "assets"), {
    immutable: true,
    maxAge: "1y",
  }),
);
app.use(build.publicPath, express.static(build.assetsBuildDirectory));
app.use(express.static("public", { maxAge: "1h" }));
app.use(morgan(logFormat));
// The app forwards this header to the API (authClient in app/.server/api.ts), which limits
// sign-ins per IP. Not done with Express's "trust proxy", which would also trust
// X-Forwarded-Host.
app.use((req, _res, next) => {
  const ip = clientIp(req);
  if (ip) req.headers["x-forwarded-for"] = ip;
  else delete req.headers["x-forwarded-for"];
  next();
});
app.all("*", createRequestHandler({ build, mode: process.env.NODE_ENV }));

// Express's default handler logs the error, and for a URL it can't decode the message
// quotes the URL. The request log already has a redacted line for those.
app.use((error, _req, res, next) => {
  const badUrl = error instanceof URIError || error?.code === "ERR_INVALID_URL";
  if (!badUrl) console.error(error);
  if (res.headersSent) return next(error);
  const status = badUrl ? 400 : 500;
  res.status(status).type("text").send(badUrl ? "Bad Request" : "Internal Server Error");
});

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST;
const server = host ? app.listen(port, host, onListen) : app.listen(port, onListen);

function onListen() {
  const address =
    host ||
    Object.values(os.networkInterfaces())
      .flat()
      .find((ip) => ip?.family === "IPv4" && !ip.internal)?.address;
  const url = `http://localhost:${server.address().port}`;
  console.log(
    address ? `[server] ${url} (http://${address}:${server.address().port})` : `[server] ${url}`,
  );
}

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => server.close((error) => error && console.error(error)));
}
