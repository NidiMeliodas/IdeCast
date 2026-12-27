// Tourne dans le VS Code du téléphone : exécute les boutons de la barre du bas.
const vscode = require('vscode');
const WebSocket = require('ws');

const run = async (...commands) => {
  for (const c of commands) await vscode.commands.executeCommand(...[].concat(c));
};
const CLOSE = { side: 'workbench.action.closeSidebar', panel: 'workbench.action.closePanel', aux: 'workbench.action.closeAuxiliaryBar' };

const isClaude = (t) => /claude/i.test(t.input?.viewType || '');

async function showTab(test) {
  const i = vscode.window.tabGroups.activeTabGroup.tabs.findIndex(test);
  if (i >= 0) await run(['workbench.action.openEditorAtIndex', i]);
  return i >= 0;
}

// Le terminal s'ouvre comme un onglet : il a tout l'écran, comme le code.
async function openTerminal() {
  await run(CLOSE.side, CLOSE.panel, CLOSE.aux, 'workbench.action.joinAllGroups');
  if (!(await showTab((t) => t.input instanceof vscode.TabInputTerminal))) await run('workbench.action.createTerminalEditor');
}

const claudeMissing = () => {
  if (!vscode.workspace.isTrusted) return { error: "Accepte d'abord la confiance du dossier : Claude Code en a besoin." };
  if (!vscode.extensions.getExtension('anthropic.claude-code')) return { error: "L'extension Claude Code n'est pas installée." };
};

// Liste officielle de Claude Code : elle contient aussi les conversations commencées sur le PC.
async function openSessions() {
  const missing = claudeMissing();
  if (missing) return missing;
  await run(CLOSE.panel, CLOSE.aux, 'claudeVSCodeSessionsList.focus');
}

async function openClaude() {
  await run(CLOSE.side, CLOSE.panel, CLOSE.aux, 'workbench.action.joinAllGroups');
  // Revient sur l'onglet Claude s'il est déjà ouvert, au lieu d'en créer un autre.
  if (await showTab(isClaude)) return;
  return openSessions();
}

const ACTIONS = {
  files: () => run(CLOSE.panel, CLOSE.aux, 'workbench.view.explorer'),
  search: () => run(CLOSE.panel, CLOSE.aux, 'workbench.view.search'),
  git: () => run(CLOSE.panel, CLOSE.aux, 'workbench.view.scm'),
  extensions: () => run(CLOSE.panel, CLOSE.aux, 'workbench.view.extensions'),
  code: () => run(CLOSE.side, CLOSE.panel, CLOSE.aux, 'workbench.action.joinAllGroups', 'workbench.action.focusActiveEditorGroup'),
  claude: openClaude,
  terminal: openTerminal,
  newTerminal: () => run('workbench.action.createTerminalEditor'),
  commands: () => run('workbench.action.showCommands'),
  open: () => run('workbench.action.quickOpen'),
  tabs: () => run('workbench.action.showAllEditors'),
  save: () => run('workbench.action.files.save'),
  undo: () => run('undo'),
  redo: () => run('redo'),
  sessions: openSessions,
  newClaude: () => claudeMissing() || run(CLOSE.side, CLOSE.panel, CLOSE.aux, 'claude-vscode.primaryEditor.open'),
  closeTab: () => run('workbench.action.closeActiveEditor'),
  folder: () => { run('workbench.action.files.openFolder'); },
  type: (text) => { if (text) vscode.window.activeTerminal?.sendText(text, false); },
};

let ws, timer, closed = false, mode = 'files', before;
const activeLabel = () => vscode.window.tabGroups.activeTabGroup.activeTab?.label;
function connect() {
  if (closed || !process.env.IDECAST_BRIDGE) return;
  ws = new WebSocket(process.env.IDECAST_BRIDGE, { headers: { 'x-idecast': process.env.IDECAST_KEY } });
  ws.on('error', () => {});
  ws.on('open', () => ws.send(JSON.stringify({ folder: vscode.workspace.workspaceFile ? '' : vscode.workspace.workspaceFolders?.[0]?.uri.path || '' })));
  ws.on('close', () => { timer = setTimeout(connect, 2000); });
  ws.on('message', async (data) => {
    const { id, action, text } = JSON.parse(data);
    let result;
    if (['files', 'code', 'claude', 'terminal', 'sessions'].includes(action)) { mode = action === 'sessions' ? 'claude' : action; before = activeLabel(); }
    try {
      result = Object.hasOwn(ACTIONS, action) ? await ACTIONS[action](text) : { error: 'Action inconnue' };
    } catch (e) { result = { error: e.message }; }
    ws.send(JSON.stringify({ id, ...(result || {}) }));
  });
}

exports.activate = (context) => {
  // Ouvrir un fichier depuis la liste amène directement sur le code.
  context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs((e) => {
    if (mode === 'claude') {
      // Une conversation choisie dans la liste prend tout l'écran.
      if ([...e.opened, ...e.changed].some((t) => t.isActive && isClaude(t))) run(CLOSE.side, CLOSE.aux);
      return;
    }
    if (mode !== 'files') return;
    // Un terminal qui change de titre ou un enregistrement ne doit pas fermer la liste.
    const active = [...e.opened, ...e.changed].find((t) => t.isActive);
    if (!active || active.input instanceof vscode.TabInputTerminal || active.input instanceof vscode.TabInputWebview || active.label === before) return;
    mode = 'code';
    run(CLOSE.side, CLOSE.panel);
  }));
  connect();
};
exports.deactivate = () => { closed = true; clearTimeout(timer); ws?.close(); };
