// ESP32-CAM surveillance car (AI-Thinker). Needs ESP32 Arduino core 3.x.
// Port 80: GET /action?go=<command>[&speed=80..255] -> JSON state
// Port 81: GET /stream -> MJPEG
#include <WiFi.h>
#include "esp_camera.h"
#include "esp_http_server.h"
#include "soc/rtc_cntl_reg.h"
#include "soc/soc.h"
#include "secrets.h"

// Wiring of the built car
#define MOTOR_FORWARD_PIN 15
#define MOTOR_BACKWARD_PIN 12
#define MOTOR_SPEED_PIN 4
#define PAN_PIN 13
#define TILT_PIN 2
#define STEER_PIN 14

// LEDC channels; the camera owns channel/timer 0
#define PAN_CH 2
#define TILT_CH 3
#define STEER_CH 4
#define MOTOR_CH 6

// Motor stops if no drive command arrives for this long (lost Wi-Fi, closed tab)
#define DRIVE_TIMEOUT_MS 600

static int pan = 70, tilt = 70, steer = 90, speed = 0;
static int motor = 0;  // 1 forward, -1 backward, 0 stopped
static volatile uint32_t lastDrive = 0;
static SemaphoreHandle_t motorLock;

static void writeServo(int pin, int angle) {
  uint32_t us = map(angle, 0, 180, 1000, 2000);
  ledcWrite(pin, us * 16383 / 20000);  // 14-bit duty at 50 Hz
}

static void setMotor(int dir, int pwm) {
  motor = dir;
  speed = dir ? pwm : 0;
  digitalWrite(MOTOR_FORWARD_PIN, dir > 0);
  digitalWrite(MOTOR_BACKWARD_PIN, dir < 0);
  ledcWrite(MOTOR_SPEED_PIN, speed);
}

static bool runCommand(const char *cmd, int pwm) {
  if (!strcmp(cmd, "forward") || !strcmp(cmd, "backward")) {
    xSemaphoreTake(motorLock, portMAX_DELAY);
    lastDrive = millis();
    setMotor(cmd[0] == 'f' ? 1 : -1, constrain(pwm, 80, 255));
    xSemaphoreGive(motorLock);
  } else if (!strcmp(cmd, "stop")) {
    xSemaphoreTake(motorLock, portMAX_DELAY);
    setMotor(0, 0);
    xSemaphoreGive(motorLock);
  } else if (!strcmp(cmd, "left") || !strcmp(cmd, "right") || !strcmp(cmd, "center")) {
    steer = cmd[0] == 'c' ? 90 : constrain(steer + (cmd[0] == 'l' ? 10 : -10), 30, 150);
    writeServo(STEER_PIN, steer);
  } else if (!strcmp(cmd, "cam_left") || !strcmp(cmd, "cam_right")) {
    pan = constrain(pan + (!strcmp(cmd, "cam_left") ? 10 : -10), 0, 170);
    writeServo(PAN_PIN, pan);
  } else if (!strcmp(cmd, "cam_up") || !strcmp(cmd, "cam_down")) {
    tilt = constrain(tilt + (!strcmp(cmd, "cam_down") ? 10 : -10), 0, 170);
    writeServo(TILT_PIN, tilt);
  } else if (!strcmp(cmd, "cam_center")) {
    pan = tilt = 90;
    writeServo(PAN_PIN, pan);
    writeServo(TILT_PIN, tilt);
  } else if (strcmp(cmd, "status")) {
    return false;
  }
  return true;
}

static esp_err_t action_handler(httpd_req_t *req) {
  char query[64], cmd[16], value[8] = "150";
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) != ESP_OK ||
      httpd_query_key_value(query, "go", cmd, sizeof(cmd)) != ESP_OK) {
    return httpd_resp_send_err(req, HTTPD_400_BAD_REQUEST, "Missing go");
  }
  httpd_query_key_value(query, "speed", value, sizeof(value));
  if (!runCommand(cmd, atoi(value))) {
    return httpd_resp_send_err(req, HTTPD_400_BAD_REQUEST, "Unknown command");
  }
  char json[96];
  snprintf(json, sizeof(json), "{\"pan\":%d,\"tilt\":%d,\"steer\":%d,\"motor\":%d,\"speed\":%d}",
           pan, tilt, steer, motor, speed);
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_sendstr(req, json);
}

