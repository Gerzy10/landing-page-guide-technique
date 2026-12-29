# Aplomb : architecture et contrat entre modules

Application en français (tutoiement) qui entraîne les ingénieurs en génie civil. Public principal :
Afrique francophone. HTML/JS simple, sans étape de compilation ni dépendance.

## Fichiers

| Fichier | Rôle |
|---|---|
| `app/index.html` | interface, moteur de jeu, comptes |
| `app/contenu.js`, `app/contenu-plus.js` | vocabulaire, conversation, écrit, calculs |
| `app/expert.js`, `app/recits-plus.js`, `app/afrique.js` | histoires, situations, estimations, expression |
| `app/complements.js` | compléments : écrit, calculs, estimations, conversation, situations, dialogues |
| `app/exploits.js`, `app/ingenieurs.js`, `app/horizons.js` | histoires : accomplissements, inventions, portraits, textes, futur (voir `docs/histoires.md`) |
| `app/dossiers.js` | dossiers approfondis, schémas et calculs (voir `docs/dossiers.md`) |
| `app/ecoute.js` | conversations à écouter |
| `app/audio/<id>.mp3` | voix, produites par `outils/generer_audio.py` |
| `serveur/` | API et base de données |

Scripts classiques chargés dans l'ordre : contenu, expert, afrique, ecoute, contenu-plus, recits-plus, exploits, ingenieurs, horizons, complements, dossiers, puis le moteur.
Les fichiers `-plus` complètent les tableaux existants (`VOCABULAIRE.push(...)`). Les id existants ne changent jamais.

## Niveaux

Chaque exercice porte `n`, de 1 à 5. L'indice d'une compétence va de 0 à 1000 (départ 200).

| n | Nom | Indice minimal | Attendu |
|---|---|---|---|
| 1 | Stagiaire | 0 | vocabulaire et réflexes de base |
| 2 | Junior | 300 | tâches courantes de chantier ou d'études |
| 3 | Confirmé | 500 | arbitrages, vérifications |
| 4 | Principal | 700 | cas à plusieurs contraintes, contrat, risque |
| 5 | Expert | 850 | subtilités, jugement, exceptions |

## API (même origine que l'application, JSON, préfixe `/api`)

Session par cookie `aplomb_session` (HttpOnly, SameSite=Lax, Secure en production). Erreur : `{ "erreur": "phrase en français", "champ"?: "email" }`.
`utilisateur` = `{ id, nom, email, metier, cree }`. `metier` ∈ `etudiant`, `chantier`, `etudes`, `controle`, `autre`.

| Requête | Corps | Réponse |
|---|---|---|
| GET `/api/sante` | | 200 `{ ok:true, service:"aplomb" }` |
| POST `/api/inscription` | `{ nom, email, motdepasse, metier }` | 201 `{ utilisateur }` ; 400 ; 409 si l'e-mail existe |
| POST `/api/connexion` | `{ email, motdepasse }` | 200 `{ utilisateur }` ; 401 ; 429 |
| POST `/api/deconnexion` | | 204 |
| GET `/api/moi` | | 200 `{ utilisateur }` ; 401 |
| GET `/api/progression` | | 200 `{ etat, version }` (`etat` null et `version` 0 si rien) |
| PUT `/api/progression` | `{ etat, version }` (version lue) | 200 `{ version }` ; 409 `{ etat, version }` si une autre a été enregistrée entre-temps |
| POST `/api/resultats` | `{ competence, reussies, total, indice }` | 201 |
| GET `/api/resultats?limite=50` | | 200 `{ resultats:[{ competence, reussies, total, indice, date }] }` |
| GET `/api/compte/export` | | 200 toutes les données de l'utilisateur |
| DELETE `/api/compte` | `{ motdepasse }` | 204 |

Précisions : l'inscription ouvre la session. Toute route qui exige une session répond 401 sans elle. `DELETE /api/compte` avec un
mauvais mot de passe : 403. Écritures en `application/json` (415 sinon), même origine (403 sinon). 429 avec `Retry-After`.

Mot de passe : 10 caractères au moins. `competence` ∈ `his eco sit est con mem mat ecr voc`.
`etat` est l'objet que l'application garde aussi dans `localStorage["aplomb-v1"]` :
`{ idx, jours, vu, der, no, rate, chrono, vit, profil }` (64 Ko au plus).

Sans serveur (page ouverte seule, hébergement statique), l'application marche entièrement en local et ne montre aucun
formulaire demandant un mot de passe.
