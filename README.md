# landing-page-guide-technique

Page de vente du guide **« Gagner au technique »** (UrbanFlow Académie).

Un seul fichier, `index.html`, autonome : il suffit de l'héberger tel quel
(GitHub Pages, Netlify, Vercel ou tout hébergement web).

## Réglages

En fin de fichier, le bloc `CONFIG` regroupe ce qui change le plus souvent :

| Champ          | Rôle                                                        |
| -------------- | ----------------------------------------------------------- |
| `prix`         | Prix affiché (actuellement le prix promotionnel)            |
| `prixBarre`    | Prix initial barré ; `""` pour ne plus afficher la promo     |
| `lienPaiement` | Lien de la boutique de paiement                             |
| `lienExtrait`  | Lien de téléchargement de l'extrait gratuit                 |
| `whatsapp`     | Numéro international sans `+` ni espaces                    |
| `email`        | Adresse de contact                                          |

Un champ vide masque l'élément correspondant ; les boutons renvoient alors
vers la section Contact.

## Publier avec GitHub Pages

Settings → Pages → Source : « Deploy from a branch », branche `main`, dossier `/ (root)`.

## Application « Aplomb » (prototype)

`app/` contient un prototype pour devenir expert en génie civil : histoires
d'ouvrages, situations de chantier, estimations rapides, expression, vocabulaire,
écrit, maths et mémoire. Ouvrir
`app/index.html` ; aucune installation nécessaire.

Les exercices sont dans `app/contenu.js`, `app/expert.js` et
`app/afrique.js` (histoires d'ouvrages africains) : ajouter une ligne suffit pour ajouter
une question. La progression est enregistrée dans le navigateur de l'utilisateur.

Les dossiers approfondis (ponts, routes, barrages, grands travaux) sont dans
`app/dossiers.js` ; leur format est décrit dans `docs/dossiers.md`.

Les conversations à écouter sont dans `app/ecoute.js`. Les voix (`app/audio/*.mp3`)
sont produites par `outils/generer_audio.py`, à relancer quand un texte change.
Voix : corpus SIWIS (CC BY 4.0) et UPMC Pierre (CC BY-SA 4.0), à créditer.

### Contenu, comptes et tests

- `app/contenu-plus.js` et `app/recits-plus.js` complètent les fichiers ci-dessus. Chaque exercice porte un niveau `n`
  de 1 (Stagiaire) à 5 (Expert). Les id existants ne changent jamais.
- `serveur/` contient la base de données et l'API (inscription, connexion, progression). Lancer : `cd serveur && npm start`,
  puis ouvrir http://localhost:8080. Mise en ligne : `serveur/README.md`.
- Ouverte sans ce serveur (fichier local, GitHub Pages), l'application marche sans compte et garde la progression sur l'appareil.
- Tests : `cd serveur && npm test` pour l'API, `node tests/lancer.js` pour l'ensemble (demande Playwright et ffprobe).
- Architecture et contrat de l'API : `docs/architecture.md`.
