/**
 * Коллаж для карточки «Nagaichenko: курсы и книги»: три лендинга одним кадром.
 * Служебный скрипт — в сборку сайта не попадает, запускается вручную:
 *   node scripts/capture-nagaichenko.mjs
 * Снимает первый экран каждого сайта, раскладывает их веером на фоне в цветах
 * лендингов и сохраняет public/work/nagaichenko-courses.webp (2160×1350, как у остальных работ).
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'public', 'work', 'nagaichenko-courses.webp');

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];

// Порядок = порядок слоёв: первый лежит сзади справа, последний — спереди слева.
// Задние карточки сдвинуты вправо, чтобы из-под передней были видны их картинки
// (обложки книг, закат), а не обрезанные заголовки
const SITES = [
  'https://knigi.privatebotrus.ru',
  'https://peresborka.privatebotrus.ru',
  'https://kod.privatebotrus.ru',
];

// Счётчики аналитики не грузим: снимок не должен попадать в статистику заказчика
const BLOCKED_HOSTS = ['mc.yandex.ru', 'mc.yandex.com', 'www.googletagmanager.com'];
const SETTLE_MS = 3500;

const executablePath = CHROME_CANDIDATES.find((p) => p && existsSync(p));
if (!executablePath) {
  console.error('Не нашёл Chrome или Edge — укажи путь вручную в CHROME_CANDIDATES.');
  process.exit(1);
}

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb'],
});

const shots = [];
for (const url of SITES) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (BLOCKED_HOSTS.includes(new URL(req.url()).hostname)) req.abort();
    else req.continue();
  });
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.evaluate(() => document.fonts?.ready);
  await new Promise((r) => setTimeout(r, SETTLE_MS));
  shots.push(await page.screenshot({ type: 'png', encoding: 'base64' }));
  console.log(`ok  ${url}`);
  await page.close();
}

// Карточки по 1240 px: на десктопе медиа широкой карточки обрезается по бокам,
// поэтому всё важное держим в центральной части кадра
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });
await page.setContent(`<!doctype html><style>
  html, body { margin: 0; width: 1440px; height: 900px; overflow: hidden; }
  body {
    position: relative;
    background:
      radial-gradient(60% 70% at 30% 40%, rgba(226, 176, 90, 0.22), transparent 70%),
      linear-gradient(160deg, #1b2533 0%, #0e141c 100%);
  }
  img {
    position: absolute; width: 860px; height: 537.5px; border-radius: 14px;
    box-shadow: 0 40px 80px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.08);
  }
  .a { left: 430px; top: 70px; transform: rotate(4deg); filter: brightness(0.8); }
  .b { left: 290px; top: 180px; transform: rotate(1deg); filter: brightness(0.9); }
  .c { left: 150px; top: 290px; transform: rotate(-2deg); }
</style>
${shots.map((s, i) => `<img class="${'abc'[i]}" src="data:image/png;base64,${s}">`).join('')}`);
await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
await page.screenshot({ path: outFile, type: 'webp', quality: 88 });
console.log(`ok  коллаж  ->  ${path.relative(root, outFile)}`);

await browser.close();
