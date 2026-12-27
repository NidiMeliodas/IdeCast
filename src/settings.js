// Reprend les réglages du PC (thème, langue, extensions...) sauf ceux adaptés au petit écran.
const fs = require('fs');
const path = require('path');
const { parse } = require('jsonc-parser');
const { DEFAULTS } = require('./page');

function phoneSettings(text) {
  const all = parse(text || '', [], { allowTrailingComma: true });
  const kept = Object.fromEntries(Object.entries(all && typeof all === 'object' ? all : {}).filter(([k]) => !Object.hasOwn(DEFAULTS, k)));
  if (kept['workbench.colorTheme']) kept['window.autoDetectColorScheme'] = false;
  return kept;
}

function syncSettings({ from, dataDir }) {
  const dir = path.join(dataDir, 'data', 'Machine');
  fs.mkdirSync(dir, { recursive: true });
  const text = fs.existsSync(from) ? fs.readFileSync(from, 'utf8') : '';
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(phoneSettings(text), null, 2));
}

module.exports = { phoneSettings, syncSettings };
