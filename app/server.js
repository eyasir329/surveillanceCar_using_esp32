// Single app: serves the dashboard and relays commands and video to the car.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { timingSafeEqual, createHash } from "node:crypto";

const COMMANDS = new Set([
  "forward", "backward", "stop", "left", "right", "center",
  "cam_up", "cam_down", "cam_left", "cam_right", "cam_center",
]);
const FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript"],
  "/style.css": ["style.css", "text/css"],
};

const digest = (s) => createHash("sha256").update(s).digest();

export function createApp({ carUrl, streamUrl, password = "" }) {
  const allowed = (req) => {
    if (!password) return true;
    const [, encoded = ""] = (req.headers.authorization ?? "").split(" ");
    const given = Buffer.from(encoded, "base64").toString().split(":").slice(1).join(":");
    return timingSafeEqual(digest(given), digest(password));
  };
  const json = (res, status, body) =>
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));

  async function car(res, go, speed) {
    try {
      const url = `${carUrl}/action?go=${go}${speed ? `&speed=${speed}` : ""}`;
      const reply = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (!reply.ok) throw new Error(`car answered ${reply.status}`);
      json(res, 200, await reply.json());
    } catch (error) {
      json(res, 502, { error: `Car unreachable: ${error.message}` });
    }
  }

  // shortcut: the ESP32 serves one stream client; revisit when two screens must watch at once
  function stream(res) {
    const upstream = http.get(streamUrl, (reply) => {
      res.writeHead(reply.statusCode, { "Content-Type": reply.headers["content-type"] });
      reply.pipe(res);
    });
    upstream.setTimeout(5000, () => upstream.destroy(new Error("stream timeout")));
    upstream.on("error", () => (res.headersSent ? res.destroy() : res.writeHead(502).end()));
    res.on("close", () => upstream.destroy());
  }

  return http.createServer(async (req, res) => {
    if (!allowed(req)) {
      return res.writeHead(401, { "WWW-Authenticate": 'Basic realm="car"' }).end();
    }
    const path = req.url.split("?")[0];

    if (req.method === "GET" && path === "/api/status") return car(res, "status");
    if (req.method === "GET" && path === "/api/stream") return stream(res);
    if (req.method === "POST" && path === "/api/command") {
      // Requiring JSON forces a CORS preflight, so other websites cannot drive the car.
      if (req.headers["content-type"] !== "application/json") return json(res, 415, { error: "JSON only" });
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 200) return json(res, 413, { error: "Too large" });
      }
      let command, speed;
      try {
        ({ command, speed } = JSON.parse(body));
      } catch {
        return json(res, 400, { error: "Bad JSON" });
      }
      if (!COMMANDS.has(command)) return json(res, 400, { error: "Unknown command" });
      if (speed !== undefined && !(Number.isInteger(speed) && speed >= 80 && speed <= 255)) {
        return json(res, 400, { error: "Speed must be 80-255" });
      }
      return car(res, command, speed);
    }
    if (req.method === "GET" && Object.hasOwn(FILES, path)) {
      const [file, type] = FILES[path];
      res.writeHead(200, { "Content-Type": type });
      return res.end(await readFile(new URL(`public/${file}`, import.meta.url)));
    }
    json(res, 404, { error: "Not found" });
  });
}

if (import.meta.main ?? process.argv[1]?.endsWith("server.js")) {
  const host = process.env.CAR_HOST || "sim";
  createApp({
    carUrl: `http://${host}`,
    streamUrl: `http://${host}:81/stream`,
    password: process.env.APP_PASSWORD,
  }).listen(8080, () => console.log(`Dashboard on :8080, car at ${host}`));
}
