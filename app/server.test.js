import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "./server.js";

const listen = (server) =>
  new Promise((done) => server.listen(0, "127.0.0.1", () => done(`http://127.0.0.1:${server.address().port}`)));

test("auth, validation and relay", async (t) => {
  const seen = [];
  const fakeCar = http.createServer((req, res) => {
    seen.push(req.url);
    res.end('{"motor":1}');
  });
  const carUrl = await listen(fakeCar);
  const app = createApp({ carUrl, streamUrl: `${carUrl}/stream`, password: "pw" });
  const url = await listen(app);
  t.after(() => (app.close(), fakeCar.close()));

  const auth = { authorization: `Basic ${btoa("u:pw")}`, "content-type": "application/json" };
  const send = (body, headers = auth) => fetch(`${url}/api/command`, { method: "POST", headers, body });

  assert.equal((await send("{}", {})).status, 401);
  assert.equal((await send("{}", { ...auth, authorization: `Basic ${btoa("u:no")}` })).status, 401);
  assert.equal((await send("{}", { ...auth, "content-type": "text/plain" })).status, 415);
  assert.equal((await send("nope")).status, 400);
  assert.equal((await send('{"command":"status&x=1"}')).status, 400);
  assert.equal((await send('{"command":"forward","speed":"200"}')).status, 400);
  assert.equal(seen.length, 0);
  assert.deepEqual(await (await send('{"command":"forward","speed":200}')).json(), { motor: 1 });
  assert.deepEqual(seen, ["/action?go=forward&speed=200"]);
});
