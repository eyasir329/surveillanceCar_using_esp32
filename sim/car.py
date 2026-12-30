"""Fake car speaking the firmware's protocol, so the app runs without hardware."""
import io
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from PIL import Image, ImageDraw

DRIVE_TIMEOUT = 0.6
state = {"pan": 70, "tilt": 70, "steer": 90, "motor": 0, "speed": 0}
last_drive = 0.0
distance = 0.0
lock = threading.Lock()


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def expire():
    if state["motor"] and time.monotonic() - last_drive > DRIVE_TIMEOUT:
        state.update(motor=0, speed=0)


def run(cmd, speed=150):
    global last_drive
    with lock:
        expire()
        if cmd in ("forward", "backward"):
            last_drive = time.monotonic()
            state.update(motor=1 if cmd == "forward" else -1, speed=clamp(speed, 80, 255))
        elif cmd == "stop":
            state.update(motor=0, speed=0)
        elif cmd in ("left", "right"):
            state["steer"] = clamp(state["steer"] + (10 if cmd == "left" else -10), 30, 150)
        elif cmd == "center":
            state["steer"] = 90
        elif cmd in ("cam_left", "cam_right"):
            state["pan"] = clamp(state["pan"] + (10 if cmd == "cam_left" else -10), 0, 170)
        elif cmd in ("cam_up", "cam_down"):
            state["tilt"] = clamp(state["tilt"] + (10 if cmd == "cam_down" else -10), 0, 170)
        elif cmd == "cam_center":
            state.update(pan=90, tilt=90)
        elif cmd != "status":
            return None
        return dict(state)


def frame():
    with lock:
        expire()
        s = dict(state)
    img = Image.new("RGB", (640, 480), (120, 170, 220))
    d = ImageDraw.Draw(img)
    x = 320 + (s["pan"] - 90) * 4
    y = 240 + (s["tilt"] - 90) * 3
    d.rectangle([0, y, 640, 480], fill=(70, 80, 70))
    bend = (90 - s["steer"]) * 4
    d.polygon([(x + bend - 15, y), (x + bend + 15, y), (x + 260, 480), (x - 260, 480)], fill=(45, 45, 50))
    for i in range(5):
        t = ((i + distance) % 5) / 5
        cx, cy = x + bend * (1 - t), y + (480 - y) * t
        d.rectangle([cx - 2 - 6 * t, cy, cx + 2 + 6 * t, cy + 8 + 20 * t], fill=(230, 210, 80))
    d.text((10, 10), f"SIMULATOR  {time.strftime('%H:%M:%S')}  {s}", fill=(0, 0, 0))
    out = io.BytesIO()
    img.save(out, "JPEG", quality=80)
    return out.getvalue()


class Control(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlparse(self.path)
        q = parse_qs(url.query)
        try:
            result = run(q["go"][0], int(q.get("speed", ["150"])[0])) if url.path == "/action" else None
        except (KeyError, ValueError):
            result = None
        if result is None:
            return self.send_error(400)
        body = json.dumps(result).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class Stream(Control):
    def do_GET(self):
        global distance
        if self.path != "/stream":
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", "multipart/x-mixed-replace;boundary=frame")
        self.end_headers()
        try:
            while True:
                jpg = frame()
                self.wfile.write(b"--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %d\r\n\r\n%s\r\n" % (len(jpg), jpg))
                time.sleep(0.1)
                distance += state["motor"] * state["speed"] / 500
        except (BrokenPipeError, ConnectionResetError):
            pass


if __name__ == "__main__":
    threading.Thread(target=ThreadingHTTPServer(("", 81), Stream).serve_forever, daemon=True).start()
    ThreadingHTTPServer(("", 80), Control).serve_forever()
