// Copie les extensions du PC vers le VS Code du téléphone.
// Une copie, et pas un dossier partagé : le téléphone ne peut pas abîmer l'installation du PC.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const COMPANION = 'nidi.idecast-companion-0.0.1';

const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };

// Chemin tel que VS Code l'enregistre : « /c:/... » sous Windows.
const location = (dir) => ({ $mid: 1, path: decodeURIComponent(pathToFileURL(dir).pathname).replace(/^\/([A-Z]):/, (_, d) => `/${d.toLowerCase()}:`), scheme: 'file' });

async function syncExtensions({ from, to, companion, skip = [] }) {
  fs.mkdirSync(to, { recursive: true });
  const registry = readJson(path.join(from, 'extensions.json'), []);
  const wanted = registry
    .filter((e) => e.relativeLocation && !skip.includes(e.identifier.id.toLowerCase()))
    .map((e) => e.relativeLocation)
    .filter((d) => path.basename(d) === d && fs.existsSync(path.join(from, d, 'package.json')));
  const markFile = path.join(to, '.idecast.json');
  const before = readJson(markFile, []);

  // Retire seulement ce qu'IdeCast avait copié et qui n'est plus sur le PC.
  for (const d of before) if (path.basename(d) === d && !wanted.includes(d)) await fs.promises.rm(path.join(to, d), { recursive: true, force: true });
  for (const d of wanted) {
    if (fs.existsSync(path.join(to, d))) continue;
    // Copie sous un nom provisoire : une copie interrompue n'est jamais prise pour une vraie.
    const tmp = path.join(to, `.tmp-${d}`);
    await fs.promises.rm(tmp, { recursive: true, force: true });
    await fs.promises.cp(path.join(from, d), tmp, { recursive: true });
    await fs.promises.rename(tmp, path.join(to, d));
  }
  await fs.promises.rm(path.join(to, COMPANION), { recursive: true, force: true });
  await fs.promises.cp(companion, path.join(to, COMPANION), { recursive: true });
  fs.writeFileSync(markFile, JSON.stringify(wanted));

  // Met à jour la liste du serveur, sans perdre ce qui a été installé depuis le téléphone.
  const ours = [...wanted, COMPANION];
  const listFile = path.join(to, 'extensions.json');
  const entries = ours.map((d) => {
    const { publisher, name, version } = readJson(path.join(to, d, 'package.json'), {});
    return { identifier: { id: `${publisher}.${name}` }, version, location: location(path.join(to, d)), relativeLocation: d };
  });
  const ids = new Set(entries.map((e) => e.identifier.id.toLowerCase()));
  const kept = readJson(listFile, []).filter((e) => !before.includes(e.relativeLocation) && !ids.has(e.identifier.id.toLowerCase()) && fs.existsSync(path.join(to, e.relativeLocation || '.', 'package.json')));
  fs.writeFileSync(listFile, JSON.stringify([...entries, ...kept]));
  const obsoleteFile = path.join(to, '.obsolete');
  const obsolete = readJson(obsoleteFile, {});
  for (const d of ours) delete obsolete[d];
  fs.writeFileSync(obsoleteFile, JSON.stringify(obsolete));
  return wanted.length;
}

module.exports = { syncExtensions };
