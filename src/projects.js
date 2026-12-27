// Projets proposés sur le téléphone : ceux du dossier choisi, et ceux ouverts dans cette fenêtre.
const fs = require('fs');
const os = require('os');
const path = require('path');

// Forme attendue par VS Code dans son adresse : « /c:/... » sous Windows.
const urlPath = (p) => { const s = p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}:`); return s.length > 1 ? s.replace(/\/$/, '') : s; };

function listProjects(folder, open = []) {
  const found = open.map((p) => ({ name: path.posix.basename(urlPath(p)), path: urlPath(p) }));
  if (folder) {
    const root = path.resolve(folder.replace(/^~(?=$|[\\/])/, os.homedir()));
    let names = [];
    try { names = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name); } catch {}
    for (const name of names) found.push({ name, path: urlPath(path.join(root, name)) });
  }
  const unique = new Map(found.map((p) => [p.path.toLowerCase(), p]));
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

module.exports = { listProjects, urlPath };
