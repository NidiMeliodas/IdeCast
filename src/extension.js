const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const QRCode = require('qrcode');
const { readPort, removePort } = require('./argv');
const { startGateway, random } = require('./gateway');
const { syncExtensions } = require('./extensions');
const { syncSettings } = require('./settings');
const tailscale = require('./tailscale');
const { listProjects } = require('./projects');
const { findUpdate } = require('./update');

const net = require('net');
const DATA = path.join(os.homedir(), '.idecast'); // chemin court : Windows limite leur longueur
let running, starting, panel, status, output, installed;

// Le programme « code-tunnel » livré avec VS Code. Les IDE dérivés utilisent celui de VS Code.
function findCodeTunnel() {
  const exe = process.platform === 'win32' ? '.exe' : '';
  const bins = [];
  for (let dir = vscode.env.appRoot, i = 0; i < 5; i++, dir = path.dirname(dir)) bins.push(path.join(dir, 'bin'));
  if (process.env.LOCALAPPDATA) bins.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'Microsoft VS Code', 'bin'));
  if (process.env.ProgramFiles) bins.push(path.join(process.env.ProgramFiles, 'Microsoft VS Code', 'bin'));
  bins.push('/usr/share/code/bin', '/Applications/Visual Studio Code.app/Contents/Resources/app/bin');
  for (const b of bins) for (const n of ['code-tunnel', 'code-tunnel-insiders']) {
    const file = path.join(b, n + exe);
    if (fs.existsSync(file)) return file;
  }
}

// Un fichier plutôt que globalState : toutes les fenêtres voient tout de suite le même choix.
const CHOICE = path.join(DATA, 'demarrage-auto');
function wanted(context) {
  try { return fs.readFileSync(CHOICE, 'utf8') === '1'; } catch { return Boolean(context.globalState.get('agreed')); }
}
function choose(on) {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(CHOICE, on ? '1' : '0');
}

const portUsed = (port) => new Promise((resolve) => {
  const s = net.connect(port, '127.0.0.1', () => { s.destroy(); resolve(true); });
  s.on('error', () => resolve(false));
});

// Démarre avec VS Code, et prend le relais si la fenêtre qui faisait tourner IdeCast se ferme.
async function autoStart(context) {
  if (running || starting || !context.globalState.get('agreed')) return;
  if (!wanted(context)) return showStatus(false);
  if (await portUsed(vscode.workspace.getConfiguration('idecast').get('port'))) return status.hide(); // une autre fenêtre s'en occupe
  await start(context, { quiet: true });
}

function showStatus(on) {
  status.text = on ? '$(device-mobile) IdeCast' : '$(circle-slash) IdeCast arrêté';
  status.tooltip = on ? 'Afficher le code pour le téléphone' : 'Démarrer IdeCast';
  status.show();
}

function removeOldOption() {
  try {
    const product = JSON.parse(fs.readFileSync(path.join(vscode.env.appRoot, 'product.json'), 'utf8'));
    const file = path.join(os.homedir(), product.dataFolderName, 'argv.json');
    const text = fs.readFileSync(file, 'utf8');
    const port = readPort(text);
    if (port < 20000 || port >= 45000 || port === undefined) return; // pas ajoutée par IdeCast
    fs.writeFileSync(file, removePort(text));
    vscode.window.showInformationMessage(`IdeCast a retiré l'option de démarrage de l'ancienne version. Redémarre ${vscode.env.appName} quand tu peux.`);
  } catch {}
}

async function agree(context) {
  if (context.globalState.get('agreed')) return true;
  const answer = await vscode.window.showInformationMessage('IdeCast va lancer un deuxième VS Code pour ton téléphone', {
    modal: true,
    detail: 'Il est séparé de cette fenêtre et utilise une copie de tes extensions. La première fois, il télécharge le serveur officiel de VS Code, soumis à la licence de Microsoft : aka.ms/vscode-server-license.',
  }, 'Accepter', 'Lire la licence');
  if (answer === 'Lire la licence') vscode.env.openExternal(vscode.Uri.parse('https://aka.ms/vscode-server-license'));
  if (answer !== 'Accepter') return false;
  await context.globalState.update('agreed', true);
  return true;
}

