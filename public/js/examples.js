// Готові схеми й уроки. Деталь: [id, тип, отвір|[x,z], поворот, властивості]; перша ніжка стає в названий отвір.
(function (G) {
  'use strict';
  const { DEFS, rot, pinPos, settle } = G.Bench;
  const UNO = ['u', 'uno', [-21, 0], 1], BB = ['b', 'bb400', [8, 0], 0];
  const DEFAULT = 'void setup() {\n  // виконається один раз\n}\n\nvoid loop() {\n  // повторюється без кінця\n}\n';
  function make(ex) {
    const parts = [], by = {};
    for (const [id, type, at, r = 0, props = {}] of ex.parts) {
      const d = DEFS[type]; let x, z;
      if (Array.isArray(at)) [x, z] = at; else { const b = by.b, [hx, hz] = pinPos(b, DEFS[b.type].pi[at]), [px, pz] = rot(d.pins[0].x, d.pins[0].z, r); x = hx - px; z = hz - pz; }
      const p = { id, type, x, z, r, props: { ...(d.def || {}), ...props } }; if (d.mcu) p.code = ex.code || DEFAULT; parts.push(p); by[id] = p;
    }
    const end = s => { const i = s.indexOf('.'), id = i < 0 ? 'b' : s.slice(0, i), n = i < 0 ? s : s.slice(i + 1), k = DEFS[by[id].type].pi[n]; if (k === undefined) throw new Error('немає виводу ' + s); return [id, k]; };
    const solder = (ex.solder || []).flatMap(s => { if (s.includes('.')) return [[...end(s), -1]]; const [a, b] = s.split('-').map(n => DEFS.pcb.pi[n]); if (b === undefined) return [['b', a, -1]]; const st = Math.abs(b - a) >= 24 ? 24 * Math.sign(b - a) : Math.sign(b - a), r = []; for (let i = a; i !== b; i += st) r.push(['b', i, i + st]); return r; });
    return settle({ name: ex.name, solder, parts, ...(ex.case ? { case: JSON.parse(JSON.stringify(ex.case)) } : {}), wires: ex.wires.map(([a, b, c], i) => ({ id: 'w' + i, a: end(a), b: end(b), c })) });
  }
  const R = '#d8322b', K = '#22252b', Y = '#f2b90f', Gn = '#1f9d55', Bl = '#2f6fd6', W = '#e9ebee', Or = '#ee7a22', V = '#8a4fc7';
  const GND = ['u.GND3', 'B-2', K], P5 = ['u.5V', 'B+1', R];
  // асистент: одна шина I2S на мікрофон і підсилювач, усе на пайці
  const AW = [['e.3V3', 'i.VDD', R], ['e.GND', 'i.GND', K], ['e.GND', 'i.L/R', K], ['e.5', 'i.SCK', Y], ['e.4', 'i.WS', Gn], ['e.7', 'i.SD', Bl], ['e.5V', 'm.VIN', R], ['e.GND2', 'm.GND', K], ['e.5', 'm.BCLK', Y], ['e.4', 'm.LRC', Gn], ['e.6', 'm.DIN', Or], ['m.+', 's.+', R], ['m.−', 's.−', K], ['e.5V', 'n.5V', R], ['e.GND3', 'n.GND', K], ['e.18', 'n.DIN', Bl]];
  const EX = [
    { name: 'Блимання', desc: 'Перша програма: світлодіод вмикається і гасне щопівсекунди.', tag: 'початок', parts: [UNO, BB, ['l', 'led', 'c12'], ['r', 'res', 'd13', 0, { r: 220 }]],
      wires: [['u.D13', 'a12', Y], ['e17', 'g17', K], ['j17', 'B-17', K], GND],
      code: `const int LED = 13;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(LED, HIGH);
  Serial.println("Світить");
  delay(500);
  digitalWrite(LED, LOW);
  Serial.println("Темно");
  delay(500);
}
` },
    { name: 'Світлофор', desc: 'Три світлодіоди перемикаються, як на перехресті.', tag: 'початок', parts: [UNO, BB, ['l1', 'led', 'c5', 0, { c: 'red' }], ['r1', 'res', 'd6'], ['l2', 'led', 'c13', 0, { c: 'yellow' }], ['r2', 'res', 'd14'], ['l3', 'led', 'c21', 0, { c: 'green' }], ['r3', 'res', 'd22']],
      wires: [['u.D11', 'a5', R], ['u.D10', 'a13', Y], ['u.D9', 'a21', Gn], ['e10', 'B-10', K], ['e18', 'B-18', K], ['e26', 'B-26', K], GND],
      code: `const int RED = 11, YELLOW = 10, GREEN = 9;

void light(int r, int y, int g, int ms) {
  digitalWrite(RED, r);
  digitalWrite(YELLOW, y);
  digitalWrite(GREEN, g);
  delay(ms);
}

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
}

void loop() {
  light(1, 0, 0, 2500);
  light(1, 1, 0, 700);
  light(0, 0, 1, 2500);
  for (int i = 0; i < 3; i++) {
    light(0, 0, 0, 250);
    light(0, 0, 1, 250);
  }
  light(0, 1, 0, 900);
}
` },
    { name: 'Кнопка', desc: 'Натисніть кнопку на столі: світлодіод перемкнеться, а лічильник зросте.', tag: 'початок', parts: [UNO, BB, ['k', 'button', 'e6'], ['l', 'led', 'c16', 0, { c: 'blue' }], ['r', 'res', 'd17', 0, { r: 100 }]],
      wires: [['u.D2', 'a6', Gn], ['j8', 'B-8', K], ['u.D8', 'a16', Bl], ['e21', 'B-21', K], GND],
      code: `const int BTN = 2, LED = 8;
bool on = false;
int presses = 0;

void setup() {
  pinMode(BTN, INPUT_PULLUP);  // відпущена кнопка дає HIGH
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (digitalRead(BTN) == LOW) {
    on = !on;
    presses++;
    digitalWrite(LED, on);
    Serial.print("Натискань: ");
    Serial.println(presses);
    delay(30);                          // брязкіт контактів
    while (digitalRead(BTN) == LOW) {}  // чекаємо, поки відпустять
    delay(30);
  }
}
` },
    { name: 'Плавна яскравість', desc: 'Потенціометр керує яскравістю через ШІМ. Крутіть ручку мишею.', tag: 'початок', parts: [UNO, BB, ['p', 'pot', 'h5'], ['l', 'led', 'c16', 0, { c: 'white' }], ['r', 'res', 'd17', 0, { r: 100 }]],
      wires: [P5, GND, ['j5', 'B-5', K], ['j9', 'B+9', R], ['f7', 'u.A0', Gn], ['u.D9', 'a16', Y], ['e21', 'B-21', K]],
      code: `void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int knob = analogRead(A0);            // 0..1023
  int level = map(knob, 0, 1023, 0, 255);
  analogWrite(9, level);
  Serial.println(level);
  delay(50);
}
` },
    { name: 'Сервопривід і ручка', desc: 'Качалка сервоприводу повторює поворот потенціометра.', tag: 'рух', parts: [UNO, BB, ['p', 'pot', 'c10'], ['s', 'servo', [14, -21], 0]],
      wires: [P5, GND, ['a10', 'T-10', K], ['a14', 'T+14', R], ['B-29', 'T-29', K], ['B+30', 'T+30', R], ['e12', 'u.A0', Gn], ['s.GND', 'T-20', K], ['s.5V', 'T+21', R], ['s.SIG', 'u.D9', Or]],
      code: `#include <Servo.h>

Servo arm;

void setup() {
  arm.attach(9);
}

void loop() {
  int angle = map(analogRead(A0), 0, 1023, 0, 180);
  arm.write(angle);
  delay(15);
}
` },
    { name: 'Нічник', desc: 'Світло вмикається, коли темніє. Натисніть на фоторезистор і зменште освітлення.', tag: 'датчики', parts: [UNO, BB, ['f', 'ldr', 'c6', 0, { lux: 300 }], ['r1', 'res', 'd8', 0, { r: 10000 }], ['l', 'led', 'c20', 0, { c: 'yellow' }], ['r2', 'res', 'd21', 0, { r: 220 }]],
      wires: [P5, GND, ['a6', 'T+6', R], ['B+30', 'T+30', R], ['e12', 'B-12', K], ['a8', 'u.A0', Gn], ['u.D6', 'a20', Y], ['e25', 'B-25', K]],
      code: `const int LAMP = 6;

void setup() {
  pinMode(LAMP, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int light = analogRead(A0);
  Serial.println(light);
  if (light < 550) digitalWrite(LAMP, HIGH);
  if (light > 650) digitalWrite(LAMP, LOW);
  delay(100);
}
` },
    { name: 'Парктронік', desc: 'Далекомір пищить частіше, коли предмет ближче. Відстань змінює повзунок датчика.', tag: 'датчики', parts: [UNO, BB, ['s', 'sonar', 'c6', 0, { d: 35 }], ['z', 'buzzer', 'c20']],
      wires: [P5, GND, ['a6', 'T+6', R], ['a9', 'T-9', K], ['B+30', 'T+30', R], ['B-29', 'T-29', K], ['u.D9', 'd7', Y], ['u.D10', 'd8', Gn], ['u.D5', 'a20', Bl], ['a22', 'T-22', K]],
      code: `const int TRIG = 9, ECHO = 10, BUZZ = 5;

long distanceCm() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 30000) / 58;
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  Serial.begin(9600);
}

void loop() {
  long d = distanceCm();
  Serial.print(d);
  Serial.println(" см");
  if (d > 0 && d < 100) {
    tone(BUZZ, 1200, 60);
    delay(60 + d * 6);
  } else {
    delay(200);
  }
}
` },
    { name: 'Термометр з екраном', desc: 'DHT22 вимірює температуру й вологість, LCD їх показує.', tag: 'екрани', parts: [UNO, BB, ['d', 'dht', 'c8'], ['e', 'lcd', [10, -20], 0]],
      wires: [P5, GND, ['a8', 'T+8', R], ['a10', 'T-10', K], ['B+30', 'T+30', R], ['B-29', 'T-29', K], ['u.D2', 'd9', Y], ['e.GND', 'T-1', K], ['e.VCC', 'T+2', R], ['e.SDA', 'u.SDA', Gn], ['e.SCL', 'u.SCL', Bl]],
      code: `#include <LiquidCrystal_I2C.h>
#include <DHT.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
DHT dht(2, DHT22);

void setup() {
  dht.begin();
  lcd.init();
  lcd.backlight();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  lcd.setCursor(0, 0);
  if (isnan(t)) {
    lcd.print("No sensor       ");
  } else {
    lcd.print("Temp:  ");
    lcd.print(t, 1);
    lcd.print(" C   ");
    lcd.setCursor(0, 1);
    lcd.print("Humid: ");
    lcd.print(h, 0);
    lcd.print(" %   ");
  }
  delay(500);
}
` },
    { name: 'Веселкове кільце', desc: '16 адресних світлодіодів і хвиля кольорів по колу.', tag: 'світло', parts: [UNO, BB, ['n', 'neo16', [39, -2], 0], ['r', 'res', 'd20', 0, { r: 330 }]],
      wires: [P5, GND, ['n.5V', 'B+30', R], ['n.GND', 'B-29', K], ['u.D6', 'a20', Gn], ['e24', 'n.DIN', Gn]],
      code: `#include <Adafruit_NeoPixel.h>

Adafruit_NeoPixel ring(16, 6, NEO_GRB + NEO_KHZ800);

void setup() {
  ring.begin();
  ring.setBrightness(160);
}

void loop() {
  static long shift = 0;
  for (int i = 0; i < ring.numPixels(); i++) {
    ring.setPixelColor(i, ring.ColorHSV(shift + i * 65536L / 16));
  }
  ring.show();
  shift += 500;
  delay(20);
}
` },
    { name: 'Осцилограф на OLED', desc: 'Екран малює напругу з потенціометра в реальному часі.', tag: 'екрани', parts: [UNO, BB, ['p', 'pot', 'c5', 0, { v: 60 }], ['o', 'oled', 'i18']],
      wires: [P5, GND, ['a5', 'T-5', K], ['a9', 'T+9', R], ['B+30', 'T+30', R], ['B-29', 'T-29', K], ['e7', 'u.A0', Gn], ['f18', 'T-18', K], ['f19', 'T+19', R], ['f20', 'u.SCL', Bl], ['f21', 'u.SDA', Y]],
      code: `#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);
byte graph[128];

void setup() {
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.setTextColor(WHITE);
}

void loop() {
  int raw = analogRead(A0);
  for (int i = 0; i < 127; i++) graph[i] = graph[i + 1];
  graph[127] = map(raw, 0, 1023, 63, 20);

  display.clearDisplay();
  display.setTextSize(2);
  display.setCursor(0, 0);
  display.print(raw * 5.0 / 1023);
  display.print(" V");
  for (int i = 1; i < 128; i++) {
    display.drawLine(i - 1, graph[i - 1], i, graph[i], WHITE);
  }
  display.display();
}
` },
    { name: 'Біжучий вогник', desc: 'Регістр 74HC595 керує вісьмома світлодіодами лише трьома виводами.', tag: 'мікросхеми', parts: [UNO, ['b', 'bb830', [24, 0], 0], ['c', 'hc595', 'e6'], ...Array.from({ length: 8 }, (_, i) => ['l' + i, 'led', 'c' + (18 + i * 5), 0, { c: ['red', 'yellow', 'green', 'blue'][i % 4] }]), ...Array.from({ length: 8 }, (_, i) => ['r' + i, 'res', 'e' + (19 + i * 5), 1, { r: 330 }])],
      wires: [P5, GND, ['B+60', 'T+60', R], ['B-59', 'T-59', K], ['a6', 'T+6', R], ['a9', 'T-9', K], ['a12', 'T+12', R], ['j13', 'B-13', K], ['u.D11', 'a8', Y], ['u.D8', 'a10', Gn], ['u.D12', 'a11', Bl],
        ['b7', 'a18', Or], ...Array.from({ length: 7 }, (_, i) => ['i' + (6 + i), 'a' + (23 + i * 5), [Y, Gn, Bl, W, V, Or, Y][i]]), ...Array.from({ length: 8 }, (_, i) => ['j' + (19 + i * 5), 'B-' + (19 + i * 5), K])],
      code: `const int DATA = 11, CLOCK = 12, LATCH = 8;

void show(byte bits) {
  digitalWrite(LATCH, LOW);
  shiftOut(DATA, CLOCK, MSBFIRST, bits);
  digitalWrite(LATCH, HIGH);
}

void setup() {
  pinMode(DATA, OUTPUT);
  pinMode(CLOCK, OUTPUT);
  pinMode(LATCH, OUTPUT);
}

void loop() {
  for (int i = 0; i < 8; i++) { show(1 << i); delay(90); }
  for (int i = 6; i > 0; i--) { show(1 << i); delay(90); }
}
` },
    { name: 'Мотор через MOSFET', desc: 'Arduino керує затвором, а струм мотору дає окрема батарея.', tag: 'рух', parts: [UNO, BB, ['q', 'mos', 'c12'], ['r', 'res', 'b8', 0, { r: 220 }], ['m', 'motor', [8, -22], 0], ['v', 'bat6', [30, -22], 0], ['d', 'diode', 'd13', 0]],
      wires: [GND, ['u.D9', 'a8', Y], ['a13', 'm.−', Bl], ['m.+', 'T+15', R], ['v.+', 'T+26', R], ['v.−', 'T-28', K], ['a14', 'T-14', K], ['T-29', 'B-29', K], ['a17', 'T+17', R]],
      code: `const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
}

void loop() {
  for (int speed = 60; speed < 255; speed += 5) {
    analogWrite(MOTOR, speed);
    delay(60);
  }
  delay(1500);
  analogWrite(MOTOR, 0);
  delay(1500);
}
` },
    { name: 'Паяний ліхтарик', desc: 'Плата під пайку, доріжки з припою, перемикач і дві батарейки. Без коду.', tag: 'пайка', parts: [['b', 'pcb', [4, 0], 0], ['s', 'sw', 'F4', 0, { on: 1 }], ['l', 'led', 'F12', 0, { c: 'red' }], ['r', 'res', 'F16', 0, { r: 47 }], ['v', 'bat3', [32, -6], 0]],
      wires: [['v.+', 'M5', R], ['v.−', 'M20', K]], solder: ['F4', 'M5-F5', 'F6-F12', 'F13-F16', 'F20-M20'] },
    { name: 'ESP32: дихання світла', desc: 'Плавна яскравість через ledc. ESP32 стоїть просто в макетці.', tag: 'ESP', code: `const int LED = 25;

void setup() {
  Serial.begin(115200);
  ledcAttach(LED, 5000, 12);   // 5 кГц, 12 біт: від 0 до 4095
}

void loop() {
  for (int angle = 0; angle < 360; angle += 3) {
    float k = (1 - cos(radians(angle))) / 2;
    ledcWrite(LED, k * 4095);
    delay(12);
  }
  Serial.print("Потенціометр: ");
  Serial.println(analogRead(34));   // від 0 до 4095
}
`, parts: [['b', 'bb830', [8, 0], 0], ['e', 'esp32', 'b18'], ['l', 'led', 'c26', 0, { c: 'blue' }], ['r', 'res', 'd27', 0, { r: 47 }], ['p', 'pot', 'h30', 0, { v: 40 }]],
      wires: [['a11', 'a26', Bl], ['e31', 'B-31', K], ['j30', 'B-30', K], ['j4', 'B+4', R], ['j34', 'B+34', R], ['f32', 'a15', Gn], ['a5', 'T-5', K], ['T-40', 'B-40', K]] },
    { name: 'ESP32-S3: колір з ручки', desc: 'Вбудований RGB-світлодіод міняє колір, коли крутите потенціометр.', tag: 'ESP', code: `const int KNOB = 4;

void setup() {
  Serial.begin(115200);
}

void loop() {
  int hue = map(analogRead(KNOB), 0, 4095, 0, 767);   // колесо кольорів
  int part = hue % 256;

  if (hue < 256)      rgbLedWrite(RGB_BUILTIN, 255 - part, part, 0);
  else if (hue < 512) rgbLedWrite(RGB_BUILTIN, 0, 255 - part, part);
  else                rgbLedWrite(RGB_BUILTIN, part, 0, 255 - part);

  Serial.println(hue);
  delay(20);
}
`, parts: [['b', 'bb830', [8, 0], 0], ['e', 'esp32s3', 'b24'], ['p', 'pot', 'h30', 0, { v: 60 }]],
      wires: [['a24', 'T+24', R], ['a3', 'T-3', K], ['T+40', 'B+40', R], ['T-41', 'B-41', K], ['j30', 'B-30', K], ['j34', 'B+34', R], ['f32', 'a21', Gn]] },
    { name: 'Мелодія через I2S', desc: 'ESP32-S3 рахує звук, MAX98357A підсилює, динамік грає. Увімкніть колонки.', tag: 'звук', code: `#include <ESP_I2S.h>

const int BCLK = 5, LRC = 4, DOUT = 6;
const int RATE = 16000;

I2SClass i2s;
int notes[] = {523, 659, 784, 1047, 784, 659, 523, 0};

void setup() {
  i2s.setPins(BCLK, LRC, DOUT);
  i2s.begin(I2S_MODE_STD, RATE, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_MONO);
}

void play(int freq, int ms) {
  int16_t buf[80];
  float phase = 0, step = TWO_PI * freq / RATE;
  int blocks = ms / 5;                       // 80 відліків = 5 мс
  for (int b = 0; b < blocks; b++) {
    float volume = 9000.0 * (blocks - b) / blocks;   // звук згасає
    for (int i = 0; i < 80; i++) {
      buf[i] = sin(phase) * volume;
      phase += step;
      if (phase > TWO_PI) phase -= TWO_PI;
    }
    i2s.write((uint8_t *)buf, sizeof(buf));
  }
}

void loop() {
  for (int i = 0; i < 8; i++) play(notes[i], 280);
}
`, parts: [['b', 'bb830', [8, 0], 0], ['e', 'esp32s3', 'b24'], ['m', 'max98357', 'b34'], ['s', 'speaker', [44, -24], 1]],
      wires: [['a4', 'T+4', R], ['a3', 'T-3', K], ['c40', 'T+40', R], ['c39', 'T-39', K], ['a20', 'c35', Bl], ['a21', 'c34', Y], ['a19', 'c36', Gn], ['m.+', 's.+', R], ['m.−', 's.−', K]] },
    { name: 'Шумомір', desc: 'INMP441 слухає кімнату, а світлодіод на платі показує гучність. Можна ввімкнути ваш мікрофон.', tag: 'звук', code: `#include <ESP_I2S.h>

const int SCK_PIN = 5, WS = 4, SD_PIN = 6;

I2SClass i2s;
int32_t buf[128];

void setup() {
  Serial.begin(115200);
  i2s.setPins(SCK_PIN, WS, -1, SD_PIN);
  i2s.begin(I2S_MODE_STD, 16000, I2S_DATA_BIT_WIDTH_32BIT, I2S_SLOT_MODE_MONO);
}

void loop() {
  int32_t peak = 0;
  for (int k = 0; k < 8; k++) {
    int n = i2s.readBytes((char *)buf, sizeof(buf)) / 4;
    for (int i = 0; i < n; i++) peak = max(peak, abs(buf[i] >> 16));
  }
  int level = constrain(map(peak, 0, 16000, 0, 255), 0, 255);
  rgbLedWrite(RGB_BUILTIN, level, 255 - level, 0);   // від зеленого до червоного
  Serial.println(peak);
}
`, parts: [['b', 'bb830', [8, 0], 0], ['e', 'esp32s3', 'b24'], ['m', 'inmp441', 'd32', 0, { src: 'beat', a: 60 }]],
      wires: [['a24', 'T+24', R], ['a3', 'T-3', K], ['a32', 'T-32', K], ['T-41', 'B-41', K], ['T+40', 'B+40', R], ['j32', 'B-32', K], ['j33', 'B+33', R], ['a20', 'a34', Bl], ['a21', 'a33', Y], ['a19', 'j34', Gn]] },
    { name: 'Голосовий асистент', desc: 'ESP32-S3, мікрофон, підсилювач, динамік і кільце на 24 світлодіоди. Шість режимів світла. Корпус уже готовий.', tag: 'пайка', code: `#include <ESP_I2S.h>
#include <Adafruit_NeoPixel.h>
// Показ режимів колонки: слухає кімнату, «думає» і відповідає мелодією.
// Розпізнавання мови тут немає: його роблять в ESP-SR або Home Assistant.
const int WS = 4, BCLK = 5, DOUT = 6, DIN = 7, RING = 18;
const int SLEEP = 0, WAIT = 1, LISTEN = 2, THINK = 3, SPEAK = 4, ERR = 5;
const int LOUD = 2500;             // поріг гучності, з якого починаємо слухати

I2SClass i2s;
Adafruit_NeoPixel ring(24, RING, NEO_GRB + NEO_KHZ800);
int32_t buf[160];
int mode = WAIT, level = 0, note = 0;
unsigned long since = 0, heard = 0;
float phase = 0;
int notes[] = {523, 659, 784, 1047, 784, 659};

void setMode(int m) {
  mode = m; since = millis();
  Serial.print("mode "); Serial.println(m);
}

void setup() {
  Serial.begin(115200);
  ring.begin();
  ring.setBrightness(120);         // не на повну: живлення лише від USB
  i2s.setPins(BCLK, WS, DOUT, DIN);
  if (!i2s.begin(I2S_MODE_STD, 16000, I2S_DATA_BIT_WIDTH_32BIT, I2S_SLOT_MODE_MONO)) setMode(ERR);
  Serial.println("0 sleep, 1 wait, 2 listen, 3 think, 4 speak, 5 error");
}

void teal(int i, float k) {        // бірюзовий #00dcd2, k від 0 до 1
  k = constrain(k, 0.0, 1.0);
  ring.setPixelColor(i, ring.Color(0, 220 * k, 210 * k));
}

void light() {
  float t = millis() / 1000.0;
  int head = (int)(t * 20) % 24;
  for (int i = 0; i < 24; i++) {
    if (mode == SLEEP) teal(i, i % 12 == 0 ? 0.05 + 0.04 * sin(t) : 0);
    if (mode == WAIT) teal(i, 0.22 + 0.12 * sin(t * 1.6));
    if (mode == LISTEN) teal(i, 0.25 + level / 9000.0);
    if (mode == SPEAK) teal(i, 0.45 + 0.45 * sin(t * 9 + i * 0.5));
    if (mode == ERR) ring.setPixelColor(i, (int)(t * 3) % 2 ? ring.Color(200, 20, 0) : 0);
    if (mode == THINK) {           // біла голова й бірюзовий хвіст
      int back = (head - i + 24) % 24;
      if (back == 0) ring.setPixelColor(i, ring.Color(255, 255, 255));
      else teal(i, back < 10 ? 0.8 - back * 0.08 : 0);
    }
  }
  ring.show();
}

void listenRoom() {                // 160 відліків = 10 мс
  int n = i2s.readBytes((char *)buf, sizeof(buf)) / 4;
  int peak = 0;
  for (int i = 0; i < n; i++) peak = max(peak, abs(buf[i] >> 16));
  level = max(peak, level * 9 / 10);
  if (peak > LOUD) heard = millis();
}

void sing() {
  float step = TWO_PI * notes[note % 6] / 16000;
  for (int i = 0; i < 160; i++) {
    buf[i] = (int32_t)(sin(phase) * 9000) << 16;
    phase += step;
    if (phase > TWO_PI) phase -= TWO_PI;
  }
  i2s.write((uint8_t *)buf, sizeof(buf));
  note = (millis() - since) / 300;
}

void loop() {
  if (Serial.available()) {
    int c = Serial.read() - '0';
    if (c >= 0 && c <= 5) setMode(c);
  }
  unsigned long t = millis() - since;
  if (mode == SPEAK) sing(); else listenRoom();
  bool loud = millis() - heard < 60 && heard > 0;

  if (mode == SLEEP && loud) setMode(WAIT);
  if (mode == WAIT && t > 2500 && loud) setMode(LISTEN);
  if (mode == WAIT && t > 30000) setMode(SLEEP);
  if (mode == LISTEN && (t > 3500 || millis() - heard > 1200)) setMode(THINK);
  if (mode == THINK && t > 3000) setMode(SPEAK);
  if (mode == SPEAK && t > 3600) setMode(WAIT);
  if (mode == ERR && t > 4000) setMode(WAIT);

  static unsigned long last = 0;
  if (millis() - last > 25) { last = millis(); light(); }
}
`, parts: [['e', 'esp32s3', [2, -10], 0], ['i', 'inmp441', [-20, 9], 0, { src: 'beat', a: 60 }], ['m', 'max98357', [-5, 12], 2], ['s', 'speaker', [14, 14], 1], ['n', 'neo24', [40, 4], 0]],
      wires: AW, solder: AW.flatMap(x => [x[0], x[1]]), case: { kit: 'puck', color: '#eceae4' } },
    { name: 'ESP8266: Wi-Fi і термометр', desc: 'D1 mini підключається до імітації Wi-Fi й показує дані на OLED.', tag: 'ESP', code: `#include <ESP8266WiFi.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);
DHT dht(D5, DHT22);

void setup() {
  Serial.begin(115200);
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.setTextColor(WHITE);
  dht.begin();
  WiFi.begin("dim", "parol");       // мережа тут не справжня
  while (WiFi.status() != WL_CONNECTED) {
    delay(250);
    Serial.print(".");
  }
  Serial.println(WiFi.localIP());
}

void loop() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print(WiFi.localIP());
  display.setTextSize(3);
  display.setCursor(0, 20);
  display.print(dht.readTemperature(), 1);
  display.print("C");
  display.setTextSize(1);
  display.setCursor(0, 54);
  display.print("RSSI ");
  display.print(WiFi.RSSI());
  display.display();
  delay(500);
}
`, parts: [['b', 'bb400', [8, 0], 0], ['e', 'd1mini', 'b9'], ['d', 'dht', 'c14'], ['o', 'oled', 'i21']],
      wires: [['a2', 'T+2', R], ['j3', 'B-3', K], ['T-29', 'B-29', K], ['a14', 'T+14', R], ['a16', 'T-16', K], ['a6', 'd15', Y], ['f21', 'T-21', K], ['f22', 'T+22', R], ['j7', 'f23', Bl], ['j6', 'f24', Gn]] },
    { name: 'Мигалка на NE555', desc: 'Жодного коду: таймер, конденсатор і батарейка.', tag: 'без Arduino', parts: [BB, ['t', 'ne555', 'e10'], ['r1', 'res', 'b10', 0, { r: 10000 }], ['r2', 'res', 'i11', 0, { r: 47000 }], ['c', 'cap', 'g16', 0, { c: 10 }], ['l', 'led', 'h20', 0, { c: 'green' }], ['r3', 'res', 'i21', 0, { r: 330 }], ['v', 'bat9', [30, -21], 0]],
      wires: [['v.+', 'T+27', R], ['v.−', 'T-29', K], ['T-30', 'B-30', K], ['T+28', 'B+28', R], ['a10', 'T+10', R], ['a14', 'd11', Y], ['j10', 'B-10', K], ['j13', 'B+13', R], ['c11', 'j15', Or], ['j11', 'c12', Gn], ['d12', 'f16', Gn], ['j17', 'B-17', K], ['f12', 'f20', Bl], ['j25', 'B-25', K]] }
  ];
  // NE555: R2 стоїть між THR/TRIG (ряд 11 унизу) і DIS (через ряд 15)

  const has = (P, t) => P.parts.some(p => p.type === t);
  // той самий скетч, але без макетки: дроти припаяні прямо до виводів плат
  { const i = EX.findIndex(e => e.name === 'Мелодія через I2S'), w = [['e.5V', 'm.VIN', R], ['e.GND', 'm.GND', K], ['e.6', 'm.DIN', Bl], ['e.5', 'm.BCLK', Y], ['e.4', 'm.LRC', Gn], ['m.+', 's.+', R], ['m.−', 's.−', K]];
    EX.splice(i + 1, 0, { ...EX[i], name: 'Паяна мелодія', desc: 'ESP32-S3 і підсилювач спаяні дротами напряму, без макетки. Увімкніть колонки.', tag: 'пайка', parts: [['e', 'esp32s3', [0, -8], 0], ['m', 'max98357', [7, 6], 2], ['s', 'speaker', [30, 10], 1]], wires: w, solder: w.flatMap(x => [x[0], x[1]]) }); }

  const LESSONS = [
    { name: 'Перше коло', desc: 'Батарейка, резистор, світлодіод', steps: [
      { t: 'Відкрийте «Деталі» й поставте на стіл макетну плату на 400 отворів.', ok: P => has(P, 'bb400') },
      { t: 'Додайте світлодіод: він сам стане в макетку, а далі його можна перетягувати. Ніжки мають стати в різні стовпчики: п’ять отворів стовпчика всередині з’єднані.', ok: (P, S) => S.plug('led') },
      { t: 'Додайте резистор 220 Ом. Поставте його так, щоб одна ніжка була в одному стовпчику з мінусом світлодіода. Клавіша R повертає деталь.', ok: (P, S) => S.joined('led', '−', 'res') },
      { t: 'Покладіть поруч дві батарейки AA з розділу «Живлення».', ok: P => has(P, 'bat3') },
      { t: 'Візьміть «Дріт». З’єднайте плюс батарейки зі стовпчиком плюса світлодіода, а мінус — з вільним кінцем резистора.', ok: (P, S) => S.joined('led', '+', 'bat3', '+') && S.joined('res', null, 'bat3', '−') },
      { t: 'Натисніть «Запустити». Струм піде від плюса крізь світлодіод і резистор до мінуса.', ok: (P, S) => S.lit() }] },
    { name: 'Перша пайка', desc: 'Паяльник, доріжка й відсос', steps: [
      { t: 'Відкрийте «Деталі» й поставте на стіл «Плату під пайку» з розділу «Монтаж».', ok: P => has(P, 'pcb') },
      { t: 'Додайте світлодіод. Він стане в отвори, але ніжки ще ні з чим не з’єднані: тут, на відміну від макетки, працює лише припій.', ok: (P, S) => S.plug('led') },
      { t: 'Візьміть «Паяльник», притисніть його до ніжки світлодіода й тримайте, доки коло стане зеленим. Тоді відпустіть. Так само другу ніжку. Перетримаєте, і п’ятачок відшарується.', ok: (P, S) => S.soldered('led') },
      { t: 'Прогрійте ніжку ще раз і, не відпускаючи, ведіть паяльником по сусідніх отворах: хоча б три. Вийде доріжка, що проводить струм.', ok: P => (P.solder || []).filter(s => s[2] >= 0).length >= 3 },
      { t: 'Візьміть «Відсос» і торкніться будь-якої краплі: припій зникне, з’єднання розірветься.', ok: (P, S) => S.sucked() }] },
    { name: 'Навіщо резистор', desc: 'Вимірюємо струм тестером', load: 0, steps: [
      { t: 'На столі готове «Блимання». Запустіть його і подивіться, як світить світлодіод.', ok: (P, S) => S.running() },
      { t: 'Візьміть «Тестер» і торкніться двох ніжок резистора. На ньому близько 2,6 В, коли світлодіод горить.', ok: (P, S) => S.metered('res') },
      { t: 'Натисніть «Зупинити», потім на резистор і поставте опір 1 кОм.', ok: P => P.parts.some(p => p.type === 'res' && Math.abs(p.props.r - 1000) < 1) },
      { t: 'Запустіть знову: світло тьмяніше, бо струм упав приблизно до 3 мА. Резистор обмежує струм, і тому світлодіод не згорає.', ok: (P, S) => S.running() && P.parts.some(p => p.type === 'res' && Math.abs(p.props.r - 1000) < 1) }] },
    { name: 'Змінюємо програму', desc: 'Швидкість блимання і монітор порту', load: 0, steps: [
      { t: 'Відкрийте «Код». Функція setup() виконується один раз, а loop() повторюється без кінця.', ok: (P, S) => S.panel() === 'code' },
      { t: 'Замініть обидва delay(500) на delay(100). Так пауза триватиме 0,1 секунди.', ok: P => P.parts.some(p => p.code && (p.code.match(/delay\s*\(\s*100\s*\)/g) || []).length >= 2) },
      { t: 'Запустіть скетч. Світлодіод блимає частіше, а в моніторі порту біжать повідомлення від Serial.println.', ok: (P, S) => S.running() }] }
  ];
  G.Bench.make = make; G.Bench.EX = EX; G.Bench.LESSONS = LESSONS; G.Bench.DEFAULT = DEFAULT;
})(typeof window !== 'undefined' ? window : globalThis);
