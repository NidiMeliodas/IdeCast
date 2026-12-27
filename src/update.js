// Cherche une version plus récente d'IdeCast dans un dossier du PC.
const fs = require('fs');
const os = require('os');
const path = require('path');

const FILE = /^idecast-(\d+)\.(\d+)\.(\d+)\.vsix$/;

function newer(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

function findUpdate(folder, current) {
  const dir = folder.replace(/^~(?=$|[\\/])/, os.homedir());
  let names;
  try { names = fs.readdirSync(dir); } catch { return undefined; }
  let best, version = current.split('.').map(Number);
  for (const name of names) {
    const m = FILE.exec(name);
    if (!m) continue;
    const v = m.slice(1).map(Number);
    if (newer(v, version)) { best = name; version = v; }
  }
  if (!best) return undefined;
  const file = path.join(dir, best);
  // Un fichier tout juste modifié est peut-être encore en cours de copie.
  try { if (Date.now() - fs.statSync(file).mtimeMs < 5000) return undefined; } catch { return undefined; }
  return { file, version: version.join('.') };
}

module.exports = { findUpdate };
