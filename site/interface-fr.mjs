import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const site = fileURLToPath(new URL('./', import.meta.url));
const connected = 'Connected to the existing live site. This window shares its files and database without starting another runtime.';
const reconnecting = 'The previous runtime window is unavailable. Checking the saved live site…';
const resuming = 'Reopening your saved site…';
const messages = {
  'status.companionConnected': [connected, 'Site de démo connecté. Cette fenêtre utilise les mêmes fichiers et la même base de données, sans relancer Joomla.'],
  'status.companionReconnecting': [reconnecting, 'La fenêtre qui hébergeait Joomla est indisponible. Recherche du site enregistré…'],
  'status.reopeningSavedSite': [resuming, 'Réouverture de votre site enregistré…'],
  'status.savingBeforeClose': ['Saving the current site before closing…', 'Enregistrement du site avant sa fermeture…'],
  'status.preparingDownload': ['Preparing your download…', 'Préparation de votre téléchargement…'],
  'status.startingDeployment': ['Starting {deployment} with Joomla {joomla} and PHP {php}.', 'Démarrage de {deployment} avec Joomla {joomla} et PHP {php}.'],
  'status.downloadReady': ['{filename} is ready to download.', '{filename} est prêt à être téléchargé.'],
  'status.autosaveFailed': ['Autosave failed: {error}', 'Échec de l’enregistrement automatique : {error}'],
  'status.downloadFailed': ['Download failed: {error}', 'Échec du téléchargement : {error}'],
  'status.savedSiteReady': ['Site ready. Keep saved site key “{key}” to reopen it.', 'Site prêt. Conservez la clé « {key} » pour le rouvrir.'],
  'status.temporarySiteReady': ['Temporary site ready. Download your work before closing.', 'Site temporaire prêt. Téléchargez votre travail avant de le fermer.'],
  'status.preparingPlayground': ['Preparing the playground…', 'Préparation de la démo…'],
  'status.readingRuntimeCatalog': ['Reading the verified runtime catalog…', 'Lecture du catalogue vérifié…'],
  'status.loadingPhpVersion': ['Loading PHP {version} and its extensions…', 'Chargement de PHP {version} et de ses extensions…'],
  'status.downloadingSnapshot': ['Downloading the selected image…', 'Téléchargement de l’instantané sélectionné…'],
  'status.creatingSiteFromSnapshot': ['Creating a separate site from the prepared image…', 'Création d’un site à partir de l’instantané préparé…'],
  'status.restoringPreparedSite': ['Restoring the verified deploy files and database…', 'Restauration des fichiers vérifiés et de la base de données…'],
  'status.preparedSiteReady': ['The prepared Joomla site is ready.', 'Le site Joomla préparé est prêt.'],
  'status.launchingSite': ['Launching your site…', 'Lancement de votre site…'],
  'status.joomlaInstalled': ['Joomla is installed and ready.', 'Joomla est installé et prêt.'],
};

const progressMessages = {
  'Starting MariaDB…': 'status.startingDatabase',
};
for (const key of ['readingRuntimeCatalog', 'downloadingSnapshot', 'creatingSiteFromSnapshot', 'restoringPreparedSite',
  'preparedSiteReady', 'launchingSite', 'joomlaInstalled']) {
  const id = `status.${key}`;
  progressMessages[messages[id][0]] = id;
}

function replaceOnce(content, before, after) {
  assert.equal(content.split(before).length, 2, `Point de personnalisation introuvable ou ambigu : ${before}`);
  return content.replace(before, () => after);
}

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function localizeInitialHtml(html, french) {
  // The upstream shell marks translatable leaf text and attributes with data-i18n.
  const tag = /<([a-z][a-z0-9-]*)(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
  let localized = '';
  let cursor = 0;
  for (const match of html.matchAll(tag)) {
    const [opening, name] = match;
    if (match.index < cursor || !opening.includes('data-i18n')) continue;
    const textKey = opening.match(/\sdata-i18n="([^"]+)"/)?.[1];
    const attributes = opening.replace(/\s(title|placeholder|aria-label)="[^"]*"/g, (original, attribute) => {
      const key = opening.match(new RegExp(`\\sdata-i18n-${attribute}="([^"]+)"`))?.[1];
      return Object.hasOwn(french, key) ? ` ${attribute}="${escapeHtml(french[key])}"` : original;
    });
    localized += html.slice(cursor, match.index) + attributes;
    cursor = match.index + opening.length;
    const end = html.indexOf('<', cursor);
    if (Object.hasOwn(french, textKey) && html.startsWith(`</${name}>`, end)) {
      localized += escapeHtml(french[textKey]);
      cursor = end;
    }
  }
  return localized + html.slice(cursor);
}

