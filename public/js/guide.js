// Інструкції до деталей: як працює, що робити по кроках і готовий приклад під виводи вашої схеми.
((G) => {
  'use strict';
  const { DEFS, netlist } = G.Bench, { BRD, rows } = G.Info;
  const E2 = { VP: '36', VN: '39', TX0: '1', RX0: '3', TX2: '17', RX2: '16' }, S3 = { TX: '43', RX: '44' };
  // назва виводу на платі → як він пишеться в скетчі ('' для живлення)
  function tok(t, n) { if (/^(GND|5V|3V3|VIN|EN|RST|AREF|IOREF)/.test(n)) return ''; if (t === 'uno' || t === 'nano') return n === 'SDA' ? 'A4' : n === 'SCL' ? 'A5' : n.replace(/^D/, ''); if (t === 'esp32') return E2[n] || n.replace(/^D/, ''); return t === 'esp32s3' ? S3[n] || n : n; }
  const SEG = { uno: ['2', '3', '4', '5', '6', '7', '8'], esp32: ['18', '19', '23', '25', '26', '27', '13'], esp32s3: ['4', '5', '6', '7', '15', '16', '17'], d1mini: ['D1', 'D2', 'D5', 'D6', 'D7', 'D0', 'D3'] }; SEG.nano = SEG.uno;

  function ctx(p, P) {
    const N = netlist(P), l = P.parts.filter(q => DEFS[q.type].mcu), R = DEFS[p.type].board ? null : rows(p, P), ids = l.map(q => q.id);
    const nets = q => DEFS[q.type].pins.map((x, i) => [x.n, N.net(q, i)]), find = net => { for (const m of l) for (const [n, k] of nets(m)) if (k === net && tok(m.type, n)) return [m, n]; };
    const hop = net => find(net) || P.parts.filter(q => q.type === 'res').map(q => { const [a, b] = [N.net(q, 0), N.net(q, 1)]; return a === net ? find(b) : b === net ? find(a) : null; }).find(Boolean), real = (q, n) => hop(N.net(q, DEFS[q.type].pi[n]));
    let mc = DEFS[p.type].mcu ? p : null, wired = false; if (!mc && R) for (const q of DEFS[p.type].pins) { const f = real(p, q.n); if (f) { mc = f[0]; break; } } mc ||= l[0] || null;
    const t = mc ? mc.type : 'uno', b = BRD[t], c = { t, b, mc, esp: b.lv < 5, max: /^esp32/.test(t) ? 4095 : 1023, v: b.lv === 5 ? '5.0' : t === 'd1mini' ? '3.2' : '3.3', i2s: !!b.i2s, seg: SEG[t], P,
      pin(n, k = 'io', i = 0, q = p) { const f = real(q, n); if (f && f[0].type === t) { wired = true; return tok(t, f[1]); } const r = q === p && R.list.find(x => x.n === n), s = r && r.sug || (k === 'seg' ? c.seg[i] : b.i2s && b.i2s[k] || b[k] && b[k][i % b[k].length] || b.io[i]); return tok(t, k === 'seg' ? s : s); },
      num(q) { return P.parts.find(x => x.type === q); } };
    c.isWired = () => wired; return c;
  }

  const SET = '  Serial.begin(115200);           // зв’язок із комп’ютером\n', none = 'Код не потрібен.';
  const an = (name, text) => c => `const int PIN = ${c.pin(name, 'an')};\n\nvoid setup() {\n${SET}}\n\nvoid loop() {\n${text(c)}}\n`;
  const uno5 = c => c.t === 'd1mini' ? 'Вхід A0 на D1 mini один, тому такий датчик може бути лише один.' : '';
  const i2sNo = c => c.i2s ? '' : 'На цій платі приклад не запрацює: потрібна ESP32 або ESP32-S3.';
  const neo = n => ({ w: 'У кожному світлодіоді є своя мікросхема. Плата посилає кольори одним дротом, перший світлодіод забирає свій і передає решту далі, тому керувати можна кожним окремо.', s: ['Під’єднайте 5V, GND і DIN за розділом «Підключення».', 'Задайте кількість і вивід: Adafruit_NeoPixel strip(кількість, вивід, …).', 'Призначте кольори через setPixelColor() і викличте show(). Без show() нічого не зміниться.', 'Обмежте яскравість через setBrightness(), від 0 до 255.'], l: 'Adafruit NeoPixel', c: c => `#include <Adafruit_NeoPixel.h>

const int COUNT = ${n};                 // скільки світлодіодів
Adafruit_NeoPixel strip(COUNT, ${c.pin('DIN')}, NEO_GRB + NEO_KHZ800);

void setup() {
  strip.begin();
  strip.setBrightness(60);            // 0–255, не беріть 255 від USB
}

void loop() {
  for (int i = 0; i < COUNT; i++) {
    strip.clear();                    // погасити всі
    strip.setPixelColor(i, strip.Color(0, 220, 210));  // червоний, зелений, синій
    strip.show();                     // надіслати кольори
    delay(50);
  }
}
`, e: 'По світлодіодах біжить бірюзова крапка.' });
  const tone = c => `#include <ESP_I2S.h>

const int LRC = ${c.pin('LRC', 'ws')}, BCLK = ${c.pin('BCLK', 'sck')}, DIN = ${c.pin('DIN', 'out')};
I2SClass i2s;
int16_t buf[160];
float phase = 0;

void setup() {
  i2s.setPins(BCLK, LRC, DIN);
  i2s.begin(I2S_MODE_STD, 16000, I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_MONO);
}

void loop() {
  for (int i = 0; i < 160; i++) {
    buf[i] = sin(phase) * 6000;       // гучність, не більше 32000
    phase += TWO_PI * 440 / 16000;    // 440 Гц, нота ля
    if (phase > TWO_PI) phase -= TWO_PI;
  }
  i2s.write((uint8_t *)buf, sizeof(buf));
}
`;
  const lib = (e, o) => c => /^esp32/.test(c.t) ? e : o;
  const drive = (pin, what) => c => `const int PIN = ${pin(c)};

void setup() {
  pinMode(PIN, OUTPUT);
}

void loop() {
  digitalWrite(PIN, HIGH);        // ${what[0]}
  delay(2000);
  digitalWrite(PIN, LOW);         // ${what[1]}
  delay(2000);
}
`;
  const ramp = pin => c => `const int GATE = ${pin(c)};         // вивід, що йде до затвора G

void setup() {
  pinMode(GATE, OUTPUT);
}

void loop() {
  for (int v = 0; v <= 255; v += 5) {   // плавно розганяємо
    analogWrite(GATE, v);
    delay(40);
  }
  delay(2000);
  analogWrite(GATE, 0);                 // стоп
  delay(2000);
}
`;
  const board = (ide, extra) => ({ w: 'Плата виконує вашу програму. setup() запускається один раз після ввімкнення, а loop() повторюється без кінця.', s: ['На столі: натисніть «Код», напишіть скетч і «Запустити».', `Для справжньої плати відкрийте Arduino IDE і виберіть Інструменти → Плата → ${ide}.`, 'Під’єднайте кабель USB, виберіть порт і натисніть «Завантажити».', ...extra], c: c => `int count = 0;

void setup() {
  Serial.begin(115200);           // така сама швидкість має бути в моніторі
  Serial.println("Привіт!");
}

void loop() {
  Serial.print("Працюю, секунд: ");
  Serial.println(count++);
  delay(1000);                    // зачекати секунду
}
`, e: 'У моніторі порту щосекунди з’являється новий рядок.' });
  const espIde = 'Плати ESP спершу додайте в менеджері плат: пакет «esp32» від Espressif.', bat = { w: 'Батарея дає напругу між плюсом і мінусом. Струм іде, лише коли коло замкнене: від плюса через навантаження до мінуса.', s: ['З’єднайте мінус батареї з GND плати.', 'Плюс ведіть до того, що живите, а не до сигнальних виводів.', 'Перед увімкненням перевірте полярність тестером.'], e: none };

  const HOW = {
    uno: board('Arduino Uno', ['Якщо порту немає у списку, спробуйте інший кабель: деякі вміють лише заряджати.']),
    nano: board('Arduino Nano', ['Якщо копія не прошивається, виберіть Процесор → ATmega328P (Old Bootloader).']),
    esp32: board('ESP32 Dev Module', [espIde, 'Якщо завантаження не починається, затисніть кнопку BOOT.']),
    esp32s3: board('ESP32S3 Dev Module', [espIde, 'Для версії N16R8 виберіть Flash Size 16MB і PSRAM «OPI PSRAM».', 'Монітор порожній? Перейдіть на роз’єм із написом UART або ввімкніть USB CDC On Boot.']),
    d1mini: board('LOLIN(WEMOS) D1 R2 & mini', ['Спершу додайте в менеджері плат пакет «esp8266».', 'У скетчі пишіть назви з плати: D1, D5. Просто число 5 це інший вивід.']),
    bb400: { w: 'Макетка з’єднує деталі без пайки. Під отворами металеві пластини: п’ять отворів одного ряду це одна точка кола.', s: ['Поставте плату або мікросхему поперек середньої канавки.', 'Ведіть 5V або 3V3 на шину «+», GND на шину «−».', 'Ставте ніжки, які мають з’єднатися, в один ряд, а решту в різні.', 'Не працює? Перевірте, чи дріт стоїть саме в тому ряду.'], e: none },
    pcb: { w: 'Отвори цієї плати нічим не з’єднані. Коло складається лише з припою та дротів.', s: ['Вставте деталь ніжками в отвори.', 'Візьміть паяльник і тримайте на п’ятачку, доки коло стане зеленим. Червоне означає перегрів.', 'Не відпускаючи, ведіть по сусідніх отворах, щоб вийшла доріжка.', 'Зайвий припій знімає відсос.', 'Натисніть «Перевірка»: вона покаже, що не припаяно.'], e: none },
    led: { w: 'Світиться, коли струм іде від довгої ніжки до короткої. Струм треба обмежити резистором, інакше світлодіод згорить.', s: ['Довгу ніжку ведіть до виводу плати через резистор, коротку до GND.', 'У setup() зробіть вивід виходом: pinMode(LED, OUTPUT).', 'digitalWrite(LED, HIGH) вмикає, LOW вимикає.', 'Для яскравості замість цього пишіть analogWrite(LED, число від 0 до 255).'], c: c => `const int LED = ${c.pin('+', 'pwm')};

void setup() {
  pinMode(LED, OUTPUT);           // вивід керує світлодіодом
}

void loop() {
  digitalWrite(LED, HIGH);        // увімкнути
  delay(500);                     // пів секунди
  digitalWrite(LED, LOW);         // вимкнути
  delay(500);
}
`, e: 'Світлодіод блимає раз на секунду. Змініть числа в delay(), і темп зміниться.' },
    rgb: { w: 'Це три світлодіоди в одному корпусі. Колір виходить зі змішування яскравості червоного, зеленого й синього.', s: ['Кожну кольорову ніжку під’єднайте через свій резистор, мінус до GND.', 'Яскравість кожного кольору задає analogWrite() від 0 до 255.', 'Усі три по 255 дають білий, 255 і 0 і 255 фіолетовий.'], c: c => `const int R = ${c.pin('R', 'pwm', 0)}, G = ${c.pin('G', 'pwm', 1)}, B = ${c.pin('B', 'pwm', 2)};

void color(int r, int g, int b) {  // кожне число від 0 до 255
  analogWrite(R, r);
  analogWrite(G, g);
  analogWrite(B, b);
}

void setup() {
  pinMode(R, OUTPUT);
  pinMode(G, OUTPUT);
  pinMode(B, OUTPUT);
}

void loop() {
  color(255, 0, 0);   delay(700);  // червоний
  color(0, 255, 0);   delay(700);  // зелений
  color(0, 0, 255);   delay(700);  // синій
  color(255, 0, 255); delay(700);  // фіолетовий
}
`, e: 'Кольори змінюються по колу.' },
    buzzer: { w: 'Пасивний зумер звучить, коли вивід швидко вмикається й вимикається. Скільки разів на секунду, така й нота. Активний має свій генератор і пищить сам.', s: ['Плюс до виводу плати, мінус до GND.', 'tone(вивід, частота) починає звук, noTone(вивід) зупиняє.', 'Для активного зумера замість tone() пишіть digitalWrite(BUZ, HIGH).'], c: c => `const int BUZ = ${c.pin('+')};
int notes[] = {262, 294, 330, 349, 392};   // до, ре, мі, фа, соль

void setup() {
  pinMode(BUZ, OUTPUT);
}

void loop() {
  for (int i = 0; i < 5; i++) {
    tone(BUZ, notes[i]);          // частота в герцах
    delay(300);
  }
  noTone(BUZ);                    // тиша
  delay(1000);
}
`, e: 'Грає п’ять нот угору, тоді секунду мовчить.' },
    speaker: { w: 'Котушка рухає дифузор туди-сюди. Вивід плати для неї заслабкий, тому звук іде через підсилювач MAX98357A.', s: ['Під’єднайте обидва дроти до «+» і «−» підсилювача.', 'Під’єднайте підсилювач до ESP32 або ESP32-S3.', 'Візьміть приклад коду з картки підсилювача.', 'У корпусі динамік звучить гучніше, ніж просто на столі.'], e: 'Самому динаміку код не потрібен: звуком керує підсилювач.' },
    max98357: { w: 'Плата надсилає звук числами по трьох дротах I2S, а підсилювач перетворює їх на струм для динаміка.', s: ['Під’єднайте VIN, GND, LRC, BCLK, DIN і динамік.', 'setPins() задає виводи, begin() частоту і формат звуку.', 'У loop() рахуйте порцію відліків і віддавайте її через i2s.write().', 'Почніть із малої гучності.', i2sNo], l: 'ESP_I2S, іде разом із платами ESP32 версії 3', c: c => c.i2s ? tone(c) : '', e: 'Лунає рівний тон 440 Гц. Змініть 440, щоб змінити ноту.' },
    inmp441: { w: 'Мікрофон сам перетворює звук на числа й передає їх по I2S. Що гучніше, то далі числа від нуля.', s: ['Живлення лише 3V3. L/R до GND.', 'Читайте порцію чисел через i2s.readBytes().', 'Знайдіть найбільше відхилення: це і є гучність.', i2sNo], l: 'ESP_I2S, іде разом із платами ESP32 версії 3', c: c => c.i2s ? `#include <ESP_I2S.h>

const int SCK_PIN = ${c.pin('SCK', 'sck')}, WS_PIN = ${c.pin('WS', 'ws')}, SD_PIN = ${c.pin('SD', 'in')};
I2SClass i2s;
int32_t buf[160];

void setup() {
  Serial.begin(115200);
  i2s.setPins(SCK_PIN, WS_PIN, -1, SD_PIN);   // −1: звук не виводимо
  i2s.begin(I2S_MODE_STD, 16000, I2S_DATA_BIT_WIDTH_32BIT, I2S_SLOT_MODE_MONO);
}

void loop() {
  int n = i2s.readBytes((char *)buf, sizeof(buf)) / 4;
  int peak = 0;
  for (int i = 0; i < n; i++) peak = max(peak, abs(buf[i] >> 16));
  Serial.println(peak);           // гучність від 0 до 32767
  delay(100);
}
` : '', e: 'Числа в моніторі ростуть, коли в кімнаті гучніше.' },
    neo8: neo(8), neo16: neo(16), neo24: neo(24),
    lcd: { w: 'Два рядки по 16 знаків. Модуль позаду екрана приймає текст двома дротами I2C, тому бібліотеці досить знати адресу.', s: ['Під’єднайте VCC, GND, SDA і SCL.', 'У setup() викличте init() і backlight().', 'setCursor(стовпчик, рядок) ставить курсор. Рахунок починається з нуля.', 'Екран світиться, але порожній? Покрутіть синій регулятор контрасту позаду або спробуйте адресу 0x3F.'], l: 'LiquidCrystal I2C', c: c => `#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);   // адреса, стовпчики, рядки

void setup() {
  lcd.init();
  lcd.backlight();                // увімкнути підсвітку
  lcd.setCursor(0, 0);            // перший рядок
  lcd.print("Hello!");
}

void loop() {
  lcd.setCursor(0, 1);            // другий рядок
  lcd.print("Seconds: ");
  lcd.print(millis() / 1000);
  delay(200);
}
`, e: 'Угорі напис, унизу лічильник секунд. Кирилицю справжній екран без додаткових символів не покаже.' },
    oled: { w: 'Екран 128 × 64 точки. Ви малюєте в пам’яті плати, а display() надсилає готову картинку на екран.', s: ['Під’єднайте VCC, GND, SDA і SCL.', 'У setup() викличте begin() з адресою 0x3C.', 'Щоразу: clearDisplay(), намалювати, display().', 'Порожньо? Спробуйте адресу 0x3D.'], l: 'Adafruit SSD1306 і Adafruit GFX', c: c => `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.setTextColor(SSD1306_WHITE);
}

void loop() {
  display.clearDisplay();             // чистий аркуш
  display.setTextSize(2);
  display.setCursor(0, 0);
  display.print("Hello!");
  display.setCursor(0, 30);
  display.print(millis() / 1000);
  display.display();                  // показати на екрані
  delay(200);
}
`, e: 'Напис і секунди. Кирилицю стандартний шрифт не вміє.' },
    seg7: { w: 'Сім рисок і крапка, це вісім світлодіодів зі спільним мінусом. Цифра складається з потрібних рисок.', s: ['Кожну риску A–G під’єднайте до свого виводу через резистор, мінус до GND.', 'Для кожної цифри запишіть, які риски світяться.', 'Не вистачає виводів? Поставте регістр 74HC595.'], c: c => `// виводи рисок A, B, C, D, E, F, G
const int SEG[] = {${[...'ABCDEFG'].map((s, i) => c.pin(s, 'seg', i)).join(', ')}};
// які риски світяться для цифр 0–9
const byte DIGIT[] = {0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
                      0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111};

void show(int n) {
  for (int i = 0; i < 7; i++) digitalWrite(SEG[i], bitRead(DIGIT[n], i));
}

void setup() {
  for (int i = 0; i < 7; i++) pinMode(SEG[i], OUTPUT);
}

void loop() {
  for (int n = 0; n < 10; n++) {
    show(n);
    delay(700);
  }
}
`, e: 'Рахує від 0 до 9.' },
    button: { w: 'Доки кнопку тиснуть, вона з’єднує дві сторони. INPUT_PULLUP тримає на виводі HIGH, а натиснута кнопка замикає його на GND, тож виходить LOW.', s: ['Одну сторону до виводу плати, другу до GND.', 'pinMode(BTN, INPUT_PULLUP): окремий резистор не потрібен.', 'Перевіряйте digitalRead(BTN) == LOW.', 'Контакти «брязкають», тому після натискання зачекайте 20–50 мс.'], c: c => `const int BTN = ${c.pin('1')};
int count = 0;

void setup() {
  Serial.begin(115200);
  pinMode(BTN, INPUT_PULLUP);     // не натиснуто: HIGH
}

void loop() {
  if (digitalRead(BTN) == LOW) {  // натиснули
    count++;
    Serial.println(count);
    delay(50);                    // чекаємо, доки контакт заспокоїться
    while (digitalRead(BTN) == LOW) delay(5);   // чекаємо, доки відпустять
  }
}
`, e: 'Кожне натискання додає одиницю в моніторі.' },
    sw: { w: 'Середній контакт з’єднується то з лівим, то з правим і лишається так, доки ви не клацнете знову.', s: ['C до виводу плати, 1 до GND.', 'Увімкніть INPUT_PULLUP.', 'Ліворуч читається LOW, праворуч HIGH.', 'Щоб вимикати живлення, поставте його в розрив плюса, тоді код не потрібен.'], c: c => `const int SW = ${c.pin('C')};

void setup() {
  Serial.begin(115200);
  pinMode(SW, INPUT_PULLUP);
}

void loop() {
  if (digitalRead(SW) == LOW) Serial.println("ліворуч");
  else Serial.println("праворуч");
  delay(300);
}
`, e: 'Монітор пише, у який бік стоїть перемикач.' },
    pot: { w: 'Це дільник напруги з ручкою. Повзунок віддає частину напруги між краями, а плата перетворює її на число.', s: ['Один край до GND, другий до живлення, середній до аналогового входу.', c => `analogRead() дає від 0 до ${c.max}.`, 'map() переводить це число в потрібний діапазон.', 'До самого краю ручка не доходить, тому межі в map() беріть трохи вужчі.', uno5], c: an('W', c => `  int v = analogRead(PIN);        // від 0 до ${c.max}
  int percent = constrain(map(v, ${Math.round(c.max * 0.005)}, ${Math.round(c.max * 0.995)}, 0, 100), 0, 100);
  Serial.println(percent);
  delay(100);
`), e: 'Крутіть ручку, і в моніторі буде від 0 до 100.' },
    joy: { w: 'Усередині два потенціометри, для осей X і Y, та кнопка. У спокої обидві осі показують приблизно середину.', s: [c => `Під’єднайте живлення до ${c.esp ? '3V3' : '5V'}, осі до аналогових входів.`, 'Кнопці SW увімкніть INPUT_PULLUP.', 'Додайте мертву зону біля центра: у спокої числа трохи гуляють.', uno5], c: c => c.t === 'd1mini' ? `const int X = A0;                 // на D1 mini лише один аналоговий вхід

void setup() {
  Serial.begin(115200);
}

void loop() {
  Serial.println(analogRead(X));  // ${Math.round(c.max / 2)} це центр
  delay(100);
}
` : `const int X = ${c.pin('VRx', 'an', 0)}, Y = ${c.pin('VRy', 'an', 1)}, SW = ${c.pin('SW')};

void setup() {
  Serial.begin(115200);
  pinMode(SW, INPUT_PULLUP);
}

void loop() {
  int x = map(analogRead(X), 0, ${c.max}, -100, 100);
  int y = map(analogRead(Y), 0, ${c.max}, -100, 100);
  Serial.print(x); Serial.print("  ");
  Serial.print(y); Serial.print("  ");
  Serial.println(digitalRead(SW) == LOW ? "кнопка" : "");
  delay(100);
}
`, e: 'У спокої числа біля нуля, біля країв −100 або 100.' },
    ldr: { w: 'На світлі його опір падає, у темряві росте. Разом із резистором 10 кОм виходить напруга, яку читає плата.', s: ['Зберіть дільник: живлення, фоторезистор, аналоговий вхід, 10 кОм, GND.', 'Подивіться в моніторі числа на світлі й у темряві.', 'Поставте поріг DARK посередині між ними.', uno5], c: an('2', c => `  int light = analogRead(PIN);    // більше число означає світліше
  Serial.print(light);
  if (light < DARK) Serial.println("  темно");
  else Serial.println("  світло");
  delay(200);
`), pre: c => `const int DARK = ${Math.round(c.max * 0.4)};            // поріг, підберіть під свою кімнату\n`, e: 'Рухайте повзунок «Світло» в картці деталі й дивіться, як міняється число.' },
    ntc: { w: 'Опір падає, коли тепліше. Плата міряє напругу на дільнику, рахує опір, а з нього температуру.', s: ['Зберіть дільник: живлення, термістор, аналоговий вхід, 10 кОм, GND.', 'Формула з коефіцієнтом B переводить опір у градуси.', 'Число 3950 візьміть з опису свого термістора.', uno5], c: an('2', c => `  float v = analogRead(PIN);
  float r = 10000.0 * (${c.max}.0 / v - 1);       // опір термістора
  float t = 1.0 / (1 / 298.15 + log(r / 10000.0) / 3950) - 273.15;
  Serial.println(t);                         // градуси Цельсія
  delay(500);
`), e: 'Монітор показує температуру. Змініть її повзунком у картці.' },
    lm35: { w: 'Видає 10 мілівольтів на кожен градус: 0,25 В означає 25 °C.', s: ['VCC до 5V, OUT до аналогового входу, GND до GND.', 'Переведіть число з analogRead() у вольти й помножте на 100.', uno5], c: an('OUT', c => `  float volts = analogRead(PIN) * ${c.v} / ${c.max};
  float t = volts * 100;          // 10 мВ на градус
  Serial.println(t);
  delay(500);
`), e: 'Монітор показує градуси з невеликою похибкою.' },
    dht: { w: 'Датчик сам міряє температуру й вологість і надсилає готові числа одним дротом.', s: ['Під’єднайте VCC, GND і OUT.', 'Вкажіть вивід і тип: DHT dht(вивід, DHT22). Для синього датчика DHT11.', 'Читайте раз на 2 секунди, частіше він не встигає.', 'Якщо бачите nan, датчик не відповідає: перевірте OUT і резистор 10 кОм.'], l: 'DHT sensor library від Adafruit', c: c => `#include <DHT.h>

DHT dht(${c.pin('OUT')}, DHT22);

void setup() {
  Serial.begin(115200);
  dht.begin();
}

void loop() {
  float t = dht.readTemperature();   // градуси Цельсія
  float h = dht.readHumidity();      // відсотки
  if (isnan(t)) Serial.println("Датчик не відповідає");
  else {
    Serial.print(t); Serial.print(" C  ");
    Serial.print(h); Serial.println(" %");
  }
  delay(2000);
}
`, e: 'Кожні 2 секунди температура і вологість.' },
    sonar: { w: 'Посилає ультразвук і чекає на відлуння. ECHO тримає HIGH стільки, скільки звук летів туди й назад.', s: ['Під’єднайте VCC, GND, TRIG і ECHO.', 'Імпульс 10 мкс на TRIG запускає вимір.', 'pulseIn() міряє тривалість відповіді. Поділіть на 58, вийдуть сантиметри.', c => c.esp ? 'ECHO видає 5 В, тому веде до плати лише через дільник.' : ''], c: c => `const int TRIG = ${c.pin('TRIG', 'io', 0)}, ECHO = ${c.pin('ECHO', 'io', 1)};

void setup() {
  Serial.begin(115200);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
}

void loop() {
  digitalWrite(TRIG, HIGH);       // короткий імпульс запускає вимір
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH, 30000);   // чекаємо не довше 30 мс
  Serial.print(us / 58);
  Serial.println(" cm");
  delay(200);
}
`, e: 'Відстань у сантиметрах. 0 означає, що відлуння немає.' },
    pir: { w: 'Бачить тепло людини, яка рухається, і тоді видає HIGH. На нерухому людину не реагує.', s: ['Під’єднайте VCC, GND і OUT.', 'Після ввімкнення зачекайте до хвилини.', 'Регулятори на платі задають чутливість і скільки тримати сигнал.'], c: c => `const int PIR = ${c.pin('OUT')};

void setup() {
  Serial.begin(115200);
  pinMode(PIR, INPUT);
}

void loop() {
  if (digitalRead(PIR) == HIGH) Serial.println("Є рух");
  else Serial.println("Тихо");
  delay(500);
}
`, e: 'Клацніть на датчик, щоб хтось «пройшов» кімнатою.' },
    soil: { w: 'Що мокріший ґрунт, то нижча напруга на AOUT.', s: ['Під’єднайте VCC, GND і AOUT.', 'Запишіть число для сухого датчика в повітрі та для зануреного у воду.', 'Поставте їх у DRY і WET, і map() дасть відсотки.', uno5], pre: c => `const int DRY = ${Math.round(3 / c.v * c.max)};             // число в сухому, виміряйте своє\nconst int WET = ${Math.round(1.2 / c.v * c.max)};             // число у воді, виміряйте своє\n`, c: an('AOUT', c => `  int v = analogRead(PIN);
  int percent = constrain(map(v, DRY, WET, 0, 100), 0, 100);
  Serial.print(percent);
  Serial.println(" %");
  delay(1000);
`), e: 'Вологість від 0 до 100 %.' },
    servo: { w: 'Усередині мотор із датчиком кута. Ви називаєте кут, а привід сам повертається і тримає його.', s: ['Коричневий до GND, червоний до 5V, помаранчевий до виводу плати.', 'attach(вивід) вмикає керування.', 'write(кут) повертає від 0 до 180 градусів.', 'Дайте час доїхати: після write() поставте delay().'], l: lib('ESP32Servo', 'Servo, уже є в Arduino IDE'), c: c => `#include <${/^esp32/.test(c.t) ? 'ESP32Servo' : 'Servo'}.h>

Servo arm;

void setup() {
  arm.attach(${c.pin('SIG', 'pwm')});
}

void loop() {
  arm.write(0);                   // один край
  delay(1000);
  arm.write(90);                  // середина
  delay(1000);
  arm.write(180);                 // другий край
  delay(1000);
}
`, e: 'Качалка щосекунди стає на 0, 90 і 180 градусів.' },
    motor: { w: 'Крутиться, коли через нього йде струм. Струму треба багато, тому вивід плати лише відкриває транзистор, а живить мотор батарея.', s: ['Плюс мотора до плюса батареї, мінус мотора до D транзистора IRLZ44N.', 'S транзистора до GND, G до виводу плати через 100–220 Ом.', 'Паралельно мотору діод: смужкою до плюса.', 'З’єднайте мінус батареї з GND плати.', 'Швидкість задає analogWrite() від 0 до 255.'], c: ramp(c => { const m = c.num('mos'); return m ? c.pin('G', 'pwm', 0, m) : tok(c.t, c.b.pwm[0]); }), e: 'Мотор плавно розганяється, крутиться 2 секунди й зупиняється.' },
    relay: { w: 'Електромагніт перемикає контакти. Коло навантаження при цьому не з’єднане з платою, тож можна вмикати щось потужніше.', s: ['VCC, GND та IN до плати.', 'Плюсовий дріт навантаження розірвіть через COM і NO.', 'HIGH на IN вмикає реле. Деякі модулі навпаки вмикаються від LOW.', 'Мережу 220 В без досвіду не під’єднуйте.'], c: drive(c => c.pin('IN'), ['реле клацнуло, COM з’єднано з NO', 'реле відпустило']), e: 'Реле вмикається й вимикається кожні 2 секунди.' },
    bat9: bat, bat3: bat, bat6: bat, liion: bat,
    res: { w: 'Обмежує струм. За законом Ома струм дорівнює напрузі, поділеній на опір.', s: ['Поставте послідовно з деталлю, у будь-який бік.', 'Для світлодіода: від напруги плати відніміть напругу світлодіода й поділіть на бажаний струм.', 'Приклад: (5 В − 2 В) / 0,015 А = 200 Ом, беремо найближчі 220 Ом.', 'Опір читають за кольоровими смугами, підказка є в цій картці.'], e: none },
    ccap: { w: 'Швидко віддає й забирає маленький заряд і цим гасить короткі завади в живленні.', s: ['Поставте 0,1 мкФ між плюсом і GND біля кожної мікросхеми.', 'Полярності немає.', 'На корпусі 104 означає 0,1 мкФ.'], e: none },
    cap: { w: 'Запасає заряд. Коли мотор або стрічка різко бере струм, конденсатор підтримує напругу.', s: ['Довга ніжка до плюса, смужка до GND.', 'Беріть робочу напругу із запасом: для 5 В це 10 В або більше.', 'Перед роботою зі схемою дайте йому розрядитися.'], e: none },
    diode: { w: 'Пропускає струм лише в один бік: від A до K.', s: ['Біля мотора чи реле ставте його навпаки: смужкою до плюса.', 'Коли мотор вимикають, діод забирає викид напруги, і транзистор лишається цілим.'], e: none },
    npn: { w: 'Маленький струм у базу відкриває шлях великому від колектора до емітера.', s: ['E до GND, B до виводу плати через 1 кОм, C до мінуса навантаження.', 'Плюс навантаження до живлення.', 'HIGH відкриває транзистор, LOW закриває.', '2N2222 вистачає приблизно до пів ампера.'], c: drive(c => c.pin('B'), ['відкрити: навантаження працює', 'закрити']), e: 'Навантаження вмикається на 2 секунди через кожні 2 секунди.' },
    mos: { w: 'Відкривається напругою на затворі, струму майже не бере. Добре керує моторами та стрічками.', s: ['S до GND, D до мінуса навантаження, G до виводу плати через 100–220 Ом.', 'Між G і S поставте 10 кОм.', 'З’єднайте мінус батареї з GND плати.', 'analogWrite() задає потужність від 0 до 255.'], c: ramp(c => c.pin('G', 'pwm')), e: 'Потужність плавно росте, тримається 2 секунди й падає до нуля.' },
    ne555: { w: 'Конденсатор то заряджається, то розряджається, і мікросхема щоразу перемикає вихід. Так виходить блимання без плати й коду.', s: ['VCC і RST до плюса, GND до мінуса.', 'THR з’єднайте з TRIG.', 'R1 від VCC до DIS, R2 від DIS до THR, конденсатор від THR до GND.', 'Світлодіод із резистором до OUT.', 'Частота приблизно 1,44 / ((R1 + 2 × R2) × C). Для 10 кОм, 68 кОм і 10 мкФ це один спалах на секунду.'], e: none },
    hc595: { w: 'Плата передає вісім бітів по одному, а регістр виставляє їх разом на восьми виходах. Три виводи керують вісьмома світлодіодами.', s: ['Під’єднайте DS, SHCP і STCP до плати, OE до GND, MR до живлення.', 'STCP у LOW, shiftOut(), STCP у HIGH: лише тоді виходи зміняться.', 'Щоб мати 16 виходів, з’єднайте Q7ʹ з DS другого регістра.'], c: c => `const int DS_PIN = ${c.pin('DS', 'io', 0)}, STCP = ${c.pin('STCP', 'io', 1)}, SHCP = ${c.pin('SHCP', 'io', 2)};

void send(byte bits) {
  digitalWrite(STCP, LOW);
  shiftOut(DS_PIN, SHCP, MSBFIRST, bits);   // передати 8 бітів
  digitalWrite(STCP, HIGH);                 // показати на виходах
}

void setup() {
  pinMode(DS_PIN, OUTPUT);
  pinMode(STCP, OUTPUT);
  pinMode(SHCP, OUTPUT);
}

void loop() {
  for (int i = 0; i < 8; i++) {
    send(1 << i);                 // світиться лише один
    delay(150);
  }
}
`, e: 'Вогник біжить від Q0 до Q7.' }
  }; HOW.bb830 = HOW.bb400;

  function get(p, P) {
    const h = HOW[p.type], c = ctx(p, P), t = f => typeof f === 'function' ? f(c) : f || '';
    let code = t(h.c); if (code && h.pre) code = code.replace('\n\n', '\n' + h.pre(c) + '\n');
    code = code.replace(/(\S) {3,}\/\//g, '$1  //'); // у вузькій картці коментар має бути поруч
    return { how: h.w, steps: h.s.map(t).filter(Boolean), lib: code ? t(h.l) : '', code, expect: h.e, brd: c.mc && c.mc.id, name: DEFS[c.t].name, have: !!c.mc, wired: DEFS[p.type].mcu || c.isWired() };
  }
  G.Guide = { get, HOW };
})(globalThis);
