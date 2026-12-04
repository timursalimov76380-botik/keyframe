/**
 * Снимает превью готовых работ для секции Featured work.
 * Служебный скрипт — в сборку сайта не попадает, запускается вручную: npm run shots
 * Снять только часть работ: npm run shots -- luxe-auto dark-glass
 * Использует уже установленный в системе Chrome, чтобы не тянуть отдельный бинарник.
 */
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'work');

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];

const SITES = [
  { slug: 'dark-glass', url: 'https://dark-glass.netlify.app' },
  { slug: 'boss-volos', url: 'https://yulia-barber.netlify.app' },
  { slug: 'maki-maki', url: 'https://cerulean-hotteok-b17006.netlify.app' },
  { slug: 'nagaichenko', url: 'https://webinar.nagaichenkopsy.com' },
  // Cookie-баннер и кнопки чата перекрывают первый экран — в превью они не нужны
  { slug: 'luxe-auto', url: 'https://luxeauto.vip', hide: ['.cookie', '.chat-fab', '.to-top'] },
];

// Счётчики аналитики не грузим: снимок не должен попадать в статистику заказчика
const BLOCKED_HOSTS = ['mc.yandex.ru', 'mc.yandex.com', 'www.googletagmanager.com'];

const only = process.argv.slice(2);
const targets = only.length ? SITES.filter((s) => only.includes(s.slug)) : SITES;

const VIEWPORT = { width: 1440, height: 900, deviceScaleFactor: 1.5 };
const SETTLE_MS = 4000;

const executablePath = CHROME_CANDIDATES.find((p) => p && existsSync(p));
if (!executablePath) {
  console.error('Не нашёл Chrome или Edge — укажи путь вручную в CHROME_CANDIDATES.');
  process.exit(1);
}

await mkdir(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ['--hide-scrollbars', '--force-color-profile=srgb'],
});

for (const { slug, url, hide = [] } of targets) {
  const page = await browser.newPage();
  await page.setViewport(VIEWPORT);
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (BLOCKED_HOSTS.includes(new URL(req.url()).hostname)) req.abort();
    else req.continue();
  });
  try {
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    await page.evaluate(() => document.fonts?.ready);
    // Даём отыграть анимациям появления, чтобы в кадр не попало промежуточное состояние
    await new Promise((r) => setTimeout(r, SETTLE_MS));
    if (hide.length) await page.addStyleTag({ content: `${hide.join(',')}{display:none!important}` });
    const file = path.join(outDir, `${slug}.webp`);
    await page.screenshot({ path: file, type: 'webp', quality: 90 });
    console.log(`ok  ${slug}  ->  ${path.relative(root, file)}`);
  } catch (err) {
    console.error(`fail ${slug}: ${err.message}`);
  } finally {
    await page.close();
  }
}

await browser.close();
