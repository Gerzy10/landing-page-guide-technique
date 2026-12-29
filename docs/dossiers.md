# Écrire un dossier pour Aplomb

Un dossier explique un ouvrage, ou une méthode, en 450 à 650 mots. L'histoire d'une minute donne envie ; le dossier apprend le métier.
Il vit dans `app/dossiers.js`, ajouté par `DOSSIERS.push(...)` :

```js
{ id:"d18", cat:"pont", titre:"…", lieu:"…", lie:["h1"], src:["https://…", …],
  recit:[S_("Titre de section", ["paragraphe","paragraphe"], F_(200, `…svg…`), "légende"), …],
  calc:{ q:"énoncé", l:["étape","étape"], r:"ce que le résultat veut dire" },
  lecon:"…", qs:[["Question ?","Bonne réponse",["Leurre","Leurre","Leurre"],"Explication."], ×5] }
```

- `cat` : `pont`, `route`, `barrage`, `travaux`. `lie` : histoires d'une minute proposées à la fin.
- `recit` : cinq sections, dont une seule avec un schéma. Le problème, le choix technique, le chantier, les limites, ce que l'on en fait aujourd'hui.
- Le texte est lu par la voix : pas de symbole, de sigle ni de parenthèse. Les formules vont dans `calc`, qui n'est pas lu.
- Schéma : 360 de large, texte de 13, encre `#14203A`, traction ou eau en bleu, poussée ou danger en rouge. Un schéma simplifié le dit dans sa légende.
- `calc` : un ordre de grandeur refait à la main, dont le résultat éclaire le dossier. Si les nombres sont inventés, l'écrire.
- Faits : un chiffre non retrouvé dans une source fiable n'entre pas. En cas de désaccord, « environ », « selon les sources », ou rien.
- Après modification du texte : `python outils/generer_audio.py DOSSIER_VOIX d18`.
