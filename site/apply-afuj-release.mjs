import assert from 'node:assert/strict';
import { cp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { customizeInterface } from './interface-fr.mjs';

const engine = process.cwd();
const dist = path.join(engine, 'dist');
const assets = path.join(dist, 'assets');
const site = fileURLToPath(new URL('./', import.meta.url));
const json = async filename => JSON.parse(await readFile(filename, 'utf8'));
const { downloadVerified } = await import(pathToFileURL(path.join(engine, 'scripts/assets.mjs')));
const { writeSiteManifest } = await import(pathToFileURL(path.join(engine, 'scripts/site-build.mjs')));
const release = await json(path.join(site, 'joomla-release.json'));
const manifest = await json(path.join(assets, 'manifest.json'));
const catalogPath = path.join(assets, 'version-catalog.json');
const catalog = await json(catalogPath);
const oldPinned = manifest.joomla.find(entry => entry.version === release.version);
const oldCatalog = catalog.joomla.find(entry => entry.version === release.version && entry.channel === 'stable');
assert.ok(oldPinned && oldCatalog, 'Choisir une version Joomla stable reconnue par le moteur JoomEngine.');
assert.ok(oldPinned.php.includes('8.4'), 'PHP 8.4 doit être disponible pour cette version.');
assert.match(release.sha256, /^[a-f0-9]{64}$/);

const archive = 'joomla/Joomla_' + release.version + '-FR-' + release.sha256.slice(0, 12) + '.zip';
await downloadVerified(release.url, release.sha256, path.join(assets, archive));
const afujRelease = { ...oldPinned, label: 'Joomla ' + release.version + ' FR', url: archive,
  sourceUrl: release.url, sha256: release.sha256 };
delete afujRelease.sha512;
manifest.joomla = [afujRelease];
manifest.defaults.joomlaVersion = release.version;
manifest.retiredJoomla = [];
manifest.retiredJcb = [];
const catalogRelease = { ...oldCatalog, ...afujRelease };
delete catalogRelease.sha512;
catalog.joomla = [catalogRelease];
catalog.jcb = [];
await writeFile(catalogPath, JSON.stringify(catalog, null, 2) + '\n');

// Keep the one Joomla core archive and the locale packages referenced by the AFUJ recipe catalog.
for (const name of await readdir(path.join(assets, 'joomla'))) {
  if (name.endsWith('.zip') && 'joomla/' + name !== archive) await rm(path.join(assets, 'joomla', name));
}
const stagedFiles = new Set(manifest.deploys.packages.flatMap(pack => [pack.url, pack.provenanceUrl]).filter(Boolean));
for (const name of await readdir(path.join(assets, 'packages'))) {
  if (!stagedFiles.has('packages/' + name)) await rm(path.join(assets, 'packages', name));
}

async function edit(filename, changes) {
  const fullPath = path.join(dist, filename);
  let content = await readFile(fullPath, 'utf8');
  for (const [before, after] of changes) {
    assert.equal(content.split(before).length, 2, 'Point de personnalisation introuvable ou ambigu dans ' + filename);
    content = content.replace(before, () => after);
  }
  await writeFile(fullPath, content);
}

await edit('src/i18n.mjs', [["explicit ?? saved ?? 'en'", "explicit ?? saved ?? 'fr'"]]);
// The AFUJ installer registers its own fr-FR extension and ships its files.
const installLanguages = [
  '  for (const pack of options.languages) {',
  "    progress({ stage: 'languages', message: `Installing ${pack.tag}…` });",
  '    await downloadAndInstall(runtime, pack, fetchPackage, sourceLoader, progress);',
  '  }',
].join('\n');
await edit('src/joomla/index.mjs', [
  [installLanguages, '  await installMissingLanguages(runtime, options.languages, fetchPackage, sourceLoader, progress);'],
]);
const notice = 'Le site que vous créez et ses données restent uniquement dans ce navigateur.';
const welcome = 'Créez un site et prenez en main l’administration avec le pack complet de Joomla.fr.';
const version = release.version;
assert.match(version, /^\d+\.\d+\.\d+$/);
const edition = [
  '<figure class="demo-edition">',
  '  <div class="demo-edition-mark"><img src="./site/assets/joomla.png" alt="" width="150" height="50"></div>',
  '  <figcaption class="demo-edition-copy"><strong>Joomla ' + version + '</strong><span>Pack français de l’AFUJ</span></figcaption>',
  '</figure>',
].join('\n');
await edit('src/locales/fr.mjs', [
  ["\"title.launchIdeas\": \"Lancez vos idées.\",",
    '"title.launchIdeas": "Essayez Joomla en français",'],
  ["\"help.welcome\": \"Un véritable site Joomla. Vos extensions. Prêt à explorer, partager et personnaliser.\",",
    '"help.welcome": "' + welcome + '",'],
  ['"action.launch": "Lancer",', '"action.launch": "Lancer Joomla",'],
]);
await edit('src/app.mjs', [
  ["'Preparing browser support for PHP and MariaDB…'", "'Préparation de PHP et MariaDB dans le navigateur…'"],
  ["'Ready to launch. Choose a starting point and your runtime versions.'", "'La démo est prête à être lancée.'"],
  ["'Site ready. Reopening this playground will resume your saved site.'", "'Votre site est prêt. Vous le retrouverez en rouvrant la démo dans ce navigateur.'"],
]);
await edit('index.html', [
  ['<html lang="en" dir="ltr">', '<html lang="fr" dir="ltr">'],
  ['id="welcome"><div class="starfield" aria-hidden="true"></div>', 'id="welcome">'],
  ['<p class="eyebrow" data-i18n="app.tagline">Accelerated Joomla</p>', ''],
  ['<h1 data-i18n="title.launchIdeas">Launch your ideas.</h1>', '<h1 data-i18n="title.launchIdeas">Essayez Joomla en français</h1>'],
  ['<p data-i18n="help.welcome">A real Joomla site. Your extensions. Ready to explore, share and make your own.</p>',
    '<p class="demo-welcome-intro" data-i18n="help.welcome">' + welcome + '</p>'],
  [
    'id="embedded-launch" type="button" disabled><img class="rocket-icon" src="./src/brand/rocket.svg" alt="" width="19" height="19"><span data-i18n="action.launch">Launch</span>',
    'id="embedded-launch" type="button" aria-label="Lancer Joomla" aria-describedby="demo-storage-note" disabled><span data-i18n="action.launch">Lancer Joomla</span><span class="demo-launch-arrow" aria-hidden="true">→</span>',
  ],
  [
    '<div class="technology-tags"><span>Joomla</span><span>PHP</span><span>MariaDB</span><span data-i18n="help.local">Runs in your browser</span></div></div><div class="rocket-window" aria-hidden="true"><img src="./src/brand/rocket-poster.jpg" alt="" width="832" height="1248" fetchpriority="high"></div>',
    '<p class="demo-storage-note" id="demo-storage-note">' + notice + '</p></div>' + edition,
  ],
  ['<div class="flight-status">', '<a class="afuj-mark" href="https://www.joomla.fr/association-afuj.html" aria-label="Association francophone des utilisateurs de Joomla"><img src="./site/assets/afuj.png" alt="AFUJ" width="200" height="80"></a><div class="flight-status">'],
  ['</p></footer>', '</p><p class="local-demo-note"><span class="demo-footer-storage">' + notice + ' </span><a href="./a-propos.html">À propos de la démo</a></p><span class="host-credit">Hébergé par <a href="https://www.planethoster.com/fr/">PlanetHoster</a></span></footer>'],
]);
await cp(path.join(site, 'about.html'), path.join(dist, 'a-propos.html'));
manifest.afujInterfaceRevision = await customizeInterface(dist);
await cp(path.join(site, 'planethoster.htaccess'), path.join(dist, '.htaccess'));
// On PHP hosting, the browser runtime must receive the source files unchanged.
for (const directory of ['src', 'assets']) {
  await cp(path.join(site, 'serve-php-as-text.htaccess'), path.join(dist, directory, '.htaccess'));
}
await writeSiteManifest(dist, manifest);
