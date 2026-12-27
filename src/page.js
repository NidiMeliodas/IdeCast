// Ajoute le style mobile et ses réglages à la page de VS Code.
const DEFAULTS = {
  'workbench.startupEditor': 'none',
  'workbench.activityBar.location': 'top',
  'workbench.editor.showTabs': 'single',
  'workbench.layoutControl.enabled': false,
  'workbench.secondarySideBar.defaultVisibility': 'hidden',
  'window.autoDetectColorScheme': true,
  'workbench.tips.enabled': false,
  'window.commandCenter': false,
  'window.menuBarVisibility': 'hidden',
  'window.confirmBeforeClose': 'never',
  'breadcrumbs.enabled': false,
  'editor.minimap.enabled': false,
  'editor.wordWrap': 'on',
  'editor.fontSize': 13,
  'editor.lineNumbersMinChars': 2,
  'editor.glyphMargin': false,
  'editor.folding': false,
  'editor.stickyScroll.enabled': false,
  'editor.scrollbar.verticalScrollbarSize': 6,
  'terminal.integrated.gpuAcceleration': 'off',
  'terminal.integrated.fontSize': 12,
  'terminal.integrated.tabs.enabled': false,
  'terminal.integrated.defaultLocation': 'editor',
  'workbench.statusBar.visible': false,
  'workbench.editor.empty.hint': 'hidden',
  'security.workspace.trust.startupPrompt': 'once',
  'chat.commandCenter.enabled': false,
  'claudeCode.openSessionsInActiveGroup': true,
  'files.autoSave': 'afterDelay',
};

const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function mobilePage(html) {
  const out = html
    .replace(/(id="vscode-workbench-web-configuration" data-settings=")([^"]*)"/, (_, head, value) => {
      const config = JSON.parse(unescape(value));
      config.configurationDefaults = { ...config.configurationDefaults, ...DEFAULTS };
      return `${head}${escape(JSON.stringify(config))}"`;
    })
    .replace('</head>', '<link rel="stylesheet" href="/idecast/mobile.css"></head>');
  if (!out.includes('configurationDefaults') || !out.includes('/idecast/mobile.css')) throw new Error('Page de VS Code inattendue');
  return out;
}

module.exports = { mobilePage, DEFAULTS };
