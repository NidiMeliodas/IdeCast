// Tailscale relie le PC et le téléphone par un réseau privé et chiffré, même hors de la maison.
const fs = require('fs');
const { spawn } = require('child_process');

const PLACES = ['C:\\Program Files\\Tailscale\\tailscale.exe', '/Applications/Tailscale.app/Contents/MacOS/Tailscale'];
const program = () => PLACES.find((p) => fs.existsSync(p)) || 'tailscale';

function run(args, { timeout = 15000, onText = () => {} } = {}) {
  return new Promise((resolve) => {
    const child = spawn(program(), args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', all = '';
    const timer = setTimeout(() => child.kill(), timeout);
    child.stdout.on('data', (d) => { out += d; all += d; onText(all); });
    child.stderr.on('data', (d) => { all += d; onText(all); });
    child.on('error', () => { clearTimeout(timer); resolve({ code: -1, out, all }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out, all }); });
  });
}

// « missing », « stopped », ou le nom du PC sur le réseau privé.
async function status() {
  const r = await run(['status', '--json']);
  if (r.code === -1) return { state: 'missing' };
  try {
    const s = JSON.parse(r.out);
    if (s.BackendState !== 'Running' || !s.Self?.DNSName) return { state: 'stopped' };
    return { state: 'ready', name: s.Self.DNSName.replace(/\.$/, '') };
  } catch { return { state: 'stopped' }; }
}

// Premier port libre, pour ne pas remplacer un autre site déjà partagé par ce PC.
function pickPort(config, target) {
  for (const port of [443, 8443, 10000]) {
    const sites = Object.entries(config?.Web || {}).filter(([host]) => host.endsWith(`:${port}`));
    const taken = sites.some(([, s]) => Object.entries(s.Handlers || {}).some(([p, h]) => p !== '/' || h.Proxy !== target));
    if (!taken && !(config?.TCP?.[port] && !sites.length)) return port;
  }
  throw new Error('Tous les ports de partage de Tailscale sont déjà utilisés.');
}

async function share(localPort, onLink) {
  let config = {};
  try { config = JSON.parse((await run(['serve', 'status', '--json'])).out); } catch {}
  const target = `http://127.0.0.1:${localPort}`;
  const port = pickPort(config, target);
  let opened = false;
  // La première fois, Tailscale donne un lien pour autoriser le HTTPS, puis attend.
  const r = await run(['serve', '--bg', `--https=${port}`, target], {
    timeout: 180000,
    onText: (t) => {
      const link = /https:\/\/login\.tailscale\.com\/\S+/.exec(t)?.[0];
      if (link && !opened) { opened = true; onLink(link); }
    },
  });
  if (r.code !== 0) throw new Error(r.all.trim().slice(0, 300) || 'Tailscale ne répond pas.');
  return port;
}

const unshare = (port) => run(['serve', `--https=${port}`, 'off']);

module.exports = { status, share, unshare, pickPort };