async function checkTailscale(quiet) {
  const net = await tailscale.status();
  if (net.state === 'ready') return net.name;
  if (quiet) return output.appendLine("Tailscale n'est pas prêt. Nouvel essai dans une minute.");
  const missing = net.state === 'missing';
  const button = missing ? 'Installer Tailscale' : undefined;
  const answer = await vscode.window.showWarningMessage(missing
    ? "IdeCast a besoin de Tailscale, gratuit, pour relier ton téléphone au PC de façon chiffrée. Installe-le sur les deux, avec le même compte, puis relance « IdeCast : Démarrer »."
    : 'Tailscale est installé, mais pas connecté. Ouvre-le, connecte-toi, puis relance « IdeCast : Démarrer ».', ...(button ? [button] : []));
  if (answer) vscode.env.openExternal(vscode.Uri.parse('https://tailscale.com/download'));
}

async function getToken(context) {
  let token = await context.secrets.get('token');
  if (!token) await context.secrets.store('token', token = random());
  return token;
}

async function start(context, { quiet = false } = {}) {
  if (running) return showPanel(context);
  if (starting) return;
  starting = true;
  let gateway;
  try {
    const codeTunnel = findCodeTunnel();
    if (!codeTunnel && quiet) return;
    if (!codeTunnel) return vscode.window.showErrorMessage('IdeCast a besoin de VS Code, installé sur ce PC.');
    if (!(await agree(context))) return;
    const name = await checkTailscale(quiet);
    if (!name) return;
    const token = await getToken(context);
    await vscode.window.withProgress({ location: quiet ? vscode.ProgressLocation.Window : vscode.ProgressLocation.Notification, title: 'IdeCast' }, async (progress) => {
      progress.report({ message: 'copie de tes extensions…' });
      await syncExtensions({
        from: path.dirname(context.extensionPath), to: path.join(DATA, 'extensions'),
        companion: path.join(context.extensionPath, 'dist', 'companion'), skip: [context.extension.id.toLowerCase()],
      });
      syncSettings({ from: path.join(context.globalStorageUri.fsPath, '..', '..', 'settings.json'), dataDir: DATA });
      progress.report({ message: 'démarrage du VS Code du téléphone…' });
      gateway = await startGateway({
        port: vscode.workspace.getConfiguration('idecast').get('port'), codeTunnel, dataDir: DATA, token,
        mediaDir: path.join(context.extensionPath, 'media'), folder: vscode.workspace.workspaceFolders?.[0]?.uri.path,
        projects: () => listProjects(vscode.workspace.getConfiguration('idecast').get('projectsFolder'), (vscode.workspace.workspaceFolders || []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.path), (t) => output.appendLine(t)),
        log: (t) => output.appendLine(t.replace(/tkn=[\w-]+/g, 'tkn=…')),
        onExit: () => { vscode.window.showWarningMessage("Le VS Code du téléphone s'est arrêté. IdeCast va le relancer dans une minute."); stop(); },
      });
      if (!(await gateway.ready())) throw new Error('le serveur de VS Code ne répond pas. Regarde le journal « IdeCast ».');
      progress.report({ message: 'connexion chiffrée…' });
      const port = await tailscale.share(gateway.port, (link) => {
        vscode.env.openExternal(vscode.Uri.parse(link));
        progress.report({ message: 'accepte le HTTPS dans la page Tailscale qui vient de s’ouvrir…' });
      });
      running = { gateway, port, url: `https://${name}${port === 443 ? '' : `:${port}`}/idecast/login#${token}` };
    });
    choose(true);
    showStatus(true);
    if (!quiet) await showPanel(context);
  } catch (e) {
    await gateway?.stop();
    output.appendLine(`Démarrage impossible : ${e.message}`);
    if (!quiet) vscode.window.showErrorMessage(e.code === 'EADDRINUSE' ? 'IdeCast tourne déjà dans une autre fenêtre.' : `IdeCast n'a pas pu démarrer : ${e.message}`);
  } finally {
    starting = false;
    if (!running) showStatus(false);
  }
}

