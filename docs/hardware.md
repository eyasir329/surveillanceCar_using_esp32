# Hardware

![The finished car](images/car.jpg)

## Parts
- AI-Thinker ESP32-CAM with an external antenna
- L298N motor driver and DC drive motor
- Three servos: steering, camera pan, camera tilt
- Battery supply, 4-wheel chassis, headlights
- A USB-serial adapter for flashing

## Wiring

| Signal | GPIO |
|---|---|
| L298N IN1 (forward) | 15 |
| L298N IN2 (backward) | 12 |
| L298N ENA (speed, PWM) | 4 |
| Pan servo | 13 |
| Tilt servo | 2 |
| Steering servo | 14 |

These numbers come from the last working sketch (`experiments/drive-v5`). Check them against the car.

## Board notes
- GPIO4 also drives the on-board flash LED, so the LED lights with motor speed.
- GPIO12, 15 and 2 are boot strapping pins. If flashing or booting fails, disconnect those wires and retry.
- Headlights have no software control.
- Power the motors and servos from a supply that can take their load; share ground with the board.
