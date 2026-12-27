'use strict';
const ide = document.getElementById('ide'), notice = document.getElementById('notice'), bar = document.getElementById('bar');
const KEYS = { esc: '\x1b', tab: '\t', up: '\x1b[A', down: '\x1b[B', right: '\x1b[C', left: '\x1b[D', ctrlc: '\x03', backtab: '\x1b[Z' };
let noticeTimer;

function say(text) {
  clearTimeout(noticeTimer);
  notice.textContent = text;
  notice.hidden = !text;
  if (text) noticeTimer = setTimeout(() => say(''), 5000);
}

const openFolder = () => { try { return new URLSearchParams(ide.contentWindow.location.search).get('folder') || undefined; } catch {} };

async function act(action, text) {
  try {
    const r = await fetch('/idecast/do', { method: 'POST', body: JSON.stringify({ action, text, folder: openFolder() }) });
    if (r.status === 403) return location.replace('/idecast/login');
    const { error } = await r.json();
    if (error) say(error === 'pas prêt' ? 'VS Code démarre encore, réessaie dans quelques secondes.' : error);
  } catch { say('Connexion perdue. Vérifie que le PC est allumé et que VS Code est ouvert.'); }
}

for (const b of bar.querySelectorAll('button:not(#projects)')) {
  b.addEventListener('pointerdown', (e) => e.preventDefault());
  b.addEventListener('mousedown', (e) => e.preventDefault()); // le clavier du téléphone reste ouvert
  b.addEventListener('click', () => act(b.dataset.go || b.dataset.do || 'type', KEYS[b.dataset.type]));
}

// Passe d'un projet à l'autre sans toucher au PC.
const project = document.getElementById('project');
const saved = () => { try { return JSON.parse(localStorage.getItem('folders')) || []; } catch { return []; } };

function projectRow(p) {
  const row = document.createElement('div'), open = document.createElement('button');
  const isCurrent = p.path.toLowerCase() === openFolder()?.toLowerCase();
  open.textContent = p.name;
  if (isCurrent) open.setAttribute('aria-current', 'true');
  open.addEventListener('click', () => {
    picker.close();
    if (isCurrent) return;
    bar.hidden = true;
    ide.src = `/?${new URLSearchParams({ folder: p.path })}`;
  });
  row.append(open);
  if (p.mine && !isCurrent) {
    const remove = document.createElement('button');
    remove.textContent = '×';
    remove.className = 'remove';
    remove.setAttribute('aria-label', `Retirer ${p.name} de la liste`);
    remove.addEventListener('click', () => { localStorage.setItem('folders', JSON.stringify(saved().filter((f) => f !== p.path))); row.remove(); });
    row.append(remove);
  }
  return row;
}

const picker = document.getElementById('picker');
document.getElementById('projects').addEventListener('click', async () => {
  let projects;
  try {
    const r = await fetch('/idecast/projects');
    if (r.status === 403) return location.replace('/idecast/login');
    projects = await r.json();
  } catch { return say('Connexion perdue. Vérifie que le PC est allumé et que VS Code est ouvert.'); }
  const known = new Set(projects.map((p) => p.path.toLowerCase()));
  const added = saved().filter((path) => !known.has(path.toLowerCase())).map((path) => ({ path, name: path.split('/').filter(Boolean).pop() || path, mine: true }));
  document.getElementById('list').replaceChildren(...[...projects, ...added].map(projectRow));
  picker.showModal();
});
document.getElementById('other').addEventListener('click', () => { picker.close(); act('folder'); });

const visible = (part) => ide.contentDocument?.getElementById(`workbench.parts.${part}`)?.getBoundingClientRect().width > 0;

// Dans la barre latérale, seule la liste des conversations compte : un onglet Claude peut être ouvert dessous.
const claudeShown = (doc, side) => [...doc.querySelectorAll('iframe.webview')].some((w) => /[?&]extensionId=anthropic\.claude-code(&|$)/i.test(w.src) && (!side || w.src.includes('purpose=webviewView')) && w.checkVisibility({ visibilityProperty: true }) && w.getBoundingClientRect().width > 0);

// L'écran actif est lu dans VS Code lui-même : il reste juste même si on le change autrement.
function sync() {
  let doc;
  try { doc = ide.contentDocument; } catch { return; }
  if (!doc?.getElementById('workbench.parts.editor')) return;
  bar.hidden = false;
  const name = (openFolder() || '').split('/').filter(Boolean).pop() || 'Choisir un projet';
  if (project.textContent !== name) project.textContent = name;
  let mode = 'code';
  const side = visible('sidebar'), claude = claudeShown(doc, side);
  if (side) mode = claude ? 'claude' : 'files';
  else if (visible('panel') || [...doc.querySelectorAll('.part.editor .terminal-editor')].some((e) => e.checkVisibility({ visibilityProperty: true }))) mode = 'terminal';
  else if (claude) mode = 'claude';
  if (document.body.dataset.mode === mode) return;
  document.body.dataset.mode = mode;
  for (const b of document.querySelectorAll('nav button')) {
    if (b.dataset.go === mode) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
}
setInterval(sync, 250);

// IdeCast a redémarré sur le PC (mise à jour, par exemple) : la page se recharge pour ne pas rester ancienne.
let startId;
async function checkStart() {
  if (document.hidden) return;
  try {
    const r = await fetch('/idecast/start', { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    if (!r.ok) return;
    const id = await r.json();
    if (startId && id !== startId) location.reload();
    startId = id;
  } catch {}
}
checkStart();
setInterval(checkStart, 15000);
document.addEventListener('visibilitychange', checkStart);
setInterval(() => { if (bar.hidden) say('VS Code met du temps à répondre. Vérifie que le PC est allumé et qu’IdeCast y est démarré.'); }, 20000);
navigator.serviceWorker?.register('/idecast/sw.js').catch(() => {});

// Clavier ouvert : la barre du bas s'efface pour laisser la place au texte.
let full = innerHeight, width = innerWidth;
addEventListener('resize', () => {
  if (innerWidth !== width) { width = innerWidth; full = 0; }
  full = Math.max(full, innerHeight);
  document.body.classList.toggle('keyboard', innerHeight < full * 0.75);
});

// Rouvre le dernier dossier utilisé sur ce téléphone.
ide.addEventListener('load', () => {
  try {
    if (ide.contentWindow.location.pathname !== '/') return;
    localStorage.setItem('last', ide.contentWindow.location.search);
    // Un dossier ouvert une fois reste proposé dans « Projets ».
    const folder = openFolder();
    if (folder) localStorage.setItem('folders', JSON.stringify([folder, ...saved().filter((f) => f.toLowerCase() !== folder.toLowerCase())].slice(0, 20)));
  } catch {}
});
ide.src = `/${localStorage.getItem('last') || ''}`;
