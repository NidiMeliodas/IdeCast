// Démarre la passerelle seule, sans VS Code autour : node test/serve.js <code-tunnel> <données> <dossier> [port]
const path = require('path');
const { startGateway } = require('../src/gateway');
const { syncExtensions } = require('../src/extensions');
const { listProjects } = require('../src/projects');
(async () => {
  const [codeTunnel, dataDir, folder, port = '5871'] = process.argv.slice(2);
  await syncExtensions({ from: process.env.EXT_FROM || '/nonexistent', to: path.join(dataDir, 'extensions'), companion: path.join(__dirname, '../dist/companion') });
  const g = await startGateway({ port: Number(port), codeTunnel, dataDir, folder, mediaDir: path.join(__dirname, '../media'), projects: () => listProjects(path.dirname(folder), [folder]), token: process.env.TOKEN || 'test', log: console.log });
  console.log('prêt', await g.ready());
  process.on('SIGTERM', () => g.stop().then(() => process.exit()));
})();
