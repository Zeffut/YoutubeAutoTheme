# YouTube Auto Theme

> Extension Chrome qui synchronise le thème de **YouTube** avec celui de votre **système**, en temps réel.

<p align="center">
  <img src="icons/icon128.png" width="96" alt="YouTube Auto Theme" />
</p>

Quand votre Mac (ou Windows) passe en sombre, YouTube passe en sombre. Quand il
repasse en clair, YouTube repasse en clair. **Aucun rechargement.** **Aucune
permission.** **Aucune donnée collectée.**

## Installation

### Option 1 — Depuis une release (recommandé)

1. Téléchargez le ZIP depuis l'onglet [Releases](../../releases) et décompressez-le.
2. Ouvrez `chrome://extensions` et activez le **Mode développeur** (en haut à droite).
3. Cliquez **Charger l'extension non empaquetée** et sélectionnez le dossier décompressé.
4. Rechargez vos onglets YouTube. ✅

### Option 2 — Depuis le code source

```bash
git clone https://github.com/Zeffut/YoutubeAutoTheme.git
```

Puis suivez les étapes 2–4 ci-dessus en sélectionnant le dossier cloné.

## Fonctionnement

- Détecte le thème système via `prefers-color-scheme`.
- Pilote le **thème natif** de YouTube en posant l'attribut `dark` sur `<html>`.
- Un `MutationObserver` rétablit aussitôt le thème système si YouTube tente de
  l'écraser.
- Pas d'override possible depuis le menu YouTube : le thème système prime
  toujours.

## Développement

Aucune dépendance externe (Node.js requis uniquement pour les tests).

```bash
npm test            # suite de tests (13 tests)
npm run check       # vérification de la syntaxe
npm run build:icons # régénération des icônes
```

## Licence

MIT
