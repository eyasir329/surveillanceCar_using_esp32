# Experiments

Earlier sketches from building the car, kept as a record. **None of them is the current firmware**; that is
[`../firmware/surveillance_car`](../firmware/surveillance_car). Pin numbers differ between sketches, so
check them before flashing one. Wi-Fi details are placeholders. Some were written for older library versions and were not rebuilt.

| Folder | What it tried |
|---|---|
| `camera-web-server/` | Espressif's CameraWebServer example |
| `web-server/` | basic web server on the board |
| `flash-light/` | the on-board flash LED (GPIO4) |
| `pan-tilt-practice/` | two servos for pan and tilt |
| `pan-tilt-camera/` | pan-tilt with live video |
| `motor-steering/` | L298N motor and steering servo |
| `message-test/` | board sending messages to a computer |
| `first-integration/` | first combined page; motor logic left empty |
| `drive-v1/` to `drive-v5/` | successive full-car versions; v3 and v4 are identical; v5 is the base of the current firmware |
| `drive-page-mockup.html` | early control page layout |
