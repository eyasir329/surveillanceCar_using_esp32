# Setup and troubleshooting

You need Docker with Compose. Run all commands from the repository root.

## Simulator

    docker compose up -d --build

Open http://localhost:8080. Stop with `docker compose down`.

## Real car

1. Wi-Fi: `cp firmware/surveillance_car/secrets.example.h firmware/surveillance_car/secrets.h` and edit it.
   The board supports 2.4 GHz only.
2. Build (the first run downloads about 1 GB):

       docker compose run --build --rm firmware compile --fqbn esp32:esp32:esp32cam --output-dir /sketch/build .

3. Flash: connect the USB-serial adapter (TX to U0R, RX to U0T, 5V, GND), tie GPIO0 to GND, reset.

       docker run --rm --device /dev/ttyUSB0 -v "$PWD/firmware:/sketch" \
         surveillance-car-firmware upload -p /dev/ttyUSB0 \
         --fqbn esp32:esp32:esp32cam --input-dir /sketch/build .

4. Remove the GPIO0 wire, reset, and read the IP on the serial monitor at 115200 baud:

       docker run --rm -it --device /dev/ttyUSB0 surveillance-car-firmware \
         monitor -p /dev/ttyUSB0 -c baudrate=115200

5. `cp .env.example .env`, set `CAR_HOST` to that IP, then `docker compose up -d app`.
   The PC and the car must be on the same network.

For the first test, lift the wheels off the ground.

## Phone access
In `.env` set `APP_BIND=0.0.0.0` and an `APP_PASSWORD`, run `docker compose up -d app`, then open
`http://<PC IP>:8080`. The connection is plain HTTP, so use it only on a network you trust.

## Problems

| Symptom | Check |
|---|---|
| "Car unreachable" | car powered, `CAR_HOST` correct, same network |
| Commands work, no video | another screen may hold the stream; press Reload video |
| Flashing fails to connect | GPIO0 to GND, reset, TX and RX crossed |
| Board reboots when driving | weak power supply |
| Steering or camera moves the wrong way | swap the signs in the sketch and in `sim/car.py` |
