# Architecture

```
browser ── HTTP ──> app (Node, :8080) ── HTTP ──> car :80  /action   commands and state
                                       └─ HTTP ──> car :81  /stream   MJPEG video
```

The browser only talks to the app. The app talks to whatever `CAR_HOST` names: the real ESP32-CAM or
the simulator (`sim`), which answers the same protocol.

| Part | Code | Role |
|---|---|---|
| Dashboard | `app/public/` | plain HTML, CSS and JavaScript, no build step |
| Server | `app/server.js` | serves the page, checks input and password, relays commands and video; no npm packages |
| Simulator | `sim/car.py` | Python with Pillow; draws a road that follows pan, tilt, steering and speed |
| Firmware | `firmware/surveillance_car/` | Arduino C++ for ESP32 core 3.x |

## Why this stack
- One small server with no dependencies is enough for one page and one car; there is no database.
- Video stays MJPEG because the ESP32-CAM produces JPEG frames and browsers show it in an `<img>`.
- Docker Compose gives the same setup on any PC and holds the firmware toolchain too.

## Stopping safely
Holding a drive button repeats the command about every 200 ms; releasing it sends `stop`. The browser
sends commands one at a time, so an old `forward` cannot arrive after `stop`. If commands stop arriving
(closed tab, lost Wi-Fi), the car stops the motor after 600 ms.

## Limits
- One video viewer at a time (the ESP32 stream server handles one client).
- No automatic driving: the car has no distance or line sensors.
