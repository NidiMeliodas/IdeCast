// Petit programme à part : si VS Code disparaît d'un coup, il arrête le serveur du téléphone.
// Son entrée se ferme toute seule dès que l'extension n'existe plus.
const { spawn } = require('child_process');

function killTree(pid) {
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {});
  else try { process.kill(-pid, 'SIGTERM'); } catch {}
}

if (require.main === module) {
  process.stdin.resume();
  process.stdin.on('error', () => {});
  process.stdin.on('close', () => killTree(Number(process.argv[2])));
}

module.exports = { killTree };
