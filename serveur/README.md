# Serveur d'Aplomb

Sert l'application (`app/`) et l'API décrite dans [`docs/architecture.md`](../docs/architecture.md).
Node 22.13 ou plus récent, base SQLite intégrée, aucune dépendance à installer.

## Lancer

```sh
cd serveur
npm start            # http://localhost:8080
```

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `8080` | port d'écoute |
| `APLOMB_BD` | `serveur/donnees/aplomb.db` | fichier de la base |
| `APLOMB_PROD` | vide | `1` : cookie `Secure` et en-tête HSTS. Exige HTTPS. |
| `APLOMB_PROXY` | `0` | nombre de proxys de confiance devant le serveur, pour lire l'adresse du client dans `X-Forwarded-For` |

## Tester

```sh
npm test
```

Chaque test démarre son propre serveur, sur un port libre et une base temporaire.

## Organisation

| Fichier | Rôle |
|---|---|
| `index.js` | configuration, démarrage, arrêt |
| `lib/application.js` | serveur HTTP, journal, erreurs |
| `lib/api.js` | routes de l'API et seuils de limitation (`LIMITES`) |
| `lib/validation.js` | contrôle des entrées |
| `lib/securite.js` | scrypt, jetons, limitation, origine, CSP |
| `lib/statique.js` | fichiers de `app/`, requêtes Range |
| `lib/bd.js`, `migrations/` | base et migrations numérotées, appliquées au démarrage |

Pour changer le schéma, ajoute `migrations/002-….sql` ; ne modifie jamais une migration déjà livrée.

## Déployer

Depuis la racine du dépôt :

```sh
docker build -f serveur/Dockerfile -t aplomb .
docker run -d --name aplomb --restart unless-stopped \
  -p 127.0.0.1:8080:8080 -v aplomb-donnees:/donnees -e APLOMB_PROXY=1 aplomb
```

Le conteneur se place derrière un proxy HTTPS (Caddy, Nginx…) qui :

- transmet l'en-tête `Host` d'origine, sinon toutes les écritures sont refusées (403) ;
- ajoute l'adresse du client à `X-Forwarded-For`.

`APLOMB_PROXY` doit être le nombre exact de proxys. Trop grand, un client peut inventer son adresse et contourner la
limitation. Trop petit, tous les visiteurs partagent le même compteur.

Prévois un seul processus serveur : les compteurs de tentatives sont en mémoire et repartent de zéro au redémarrage.
Le volume doit être un disque local, pas un partage réseau.

## Sauvegarder la base

La copie peut se faire pendant que le serveur tourne. Ne copie pas le fichier `.db` à la main : les dernières écritures
sont dans le fichier `-wal`.

```sh
npm run sauvegarder -- /chemin/aplomb-2026-01-31.db
# avec Docker
docker exec aplomb node serveur/sauvegarder.js /donnees/copie.db
docker cp aplomb:/donnees/copie.db . && docker exec aplomb rm /donnees/copie.db
```

Pour restaurer : arrête le serveur, remplace le fichier de la base, supprime `aplomb.db-wal` et `aplomb.db-shm`, relance.
Les copies contiennent des données personnelles : garde-les chiffrées, hors du serveur, et efface les anciennes.

## Avant une ouverture au public

- **HTTPS** obligatoire, avec `APLOMB_PROD=1`. Sans lui, les mots de passe circulent en clair.
- **E-mail de vérification** : aujourd'hui, on peut s'inscrire avec l'adresse de quelqu'un d'autre.
- **Réinitialisation du mot de passe** : un mot de passe oublié est un compte perdu. Il n'y a pas non plus de
  changement de mot de passe ni de fermeture des autres sessions.
- **Mentions légales et politique de confidentialité** : responsable, finalités, durée de conservation, droits, hébergeur.
  Selon les pays, une déclaration est à faire auprès de l'autorité de protection des données (ARTCI en Côte d'Ivoire,
  CDP au Sénégal, CNIL en France…). L'export et la suppression du compte existent déjà dans l'API.
- **Conservation** : décider quand effacer les comptes inactifs.
- **Exploitation** : sauvegardes automatiques testées, surveillance de `/api/sante`, mises à jour de Node.

Limites connues : l'inscription répond 409 si l'adresse a déjà un compte, ce qui permet de tester une adresse (freiné par
la limitation) ; la CSP admet les scripts en ligne parce que l'application est écrite ainsi ; un tiers peut bloquer un
temps la connexion à un compte en multipliant les essais depuis plusieurs adresses.
