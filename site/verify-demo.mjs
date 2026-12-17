import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';

const engine = process.cwd();
const require = createRequire(path.join(engine, 'package.json'));
const { chromium } = require('playwright');
const { createStaticServer } = await import(pathToFileURL(path.join(engine, 'test/server.mjs')));
const manifest = JSON.parse(await readFile('dist/assets/manifest.json', 'utf8'));
assert.match(manifest.joomla[0].sourceUrl, /^https:\/\/github\.com\/AFUJ\/joomla-cms-fr\/releases\/download\//);
assert.equal(manifest.joomla.length, 1);
assert.ok(manifest.prebuiltDeploys.some(item => item.id === 'joomla-fr' && item.verifiedImport));

const server = await createStaticServer({ directory: path.join(engine, 'dist') });
const browser = await chromium.launch();
try {
  const firstPaint = await browser.newPage({ locale: 'en-US', javaScriptEnabled: false });
  await firstPaint.goto(server.url);
  await firstPaint.getByRole('heading', { name: 'Essayez Joomla en français' }).waitFor();
  await firstPaint.getByRole('button', { name: 'Lancer Joomla', exact: true }).waitFor();
  await firstPaint.getByRole('link', { name: 'Guide pour les agents', exact: true }).waitFor();
  assert.match(await firstPaint.locator('#status-message').textContent(), /Chargement/i);
  await firstPaint.close();
  const page = await browser.newPage({ locale: 'en-US' });
  await page.goto(server.url);
  // The service worker may reload the first visit to enable cross-origin isolation.
  await page.waitForFunction(() => {
    const launch = document.getElementById('embedded-launch');
    return document.documentElement.dataset.playgroundEnvironment === 'ready' && launch && !launch.disabled;
  }, null, { timeout: 60_000 });
  await page.getByRole('heading', { name: 'Essayez Joomla en français' }).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'fr');
  for (const alt of ['Joomla!', 'AFUJ']) {
    await page.getByAltText(alt, { exact: true }).waitFor();
    assert.ok(await page.getByAltText(alt, { exact: true }).evaluate(image => image.complete && image.naturalWidth > 0));
  }
  assert.ok(await page.getByRole('link', { name: 'PlanetHoster', exact: true }).isVisible());
  assert.ok(await page.getByRole('link', { name: 'JoomEngine (VDM)', exact: true }).isVisible());
  const originLink = page.getByRole('link', { name: 'À propos de la démo', exact: true });
  const origin = await browser.newPage();
  await origin.goto(new URL(await originLink.getAttribute('href'), page.url()).href);
  await origin.getByRole('heading', { name: 'D’où vient cette démo Joomla ?' }).waitFor();
  assert.ok(await origin.getByRole('link', { name: 'Code source de JoomEngine Playground' }).isVisible());
  assert.ok(await origin.getByRole('link', { name: 'Code source du Playground du projet Joomla' }).isVisible());
  await origin.close();
  const guideLink = page.getByRole('link', { name: 'Guide pour les agents', exact: true });
  const guide = await browser.newPage();
  await guide.goto(new URL(await guideLink.getAttribute('href'), page.url()).href);
  await guide.getByRole('heading', { name: 'Guide pour les agents', exact: true }).waitFor();
  assert.equal(await guide.locator('html').getAttribute('lang'), 'fr');
  assert.ok(await guide.getByRole('link', { name: 'Guide original de JoomEngine (VDM), en anglais' }).isVisible());
  await guide.close();
  const launcher = page.locator('#embedded-launch');
  const icon = await launcher.locator('img.rocket-icon').evaluate(image => ({
    width: image.getBoundingClientRect().width,
    background: getComputedStyle(image).backgroundColor,
    hiddenFromAssistiveTechnology: image.getAttribute('aria-hidden') === 'true',
  }));
  assert.ok(icon.width >= 40 && icon.background === 'rgb(23, 36, 64)' && icon.hiddenFromAssistiveTechnology);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLaunch = await launcher.boundingBox();
  assert.ok(mobileLaunch && mobileLaunch.height >= 48 && mobileLaunch.y + mobileLaunch.height <= 844,
    'Le bouton Lancer Joomla doit être visible d’emblée sur mobile.');
  assert.ok(mobileLaunch.x >= 0 && mobileLaunch.x + mobileLaunch.width <= 390,
    'Le bouton Lancer Joomla doit tenir dans la largeur de l’écran.');
  await page.setViewportSize({ width: 1280, height: 800 });
  try {
    await launcher.click({ timeout: 30_000 });
  } catch (error) {
    console.error('État du Playground :', await page.locator('#status-message').textContent());
    console.error('Erreur affichée :', await page.locator('#error-message').textContent());
    throw error;
  }
  const frame = page.frameLocator('#site-frame');
  const frenchHome = () => frame.getByRole('heading', { name: 'Menu principal', exact: true })
    .waitFor({ timeout: 180_000 });
  await frenchHome();
  assert.match(await page.locator('#activity-log').textContent(), /Démarrage de MariaDB/);
  assert.doesNotMatch(await page.locator('#activity-log').textContent(), /Starting MariaDB|Launching your site/);
  assert.equal((await frame.locator('html').getAttribute('lang')).toLowerCase(), 'fr-fr');
  await page.locator('#nav-admin').click();
  await frame.getByRole('heading', { name: 'Panneau d’administration', exact: false })
    .or(frame.getByRole('heading', { name: "Panneau d'administration", exact: false }))
    .first().waitFor({ timeout: 60_000 });
  assert.equal((await frame.locator('html').getAttribute('lang')).toLowerCase(), 'fr-fr');
  const key = await page.locator('#storage-key').inputValue();
  await page.locator('#reset-button').click();
  await page.locator('dialog[data-live-replacement][open] [data-replace-choice="continue"]').click();
  await frenchHome();
  assert.notEqual(await page.locator('#storage-key').inputValue(), key);
  console.log('Démo vérifiée : logos, crédits, interface française, données initiales AFUJ, administration et réinitialisation.');
} finally {
  await browser.close();
  await server.close();
}