export async function customizeInterface(dist) {
  const write = (filename, content) => writeFile(path.join(dist, filename), content);
  const read = filename => readFile(path.join(dist, filename), 'utf8');
  for (const [language, index] of [['en', 0], ['fr', 1]]) {
    const filename = `src/locales/${language}.mjs`;
    const entries = Object.entries(messages).map(([key, pair]) => `  ${JSON.stringify(key)}: ${JSON.stringify(pair[index])},`);
    await write(filename, replaceOnce(await read(filename), 'export default Object.freeze({\n',
      `export default Object.freeze({\n${entries.join('\n')}\n`));
  }

  const filename = 'src/i18n.mjs';
  let i18n = await read(filename);
  i18n = replaceOnce(i18n, "import english from './locales/en.mjs';", "import english from './locales/en.mjs';\nimport french from './locales/fr.mjs';");
  i18n = replaceOnce(i18n, "new Map([['en', english]])", "new Map([['en', english], ['fr', french]])");
  i18n = replaceOnce(i18n, "let current = 'en';", "let current = 'fr';");
  i18n = replaceOnce(i18n, 'English is the default when preference storage cannot be read.', 'Use the default language when preference storage cannot be read.');
  await write(filename, i18n);

  let app = await read('src/app.mjs');
  for (const key of ['companionConnected', 'companionReconnecting', 'reopeningSavedSite', 'savingBeforeClose',
    'preparingDownload', 'temporarySiteReady', 'preparingPlayground']) {
    const id = `status.${key}`;
    app = replaceOnce(app, `'${messages[id][0]}'`, `t('${id}')`);
  }
  const replacements = [
    ['`Starting ${resolved.deploy?.title || currentConfig.deployId} with Joomla ${currentConfig.joomlaVersion} and PHP ${currentConfig.phpVersion}.`',
      "t('status.startingDeployment', { deployment: resolved.deploy?.title || currentConfig.deployId, joomla: currentConfig.joomlaVersion, php: currentConfig.phpVersion })"],
    ['`${result.filename} is ready to download.`', "t('status.downloadReady', { filename: result.filename })"],
    ['`Autosave failed: ${messageOf(error)}`', "t('status.autosaveFailed', { error: messageOf(error) })"],
    ['`Download failed: ${messageOf(error)}`', "t('status.downloadFailed', { error: messageOf(error) })"],
    ['`Site ready. Keep saved site key “${currentConfig.storageKey}” to reopen it.`',
      "t('status.savedSiteReady', { key: currentConfig.storageKey })"],
    ['function progress(event) {', [
      `const runtimeProgressKeys = Object.freeze(${JSON.stringify(progressMessages, null, 2)});`,
      '',
      'function localizedProgress(message) {',
      '  const php = /^Loading PHP (\\d+(?:\\.\\d+){1,2}) and its extensions…$/.exec(message);',
      "  if (php) return t('status.loadingPhpVersion', { version: php[1] });",
      '  return Object.hasOwn(runtimeProgressKeys, message) ? t(runtimeProgressKeys[message]) : message;',
      '}',
      '',
      'function progress(event) {',
    ].join('\n')],
    ['}).summary : rawMessage;', '}).summary : localizedProgress(rawMessage);'],
  ];
  for (const [before, after] of replacements) app = replaceOnce(app, before, after);
  await write('src/app.mjs', app);

  const css = await readFile(path.join(site, 'theme.css'));
  const cssId = createHash('sha256').update(css).digest('hex').slice(0, 12);
  const cssPath = `site/afuj-demo-${cssId}.css`;
  await write(cssPath, css);
  const appId = createHash('sha256').update(app).digest('hex').slice(0, 12);
  let html = await read('index.html');
  html = replaceOnce(html, 'href="./site/theme.css"', `href="./${cssPath}"`);
  html = replaceOnce(html, 'src="./src/app.mjs"', `src="./src/app.mjs?v=${appId}"`);
  html = replaceOnce(html, 'id="status-message" role="status" aria-live="polite">Loading the runtime catalog…',
    'id="status-message" role="status" aria-live="polite">Chargement du moteur Joomla…');
  html = html.replace(/<span class="demo-launch-arrow" aria-hidden="true">[^<]*<\/span>/,
    '<img class="rocket-icon" src="./src/brand/rocket.svg" alt="" width="44" height="44" aria-hidden="true">');
  assert.match(html, /id="embedded-launch"[^\n]*width="44"/);
  html = replaceOnce(html, 'https://github.com/joomengine/skills/blob/main/testing/playground/README.md" target="_blank" rel="noopener noreferrer"', './guide-agents.html"');
  const { default: french } = await import(pathToFileURL(path.join(dist, 'src/locales/fr.mjs')));
  html = localizeInitialHtml(html, french);
  await write('index.html', html);
  await cp(path.join(site, 'guide-agents.html'), path.join(dist, 'guide-agents.html'));
  return createHash('sha256').update(html).update(css).update(app).digest('hex');
}