static esp_err_t stream_handler(httpd_req_t *req) {
  esp_err_t res = httpd_resp_set_type(req, "multipart/x-mixed-replace;boundary=frame");
  while (res == ESP_OK) {
    camera_fb_t *fb = esp_camera_fb_get();
    if (!fb) return ESP_FAIL;
    char head[80];
    size_t n = snprintf(head, sizeof(head),
                        "--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n", fb->len);
    res = httpd_resp_send_chunk(req, head, n);
    if (res == ESP_OK) res = httpd_resp_send_chunk(req, (const char *)fb->buf, fb->len);
    if (res == ESP_OK) res = httpd_resp_send_chunk(req, "\r\n", 2);
    esp_camera_fb_return(fb);
  }
  return res;
}

static void initCamera() {
  camera_config_t c = {};
  c.ledc_channel = LEDC_CHANNEL_0;
  c.ledc_timer = LEDC_TIMER_0;
  c.pin_d0 = 5;
  c.pin_d1 = 18;
  c.pin_d2 = 19;
  c.pin_d3 = 21;
  c.pin_d4 = 36;
  c.pin_d5 = 39;
  c.pin_d6 = 34;
  c.pin_d7 = 35;
  c.pin_xclk = 0;
  c.pin_pclk = 22;
  c.pin_vsync = 25;
  c.pin_href = 23;
  c.pin_sccb_sda = 26;
  c.pin_sccb_scl = 27;
  c.pin_pwdn = 32;
  c.pin_reset = -1;
  c.xclk_freq_hz = 20000000;
  c.pixel_format = PIXFORMAT_JPEG;
  c.frame_size = FRAMESIZE_VGA;
  c.jpeg_quality = psramFound() ? 10 : 12;
  c.fb_count = psramFound() ? 2 : 1;
  c.fb_location = psramFound() ? CAMERA_FB_IN_PSRAM : CAMERA_FB_IN_DRAM;
  esp_err_t err = esp_camera_init(&c);
  if (err != ESP_OK) Serial.printf("Camera init failed: 0x%x\n", err);
}

static void startServers() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  httpd_handle_t control = NULL, stream = NULL;
  httpd_uri_t action = {.uri = "/action", .method = HTTP_GET, .handler = action_handler, .user_ctx = NULL};
  httpd_uri_t video = {.uri = "/stream", .method = HTTP_GET, .handler = stream_handler, .user_ctx = NULL};
  if (httpd_start(&control, &config) == ESP_OK) httpd_register_uri_handler(control, &action);
  config.server_port += 1;
  config.ctrl_port += 1;
  if (httpd_start(&stream, &config) == ESP_OK) httpd_register_uri_handler(stream, &video);
}

void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);  // motors dip the supply
  Serial.begin(115200);
  motorLock = xSemaphoreCreateMutex();
  initCamera();

  pinMode(MOTOR_FORWARD_PIN, OUTPUT);
  pinMode(MOTOR_BACKWARD_PIN, OUTPUT);
  ledcAttachChannel(MOTOR_SPEED_PIN, 1000, 8, MOTOR_CH);
  setMotor(0, 0);
  ledcAttachChannel(PAN_PIN, 50, 14, PAN_CH);
  ledcAttachChannel(TILT_PIN, 50, 14, TILT_CH);
  ledcAttachChannel(STEER_PIN, 50, 14, STEER_CH);
  writeServo(PAN_PIN, pan);
  writeServo(TILT_PIN, tilt);
  writeServo(STEER_PIN, steer);

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.printf("\nCar ready. Set CAR_HOST=%s\n", WiFi.localIP().toString().c_str());
  startServers();
}

void loop() {
  xSemaphoreTake(motorLock, portMAX_DELAY);
  if (motor && millis() - lastDrive > DRIVE_TIMEOUT_MS) setMotor(0, 0);
  xSemaphoreGive(motorLock);
  delay(20);
}
