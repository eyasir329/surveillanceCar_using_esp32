# ESP32 Surveillance Car

A Wi-Fi car with a pan-tilt camera, driven from one web dashboard.
3rd Year, 5th Semester, Microcontroller Lab Project.

<img src="docs/images/car.jpg" alt="The finished surveillance car with ESP32-CAM" width="360">

- Live video and snapshots
- Drive and steer with touch, mouse or keyboard, with adjustable speed
- Camera pan and tilt
- Motor stops by itself if the connection drops
- Runs without the car, using a built-in simulator

## Quick start

    docker compose up -d --build

Open http://localhost:8080. To drive the real car, follow [docs/setup.md](docs/setup.md).

## Repository

| Path | Contents |
|---|---|
| `app/` | dashboard and server |
| `firmware/` | ESP32-CAM sketch and Docker toolchain |
| `sim/` | simulated car |
| `docs/` | [setup](docs/setup.md), [hardware](docs/hardware.md), [architecture](docs/architecture.md), [protocol](docs/protocol.md) |
| `experiments/` | [earlier sketches](experiments/README.md) |

## Tests

    cd app && npm test

## Security
The car has no password of its own, so anyone on its Wi-Fi can control it. The dashboard listens only on
this PC unless you change `APP_BIND`. Earlier commits contain a Wi-Fi
name and password; treat that password as public.

## License
See [LICENSE](LICENSE).
