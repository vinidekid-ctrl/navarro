const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173/navarro/';
const artifactsDir = path.resolve(process.env.ARTIFACTS_DIR || 'artifacts');
fs.mkdirSync(artifactsDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(25000);
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('requestfailed', (request) => consoleErrors.push(`REQUEST FAILED ${request.url()} ${request.failure()?.errorText ?? ''}`));
  page.on('response', (response) => { if (response.status() >= 400) consoleErrors.push(`HTTP ${response.status()} ${response.url()}`); });
  const frame = page.frameLocator('iframe[title="NAVARRO — Projetos e CifraLab"]');
  const waitForSaved = async () => {
    await page.waitForFunction(() => ['Salvo', 'Sincronizado'].includes(document.querySelector('[data-testid="save-status-badge"]')?.getAttribute('aria-label') ?? ''), null, { timeout: 15000 });
  };
  const openProjects = async () => {
    process.stdout.write('Clicking global Projects navigation...\\n');
    await page.getByTestId('navarro-global-navigation').getByRole('button', { name: 'Projetos' }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(artifactsDir, 'navarro-after-projects-click.png'), fullPage: true });
    process.stdout.write(`After click iframe visible: ${await page.locator('iframe[title="NAVARRO — Projetos e CifraLab"]').isVisible()} | shell text: ${(await page.locator('body').innerText()).slice(0, 1000)}\\n`);
    await page.locator('iframe[title="NAVARRO — Projetos e CifraLab"]').waitFor({ state: 'visible', timeout: 15000 });
    const iframeDebug = await page.locator('iframe[title="NAVARRO — Projetos e CifraLab"]').evaluate((iframe) => ({ src: iframe.src, readyState: iframe.contentDocument?.readyState, body: iframe.contentDocument?.body?.innerText?.slice(0, 1000), html: iframe.contentDocument?.documentElement?.outerHTML?.slice(0, 1600) }));
    process.stdout.write(`Iframe document after navigation: ${JSON.stringify(iframeDebug)}\\n`);
    process.stdout.write(`Browser errors so far: ${consoleErrors.join(' | ')}\\n`);
    await page.waitForFunction(() => {
      const iframe = document.querySelector('iframe[title="NAVARRO — Projetos e CifraLab"]');
      return Boolean(iframe?.contentDocument && iframe.contentDocument.readyState === 'complete' && iframe.contentWindow?.location.pathname.includes('/cifralab/'));
    }, null, { timeout: 20000 });
    await frame.locator('#root').waitFor({ state: 'attached', timeout: 15000 });
    const projectForm = frame.locator('#navarro-project-name, #navarro-first-project-name').first();
    const projectBreadcrumb = frame.getByRole('navigation', { name: 'Caminho atual' });
    await Promise.race([
      projectForm.waitFor({ state: 'visible', timeout: 20000 }).catch(() => null),
      projectBreadcrumb.waitFor({ state: 'visible', timeout: 20000 }).catch(() => null),
    ]);
    if (!(await projectForm.isVisible().catch(() => false)) && !(await projectBreadcrumb.isVisible().catch(() => false))) {
      const body = await frame.locator('body').textContent();
      process.stdout.write(`Library Projects section text: ${(body ?? '').slice(0, 1800)}\\n`);
      await page.screenshot({ path: path.join(artifactsDir, 'navarro-navigation-debug.png'), fullPage: true });
      throw new Error('The Library did not expose either the project list or a selected project.');
    }
  };
  const createProject = async (name) => {
    await frame.locator('#navarro-project-name, #navarro-first-project-name').first().fill(name);
    await frame.getByRole('button', { name: 'Criar projeto' }).click();
    await frame.getByRole('button', { name: 'Criar Rider do show' }).waitFor({ timeout: 15000 });
  };
  const openRider = async () => {
    const createOrOpen = frame.getByRole('button', { name: /(?:Criar|Abrir) Rider do show/ });
    await createOrOpen.click();
    await page.locator('.nv-app-shell').waitFor({ timeout: 15000 });
    await page.getByTestId('nav-card-dados').click();
    await page.locator('#artistName').waitFor({ timeout: 15000 });
    await waitForSaved();
  };

  try {
    process.stdout.write('Opening NAVARRO preview...\\n');
    const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    process.stdout.write(`Preview response: ${response?.status()} ${page.url()}\\n`);
    await page.waitForTimeout(1000);
    if (!(await page.getByTestId('navarro-global-navigation').count())) {
      process.stdout.write(`Initial page text: ${(await page.locator('body').innerText()).slice(0, 1200)}\\n`);
      process.stdout.write(`Console errors: ${consoleErrors.join(' | ')}\\n`);
      await page.screenshot({ path: path.join(artifactsDir, 'navarro-browser-load-failure.png'), fullPage: true });
    }
    await page.getByTestId('navarro-global-navigation').waitFor();
    await openProjects();
    process.stdout.write('Library opened. Creating first synthetic project...\\n');

    const suffix = Date.now().toString();
    const projectA = `QA Rider A ${suffix}`;
    const projectB = `QA Rider B ${suffix}`;

    await createProject(projectA);
    process.stdout.write('First project created. Checking square album artwork and CifraLab return context...\\n');
    const projectCover = frame.getByTestId('project-thumbnail').first();
    await projectCover.waitFor({ state: 'visible', timeout: 15000 });
    const coverRatio = await projectCover.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width / rect.height;
    });
    assert.ok(Math.abs(coverRatio - 1) < 0.02, `Project artwork must be square (1:1), got ${coverRatio}`);
    await page.screenshot({ path: path.join(artifactsDir, 'navarro-library-album-cover.png'), fullPage: true });
    await frame.locator('summary[aria-label="Personalizar miniatura do projeto"]').click();
    await frame.getByRole('button', { name: 'Escolher capa NAVARRO' }).click();
    const coverOptions = frame.locator('[data-testid^="project-cover-option-"]');
    await coverOptions.first().waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await coverOptions.count(), 20, 'The cover picker must expose all 20 generated covers.');
    const coverColors = await coverOptions.locator('[data-testid="project-thumbnail"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-cover-color')));
    assert.equal(new Set(coverColors).size, 20, 'All 20 generated covers must use distinct dominant colors.');
    assert.ok(coverColors.every(Boolean), 'Every generated cover must expose its dominant color for QA.');

    await page.screenshot({ path: path.join(artifactsDir, 'navarro-project-cover-gallery.png'), fullPage: true });
    await frame.getByTestId('project-cover-option-7').click();
    await frame.getByRole('dialog', { name: 'Escolha uma capa' }).waitFor({ state: 'detached', timeout: 10000 });
    assert.equal(await projectCover.getAttribute('data-cover-variant'), '7', 'The selected cover must immediately replace the project artwork.');


    const songCollection = `QA Song Collection ${suffix}`;
    const songTitle = `QA Music Document ${suffix}`;
    await frame.getByRole('textbox', { name: 'Nome da música' }).fill(songCollection);
    await frame.getByRole('button', { name: 'Criar pasta' }).click();
    await frame.getByRole('button', { name: 'Novo documento musical' }).click();
    await frame.getByRole('textbox', { name: 'Título da música' }).fill(songTitle);
    await frame.getByRole('button', { name: 'Biblioteca', exact: true }).click();
    await frame.getByRole('navigation', { name: 'Caminho atual' }).getByText(songCollection, { exact: true }).waitFor({ timeout: 15000 });
    const originalSongCard = frame.locator('article').filter({ hasText: songTitle }).first();
    await originalSongCard.getByText(songTitle, { exact: true }).waitFor({ timeout: 15000 });
    await originalSongCard.locator('summary[aria-label="Ações do documento"]').click();
    await originalSongCard.getByRole('button', { name: 'Duplicar documento' }).click();
    await frame.getByText(`Cópia de ${songTitle}`, { exact: true }).waitFor({ timeout: 15000 });
    await frame.getByRole('button', { name: 'Documentos', exact: true }).click();
    await frame.getByRole('textbox', { name: 'Buscar documentos' }).fill(projectA);
    await frame.getByText(songTitle, { exact: true }).waitFor({ timeout: 15000 });
    await frame.getByText(`Cópia de ${songTitle}`, { exact: true }).waitFor({ timeout: 15000 });
    assert.ok(await frame.getByText(projectA, { exact: true }).count() >= 1, 'Document cards must show the linked project context.');
    await frame.getByRole('button', { name: 'Visualização em lista' }).click();
    assert.equal(await frame.locator('body').evaluate(() => localStorage.getItem('navarro-library-layout-v1')), 'list', 'Library layout preference must be persisted locally.');
    const songInAllDocuments = frame.locator('article').filter({ hasText: songTitle }).first();
    await songInAllDocuments.getByRole('button', { name: 'Abrir' }).click();
    await frame.getByRole('button', { name: 'Biblioteca', exact: true }).click();
    await frame.getByRole('button', { name: 'Visualização em lista' }).waitFor({ timeout: 15000 });
    assert.equal(await frame.getByRole('button', { name: 'Visualização em lista' }).getAttribute('aria-pressed'), 'true', 'List view must survive leaving and reopening the music editor.');
    await frame.getByRole('button', { name: 'Projetos', exact: true }).click();
    await frame.getByRole('button', { name: /(?:Criar|Abrir) Rider do show/ }).waitFor({ timeout: 15000 });
    process.stdout.write('Album artwork, document duplication, project search and return context passed. Opening its Rider...\\n');
    await openRider();
    await page.locator('#artistName').fill('Synthetic Artist Alpha');
    await page.getByRole('button', { name: 'Voltar ao mapa' }).click();
    await page.getByTestId('save-rider-button').click();
    await waitForSaved();
    process.stdout.write('First Rider saved. Checking browser history...\\n');

    // Browser-like history must return to the same project context and forward again.
    await page.getByTestId('navarro-history-back').click();
    await frame.getByRole('navigation', { name: 'Caminho atual' }).waitFor({ timeout: 15000 });
    await page.getByTestId('navarro-history-forward').click();
    await page.getByTestId('nav-card-dados').waitFor({ timeout: 15000 });
    await page.getByTestId('nav-card-dados').click();
    await page.locator('#artistName').waitFor({ timeout: 15000 });
    await assert.equal(await page.locator('#artistName').inputValue(), 'Synthetic Artist Alpha');

    // Exercise module-to-module browser history, not only the Rider/Library return path.
    await page.getByTestId('navarro-global-navigation').getByRole('button', { name: 'CifraLab' }).click();
    await page.locator('.nv-app-shell').waitFor({ state: 'detached', timeout: 15000 });
    await frame.locator('body').waitFor({ state: 'visible', timeout: 15000 });
    await page.getByTestId('navarro-global-navigation').getByRole('button', { name: 'Voltar' }).click();
    await page.locator('.nv-app-shell').waitFor({ timeout: 15000 });
    await page.locator('[data-testid="nav-card-dados"]').click();
    assert.equal(await page.locator('#artistName').inputValue(), 'Synthetic Artist Alpha');
    await page.getByTestId('navarro-global-navigation').getByRole('button', { name: 'Avançar' }).click();
    await page.locator('.nv-app-shell').waitFor({ state: 'detached', timeout: 15000 });
    await frame.locator('body').waitFor({ state: 'visible', timeout: 15000 });

    await openProjects();
    await frame.getByRole('navigation', { name: 'Caminho atual' }).getByRole('button', { name: 'Projetos' }).click();
    await frame.locator('#navarro-project-name, #navarro-first-project-name').first().waitFor({ timeout: 15000 });
    await createProject(projectB);
    const secondProjectCover = frame.getByTestId('project-thumbnail').first();
    assert.notEqual(await secondProjectCover.getAttribute('data-cover-variant'), '7', 'New projects should receive a different available default cover.');
    process.stdout.write('Second project created with a distinct default cover. Opening its independent Rider...\\n');
    await openRider();
    assert.equal(await page.locator('#artistName').inputValue(), '', 'A second project must start with an independent Rider state.');
    await page.locator('#artistName').fill('Synthetic Artist Beta');
    await waitForSaved();
    process.stdout.write('Second Rider saved. Verifying project isolation and Library links...\\n');

    // Return to the Library, select project A, and verify its own saved state survived.
    await openProjects();
    await frame.getByRole('navigation', { name: 'Caminho atual' }).getByRole('button', { name: 'Projetos' }).click();
    await frame.getByRole('button', { name: new RegExp(projectA) }).click();
    await frame.getByRole('button', { name: /(?:Criar|Abrir) Rider do show/ }).waitFor({ timeout: 15000 });
    await frame.getByText('Rider salvo', { exact: true }).waitFor({ timeout: 15000 });
    await openRider();
    assert.equal(await page.locator('#artistName').inputValue(), 'Synthetic Artist Alpha');

    const persisted = await page.evaluate(async () => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open('navarro-workspace');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = database.transaction(['riders', 'workspaces'], 'readonly');
      const ridersRequest = transaction.objectStore('riders').getAll();
      const workspaceRequest = transaction.objectStore('workspaces').get('primary');
      const [riders, workspaceRecord] = await Promise.all([
        new Promise((resolve, reject) => { ridersRequest.onsuccess = () => resolve(ridersRequest.result); ridersRequest.onerror = () => reject(ridersRequest.error); }),
        new Promise((resolve, reject) => { workspaceRequest.onsuccess = () => resolve(workspaceRequest.result); workspaceRequest.onerror = () => reject(workspaceRequest.error); }),
      ]);
      database.close();
      return { riders, snapshot: workspaceRecord?.snapshot ?? null };
    });
    const projects = persisted.snapshot?.projects ?? [];
    const idA = projects.find((project) => project.name === projectA)?.id;
    const idB = projects.find((project) => project.name === projectB)?.id;
    assert.ok(idA && idB && idA !== idB, 'Library projects must have distinct IDs.');
    assert.equal(projects.find((project) => project.id === idA)?.metadata?.coverVariant, 7, 'The selected cover must persist in project metadata.');
    assert.notEqual(projects.find((project) => project.id === idB)?.metadata?.coverVariant, 7, 'A second project must retain its own default cover variant.');
    const riderA = persisted.riders.find((rider) => rider.projectId === idA);
    const riderB = persisted.riders.find((rider) => rider.projectId === idB);
    assert.equal(riderA?.state?.showDetails?.artistName, 'Synthetic Artist Alpha');
    assert.equal(riderB?.state?.showDetails?.artistName, 'Synthetic Artist Beta');
    for (const projectId of [idA, idB]) {
      assert.ok(persisted.snapshot.materials.some((material) => material.id === `rider-project-${projectId}`), 'Rider must have a first-class Library material.');
      assert.ok(persisted.snapshot.links.some((link) => link.subjectId === `rider-project-${projectId}` && link.relation === 'belongs_to_project' && link.targetId === projectId), 'Rider must be linked to its owning Library project.');
    }

    await page.screenshot({ path: path.join(artifactsDir, 'navarro-project-rider-sync.png'), fullPage: true });
    assert.deepEqual(pageErrors, [], `Browser page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Browser console errors: ${consoleErrors.join('; ')}`);
    process.stdout.write(JSON.stringify({ result: 'PASS', projectA, projectB, isolatedProjectRiders: persisted.riders.length, browserHistory: 'PASS', librarySynchronization: 'PASS', pageErrors }, null, 2) + '\\n');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
