<div align="center">

<img src="build/icon.png" width="88" alt="">

# Ludyssey

### Ton odyssée de joueur : tous tes jeux PC au même endroit, ton vrai temps de jeu, tes clips rangés par jeu.

Steam, Epic, Riot, Xbox et le reste, sans ouvrir cinq launchers. Gratuit, léger, tout reste sur ton PC.

[**⤓ Télécharger pour Windows**](https://github.com/linor240/hangar/releases/latest) &nbsp;·&nbsp; [Site](https://linor240.github.io/hangar/) &nbsp;·&nbsp; Windows 10 / 11 &nbsp;·&nbsp; installation en 10 secondes

<br>

<img src="docs/demo.gif" alt="L'ouverture de Ludyssey : une comète relie tes jeux puis trace le L" width="800">

</div>

<br>

## Ce que Ludyssey fait que tes launchers ne font pas

<table>
<tr>
<td width="50%" valign="top">

### 🎬 Tes clips, rangés par jeu
Ludyssey retrouve tout seul les vidéos de **NVIDIA ShadowPlay**, de la **Xbox Game Bar**, d'**AMD ReLive**, de **Medal** et d'**Outplayed**, et les classe par jeu. Ils sont dans l'onglet Clips et dans la fiche de chaque jeu. Un clic pour regarder, clic droit pour ouvrir le dossier. Tu ranges tes clips ailleurs ? Ajoute le dossier.

</td>
<td width="50%"><img src="docs/clips.png" alt="Les clips rangés par jeu"></td>
</tr>
<tr>
<td width="50%"><img src="docs/stockage.png" alt="Stockage : faire de la place"></td>
<td width="50%" valign="top">

### 💾 Faire de la place, sans fouiller
Ce que tes jeux et tes clips prennent sur chaque disque, les jeux pas lancés depuis 2 mois, et combien tu peux libérer. « Désinstaller » passe par le launcher du jeu : **Ludyssey ne supprime jamais un fichier lui-même**.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ⏱️ Ton vrai temps de jeu
Ludyssey compte le temps passé sur chaque jeu, **quel que soit son launcher**, et en fait un carnet : ta semaine, ton mois, ton année, tes records.

</td>
<td width="50%"><img src="docs/stats.png" alt="Le carnet de jeu"></td>
</tr>
</table>

<div align="center">
<img src="docs/accueil.png" alt="Accueil de Ludyssey" width="900">
<br><sub>L'accueil : tes jeux prêts à jouer, le jeu sélectionné avec ses chiffres, tes récents, toute ta collection triable par launcher, temps de jeu ou taille.</sub>
</div>

## Et aussi

- **Zéro réglage.** Au premier lancement, Ludyssey trouve tes jeux installés, ceux de tes bibliothèques et tes clips, puis te montre ce qu'il a trouvé.
- **Lancement rapide.** `Ctrl+Alt+Espace` n'importe où dans Windows, tu tapes « val », Entrée : VALORANT se lance.
- **Recherche qui allume tes jeux.** Les jaquettes trouvées s'éclairent de leur couleur ; Entrée sélectionne, Entrée encore lance.
- **Une raison de l'ouvrir chaque jour.** Jeux gratuits Epic de la semaine, actus de tes jeux, promos de ta liste de souhaits Steam.
- **Mode jeu.** Pendant une partie, Windows passe en performances et les applis que tu choisis se ferment. Tout revient à la fin.
- **Mode canapé.** Plein écran et navigation à la manette.
- **Discord.** Ton statut affiche le jeu en cours.
- **Mise à jour en un clic**, directement depuis l'app.

<table>
<tr>
<td><img src="docs/bienvenue.png" alt="Écran de bienvenue"></td>
<td><img src="docs/bibliotheque.png" alt="Bibliothèque"></td>
</tr>
<tr>
<td align="center">Le premier lancement : ce que Ludyssey a trouvé sur ton PC</td>
<td align="center">Toute ta bibliothèque, filtrée par launcher</td>
</tr>
</table>

## Installer

1. Télécharge `Ludyssey-Setup-x.y.z.exe` depuis la [dernière version](https://github.com/linor240/hangar/releases/latest).
2. Lance-le. **Windows SmartScreen peut afficher « Windows a protégé votre ordinateur »** : c'est normal pour une appli indépendante dont l'exe n'est pas signé avec un certificat payant. Clique sur « Informations complémentaires », puis « Exécuter quand même ». Le code est entièrement lisible ici.
3. C'est tout. Les mises à jour se font ensuite depuis le bouton en bas du rail.

## Questions

**Est-ce que ça pose problème avec les anti-triche (Vanguard, EAC, BattlEye) ?**
Non. Ludyssey ne touche jamais aux jeux : il les lance **par leur propre launcher** (Steam, Riot Client…), exactement comme un raccourci. Le suivi du temps de jeu regarde seulement la liste des processus de Windows, sans lire ni modifier la mémoire d'un jeu.

**Ludyssey remplace mes launchers ?**
Non, il s'appuie dessus : ils restent nécessaires pour installer, mettre à jour et lancer les jeux. Ludyssey les rassemble et ajoute ce qu'ils n'ont pas.

**Mes données partent où ?**
Nulle part. Réglages, temps de jeu, liste des clips et jaquettes restent dans `%APPDATA%\Ludyssey`. Ludyssey ne contacte que des services publics : catalogue et actus Steam, offres Epic, images Riot, et GitHub pour les mises à jour. Aucun compte, aucune télémétrie.

## Ce que Ludyssey détecte

| Source | Jeux installés | Jeux possédés mais pas installés |
|---|---|---|
| Steam | toutes tes bibliothèques Steam | ta bibliothèque Steam (lue localement), ou la liste exacte avec une clé API Web Steam |
| Epic Games | oui | si le launcher Epic a mis son catalogue en cache |
| Riot Games | VALORANT, League of Legends, Legends of Runeterra, 2XKO | tous (ils sont gratuits) |
| Xbox / Microsoft Store | oui | — |
| N'importe quel jeu | bouton « Ajouter » (`.exe`, raccourci, `.url`) | — |

| Clips | Dossier regardé |
|---|---|
| NVIDIA ShadowPlay / App | `Vidéos\NVIDIA\<jeu>` et `Vidéos\<jeu>` |
| Xbox Game Bar | `Vidéos\Captures` |
| AMD ReLive | `Vidéos\Radeon ReLive` |
| Medal | `Vidéos\Medal`, `C:\Medal\Clips` |
| Outplayed | `Vidéos\Overwolf\Outplayed` |
| Le tien | onglet Clips → « Ajouter un dossier » |

## Raccourcis

| Touche | Action |
|---|---|
| `Ctrl+Alt+Espace` (réglable) | lancement rapide, depuis n'importe où |
| `1` à `5` | Accueil, Bibliothèque, Clips, Carnet, Stockage |
| `Ctrl+F` ou `/` | rechercher |
| `←` `→` sur l'accueil | jeu précédent / suivant |
| Entrée / double-clic | jouer |
| Clic droit | favori, jaquette perso, dossier, masquer |
| `F11` | mode canapé |
| `F5` | rescanner |
| Manette | stick ou croix pour naviguer, A jouer, B retour, X fiche, Y favori, LB/RB changer d'onglet, Start mode canapé |

## Discord Rich Presence

1. Va sur [discord.com/developers/applications](https://discord.com/developers/applications) et crée une application nommée **Ludyssey**.
2. Copie son **Application ID**.
3. Colle-le dans Ludyssey → Réglages → Comptes.

## Développement

```powershell
npm install
npm start
.\release.ps1 -Build   # construit l'installeur dans dist\
.\release.ps1          # publie une nouvelle version (GitHub Releases)
```

Ludyssey (anciennement Hangar) est un projet indépendant, sans lien avec Valve, Epic Games, Riot Games, NVIDIA, AMD, Medal ou Microsoft. Les visuels des jeux appartiennent à leurs éditeurs.
