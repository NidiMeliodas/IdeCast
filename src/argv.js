// La version 0.0.1 ajoutait une option de démarrage à l'IDE. Elle ne sert plus : on l'enlève.
const LINE = /^[ \t]*"remote-debugging-port"[ \t]*:[ \t]*"?(\d+)"?[ \t]*,?[ \t]*(?:\/\/.*)?\r?\n?/m;

function readPort(text) {
  const m = LINE.exec(text);
  return m ? Number(m[1]) : undefined;
}

function removePort(text) {
  return text.replace(LINE, '');
}

module.exports = { readPort, removePort };
