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
const picker = document.getElementById('picker');
document.getElementById('projects').addEventListener('click', async () => {
  let projects;
  try {
    const r = await fetch('/idecast/projects');
    if (r.status === 403) return location.replace('/idecast/login');
    projects = await r.json();
  } catch { return say('Connexion perdue. Vérifie que le PC est allumé et que VS Code est ouvert.'); }
  const current = openFolder()?.toLowerCase();
  document.getElementById('list').replaceChildren(...projects.map((p) => {
    const b = document.createElement('button');
    b.textContent = p.name;
    if (p.path.toLowerCase() === current) b.setAttribute('aria-current', 'true');
    b.addEventListener('click', () => {
      picker.close();
      if (p.path.toLowerCase() === current) return;
      bar.hidden = true;
      ide.src = `/?${new URLSearchParams({ folder: p.path })}`;
    });
    return b;
  }));
  if (!projects.length) document.getElementById('list').textContent = 'Aucun projet trouvé. Choisis le dossier de tes projets sur le PC : réglage « idecast.projectsFolder ».';
  picker.showModal();
});

const visible = (part) => ide.contentDocument?.getElementById(`workbench.parts.${part}`)?.getBoundingClientRect().width > 0;

// Dans la barre latérale, seule la liste des conversations compte : un onglet Claude peut être ouvert dessous.
const claudeShown = (doc, side) => [...doc.querySelectorAll('iframe.webview')].some((w) => /[?&]extensionId=anthropic\.claude-code(&|$)/i.test(w.src) && (!side || w.src.includes('purpose=webviewView')) && w.checkVisibility({ visibilityProperty: true }) && w.getBoundingClientRect().width > 0);

// L'écran actif est lu dans VS Code lui-même : il reste juste même si on le change autrement.
function sync() {
  let doc;
  try { doc = ide.contentDocument; } catch { return; }
  if (!doc?.getElementById('workbench.parts.editor')) return;
  bar.hidden = false;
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
  try { if (ide.contentWindow.location.pathname === '/') localStorage.setItem('last', ide.contentWindow.location.search); } catch {}
});
ide.src = `/${localStorage.getItem('last') || ''}`;
