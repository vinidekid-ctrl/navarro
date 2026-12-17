const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173/';
const artifactsDir = path.resolve(process.env.VISUAL_ARTIFACTS_DIR || 'visual-audit');
const axePath = path.join(path.dirname(process.env.PLAYWRIGHT_MODULE_PATH || require.resolve('playwright')), 'axe-core/axe.min.js');
const viewports = [
  { name: 'iphone-13-mini', width: 375, height: 812, deviceScaleFactor: 3, isMobile: true, hasTouch: true, theme: 'dark' },
  { name: 'ipad-9', width: 810, height: 1080, deviceScaleFactor: 2, isMobile: true, hasTouch: true, theme: 'dark' },
  { name: 'desktop', width: 1440, height: 1000, deviceScaleFactor: 1, isMobile: false, hasTouch: false, theme: 'dark' },
  { name: 'iphone-13-mini-light', width: 375, height: 812, deviceScaleFactor: 3, isMobile: true, hasTouch: true, theme: 'light' },
  { name: 'desktop-light', width: 1440, height: 1000, deviceScaleFactor: 1, isMobile: false, hasTouch: false, theme: 'light' },
];

fs.mkdirSync(artifactsDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  const accessibility = [];

  const auditA11y = async (moduleName, viewportName, target) => {
    const violations = await target.evaluate(async (element) => {
      if (!window.axe) throw new Error('axe-core was not injected into this document.');
      const result = await window.axe.run(element, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      });
      return result.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        help: violation.help,
        nodes: violation.nodes.slice(0, 8).map((node) => ({
          target: node.target,
          summary: node.failureSummary,
        })),
        totalNodes: violation.nodes.length,
      }));
    });
    accessibility.push({ module: moduleName, viewport: viewportName, violations });
  };

  try {
    for (const viewport of viewports) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: viewport.deviceScaleFactor,
        isMobile: viewport.isMobile,
        hasTouch: viewport.hasTouch,
        colorScheme: viewport.theme,
      });
      await context.addInitScript((theme) => {
        localStorage.setItem('navarro_theme_preference', theme);
        localStorage.setItem('navarro_interface_language', 'pt');
      }, viewport.theme);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.setDefaultNavigationTimeout(30000);
      const frame = page.frameLocator('iframe[title="NAVARRO — Projetos e CifraLab"]');
      const injectAxeIntoIframe = async () => {
        const iframe = page.frames().find((candidate) => candidate !== page.mainFrame() && candidate.url().includes('/cifralab/'));
        if (!iframe) throw new Error('CifraLab iframe was not available for accessibility testing.');
        await iframe.addScriptTag({ path: axePath });
      };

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
        await page.addScriptTag({ path: axePath });
        await page.getByTestId('navarro-global-navigation').waitFor();
        await capture('inicio', page.locator('body'));
        await auditA11y('inicio', viewport.name, page.locator('body'));

        const globalNav = page.getByTestId('navarro-global-navigation');
        await globalNav.getByRole('button', { name: 'Projetos' }).click();
        await page.locator('iframe[title="NAVARRO — Projetos e CifraLab"]').waitFor({ state: 'visible' });
        await frame.locator('#root').waitFor({ state: 'attached' });
        await frame.locator('main').waitFor({ state: 'visible' });
        await injectAxeIntoIframe();
        await capture('biblioteca', page.locator('body'));
        await auditA11y('biblioteca', viewport.name, frame.locator('body'));
        const auditProjectName = `Audit ${viewport.name}`;
        await frame.getByLabel('Nome do projeto').fill(auditProjectName);
        await frame.getByRole('button', { name: 'Criar projeto' }).click();
        await frame.getByText(auditProjectName, { exact: true }).first().waitFor({ state: 'visible' });
        await capture('biblioteca-projeto', frame.locator('body'));
        await auditA11y('biblioteca-projeto', viewport.name, frame.locator('body'));

        await globalNav.getByRole('button', { name: 'Rider Técnico' }).click();
        await page.locator('.nv-app-shell').waitFor({ state: 'visible' });
        await capture('rider', page.locator('.nv-app-shell'));
        await auditA11y('rider', viewport.name, page.locator('.nv-app-shell'));
        const collapseInspector = page.getByRole('button', { name: 'Recolher inspetor' });
        if (await collapseInspector.isVisible().catch(() => false)) {
          await collapseInspector.click();
          await capture('rider-canvas', page.locator('.nv-app-shell'));
          await auditA11y('rider-canvas', viewport.name, page.locator('.nv-app-shell'));
        }

        await globalNav.getByRole('button', { name: 'CifraLab' }).click();
        await page.locator('.nv-app-shell').waitFor({ state: 'detached' });
        await frame.locator('.music-document-main').waitFor({ state: 'visible' });
        await injectAxeIntoIframe();
        await capture('cifralab', frame.locator('body'));
        await auditA11y('cifralab', viewport.name, frame.locator('body'));
        const inspectorToggle = frame.getByRole('button', { name: 'Ajustes' });
        if (await inspectorToggle.isVisible().catch(() => false)) {
          await inspectorToggle.click();
          await frame.locator('#document-key').waitFor({ state: 'visible' });
          const inspectorDialog = frame.getByRole('dialog', { name: 'Inspetor' });
          await inspectorDialog.waitFor({ state: 'visible' });
          await inspectorDialog.evaluate((dialog) => {
            const focusable = Array.from(dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'));
            if (document.activeElement !== focusable[0]) throw new Error('Inspector did not move focus to its first control');
          });
          await page.keyboard.press('Shift+Tab');
          await inspectorDialog.evaluate((dialog) => {
            const focusable = Array.from(dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'));
            if (document.activeElement !== focusable[focusable.length - 1]) throw new Error('Inspector focus escaped through Shift+Tab');
          });
          await page.keyboard.press('Tab');
          await inspectorDialog.evaluate((dialog) => {
            const focusable = Array.from(dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'));
            if (document.activeElement !== focusable[0]) throw new Error('Inspector focus did not wrap to its first control');
          });
          await capture('cifralab-inspector', frame.locator('body'));
          await auditA11y('cifralab-inspector', viewport.name, frame.locator('body'));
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

  const report = { screenshots: results, accessibility };
  fs.writeFileSync(path.join(artifactsDir, 'visual-audit-results.json'), JSON.stringify(report, null, 2));
  process.stdout.write(JSON.stringify(report, null, 2) + '\\n');
  if (results.some((result) => result.error)) process.exitCode = 1;
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