async function showPanel(context) {
  if (panel) return panel.reveal();
  const svg = await QRCode.toString(running.url, { type: 'svg', margin: 2 });
  panel = vscode.window.createWebviewPanel('idecast', 'IdeCast', vscode.ViewColumn.Active, {});
  panel.iconPath = vscode.Uri.file(path.join(context.extensionPath, 'media', 'icon.svg'));
  panel.onDidDispose(() => { panel = undefined; }, null, context.subscriptions);
  panel.webview.html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>body{max-width:34rem;margin:2rem auto;padding:0 1rem;line-height:1.5}.qr{width:260px;background:#fff}</style></head><body>
<h1>Scanne ce code avec ton téléphone</h1>
<div class="qr">${svg}</div>
<ol><li>Tailscale doit être installé et activé sur le téléphone, avec le même compte que sur ce PC.</li>
<li>Scanne le code et ouvre le lien dans Chrome.</li>
<li>Menu ⋮, puis « Ajouter à l'écran d'accueil ». IdeCast s'ouvrira ensuite comme une application, sans rescanner.</li></ol>
<p>Laisse VS Code ouvert et le PC allumé, sans mise en veille. Ce code donne accès à tes fichiers et à ton terminal : ne le partage pas.</p>
</body></html>`;
}

async function stop() {
  const r = running;
  running = undefined;
  panel?.dispose();
  if (status) showStatus(false);
  if (r) await Promise.all([tailscale.unshare(r.port), r.gateway.stop()]);
}

async function newCode(context) {
  await context.secrets.delete('token');
  const wasRunning = Boolean(running);
  await stop();
  if (wasRunning) return start(context);
  vscode.window.showInformationMessage('Le code a changé. Le téléphone devra scanner le nouveau.');
}

// Installe la nouvelle version toute seule, puis laisse choisir le moment de l'appliquer.
async function update(context, manual) {
  const folder = vscode.workspace.getConfiguration('idecast').get('updateFolder');
  const current = installed || context.extension.packageJSON.version;
  const found = folder && findUpdate(folder, current);
  if (!found) {
    if (manual && !installed) vscode.window.showInformationMessage(`IdeCast ${current} est la dernière version trouvée.`);
    if (!manual || !installed) return;
  } else {
    installed = found.version; // un seul essai par version et par fenêtre
    try {
      await vscode.commands.executeCommand('workbench.extensions.installExtension', vscode.Uri.file(found.file));
    } catch (e) {
      vscode.window.showErrorMessage(`La mise à jour d'IdeCast a échoué : ${e.message}`);
      return;
    }
  }
  const answer = await vscode.window.showInformationMessage(
    `IdeCast ${installed} est installé. « Appliquer » recharge cette fenêtre en quelques secondes, ce qui arrête une réponse de Claude en cours. Sinon, ce sera fait au prochain démarrage.`,
    'Appliquer', 'Plus tard');
  if (answer !== 'Appliquer') return;
  await stop();
  await vscode.commands.executeCommand('workbench.action.reloadWindow');
}

function activate(context) {
  output = vscode.window.createOutputChannel('IdeCast');
  output.appendLine(`IdeCast ${context.extension.packageJSON.version}`);
  status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right);
  status.command = 'idecast.start';
  context.subscriptions.push(
    output, status,
    vscode.commands.registerCommand('idecast.start', () => start(context)),
    vscode.commands.registerCommand('idecast.stop', () => { choose(false); return stop(); }),
    vscode.commands.registerCommand('idecast.newCode', () => newCode(context)),
  );
  removeOldOption();
  const timer = setInterval(() => { update(context); autoStart(context); }, 60000);
  context.subscriptions.push({ dispose: () => clearInterval(timer) }, vscode.commands.registerCommand('idecast.update', () => update(context, true)));
  update(context);
  autoStart(context);
}

module.exports = { activate, deactivate: stop };
