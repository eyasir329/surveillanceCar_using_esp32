FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl python3 python3-serial \
 && curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR=/usr/local/bin sh -s 1.1.1
ENV ARDUINO_BOARD_MANAGER_ADDITIONAL_URLS=https://espressif.github.io/arduino-esp32/package_esp32_index.json
# retried because the toolchain is large; finished downloads are reused
RUN arduino-cli core update-index && for try in 1 2 3 4 5; do arduino-cli core install esp32:esp32@3.1.1 && exit 0; sleep 10; done; exit 1
WORKDIR /sketch/surveillance_car
ENTRYPOINT ["arduino-cli"]
CMD ["compile", "--fqbn", "esp32:esp32:esp32cam", "."]
