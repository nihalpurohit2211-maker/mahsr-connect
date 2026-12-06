// MAHSR Connect - Playwright Browser QA Harness (T05)
// Starts the production server on an isolated port with a temporary SQLite DB
// and MAHSR_DISABLE_LLM=1, then verifies routes, viewports (desktop 1440x900,
// mobile 390x844, narrow 320x568), zero uncaught errors, zero horizontal
// overflow, and the golden search -> results -> seat -> review -> ticket flow.

const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const EVIDENCE_DIR = path.join(ROOT, 'evidence', 'ui');

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'narrow', width: 320, height: 568 },
];

const ROUTES_TO_CHECK = [
  { route: '/', slug: 'home' },
  { route: '/search', slug: 'search' },
  { route: '/plan', slug: 'plan' },
  { route: '/trip', slug: 'trip-empty' },
  { route: '/stations/BSR', slug: 'station-bsr' },
  { route: '/stations/SRT', slug: 'station-srt' },
  { route: '/stations/M', slug: 'station-m-bkc' },
  { route: '/stations/MMCT', slug: 'station-mmct' },
  { route: '/stations/ADI', slug: 'station-adi' },
  { route: '/services', slug: 'services' },
  { route: '/dashboard', slug: 'dashboard' },
  { route: '/history', slug: 'history' },
  { route: '/notifications', slug: 'notifications' },
  { route: '/settings', slug: 'settings' },
  { route: '/support', slug: 'support' },
  { route: '/guide', slug: 'guide' },
];

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function httpGetStatus(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode || 0);
    });
    req.on('error', () => resolve(0));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(0);
    });
  });
}

