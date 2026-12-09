<div align="center">

<img src="build/icon.png" width="96" alt="">

# Hangar

**Tous tes jeux PC au même endroit. Steam, Epic, Riot, Xbox et le reste, sans ouvrir cinq launchers.**

[**⤓ Télécharger pour Windows**](https://github.com/linor240/hangar/releases/latest)

<img src="docs/accueil.png" alt="Accueil de Hangar" width="900">

</div>

## Pourquoi Hangar

- **Zéro réglage.** Au premier lancement, Hangar trouve tout seul tes jeux installés et ceux de tes bibliothèques.
- **Plus rapide que n'importe quel launcher.** `Ctrl+Alt+Espace` n'importe où dans Windows, tu tapes « val », Entrée : VALORANT se lance.
- **Ton vrai temps de jeu.** Hangar compte le temps passé sur chaque jeu, quel que soit son launcher, et en fait un récap.
- **Une raison de l'ouvrir chaque jour.** Jeux gratuits Epic de la semaine, actus de tes jeux, promos de ta liste de souhaits Steam.
- **Mode jeu.** Pendant une partie, Windows passe en performances et les applis que tu choisis se ferment. Tout revient à la fin.
- **Mode canapé.** Plein écran et navigation à la manette.
- **Discord.** Ton statut affiche le jeu en cours, « lancé depuis Hangar ».
- **Mise à jour en un clic**, directement depuis l'app.

<table>
<tr>
<td><img src="docs/bibliotheque.png" alt="Bibliothèque"></td>
<td><img src="docs/stats.png" alt="Récap du temps de jeu"></td>
</tr>
<tr>
<td align="center">Toute ta bibliothèque, filtrée par launcher</td>
<td align="center">Ton récap de la semaine, du mois, de l'année</td>
</tr>
</table>

<div align="center"><img src="docs/lancement-rapide.png" width="560" alt="Lancement rapide"><br>Le lancement rapide, depuis n'importe où dans Windows</div>

## Installer

1. Télécharge `Hangar-Setup-x.y.z.exe` depuis la [dernière version](https://github.com/linor240/hangar/releases/latest).
2. Lance-le. Windows SmartScreen peut afficher un avertissement, car l'exe n'est pas signé : « Informations complémentaires » → « Exécuter quand même ».
3. C'est tout. Les mises à jour se font ensuite depuis le bouton en bas à gauche de l'app.

## Ce que Hangar détecte

| Source | Jeux installés | Jeux possédés mais pas installés |
|---|---|---|
| Steam | toutes tes bibliothèques Steam | ta bibliothèque Steam (lue localement), ou la liste exacte avec une clé API Web Steam |
| Epic Games | oui | si le launcher Epic a mis son catalogue en cache |
| Riot Games | VALORANT, League of Legends, Legends of Runeterra, 2XKO | tous (ils sont gratuits) |
| Xbox / Microsoft Store | oui | — |
| N'importe quel jeu | bouton « Ajouter » (`.exe`, raccourci, `.url`) | — |

Hangar lance chaque jeu **par son propre launcher**, ce qui garde les mises à jour, les succès et les anti-triche (Vanguard, EAC…).

## Raccourcis

| Touche | Action |
|---|---|
| `Ctrl+Alt+Espace` (réglable) | lancement rapide, depuis n'importe où |
| `1` `2` `3` | Accueil, Jeux, Stats |
| `Ctrl+F` ou `/` | rechercher |
| Entrée / double-clic | jouer |
| Clic droit | favori, jaquette perso, dossier, masquer |
| `F11` | mode canapé |
| `F5` | rescanner |
| Manette | stick ou croix pour naviguer, A jouer, B retour, X fiche, Y favori, LB/RB changer d'onglet, Start mode canapé |

## Discord Rich Presence

1. Va sur [discord.com/developers/applications](https://discord.com/developers/applications) et crée une application nommée **Hangar**.
2. Copie son **Application ID**.
3. Colle-le dans Hangar → Réglages → Comptes.

## Vie privée

Tout reste sur ton PC : réglages, temps de jeu et jaquettes sont dans `%APPDATA%\hangar`. Hangar ne contacte que des services publics : catalogue Steam, actus Steam, offres Epic, images Riot, et GitHub pour les mises à jour.

## Développement

```powershell
npm install
npm start
.\release.ps1 -Build   # construit l'installeur dans dist\
.\release.ps1          # publie une nouvelle version (GitHub Releases)
```

Hangar est un projet de fan indépendant, sans lien avec Valve, Epic Games, Riot Games ou Microsoft. Les visuels des jeux appartiennent à leurs éditeurs.
