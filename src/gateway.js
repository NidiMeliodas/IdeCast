// Passerelle entre le téléphone et le VS Code séparé. Ne dépend ni de VS Code ni de Windows.
const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { WebSocketServer } = require('ws');
const { mobilePage } = require('./page');
const { killTree } = require('./watchdog');

const FILES = {
  '/idecast/login': ['login.html', 'text/html; charset=utf-8', true],
  '/idecast/login.js': ['login.js', 'text/javascript; charset=utf-8', true],
  '/idecast/sw.js': ['sw.js', 'text/javascript; charset=utf-8', true],
  '/idecast/offline.html': ['offline.html', 'text/html; charset=utf-8', true],
  '/idecast/mobile.css': ['mobile.css', 'text/css; charset=utf-8'],
  '/idecast/': ['shell.html', 'text/html; charset=utf-8'],
  '/idecast/shell.js': ['shell.js', 'text/javascript; charset=utf-8'],
  '/idecast/shell.css': ['shell.css', 'text/css; charset=utf-8'],
  '/idecast/manifest.json': ['manifest.json', 'application/manifest+json'],
  '/idecast/icon.svg': ['icon.svg', 'image/svg+xml'],
  '/idecast/icon-192.png': ['icon-192.png', 'image/png'],
  '/idecast/icon-512.png': ['icon-512.png', 'image/png'],
  '/idecast/icon-maskable-512.png': ['icon-maskable-512.png', 'image/png'],
};
const COOKIE = 'idecast';
const YEAR = 31536000;

const random = () => crypto.randomBytes(32).toString('base64url');
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(/; */).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));

function sameOrigin(req) {
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}

function readBody(req, max = 20000) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > max) { reject(new Error('Trop long')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

// Les variables du VS Code du PC ne doivent pas passer dans celui du téléphone.
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VSCODE_|ELECTRON_)/i.test(k)));

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

