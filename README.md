<div align="center">

<img src="media/icon-192.png" width="110" alt="">

# IdeCast

**Ton VS Code, tes projets et Claude Code, sur ton téléphone.**

![Licence MIT](https://img.shields.io/badge/licence-MIT-5b5ff5) ![VS Code 1.90 ou plus](https://img.shields.io/badge/VS%20Code-1.90%2B-5b5ff5) ![Téléphone Android](https://img.shields.io/badge/t%C3%A9l%C3%A9phone-Android-5b5ff5)

<img src="docs/claude.png" width="230" alt="Une conversation avec Claude Code sur le téléphone"> <img src="docs/code.png" width="230" alt="Un fichier HTML ouvert dans l’éditeur"> <img src="docs/terminal.png" width="230" alt="Le terminal, avec les touches Échap, Tab, flèches et Ctrl+C">

</div>

IdeCast est une extension VS Code. Elle ouvre sur ton téléphone un deuxième VS Code, adapté au petit écran, qui travaille sur les fichiers de ton PC avec tes extensions. Ce n'est pas un partage d'écran : la fenêtre du PC ne bouge pas, et tu peux continuer à t'en servir.

[Fonctions](#les-fonctions) · [Installer](#installer) · [Réglages](#réglages) · [Sécurité](#sécurité) · [Comment ça marche](#comment-ça-marche) · [Développer](#développer)

## Les fonctions

### Quatre écrans, une barre en bas

**Fichiers**, **Code**, **Claude** et **Terminal** prennent chacun tout l'écran. Au-dessus de la barre, des boutons changent selon l'écran ouvert, pour ne pas chercher dans les menus.

| Écran | Boutons |
| --- | --- |
| Fichiers | Fichiers, Rechercher, Git, Extensions |
| Code | Onglets, Ouvrir, Enregistrer, Annuler, Rétablir, Fermer, Commandes |
| Claude | Conversations, Nouvelle, Onglets, Commandes |
| Terminal | Échap, Tab, flèches, Ctrl+C, Maj+Tab, Nouveau |

### Tous tes projets

<p><img src="docs/projets.png" width="230" alt="La liste des projets"> <img src="docs/fichiers.png" width="230" alt="Les fichiers du projet ouvert"></p>

Le nom du projet ouvert est affiché sur tous les écrans. Touche-le pour passer à un autre projet, ou pour ajouter n'importe quel dossier du PC à la liste. IdeCast rouvre ensuite le dernier projet utilisé sur le téléphone.

### Claude Code, avec tes conversations

<p><img src="docs/conversations.png" width="230" alt="La liste des conversations du projet"> <img src="docs/claude.png" width="230" alt="Une conversation reprise"></p>

« Claude » montre les conversations du projet, y compris celles commencées sur le PC. Tu peux en reprendre une ou en créer une nouvelle. L'extension [Claude Code](https://code.claude.com/docs/en/vs-code) doit être installée sur le PC.

### Le code, Git et le terminal

<p><img src="docs/code.png" width="230" alt="L’éditeur"> <img src="docs/git.png" width="230" alt="Les changements Git"> <img src="docs/terminal.png" width="230" alt="Le terminal"></p>

- L'éditeur garde la coloration, la recherche, les commandes et ton thème de VS Code. Les modifications sont enregistrées automatiquement.
- Git montre tes changements et permet de faire un commit.
- Le terminal est celui du PC, avec les touches qui manquent au clavier du téléphone.
- Les autres extensions du PC sont copiées pour le téléphone.

### Pensé pour ne pas y penser

<p><img src="docs/pc-absent.png" width="230" alt="Le message affiché quand le PC ne répond pas"></p>

- **Une icône sur l'écran d'accueil.** IdeCast s'ouvre comme une application, et le code QR se scanne une seule fois.
- **Démarrage automatique.** IdeCast se lance avec VS Code. Si tu fermes sa fenêtre, une autre fenêtre ouverte prend le relais en une minute environ.
- **Message clair.** Si le PC ne répond pas, le téléphone dit quoi vérifier et réessaie tout seul.
- **Mises à jour en un clic.** IdeCast installe les nouvelles versions trouvées dans un dossier du PC, puis propose « Appliquer ».
- **Rien ne traîne.** Le serveur du téléphone s'arrête avec VS Code, même en cas de plantage.

## Ce qu'il te faut

- Un PC avec [VS Code](https://code.visualstudio.com/), allumé et pas en veille.
- Un téléphone Android avec Chrome.
- [Tailscale](https://tailscale.com/download) sur les deux, avec le même compte. Il chiffre la connexion, à la maison comme ailleurs.

## Installer

1. Télécharge le fichier `idecast-x.y.z.vsix` de la [dernière version](https://github.com/NidiMeliodas/IdeCast/releases/latest).
2. Dans VS Code : Extensions, menu « … », « Installer à partir d'un VSIX », puis choisis ce fichier.
3. Ouvre un projet, puis `Ctrl+Maj+P` et « IdeCast : Démarrer ». La première fois, IdeCast copie tes extensions et télécharge le serveur de VS Code.
4. Si une page Tailscale s'ouvre, accepte le HTTPS.
5. Scanne le code avec le téléphone, puis dans Chrome : menu ⋮, « Ajouter à l'écran d'accueil ».

Ensuite, IdeCast démarre tout seul avec VS Code, sauf si tu l'as arrêté avec « IdeCast : Arrêter ».

## Utiliser

- **Changer de projet :** touche le nom du projet, au-dessus des boutons.
- **Reprendre une conversation :** « Claude », puis choisis-la dans la liste. Si elle est encore ouverte sur le PC, ferme-la d'abord là-bas : la suivre en direct des deux côtés n'est pas possible, et ses messages peuvent se mélanger.
- **Couper l'accès aux appareils déjà connectés :** sur le PC, « IdeCast : Changer le code du téléphone ».

## Réglages

| Réglage | Par défaut | Rôle |
| --- | --- | --- |
| `idecast.port` | `5871` | Port local utilisé par IdeCast |
| `idecast.projectsFolder` | `~/Desktop/Projects` | Chaque sous-dossier est proposé dans « Projets » |
| `idecast.updateFolder` | `~/Desktop/Projects/IdeCast` | Dossier surveillé pour les mises à jour ; vide pour ne plus chercher |

Quand un fichier `idecast-x.y.z.vsix` plus récent arrive dans le dossier des mises à jour, IdeCast l'installe, puis propose « Appliquer », qui recharge la fenêtre.

## Sécurité

- IdeCast écoute seulement sur le PC lui-même. L'accès depuis le téléphone passe par ton réseau Tailscale privé ; IdeCast n'ouvre rien sur internet.
- Le code QR donne accès à tes fichiers et à ton terminal. Ne le partage pas et ne publie pas de capture où il est visible.
- Tout fichier `idecast-x.y.z.vsix` placé dans le dossier des mises à jour est installé sans autre vérification. N'y mets que des versions de confiance.

## Limites

- L'interface a été testée sous Linux et sur un téléphone simulé. L'usage réel sous Windows est tout récent, et les autres IDE, comme Antigravity, n'ont pas été testés.
- Les extensions sont copiées à chaque démarrage. Celles installées depuis le téléphone restent sur le téléphone.
- Les réglages du PC sont repris, sauf ceux adaptés au petit écran.

## Comment ça marche

```mermaid
flowchart LR
  T["Téléphone<br>Chrome"] -->|"HTTPS par Tailscale"| P["Passerelle IdeCast<br>accès et interface mobile"]
  subgraph PC
    P --> S["Serveur officiel de VS Code"]
    S --> F["Fichiers, terminal, Git"]
    S --> E["Extensions<br>Claude Code"]
  end
```

L'extension lance sur le PC le serveur officiel de VS Code (`code serve-web`). La passerelle vérifie l'accès, puis ajoute à la page la barre du bas et les réglages du petit écran.

## Développer

Il faut [Node.js](https://nodejs.org/) 22 ou plus récent.

```sh
npm install
npm test
npm run package
```

La dernière commande crée le fichier `.vsix`.

| Fichier | Rôle |
| --- | --- |
| `src/extension.js` | L'extension du PC : démarrage, QR code, mises à jour |
| `src/gateway.js` | Lance le serveur officiel de VS Code (`code serve-web`), vérifie l'accès et ajoute l'interface mobile |
| `src/companion.js` | Petite extension dans le VS Code du téléphone, qui exécute les boutons du bas |
| `src/tailscale.js` | Ouvre et ferme l'accès chiffré |
| `src/watchdog.js` | Arrête le serveur si VS Code plante |
| `media/` | Pages et icônes affichées sur le téléphone |

Les changements de chaque version sont dans le [journal des versions](CHANGELOG.md).

## Licence

IdeCast est publié sous [licence MIT](LICENSE). Les licences des bibliothèques incluses sont dans [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Le serveur de VS Code est téléchargé chez Microsoft et suit [sa propre licence](https://aka.ms/vscode-server-license).

IdeCast est un projet indépendant, affilié ni à Microsoft, ni à Anthropic, ni à Tailscale.
