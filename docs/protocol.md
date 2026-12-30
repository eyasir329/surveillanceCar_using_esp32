# Protocol

## Car (firmware and simulator)

`GET :80/action?go=<command>[&speed=80..255]` returns the state:

```json
{"pan":70,"tilt":70,"steer":90,"motor":0,"speed":0}
```

`motor` is 1 forward, -1 backward, 0 stopped. Unknown commands get status 400.
`GET :81/stream` returns `multipart/x-mixed-replace` JPEG frames.

| Command | Effect |
|---|---|
| `forward`, `backward` | run the motor; must repeat within 600 ms. `speed` defaults to 150 |
| `stop` | stop the motor |
| `left`, `right` | steer 10 degrees, limited to 30..150 |
| `center` | steering to 90 |
| `cam_left`, `cam_right` | pan 10 degrees, 0..170 |
| `cam_up`, `cam_down` | tilt 10 degrees, 0..170 |
| `cam_center` | pan and tilt to 90 |
| `status` | state only |

## App

| Request | Meaning |
|---|---|
| `POST /api/command` with `Content-Type: application/json`, body `{"command":"forward","speed":150}` | relay one command |
| `GET /api/status` | car state |
| `GET /api/stream` | relayed video |

Errors are `{"error":"..."}`; 502 means the car did not answer. If `APP_PASSWORD` is set, every request
needs HTTP Basic authentication (any user name).

A new command must be added in the firmware, `sim/car.py` and `COMMANDS` in `app/server.js`.
