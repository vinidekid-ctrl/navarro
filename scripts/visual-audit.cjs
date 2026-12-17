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
          html: node.html,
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
        const auditProjectName = `Audit ${viewport.name} — Turnê Principal`;
        const secondaryProjectName = `Audit ${viewport.name} — Pré-produção`;
        const tertiaryProjectName = `Audit ${viewport.name} — Arquivo`;
        await frame.getByLabel('Nome do projeto').fill(auditProjectName);
        await frame.getByRole('button', { name: 'Criar projeto' }).click();
        await frame.getByRole('button', { name: 'Criar Rider do show' }).waitFor({ state: 'visible' });

        // Build a realistic synthetic Library: a project with two song folders and one saved music document.
        const songCollection = `01 — Abertura / Horizonte`;
        const secondCollection = `02 — Cidade em Movimento`;
        await frame.getByRole('textbox', { name: 'Nome da música' }).fill(songCollection);
        await frame.getByRole('button', { name: 'Criar pasta' }).click();
        await frame.getByRole('navigation', { name: 'Caminho atual' }).getByText(songCollection, { exact: true }).waitFor({ state: 'visible' });
        await frame.getByRole('navigation', { name: 'Caminho atual' }).getByRole('button', { name: auditProjectName }).click();
        await frame.getByRole('textbox', { name: 'Nome da música' }).fill(secondCollection);
        await frame.getByRole('button', { name: 'Criar pasta' }).click();
        await frame.getByRole('navigation', { name: 'Caminho atual' }).getByText(secondCollection, { exact: true }).waitFor({ state: 'visible' });
        await frame.getByRole('navigation', { name: 'Caminho atual' }).getByRole('button', { name: auditProjectName }).click();
        await frame.getByRole('button', { name: new RegExp(songCollection) }).click();
        await frame.getByRole('button', { name: 'Novo documento musical' }).click();
        await frame.getByLabel('Título da música').fill('Horizonte — versão ao vivo');
        await frame.getByLabel('Artista').fill('Banda de Exemplo');
        await frame.getByLabel('Letra — página 1').fill('A cidade acende\nE o palco respira\nA noite começa\nNo horizonte da gira');
        await frame.getByRole('button', { name: 'Salvar' }).waitFor({ state: 'visible' });
        await page.waitForTimeout(1500);
        if (!(await frame.getByRole('button', { name: 'Salvar' }).isDisabled())) {
          throw new Error('The synthetic music document did not reach its saved state.');
        }
        await capture('biblioteca-documento-preenchido', frame.locator('body'));
        await auditA11y('biblioteca-documento-preenchido', viewport.name, frame.locator('body'));

        // Return to the project list and add two more projects to exercise populated cards and hierarchy.
        await globalNav.getByRole('button', { name: 'Projetos' }).click();
        await frame.getByRole('navigation', { name: 'Caminho atual' }).waitFor({ state: 'visible' });
        await frame.getByRole('navigation', { name: 'Caminho atual' }).getByRole('button', { name: 'Projetos' }).click();
        await frame.locator('#navarro-project-name').waitFor({ state: 'visible' });
        await frame.locator('#navarro-project-name').fill(secondaryProjectName);
        await frame.getByRole('button', { name: 'Criar projeto' }).click();
        await frame.getByRole('button', { name: 'Criar Rider do show' }).waitFor({ state: 'visible' });
        await frame.getByRole('navigation', { name: 'Caminho atual' }).getByRole('button', { name: 'Projetos' }).click();
        await frame.locator('#navarro-project-name').waitFor({ state: 'visible' });
        await frame.locator('#navarro-project-name').fill(tertiaryProjectName);
        await frame.getByRole('button', { name: 'Criar projeto' }).click();
        await frame.getByRole('button', { name: 'Criar Rider do show' }).waitFor({ state: 'visible' });
        await frame.getByRole('navigation', { name: 'Caminho atual' }).getByRole('button', { name: 'Projetos' }).click();
        await frame.locator('#navarro-project-name').waitFor({ state: 'visible' });
        await capture('biblioteca-tres-projetos', frame.locator('body'));
        await auditA11y('biblioteca-tres-projetos', viewport.name, frame.locator('body'));

        // Reopen the primary project and load the app's own editable demo data (11 devices, 10 connections).
        await frame.getByRole('button', { name: new RegExp(auditProjectName) }).click();
        await frame.getByRole('button', { name: 'Criar Rider do show' }).click();
        await page.locator('.nv-app-shell').waitFor({ state: 'visible' });
        await page.getByTestId('nav-card-dados').waitFor({ state: 'visible' });
        await page.locator('details').filter({ has: page.getByTestId('load-demo-button') }).locator('summary').click();
        await page.getByTestId('load-demo-button').click();
        await page.getByTestId('nav-card-dados').click();
        await page.locator('#artistName').waitFor({ state: 'visible' });
        if ((await page.locator('#artistName').inputValue()) !== 'Marina Vale (Exemplo Editável)') throw new Error('The populated Rider demo was not applied.');
        await page.waitForTimeout(1000);
        await capture('rider-preenchido', page.locator('.nv-app-shell'));
        await auditA11y('rider-preenchido', viewport.name, page.locator('.nv-app-shell'));
        await page.getByTestId('overlay-modal-dados').getByRole('button', { name: 'Voltar ao mapa' }).click();
        await page.getByTestId('overlay-modal-dados').waitFor({ state: 'hidden' });

        await page.getByTestId('nav-card-equipamentos').click();
        await page.getByRole('heading', { name: 'Microfone Vocal' }).waitFor({ state: 'visible' });
        await capture('rider-equipamentos', page.locator('.nv-app-shell'));
        await auditA11y('rider-equipamentos', viewport.name, page.locator('.nv-app-shell'));
        await page.getByTestId('overlay-modal-equipamentos').getByRole('button', { name: 'Voltar ao mapa' }).click();
        await page.getByTestId('overlay-modal-equipamentos').waitFor({ state: 'hidden' });
        await page.getByTestId('nav-card-cabos').click();
        await page.getByText('Baixo -> Pedal', { exact: true }).waitFor({ state: 'visible' });
        await capture('rider-conexoes', page.locator('.nv-app-shell'));
        await auditA11y('rider-conexoes', viewport.name, page.locator('.nv-app-shell'));
        await page.getByTestId('overlay-modal-cabos').getByRole('button', { name: 'Voltar ao mapa' }).click();
        await page.getByTestId('overlay-modal-cabos').waitFor({ state: 'hidden' });
        await page.getByTestId('nav-card-infra').click();
        await page.getByTestId('house-power-outlets-section').waitFor({ state: 'visible' });
        await capture('rider-infraestrutura', page.locator('.nv-app-shell'));
        await auditA11y('rider-infraestrutura', viewport.name, page.locator('.nv-app-shell'));
        await page.getByTestId('overlay-modal-infra').getByRole('button', { name: 'Voltar ao mapa' }).click();
        await page.getByTestId('overlay-modal-infra').waitFor({ state: 'hidden' });

        const collapseInspector = page.getByRole('button', { name: 'Recolher inspetor' });
        if (await collapseInspector.isVisible().catch(() => false)) {
          await collapseInspector.click();
          await capture('rider-canvas-preenchido', page.locator('.nv-app-shell'));
          await auditA11y('rider-canvas-preenchido', viewport.name, page.locator('.nv-app-shell'));
        }

        await globalNav.getByRole('button', { name: 'CifraLab' }).click();
        await page.locator('.nv-app-shell').waitFor({ state: 'detached' });
        await frame.locator('.music-document-main').waitFor({ state: 'visible' });
        await frame.getByLabel('Título da música').fill('Horizonte — versão ao vivo');
        await frame.getByLabel('Artista').fill('Banda de Exemplo');
        await frame.getByLabel('Letra — página 1').fill('A cidade acende\nE o palco respira\nA noite começa\nNo horizonte da gira');
        await frame.getByRole('button', { name: 'Salvar' }).waitFor({ state: 'visible' });
        await page.waitForTimeout(1500);
        if (!(await frame.getByRole('button', { name: 'Salvar' }).isDisabled())) {
          throw new Error('The CifraLab synthetic document did not reach its saved state.');
        }
        await injectAxeIntoIframe();
        await capture('cifralab-documento-preenchido', frame.locator('body'));
        await auditA11y('cifralab-documento-preenchido', viewport.name, frame.locator('body'));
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
