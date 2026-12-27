'use strict';
(async () => {
  const say = (t) => { document.getElementById('message').textContent = t; };
  const token = location.hash.slice(1);
  history.replaceState(null, '', location.pathname); // le code ne reste pas dans l'adresse
  if (!token) return say('Scanne le code affiché par IdeCast dans ton VS Code.');
  const r = await fetch('/idecast/login', { method: 'POST', body: JSON.stringify({ token }) }).catch(() => null);
  if (r?.ok) location.replace('/idecast/');
  else say(r ? "Ce code n'est plus valable. Scanne le nouveau." : 'Connexion impossible. Vérifie que le PC est allumé.');
})();