async function startGateway({ port, codeTunnel, dataDir, mediaDir, folder, projects = () => [], token, log = () => {}, onExit = () => {} }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const upstreamPort = await freePort();
  const upstreamToken = random();
  const bridgeKey = random();
  const startId = random();
  const tokenFile = path.join(dataDir, 'connection-token');
  fs.writeFileSync(tokenFile, upstreamToken, { mode: 0o600 });

  const bridge = new WebSocketServer({ noServer: true });
  const companions = [];
  const waiting = new Map();
  let nextId = 1;
  bridge.on('connection', (ws) => {
    companions.push(ws); // la dernière fenêtre ouverte reçoit les ordres
    ws.on('error', () => {});
    ws.on('close', () => { companions.splice(companions.indexOf(ws), 1); });
    ws.on('message', (data) => {
      const { id, folder: opened, ...result } = JSON.parse(data);
      if (opened !== undefined) { ws.folder = opened.toLowerCase(); return; }
      waiting.get(id)?.(result);
      waiting.delete(id);
    });
  });
  const ask = (msg) => new Promise((resolve) => {
    const { folder: from, ...order } = msg;
    // Juste après un changement de projet, l'ancien peut encore être connecté : on vise le bon.
    const companion = companions.findLast((c) => !from || c.folder === from.toLowerCase());
    if (!companion) return resolve({ error: 'pas prêt' });
    const id = nextId++;
    waiting.set(id, resolve);
    setTimeout(() => { if (waiting.delete(id)) resolve({ error: 'délai dépassé' }); }, 10000).unref();
    companion.send(JSON.stringify({ ...order, id }));
  });

  const allowed = (req) => same(cookies(req)[COOKIE] || '', token);

  function proxy(req, res) {
    const isPage = req.method === 'GET' && req.url.split('?')[0] === '/';
    const headers = { ...req.headers };
    if (isPage) delete headers['accept-encoding'];
    const up = http.request({ host: '127.0.0.1', port: upstreamPort, method: req.method, path: req.url, headers }, (r) => {
      if (!isPage || r.statusCode !== 200) { res.writeHead(r.statusCode, r.headers); return r.pipe(res); }
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => {
        let html = Buffer.concat(chunks).toString();
        try { html = mobilePage(html); } catch (e) { log(e.message); }
        const h = { ...r.headers };
        delete h['content-length'];
        delete h['transfer-encoding'];
        res.writeHead(200, { ...h, 'cache-control': 'no-store' });
        res.end(html);
      });
    });
    up.on('error', () => {
      if (res.headersSent) return res.destroy();
      res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', Refresh: '2' });
      res.end('<meta name="viewport" content="width=device-width"><p>VS Code démarre…</p>');
    });
    req.pipe(up);
  }

  const server = http.createServer(async (req, res) => {
    const url = req.url.split('?')[0];
    const secure = req.headers['x-forwarded-proto'] === 'https';
    const file = Object.hasOwn(FILES, url) && FILES[url];
    if (url === '/idecast/login' && req.method === 'POST') {
      const body = await readBody(req).catch(() => ({}));
      if (!sameOrigin(req) || !same(body?.token || '', token)) { res.writeHead(403); return res.end(); }
      const flags = `Path=/; Max-Age=${YEAR}; SameSite=Lax${secure ? '; Secure' : ''}`;
      res.writeHead(200, { 'Set-Cookie': [`${COOKIE}=${token}; HttpOnly; ${flags}`], 'Content-Type': 'application/json' });
      return res.end('{}');
    }
    if (!allowed(req) && !file?.[2]) {
      const page = url === '/' || url === '/idecast/';
      res.writeHead(page ? 302 : 403, page ? { Location: '/idecast/login' } : {});
      return res.end();
    }
    if (file && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
      return fs.createReadStream(path.join(mediaDir, file[0])).pipe(res);
    }
    if (url === '/idecast/start' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(startId));
    }
    if (url === '/idecast/projects' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(projects()));
    }
    if (url === '/idecast/do' && req.method === 'POST') {
      if (!sameOrigin(req)) { res.writeHead(403); return res.end(); }
      const body = await readBody(req).catch(() => ({}));
      const result = await ask({ action: String(body?.action), text: typeof body?.text === 'string' ? body.text : undefined, folder: typeof body?.folder === 'string' ? body.folder : undefined });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(result));
    }
    if (url === '/') {
      // Jeton du serveur VS Code, renouvelé à chaque démarrage ; et dossier ouvert par défaut.
      res.setHeader('Set-Cookie', `vscode-tkn=${upstreamToken}; Path=/; SameSite=Lax${secure ? '; Secure' : ''}`);
      const query = new URL(req.url, 'http://x').searchParams;
      const ready = cookies(req)['vscode-tkn'] === upstreamToken;
      if (!ready || (folder && !query.has('folder') && !query.has('workspace') && !query.has('ew'))) {
        if (folder && !query.has('folder') && !query.has('workspace') && !query.has('ew')) query.set('folder', folder);
        res.writeHead(302, { Location: `/?${query}` });
        return res.end();
      }
      res.removeHeader('Set-Cookie');
    }
    proxy(req, res);
  });

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    if (req.url === '/idecast/bridge') {
      if (!same(req.headers['x-idecast'] || '', bridgeKey)) return socket.destroy();
      return bridge.handleUpgrade(req, socket, head, (ws) => bridge.emit('connection', ws));
    }
    if (!allowed(req) || !sameOrigin(req)) return socket.destroy();
    const up = net.connect(upstreamPort, '127.0.0.1', () => {
      let raw = `${req.method} ${req.url} HTTP/1.1\r\n`;
      for (let i = 0; i < req.rawHeaders.length; i += 2) raw += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
      up.write(`${raw}\r\n`);
      if (head.length) up.write(head);
      up.pipe(socket).pipe(up);
    });
    up.on('error', () => socket.destroy());
    socket.on('close', () => up.destroy());
    up.on('close', () => socket.destroy());
  });

  // Écoute seulement sur ce PC : c'est Tailscale qui ouvre l'accès, chiffré, au téléphone.
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  const actualPort = server.address().port;

  const child = spawn(codeTunnel, [
    'serve-web', '--host', '127.0.0.1', '--port', String(upstreamPort), '--connection-token-file', tokenFile,
    '--server-data-dir', dataDir, '--accept-server-license-terms',
  ], {
    env: { ...cleanEnv(), IDECAST_BRIDGE: `ws://127.0.0.1:${actualPort}/idecast/bridge`, IDECAST_KEY: bridgeKey },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: process.platform !== 'win32',
  });
  let stopped = false;
  child.stdout.on('data', (d) => log(String(d).trimEnd()));
  child.stderr.on('data', (d) => log(String(d).trimEnd()));
  child.on('error', (e) => log(e.message));
  // Arrête le serveur même si VS Code plante : sans ce gardien, il resterait actif.
  let watchdog;
  if (child.pid) {
    watchdog = spawn(process.execPath, [path.join(__dirname, 'watchdog.js'), String(child.pid)], {
      env: { ...cleanEnv(), ELECTRON_RUN_AS_NODE: '1' }, cwd: dataDir, stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true, detached: true,
    });
    watchdog.on('error', (e) => log(e.message));
    watchdog.stdin.on('error', () => {});
  }
  child.on('exit', (code) => { if (!stopped) { watchdog?.kill(); onExit(code); } });

  return {
    port: actualPort,
    async ready(timeout = 180000) {
      // Le premier démarrage télécharge le serveur de VS Code.
      const end = Date.now() + timeout;
      while (Date.now() < end && !stopped && child.exitCode === null) {
        const ok = await new Promise((r) => {
          http.get({ host: '127.0.0.1', port: upstreamPort, path: `/?tkn=${upstreamToken}` }, (x) => { x.resume(); r(x.statusCode < 400); }).on('error', () => r(false));
        });
        if (ok) return true;
        await new Promise((r) => setTimeout(r, 1000));
      }
      return false;
    },
    async stop() {
      stopped = true;
      // Arrête aussi le serveur et les terminaux lancés par ce programme.
      if (child.pid) killTree(child.pid);
      watchdog?.stdin.end();
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
    },
  };
}

module.exports = { startGateway, random };
