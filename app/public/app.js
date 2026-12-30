const $ = (id) => document.getElementById(id);
const DRIVE = new Set(["forward", "backward"]);
const REPEAT_MS = 200; // the car stops the motor after 600 ms of silence

function show(state) {
  const online = !state.error;
  $("link").textContent = online ? "Car online" : state.error;
  $("link").className = online ? "ok" : "bad";
  if (!online) return;
  $("motor").textContent = state.motor ? `${state.motor > 0 ? "Forward" : "Backward"} ${state.speed}` : "Stopped";
  for (const key of ["steer", "pan", "tilt"]) $(key).textContent = `${state[key]}°`;
}

async function request(url, options) {
  try {
    const reply = await fetch(url, { ...options, signal: AbortSignal.timeout(3000) });
    show(await reply.json());
  } catch {
    show({ error: "App server unreachable" });
  }
}

const send = (command) =>
  request("/api/command", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command, speed: DRIVE.has(command) ? Number($("speed").value) : undefined }),
  });

// Commands go one at a time so a late "forward" cannot arrive after "stop".
let queue = Promise.resolve();
let pending = 0;
function enqueue(command) {
  pending++;
  queue = queue.then(() => send(command)).finally(() => pending--);
}

const held = new Map(); // button -> repeat timer
function press(button) {
  if (held.has(button)) return;
  const { cmd } = button.dataset;
  button.classList.add("active");
  enqueue(cmd);
  const repeats = !["stop", "center", "cam_center"].includes(cmd);
  held.set(button, repeats ? setInterval(() => pending || enqueue(cmd), REPEAT_MS) : 0);
}
function release(button) {
  if (!held.has(button)) return;
  clearInterval(held.get(button));
  held.delete(button);
  button.classList.remove("active");
  if (DRIVE.has(button.dataset.cmd)) enqueue("stop");
}
const releaseAll = () => [...held.keys()].forEach(release);

const keys = new Map();
for (const button of document.querySelectorAll("[data-cmd]")) {
  keys.set(button.dataset.key, button);
  button.addEventListener("pointerdown", (e) => {
    button.setPointerCapture(e.pointerId);
    press(button);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) {
    button.addEventListener(type, () => release(button));
  }
  button.addEventListener("contextmenu", (e) => e.preventDefault());
}

addEventListener("keydown", (e) => {
  // Enter or Space on a focused button presses that button
  const focused = e.target.closest?.("[data-cmd]");
  const button = focused && (e.code === "Enter" || e.code === "Space") ? focused : keys.get(e.code);
  if (!button || e.ctrlKey || e.metaKey || e.altKey || e.target.id === "speed") return;
  e.preventDefault();
  if (!e.repeat) press(button);
});
addEventListener("keyup", (e) => {
  const focused = e.target.closest?.("[data-cmd]");
  const button = focused && (e.code === "Enter" || e.code === "Space") ? focused : keys.get(e.code);
  if (button) release(button);
});
addEventListener("blur", releaseAll);
document.addEventListener("visibilitychange", () => document.hidden && releaseAll());

$("speed").addEventListener("input", (e) => ($("speedOut").value = e.target.value));

const loadVideo = () => ($("video").src = `/api/stream?t=${Date.now()}`);
$("reload").addEventListener("click", loadVideo);
$("video").addEventListener("error", () => setTimeout(loadVideo, 3000));
$("snapshot").addEventListener("click", () => {
  const video = $("video");
  if (!video.naturalWidth) return;
  const canvas = Object.assign(document.createElement("canvas"), {
    width: video.naturalWidth,
    height: video.naturalHeight,
  });
  canvas.getContext("2d").drawImage(video, 0, 0);
  const name = `car-${new Date().toISOString().replace(/[:.]/g, "-")}.jpg`;
  Object.assign(document.createElement("a"), { href: canvas.toDataURL("image/jpeg"), download: name }).click();
});

loadVideo();
(async function poll() {
  if (!pending) await request("/api/status");
  setTimeout(poll, 2000);
})();