async function waitForServer(baseUrl, serverProc, getLogs, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (serverProc.exitCode !== null) {
      throw new Error(`Server exited early with code ${serverProc.exitCode}\n${getLogs()}`);
    }
    const status = await httpGetStatus(`${baseUrl}/api/health`);
    if (status >= 200 && status < 500) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for server at ${baseUrl}\n${getLogs()}`);
}

function isAllowedThirdPartyError(text) {
  // External map tiles or fonts may be unreachable in offline/sandboxed CI runs.
  return /openstreetmap\.org|tile\.|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/i.test(text);
}

async function checkRouteViewport(page, baseUrl, route, viewport, screenshotPath, errors) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForSelector('#root > *', { timeout: 10000 });
  await page.waitForTimeout(250);

  const metrics = await page.evaluate(() => {
    const textLen = (document.body.innerText || '').trim().length;
    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;
    return { textLen, scrollWidth, innerWidth };
  });

  if (metrics.textLen === 0) {
    errors.push(`[${viewport.name}] ${route}: rendered empty body`);
  }
  if (metrics.scrollWidth > metrics.innerWidth) {
    errors.push(
      `[${viewport.name}] ${route}: horizontal overflow detected (scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth})`
    );
  }

  if (screenshotPath) {
    await page.screenshot({ path: screenshotPath, fullPage: true });
  }
}

async function runGoldenFlow(page, baseUrl, errors) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${baseUrl}/search`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForSelector('#search-from', { timeout: 10000 });

  await page.selectOption('#search-from', 'BSR');
  await page.selectOption('#search-to', 'ADI');

  // Ensure demo date 2027-01-29 is selected if quick-date pill is present.
  const jan29Btn = page.locator('.date-month-pills button', { hasText: /29 Jan/i }).first();
  if ((await jan29Btn.count()) > 0 && (await jan29Btn.getAttribute('aria-pressed')) !== 'true') {
    await jan29Btn.click();
  }

  await Promise.all([
    page.waitForURL(/\/results/, { timeout: 15000 }),
    page.locator('form button[type="submit"]').first().click(),
  ]);

  await page.waitForSelector('#selected-journey, .results-option, .journey-panel', { timeout: 15000 });
  await page.waitForTimeout(400);

  const resultsLayout = await page.evaluate(() => {
    window.scrollTo(0, 360);
    const nav = document.querySelector('.navbar');
    const navRect = nav ? nav.getBoundingClientRect() : null;
    const zoomIn = document.querySelector('.leaflet-control-zoom-in');
    const liveBadge = document.querySelector('.route-map-live-badge');
    let badgeOverlapsZoom = false;
    if (zoomIn && liveBadge) {
      const z = zoomIn.getBoundingClientRect();
      const b = liveBadge.getBoundingClientRect();
      badgeOverlapsZoom = !(b.right <= z.left || b.left >= z.right || b.bottom <= z.top || b.top >= z.bottom);
    }
    window.scrollTo(0, 0);
    return { navTop: navRect ? Math.round(navRect.top) : null, badgeOverlapsZoom };
  });
  if (resultsLayout.navTop !== null && Math.abs(resultsLayout.navTop) > 2) {
    errors.push(`Navbar not fixed on scroll at /results (top=${resultsLayout.navTop})`);
  }
  if (resultsLayout.badgeOverlapsZoom) {
    errors.push('Leaflet LIVE MAP badge overlaps zoom-in (+) button on /results');
  }

  await page.screenshot({ path: path.join(EVIDENCE_DIR, 'golden-results-desktop.png'), fullPage: true });

  const continueToSeatBtn = page.locator('.selected-journey-next, button:has-text("Continue")').first();
  await continueToSeatBtn.waitFor({ state: 'visible', timeout: 10000 });
  await Promise.all([
    page.waitForURL(/\/seat/, { timeout: 15000 }),
    continueToSeatBtn.click(),
  ]);

  await page.waitForSelector('.booking-seat:not(.is-taken)', { timeout: 15000 });
  const firstFreeSeat = page.locator('.booking-seat:not(.is-taken)').first();
  await firstFreeSeat.click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, 'golden-seat-desktop.png'), fullPage: true });

  const continueToReviewBtn = page.locator('button:has-text("Continue to review")').first();
  await continueToReviewBtn.waitFor({ state: 'visible', timeout: 10000 });
  await Promise.all([
    page.waitForURL(/\/review/, { timeout: 15000 }),
    continueToReviewBtn.click(),
  ]);

  await page.waitForSelector('#passenger-name-input', { timeout: 15000 });
  const nameInput = page.locator('#passenger-name-input');
  const currentName = await nameInput.inputValue();
  if (!currentName.trim()) {
    await nameInput.fill('Aarav Patel');
  }
  await page.screenshot({ path: path.join(EVIDENCE_DIR, 'golden-review-desktop.png'), fullPage: true });

  const confirmPayBtn = page.locator('button:has-text("Confirm & pay")').first();
  await confirmPayBtn.click();

  const payDialog = page.locator('[role="dialog"]');
  await payDialog.waitFor({ state: 'visible', timeout: 10000 });
  const consentCheckbox = payDialog.locator('.booking-consent-box input[type="checkbox"]').first();
  if (await consentCheckbox.count()) {
    await consentCheckbox.check();
  }
  const simulatePayBtn = payDialog.locator('button:has-text("Simulate payment")').first();
  await Promise.all([
    page.waitForURL(/\/ticket\//, { timeout: 15000 }),
    simulatePayBtn.click(),
  ]);

  await page.waitForSelector('#root > *', { timeout: 10000 });
  await page.waitForTimeout(400);

  const ticketCheck = await page.evaluate(() => {
    const text = document.body.innerText || '';
    const hasBookingCode = /BKG-|H1|BSR|ADI|Ahmedabad/i.test(text);
    const hasQr = Boolean(document.querySelector('img[alt*="QR" i], svg, canvas'));
    const overflow = document.documentElement.scrollWidth > window.innerWidth;
    return { hasBookingCode, hasQr, overflow, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth };
  });

  if (!ticketCheck.hasBookingCode) {
    errors.push('Golden flow ticket page missing booking/corridor details');
  }
  if (!ticketCheck.hasQr) {
    errors.push('Golden flow ticket page missing QR element');
  }
  if (ticketCheck.overflow) {
    errors.push(`Golden flow ticket page overflow on desktop (${ticketCheck.scrollWidth} > ${ticketCheck.innerWidth})`);
  }

  await page.screenshot({ path: path.join(EVIDENCE_DIR, 'golden-ticket-desktop.png'), fullPage: true });

  // Verify /station/:id map + path overlay & floor schematic SVG bounds
  const bookingIdMatch = page.url().match(/\/ticket\/([^/?#]+)/);
  if (bookingIdMatch) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${baseUrl}/station/${bookingIdMatch[1]}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForSelector('.station-map-overlay-canvas, .leaflet-container', { timeout: 10000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'golden-station-desktop.png'), fullPage: true });
    const floorBtn = page.locator('button:has-text("Floor Schematic")').first();
    if ((await floorBtn.count()) > 0) {
      await floorBtn.click();
      await page.waitForSelector('svg[role="img"]', { timeout: 10000 });
      await page.waitForTimeout(200);
      const svgCheck = await page.evaluate(() => {
        const svg = document.querySelector('svg[role="img"]');
        if (!svg) return { missing: true, clippedTexts: [] };
        const sRect = svg.getBoundingClientRect();
        const clippedTexts = [];
        svg.querySelectorAll('text').forEach((t) => {
          const r = t.getBoundingClientRect();
          if (r.width > 0 && (r.left < sRect.left - 1 || r.right > sRect.right + 1 || r.top < sRect.top - 1 || r.bottom > sRect.bottom + 1)) {
            clippedTexts.push(t.textContent || '');
          }
        });
        return { missing: false, clippedTexts };
      });
      if (svgCheck.clippedTexts.length > 0) {
        errors.push(`Station schematic clipped SVG text: ${svgCheck.clippedTexts.join(', ')}`);
      }
    }
    await page.goto(`${baseUrl}/ticket/${bookingIdMatch[1]}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForSelector('#root > *', { timeout: 10000 });
  }

  // Verify deep-link reload on /ticket/:id
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForSelector('#root > *', { timeout: 10000 });
  await page.waitForTimeout(300);

  // Also check ticket at mobile 390x844
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (mobileOverflow) {
    errors.push('Golden flow ticket page has horizontal overflow on mobile 390x844');
  }
  await page.screenshot({ path: path.join(EVIDENCE_DIR, 'golden-ticket-mobile.png'), fullPage: true });
}

function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH && fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const defaultPath = chromium.executablePath();
  if (defaultPath && fs.existsSync(defaultPath)) {
    return defaultPath;
  }
  const browsersDir =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    (process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || '', 'ms-playwright')
      : path.join(os.homedir(), '.cache', 'ms-playwright'));
  if (!browsersDir || !fs.existsSync(browsersDir)) return undefined;

  const dirs = fs
    .readdirSync(browsersDir)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));

  for (const dir of dirs) {
    const candidates = [
      path.join(browsersDir, dir, 'chrome-win64', 'chrome.exe'),
      path.join(browsersDir, dir, 'chrome-linux', 'chrome'),
      path.join(browsersDir, dir, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
    ];
    const found = candidates.find((p) => fs.existsSync(p));
    if (found) return found;
  }
  return undefined;
}

async function main() {
  const distIndex = path.join(ROOT, 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) {
    console.error('FAIL: dist/index.html not found. Run `npm run build` before `npm run test:ui`.');
    process.exit(1);
  }

  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const port = await getFreePort();
  const dbPath = path.join(os.tmpdir(), `mahsr_ui_qa_${process.pid}_${Date.now()}.sqlite`);
  const baseUrl = `http://127.0.0.1:${port}`;

  let serverLogs = '';
  const serverProc = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      MAHSR_DB_PATH: dbPath,
      MAHSR_DISABLE_LLM: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProc.stdout.on('data', (d) => { serverLogs += d.toString(); });
  serverProc.stderr.on('data', (d) => { serverLogs += d.toString(); });

  let browser;
  const errors = [];
  const consoleErrors = [];
  const pageErrors = [];

  try {
    await waitForServer(baseUrl, serverProc, () => serverLogs);
    console.log(`QA server ready at ${baseUrl} (DB: ${dbPath})`);

    const execPath = resolveChromiumExecutable();
    browser = await chromium.launch({
      headless: true,
      ...(execPath ? { executablePath: execPath } : {}),
    });
    const context = await browser.newContext();
    const page = await context.newPage();

    page.on('pageerror', (err) => {
      pageErrors.push(err.message || String(err));
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!isAllowedThirdPartyError(text)) {
          consoleErrors.push(text);
        }
      }
    });

    // 1. Route + viewport checks
    for (const { route, slug } of ROUTES_TO_CHECK) {
      for (const vp of VIEWPORTS) {
        // Save screenshots for desktop, mobile, and narrow on key routes; desktop + narrow on all routes.
        const shouldSave =
          vp.name === 'desktop' ||
          vp.name === 'narrow' ||
          slug === 'home' ||
          slug === 'search';
        const shotPath = shouldSave
          ? path.join(EVIDENCE_DIR, `${slug}-${vp.name}.png`)
          : null;
        await checkRouteViewport(page, baseUrl, route, vp, shotPath, errors);
      }
      console.log(`PASS route check (1440x900, 390x844, 320x568): ${route}`);
    }

    // 2. Golden booking flow check
    await runGoldenFlow(page, baseUrl, errors);
    console.log('PASS golden flow: search -> results -> seat -> review -> ticket');

    if (pageErrors.length > 0) {
      errors.push(`Uncaught pageerror(s): ${pageErrors.join(' | ')}`);
    }
    if (consoleErrors.length > 0) {
      errors.push(`Console error(s): ${consoleErrors.join(' | ')}`);
    }

    const screenshots = fs.readdirSync(EVIDENCE_DIR).filter((f) => f.endsWith('.png'));
    console.log(`Screenshots saved in evidence/ui/: ${screenshots.length} files`);

    if (errors.length > 0) {
      console.error('\nUI QA FAILURES:');
      for (const e of errors) console.error(' - ' + e);
      process.exitCode = 1;
    } else {
      console.log('\nPASS: All Playwright UI QA checks succeeded with 0 errors and 0 horizontal overflow.');
    }
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (serverProc && serverProc.exitCode === null) {
      serverProc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 300));
      if (serverProc.exitCode === null) {
        serverProc.kill('SIGKILL');
      }
    }
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        fs.unlinkSync(dbPath + suffix);
      } catch (_) {}
    }
  }
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
