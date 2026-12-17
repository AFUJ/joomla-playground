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
  const page = await browser.newPage({ locale: 'en-US' });
  await page.goto(server.url);
  await page.getByRole('heading', { name: 'Essayez Joomla en français' }).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'fr');
  for (const alt of ['Joomla!', 'AFUJ']) {
    await page.getByAltText(alt, { exact: true }).waitFor();
    assert.ok(await page.getByAltText(alt, { exact: true }).evaluate(image => image.complete && image.naturalWidth > 0));
  }
  assert.ok(await page.getByRole('link', { name: 'PlanetHoster', exact: true }).isVisible());
  assert.ok(await page.getByRole('link', { name: 'JoomEngine (VDM)', exact: true }).isVisible());
  await page.getByRole('button', { name: 'Lancer Joomla' }).click({ timeout: 60_000 });
  const frame = page.frameLocator('#site-frame');
  const frenchHome = () => frame.getByRole('heading', { name: 'Menu principal', exact: true })
    .waitFor({ timeout: 180_000 });
  await frenchHome();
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
