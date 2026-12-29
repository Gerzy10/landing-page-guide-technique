# Écrire une histoire pour Aplomb

Objet ajouté par `HISTOIRES.push(...)` :

```js
{ id:"g1", th:"acc", an:1869, titre:"…", lieu:"Suez, Égypte, 1859 à 1869", src:"https://…",
  recit:["…","…","…"], lecon:"…",
  qs:[["Question ?","Bonne réponse",["Leurre","Leurre","Leurre"],"Explication."], …, …] }
```

- `th` (collection) : `acc` grands accomplissements, `inv` grandes inventions, `ing` grands ingénieurs,
  `txt` textes qui ont changé le métier, `fut` présent et futur, `lec` leçons d'accidents. `af:true` si l'histoire se passe en Afrique.
- `an` : année entière qui place l'histoire sur la frise (négative avant notre ère). Pour un projet à venir, l'année visée ou l'année en cours.
- `recit` : exactement 3 paragraphes, 110 à 160 mots en tout. Un début qui accroche, un problème, une idée, un effet. Une scène ou un détail concret
  plutôt que des adjectifs. Le texte est lu par une voix de synthèse : phrases courtes, pas de sigle, de symbole ni de parenthèse.
- `lecon` : une ou deux phrases que l'ingénieur peut appliquer lundi matin.
- `qs` : 3 questions, chacune avec 4 choix distincts. La réponse des deux premières se trouve dans le récit ; la troisième transpose la leçon à un cas
  de chantier ou d'études. Leurres plausibles et de longueur comparable : la bonne réponse n'est la plus longue qu'une fois sur quatre environ.
- Tutoiement, pas de tiret cadratin, guillemets « », français correct.

Faits : chaque date, chiffre, nom et lien de cause doit apparaître dans au moins un résultat de recherche fiable ; les chiffres marquants dans deux.
En cas de désaccord, fourchette ou omission. Une légende se présente comme une légende. `src` est une page réellement trouvée, si possible institution,
musée, société d'ingénieurs ou revue plutôt que Wikipédia. Un projet futur se dit au conditionnel ou « est prévu », avec la date de l'information.
