// Projets proposés sur le téléphone : ceux du dossier choisi, et ceux ouverts dans cette fenêtre.
const fs = require('fs');
const os = require('os');
const path = require('path');

// Forme attendue par VS Code dans son adresse : « /c:/... » sous Windows.
const urlPath = (p) => { const s = p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}:`); return s.length > 1 ? s.replace(/\/$/, '') : s; };

const DEFAULT = '~/Desktop/Projects';

// Chemin de Windows ou de Linux à partir de la forme utilisée par VS Code.
const diskPath = (p) => (process.platform === 'win32' ? p.replace(/^\/([A-Za-z]:)/, '$1') : p);

function subfolders(root, log) {
  try {
    return fs.readdirSync(root).filter((name) => {
      if (name.startsWith('.')) return false;
      try { return fs.statSync(path.join(root, name)).isDirectory(); } catch { return false; }
    });
  } catch (e) {
    log(`Dossier des projets illisible : ${e.message}`);
    return [];
  }
}

function listProjects(folder, open = [], log = () => {}) {
  const found = open.map((p) => ({ name: path.posix.basename(urlPath(p)), path: urlPath(p) }));
  const add = (root) => { const names = subfolders(root, log); for (const name of names) found.push({ name, path: urlPath(path.join(root, name)) }); return names.length; };
  const root = path.resolve((folder || DEFAULT).replace(/^~(?=$|[\\/])/, os.homedir()));
  // Sans dossier de projets utilisable, propose les voisins du projet ouvert.
  if (!add(root)) for (const p of open) add(path.dirname(diskPath(p)));
  const unique = new Map(found.map((p) => [p.path.toLowerCase(), p]));
  log(`Projets proposés : ${unique.size} (réglage : ${folder || 'absent'}, dossier : ${root})`);
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

module.exports = { listProjects, urlPath };
