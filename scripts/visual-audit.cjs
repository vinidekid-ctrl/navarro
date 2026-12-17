const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173/';
const artifactsDir = path.resolve(process.env.VISUAL_ARTIFACTS_DIR || 'visual-audit');
const viewports = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 1000 },
];

fs.mkdirSync(artifactsDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];

  try {
    for (const viewport of viewports) {
      const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.setDefaultNavigationTimeout(30000);
      const frame = page.frameLocator('iframe[title="NAVARRO — Projetos e CifraLab"]');

      const capture = async (moduleName, target) => {
        await page.waitForTimeout(500);
        const metrics = await target.evaluate(() => ({
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          documentWidth: document.documentElement.scrollWidth,
          documentHeight: document.documentElement.scrollHeight,
          horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
          bodyWidth: document.body.scrollWidth,
          bodyHeight: document.body.scrollHeight,
        })).catch(() => null);
        const filename = `${moduleName}-${viewport.name}.png`;
        await page.screenshot({ path: path.join(artifactsDir, filename), fullPage: true, animations: 'disabled' });
        results.push({ module: moduleName, viewport: viewport.name, width: viewport.width, height: viewport.height, metrics, screenshot: filename });
      };

      try {
        await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
        await page.getByTestId('navarro-global-navigation').waitFor();
        await capture('inicio', page.locator('body'));

        const globalNav = page.getByTestId('navarro-global-navigation');
        await globalNav.getByRole('button', { name: 'Projetos' }).click();
        await page.locator('iframe[title="NAVARRO — Projetos e CifraLab"]').waitFor({ state: 'visible' });
        await frame.locator('#root').waitFor({ state: 'attached' });
        await frame.locator('main').waitFor({ state: 'visible' });
        await capture('biblioteca', page.locator('body'));

        await globalNav.getByRole('button', { name: 'Rider Técnico' }).click();
        await page.locator('.nv-app-shell').waitFor({ state: 'visible' });
        await capture('rider', page.locator('.nv-app-shell'));
        const collapseInspector = page.getByRole('button', { name: 'Recolher inspetor' });
        if (await collapseInspector.isVisible().catch(() => false)) {
          await collapseInspector.click();
          await capture('rider-canvas', page.locator('.nv-app-shell'));
        }

        await globalNav.getByRole('button', { name: 'CifraLab' }).click();
        await page.locator('.nv-app-shell').waitFor({ state: 'detached' });
        await frame.locator('.music-document-main').waitFor({ state: 'visible' });
        await capture('cifralab', frame.locator('body'));
        const inspectorToggle = frame.getByRole('button', { name: 'Ajustes' });
        if (await inspectorToggle.isVisible().catch(() => false)) {
          await inspectorToggle.click();
          await frame.locator('#document-key').waitFor({ state: 'visible' });
          await frame.getByRole('dialog', { name: 'Inspetor' }).waitFor({ state: 'visible' });
          await capture('cifralab-inspector', frame.locator('body'));
          await page.keyboard.press('Escape');
          await frame.getByRole('dialog', { name: 'Inspetor' }).waitFor({ state: 'hidden' });
        }
      } catch (error) {
        results.push({ viewport: viewport.name, width: viewport.width, error: error.message });
        await page.screenshot({ path: path.join(artifactsDir, `failure-${viewport.name}.png`), fullPage: true }).catch(() => {});
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  fs.writeFileSync(path.join(artifactsDir, 'visual-audit-results.json'), JSON.stringify(results, null, 2));
  process.stdout.write(JSON.stringify(results, null, 2) + '\\n');
  if (results.some((result) => result.error)) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
