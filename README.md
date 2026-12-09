# Hangar

Un launcher unique pour tous les jeux du PC : Steam, Epic Games, Riot Games, Xbox / Microsoft Store, et n'importe quel `.exe` ajouté à la main.

## Lancer

```powershell
npm install
npm start
```

## Ce qui est détecté

| Source | Jeux installés | Jeux possédés pas installés | Comment |
|---|---|---|---|
| Steam | `steamapps/appmanifest_*.acf` sur toutes les bibliothèques | cache de la bibliothèque + `appinfo.vdf` (local), ou liste exacte avec une clé API Web Steam (Réglages) | `steam://rungameid/<id>`, `steam://install/<id>` |
| Epic | `ProgramData\Epic\...\Manifests\*.item` | `catcache.bin` si le launcher Epic l'a créé | `com.epicgames.launcher://apps/...` |
| Riot | `Metadata\<jeu>.live\*.product_settings.yaml` | tous les jeux Riot (gratuits) | `RiotClientServices.exe --launch-product=...` |
| Xbox | paquets Appx avec `MicrosoftGame.config` | — | `shell:AppsFolder\<PFN>!<App>` |
| Perso | bouton « Ajouter un jeu » (`.exe`, `.lnk`, `.url`, `.bat`) | — | lancement direct |

Réglages, favoris, jeux masqués et jaquettes perso : `%APPDATA%\hangar\hangar.json`.

## Raccourcis

- Double-clic ou Entrée : jouer / installer
- Clic droit : favori, jaquette perso, dossier du jeu, masquer
- Ctrl+F ou `/` : rechercher · F5 : rescanner

## Installeur et mises à jour

- `.\release.ps1 -Build` : construit `dist\Hangar-Setup-<version>.exe` sans rien publier.
- `.\release.ps1` : monte la version, pousse le code et publie une Release GitHub. Les Hangar installés la proposent via le bouton « Mettre à jour » (en bas de la barre latérale).

