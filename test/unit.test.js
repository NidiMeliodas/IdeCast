const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { readPort, removePort } = require('../src/argv');
const { mobilePage } = require('../src/page');
const { phoneSettings } = require('../src/settings');
const { pickPort } = require('../src/tailscale');
const { findUpdate } = require('../src/update');
const { listProjects, urlPath } = require('../src/projects');
const { syncExtensions } = require('../src/extensions');

test("retire l'ancienne option sans toucher au reste", () => {
  const text = '// note\r\n{\r\n\t"remote-debugging-port": "23456",\r\n\t"enable-crash-reporter": true\r\n}\r\n';
  assert.equal(readPort(text), 23456);
  assert.equal(removePort(text), '// note\r\n{\r\n\t"enable-crash-reporter": true\r\n}\r\n');
});

test('ajoute les réglages mobiles à la page, et refuse une page inconnue', () => {
  const page = '<head><meta id="vscode-workbench-web-configuration" data-settings="{&quot;a&quot;:&quot;x&amp;y&quot;}"></head>';
  const out = mobilePage(page);
  assert.match(out, /mobile\.css/);
  assert.match(out, /&quot;a&quot;:&quot;x&amp;y&quot;/);
  assert.throws(() => mobilePage('<html></html>'));
});

test('garde les réglages du PC sauf ceux du petit écran', () => {
  const s = phoneSettings('{ // thème\n "workbench.colorTheme": "Monokai", "editor.fontSize": 20, "a.b": 1, }');
  assert.deepEqual(s, { 'workbench.colorTheme': 'Monokai', 'a.b': 1, 'window.autoDetectColorScheme': false });
  assert.deepEqual(phoneSettings(''), {});
});

test("ne remplace pas un autre site partagé par Tailscale", () => {
  const me = 'http://127.0.0.1:5871';
  assert.equal(pickPort({}, me), 443);
  assert.equal(pickPort({ TCP: { 443: { HTTPS: true } }, Web: { 'pc.ts.net:443': { Handlers: { '/': { Proxy: me } } } } }, me), 443);
  assert.equal(pickPort({ TCP: { 443: { HTTPS: true } }, Web: { 'pc.ts.net:443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:3000' } } } } }, me), 8443);
});

test('copie, met à jour et retire les extensions sans perdre celles du téléphone', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'idecast-'));
  const from = path.join(root, 'pc'), to = path.join(root, 'tel'), companion = path.join(root, 'companion');
  const add = (base, dir, name, version) => { fs.mkdirSync(path.join(base, dir), { recursive: true }); fs.writeFileSync(path.join(base, dir, 'package.json'), JSON.stringify({ publisher: 'p', name, version })); };
  const list = (names) => fs.writeFileSync(path.join(from, 'extensions.json'), JSON.stringify(names.map((n) => ({ identifier: { id: n.split('-')[0] }, relativeLocation: n }))));
  add(root, 'companion', 'idecast-companion', '0.0.1');
  add(from, 'p.a-1', 'a', '1'); add(from, 'p.b-1', 'b', '1');
  list(['p.a-1', 'p.b-1', '../pirate']);
  assert.equal(await syncExtensions({ from, to, companion }), 2);
  add(to, 'p.tel-1', 'tel', '1');
  const file = path.join(to, 'extensions.json');
  fs.writeFileSync(file, JSON.stringify([...JSON.parse(fs.readFileSync(file)), { identifier: { id: 'p.tel' }, relativeLocation: 'p.tel-1' }]));
  add(from, 'p.a-2', 'a', '2');
  list(['p.a-2']);
  await syncExtensions({ from, to, companion, skip: [] });
  assert.deepEqual(JSON.parse(fs.readFileSync(file)).map((e) => e.relativeLocation).sort(), ['nidi.idecast-companion-0.0.1', 'p.a-2', 'p.tel-1']);
  assert.ok(!fs.existsSync(path.join(to, 'p.b-1')) && !fs.existsSync(path.join(to, 'p.a-1')) && fs.existsSync(path.join(from, 'p.b-1')));
  fs.rmSync(root, { recursive: true });
});

test('trouve seulement une version plus récente et entièrement copiée', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'idecast-maj-'));
  const put = (name, age = 60) => { const f = path.join(dir, name); fs.writeFileSync(f, ''); const t = Date.now() / 1000 - age; fs.utimesSync(f, t, t); };
  put('idecast-0.1.0.vsix'); put('idecast-0.1.9.vsix'); put('autre-9.9.9.vsix');
  assert.equal(findUpdate(dir, '0.1.9'), undefined);
  put('idecast-0.1.10.vsix');
  assert.equal(findUpdate(dir, '0.1.9').version, '0.1.10');
  put('idecast-0.2.0.vsix', 0);
  assert.equal(findUpdate(dir, '0.1.10'), undefined);
  assert.equal(findUpdate(path.join(dir, 'absent'), '0.1.0'), undefined);
  fs.rmSync(dir, { recursive: true });
});

test('arrête le serveur quand le programme principal est tué d\'un coup', { skip: process.platform === 'win32' }, async () => {
  const dog = path.join(__dirname, '../src/watchdog.js');
  const main = spawn(process.execPath, ['-e', `
    const { spawn } = require('child_process');
    const s = spawn('sleep', ['60'], { detached: true, stdio: 'ignore' });
    spawn(process.execPath, [${JSON.stringify(dog)}, String(s.pid)], { detached: true, stdio: ['pipe', 'ignore', 'ignore'] });
    console.log(s.pid); setInterval(() => {}, 1000);`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const pid = Number(await new Promise((r) => main.stdout.once('data', r)));
  const alive = () => { try { return !/^State:\s+Z/m.test(fs.readFileSync(`/proc/${pid}/status`, 'utf8')); } catch { return false; } };
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(alive());
  main.kill('SIGKILL');
  for (let i = 0; i < 50 && alive(); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(!alive());
});

test('propose les dossiers de projets et ceux ouverts, sans doublon', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'idecast-projets-'));
  for (const d of ['site-web', 'Mon API', '.cache']) fs.mkdirSync(path.join(root, d));
  fs.writeFileSync(path.join(root, 'note.txt'), '');
  assert.deepEqual(listProjects(root, [path.join(root, 'site-web'), '/ailleurs/IdeCast']).map((p) => p.name), ['IdeCast', 'Mon API', 'site-web']);
  assert.deepEqual(listProjects(path.join(root, 'absent')), []);
  // Réglage inutilisable : les voisins du projet ouvert restent proposés.
  assert.deepEqual(listProjects(path.join(root, 'absent'), [urlPath(path.join(root, 'site-web'))]).map((p) => p.name), ['Mon API', 'site-web']);
  assert.equal(urlPath('C:\\Users\\n\\Mon API'), '/c:/Users/n/Mon API');
  fs.rmSync(root, { recursive: true });
});
