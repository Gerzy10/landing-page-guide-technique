// Contenu des exercices. Pour enrichir l'application, ajoute des lignes ici.
// n = niveau (1 à 5). Ne change pas les id existants : la progression y est liée.

// Vocabulaire : définition, bonne réponse, trois leurres, explication
const VOCABULAIRE = [
  { id:"v1", n:1, q:"Augmentation du volume d'un sol une fois extrait.", ok:"Foisonnement", non:["Tassement","Compactage","Ressuage"], why:"Un déblai occupe plus de place dans la benne qu'en place : c'est le coefficient de foisonnement qui dimensionne le transport." },
  { id:"v2", n:1, q:"Distance entre la surface du béton et l'armature la plus proche.", ok:"Enrobage", non:["Recouvrement","Ancrage","Espacement"], why:"L'enrobage protège l'acier de la corrosion et du feu." },
  { id:"v3", n:1, q:"Couche de chaussée placée entre la fondation et le revêtement.", ok:"Couche de base", non:["Couche de forme","Couche d'accrochage","Arase"], why:"De bas en haut : couche de forme, fondation, base, revêtement." },
  { id:"v4", n:1, q:"Protection du béton jeune contre la perte d'eau.", ok:"Cure", non:["Prise","Ségrégation","Décoffrage"], why:"Arrosage, bâche humide ou produit de cure évitent la dessiccation et la fissuration." },
  { id:"v5", n:1, q:"Élément porteur horizontal placé au-dessus d'une ouverture.", ok:"Linteau", non:["Acrotère","Longrine","Radier"], why:"Le linteau reporte les charges de part et d'autre de la porte ou de la fenêtre." },
  { id:"v6", n:1, q:"Essai de consistance du béton frais avec un moule tronconique.", ok:"Cône d'Abrams", non:["Essai Proctor","Essai Los Angeles","Essai CBR"], why:"On mesure l'affaissement du béton après retrait du cône." },
  { id:"v7", n:1, q:"Acte qui modifie les clauses d'un marché déjà signé.", ok:"Avenant", non:["Attachement","Mise en demeure","Procès-verbal"], why:"L'avenant est signé par les deux parties, contrairement à un ordre de service." },
  { id:"v8", n:2, q:"Remontée d'eau à la surface du béton frais.", ok:"Ressuage", non:["Fluage","Retrait","Carbonatation"], why:"Les grains solides descendent, l'eau remonte. Trop de ressuage fragilise la surface." },
  { id:"v9", n:2, q:"Essai qui fixe la teneur en eau optimale de compactage d'un sol.", ok:"Essai Proctor", non:["Essai CBR","Essai à la plaque","Limites d'Atterberg"], why:"Il donne le couple teneur en eau optimale et densité sèche maximale." },
  { id:"v10", n:2, q:"Longueur sur laquelle deux barres se chevauchent pour transmettre l'effort.", ok:"Recouvrement", non:["Enrobage","Crosse","Façonnage"], why:"L'effort passe d'une barre à l'autre par adhérence avec le béton." },
  { id:"v11", n:2, q:"Inclinaison transversale donnée à la chaussée dans un virage.", ok:"Dévers", non:["Déclivité","Fruit","Tirant d'air"], why:"Le dévers compense une partie de la force centrifuge et évacue l'eau." },
  { id:"v12", n:2, q:"Relevé contradictoire des quantités réellement exécutées.", ok:"Attachement", non:["Avant-métré","Ordre de service","Avenant"], why:"L'attachement signé sert de base au décompte." },
  { id:"v13", n:2, q:"Plans de l'ouvrage tel qu'il a réellement été construit.", ok:"Plans de récolement", non:["Plans d'exécution","Avant-projet sommaire","Plans de coffrage"], why:"Ils sont remis en fin de chantier et servent à l'exploitation." },
  { id:"v14", n:2, q:"Poutre au niveau du sol qui relie des fondations.", ok:"Longrine", non:["Linteau","Panne","Acrotère"], why:"Elle porte aussi les murs entre les massifs ou les semelles isolées." },
  { id:"v15", n:3, q:"Déformation différée du béton sous une charge maintenue constante.", ok:"Fluage", non:["Retrait","Relaxation","Écrouissage"], why:"Le retrait, lui, se produit même sans charge." },
  { id:"v16", n:3, q:"Perte de tension d'un acier maintenu à longueur constante.", ok:"Relaxation", non:["Fluage","Striction","Flambement"], why:"Elle compte dans les pertes de précontrainte différées." },
  { id:"v17", n:3, q:"Effort d'un sol qui tasse et entraîne le pieu vers le bas.", ok:"Frottement négatif", non:["Effort de pointe","Butée","Sous-pression"], why:"Il s'ajoute aux charges du pieu, au lieu de le porter." },
  { id:"v18", n:3, q:"Effort des terres sur un mur qui s'en écarte légèrement.", ok:"Poussée active", non:["Butée","Sous-pression","Effort de pointe"], why:"La butée se mobilise au contraire quand le mur avance vers le sol." },
  { id:"v19", n:3, q:"Érosion interne qui creuse un conduit dans une digue.", ok:"Renard hydraulique", non:["Liquéfaction","Consolidation","Batillage"], why:"L'écoulement entraîne les particules et progresse vers l'amont, jusqu'à la rupture." },
  { id:"v20", n:3, q:"Rapport entre la résistance au poinçonnement d'un sol et celle d'un matériau de référence.", ok:"Indice CBR", non:["Indice de plasticité","Équivalent de sable","Module pressiométrique"], why:"Le CBR sert à classer la portance des plateformes routières." },
];

// Conversation : situation, meilleure réponse, deux réponses moins bonnes, explication
const CONVERSATION = [
  { id:"c1", n:1, q:"En réunion, le maître d'ouvrage demande : « Serez-vous prêts vendredi ? » Il te manque un essai.", ok:"Pas encore certain : il manque un essai. Je vous confirme jeudi à midi.", non:["Oui, normalement ça devrait aller, on fait vraiment le maximum de notre côté.","Ça dépend du laboratoire, ce n'est pas de notre ressort."], why:"Tu dis l'état réel, la cause et le moment où il aura sa réponse." },
  { id:"c2", n:1, q:"Un ouvrier travaille en hauteur sans harnais. Que dis-tu en premier ?", ok:"Arrête-toi et descends calmement. On règle le harnais avant de reprendre.", non:["Fais attention là-haut, et pense à prendre ton harnais demain.","Qui t'a laissé monter comme ça ? Je vais faire un rapport sur toute l'équipe !"], why:"Le danger d'abord : arrêt immédiat, consigne claire, sans humilier." },
  { id:"c3", n:1, q:"Tu n'as pas compris une consigne du chef de mission.", ok:"Je reformule : on purge 50 cm entre les deux profils, c'est bien cela ?", non:["D'accord, c'est noté, on s'en occupe tout de suite.","Votre consigne n'est pas claire du tout, envoyez-moi plutôt un courrier."], why:"Reformuler révèle le malentendu avant que la pelle ne creuse." },
  { id:"c4", n:1, q:"Un riverain se plaint de la poussière du chantier.", ok:"Vous avez raison d'en parler. Je vérifie l'arrosage et je repasse ce soir.", non:["C'est un chantier, monsieur. La poussière est inévitable, il faut patienter un peu.","Il faut écrire à la mairie, nous n'y pouvons rien ici."], why:"Reconnaître la gêne, annoncer une action, donner une échéance." },
  { id:"c5", n:2, q:"L'entreprise veut couler alors que le ferraillage n'est pas réceptionné.", ok:"On ne coule pas avant réception. Je peux contrôler à 14 h si tout est en place.", non:["Allez-y pour cette fois, on régularisera le PV après.","C'est interdit par le CCTP, vous devriez le savoir. Je le note dans mon rapport."], why:"Ferme sur la règle, utile sur la solution. Après coulage, plus rien n'est vérifiable." },
  { id:"c6", n:2, q:"Tu annonces un retard de deux semaines au client.", ok:"Nous aurons deux semaines de retard, dues aux pluies. Voici comment en rattraper une.", non:["Avec la météo, les livraisons et le reste, le planning est un peu tendu.","Le retard vient surtout des validations tardives de votre côté."], why:"Le fait d'abord, chiffré, puis la cause, puis le plan." },
  { id:"c7", n:2, q:"Un collègue propose une variante qui te paraît sous-dimensionnée.", ok:"Quelles charges as-tu retenues ? Je trouve un moment plus élevé que le tien.", non:["Ça ne tiendra jamais, on voit au premier coup d'œil que la section est trop faible.","Pourquoi pas, c'est toi qui signes la note de calcul."], why:"Interroger l'hypothèse permet de trancher sur des chiffres, pas sur des personnes." },
  { id:"c8", n:2, q:"Un élu te demande ce qu'est un géotextile.", ok:"Un tissu qui sépare le sol mou des graviers, pour que la route ne s'enfonce pas.", non:["Une nappe non tissée aiguilletée, à fonction de séparation, de filtration et de drainage.","C'est un produit technique, l'entreprise maîtrise parfaitement."], why:"Une image et une utilité : l'interlocuteur peut le réexpliquer." },
  { id:"c9", n:3, q:"L'entreprise réclame un prix nouveau pour des travaux que tu juges inclus.", ok:"Montrez-moi l'article que vous estimez non couvert. Je vous réponds par écrit.", non:["C'est non : tout est inclus, votre demande est abusive.","On peut couper la poire en deux et avancer."], why:"Tu ramènes au contrat, sans refuser d'avance ni engager le maître d'ouvrage." },
  { id:"c11", n:3, q:"En soutenance, un évaluateur pose une question dont tu ignores la réponse.", ok:"Je n'ai pas ce chiffre ici. Je peux vous dire comment nous l'établirons.", non:["C'est une bonne question, notre expérience parle pour nous.","De mémoire, ce doit être autour de 40 %, à peu près."], why:"Un chiffre inventé ruine la confiance ; une méthode claire la construit." },
  { id:"c12", n:3, q:"Deux chefs d'équipe se disputent la grue devant toi.", ok:"Dites-moi chacun votre levage et son heure limite. Je tranche ensuite.", non:["Débrouillez-vous entre vous, je ne veux pas de problème.","Le premier arrivé garde la grue, l'autre attendra son tour demain matin."], why:"Tu fais parler des besoins et des délais, puis tu décides." },
];

// Écrit : phrase, mot fautif (tel qu'écrit dans la phrase, une seule fois), correction, règle
const ECRIT = [
  { id:"e1", n:1, q:"L'entreprise à livré les granulats ce matin.", mot:"à", ok:"a", why:"« a livré » : verbe avoir, sans accent. On peut dire « avait livré »." },
  { id:"e2", n:1, q:"Le béton doit être vibrer par couches successives.", mot:"vibrer", ok:"vibré", why:"Après « être », participe passé : « vendu », donc « vibré »." },
  { id:"e3", n:1, q:"La mission de contrôle et chargée de valider les essais.", mot:"et", ok:"est", why:"« était chargée » fonctionne : c'est le verbe être." },
  { id:"e6", n:2, q:"Le retard est du aux fortes intempéries de juin.", mot:"du", ok:"dû", why:"Participe passé de devoir : accent au masculin singulier seulement (dû, due, dus, dues)." },
  { id:"e7", n:2, q:"Les essais ont étés interrompus par la pluie.", mot:"étés", ok:"été", why:"« été » est toujours invariable." },
  { id:"e8", n:2, q:"La couche de base présente des épaisseures insuffisantes.", mot:"épaisseures", ok:"épaisseurs", why:"Épaisseur, largeur, longueur, hauteur : pas de e final." },
  { id:"e9", n:2, q:"Les plans ci-joint annulent et remplacent la version précédente.", mot:"ci-joint", ok:"ci-joints", why:"Placé après le nom, « ci-joint » s'accorde." },
  { id:"e10", n:2, q:"Les armatures doivent être propres et exempts de graisse.", mot:"exempts", ok:"exemptes", why:"Accord avec « armatures », féminin pluriel." },
  { id:"e11", n:2, q:"Le coffrage a été retiré prématurement par l'équipe.", mot:"prématurement", ok:"prématurément", why:"De « prématuré » : l'adverbe garde l'accent." },
  { id:"e12", n:3, q:"Les quantités que nous avons mesuré figurent en annexe.", mot:"mesuré", ok:"mesurées", why:"Le complément « que » (les quantités) précède le verbe : on accorde." },
  { id:"e13", n:3, q:"Nous vous serions gré de nous transmettre le planning.", mot:"serions", ok:"saurions", why:"L'expression est « savoir gré », pas « être gré »." },
  { id:"e14", n:3, q:"Cette solution permet de palier le manque de granulats.", mot:"palier", ok:"pallier", why:"Le verbe pallier prend deux l ; le palier est dans l'escalier. On écrit « pallier quelque chose », sans « à »." },
  { id:"e15", n:3, q:"Quelque soit la cause du retard, un courrier est exigé.", mot:"Quelque", ok:"Quelle que", why:"Devant « soit », en deux mots, accordé avec « la cause »." },
  { id:"e16", n:3, q:"Les travaux débuteront dès que l'accès sera libre, quant bien même il pleuvrait.", mot:"quant", ok:"quand", why:"« quand bien même » s'écrit avec un d ; « quant » est toujours suivi de « à »." },
];

// Mémoire : des carnets de nature différente. cols = [repère, objet, valeur], tirés au hasard ; {} reçoit l'objet ou le repère.
const RELEVES = [
  { titre:"Tournée d'inspection de la route", q:["Quel constat au {} ?","Quelle longueur pour « {} » ?","Où se trouve « {} » ?"], cols:[
    ["PK 1+150","PK 2+400","PK 3+875","PK 5+250","PK 6+600","PK 8+325","PK 9+700","PK 11+050","PK 12+475"],
    ["nid-de-poule","fissure longitudinale","caniveau obstrué","affaissement","dalle cassée","ornière","rive épaufrée","talus érodé","joint ouvert","accotement creusé"],
    ["0,40 m","0,65 m","0,90 m","1,20 m","1,80 m","2,50 m","3,10 m","4,20 m","5,60 m"]] },
  { titre:"Livraisons de demain", q:["Que livre-t-on à {} ?","Où décharge-t-on « {} » ?","À quelle heure arrive « {} » ?"], cols:[
    ["7 h 15","8 h 30","9 h 45","11 h 00","12 h 10","14 h 20","15 h 40","16 h 50"],
    ["ciment","sable","aciers","buses","coffrages","gravier","géotextile","pavés","tuyaux"],
    ["portail nord","portail sud","quai 1","quai 2","dépôt","parking","cour","aire de tri"]] },
  { titre:"Campagne de sondages", q:["Quel terrain au {} ?","À quelle profondeur trouve-t-on « {} » ?","Quel sondage a rencontré « {} » ?"], cols:[
    ["sondage S1","sondage S2","sondage S3","sondage S4","sondage S5","sondage S6","sondage S7","sondage S8"],
    ["argile molle","sable fin","latérite","rocher altéré","vase","gravier propre","limon","marne"],
    ["1,20 m","2,40 m","3,50 m","4,80 m","6,00 m","7,30 m","9,10 m","12,50 m"]] },
  { titre:"Coulages de la semaine", q:["Quand a-t-on coulé « {} » ?","Quel béton a été livré {} ?","Quel ouvrage a été coulé {} ?"], cols:[
    ["voile nord","radier","poteau P4","longrine L2","dalle haute","escalier","acrotère","semelle S6"],
    ["lundi matin","lundi soir","mardi matin","mardi soir","mercredi matin","jeudi matin","jeudi soir","vendredi matin"],
    ["C20, 9 m³","C25, 6 m³","C25, 14 m³","C30, 8 m³","C30, 21 m³","C35, 5 m³","C35, 17 m³","C40, 11 m³"]] },
  { titre:"Équipes sur le site", q:["Quelle tâche dirige {} ?","Dans quelle zone se fait « {} » ?","Qui dirige « {} » ?"], cols:[
    ["Awa","Koffi","Mariam","Serge","Ibrahim","Chantal","Moussa","Nadia"],
    ["ferraillage","coffrage","maçonnerie","étanchéité","terrassement","peinture","plomberie","carrelage"],
    ["bloc A","bloc B","cour sud","toiture","sous-sol","hall","entrée nord","atelier"]] },
];

// Maths : chaque fonction tire un énoncé. r = réponse, u = unité, tol = tolérance relative
const al = (min, max, pas = 1) => +(min + pas * Math.floor(Math.random() * ((max - min) / pas + 1.0001))).toFixed(4);
const pris = t => t[Math.floor(Math.random() * t.length)];
const fr = x => (+x.toFixed(3)).toLocaleString("fr-FR");
const CALCULS = [
  { id:"m1", n:1, f(){ const L=al(4,20), l=al(3,10), e=pris([10,15,20]); return { q:`Dalle de ${L} m × ${l} m, épaisseur ${e} cm. Volume de béton ?`, r:L*l*e/100, u:"m³", why:`${L} × ${l} × ${fr(e/100)} = ${fr(L*l*e/100)} m³` }; } },
  { id:"m2", n:1, f(){ const L=al(20,200,10), p=pris([1,1.5,2,2.5,3]); return { q:`Caniveau de ${L} m, pente ${fr(p)} %. Dénivelé total ?`, r:L*p, u:"cm", why:`${L} m × ${fr(p)} % = ${fr(L*p/100)} m, soit ${fr(L*p)} cm` }; } },
  { id:"m3", n:1, f(){ const V=al(2,12), d=pris([300,350,400]); return { q:`${V} m³ de béton dosé à ${d} kg/m³. Combien de sacs de 50 kg ?`, r:V*d/50, u:"sacs", why:`${V} × ${d} = ${fr(V*d)} kg, divisés par 50 = ${fr(V*d/50)} sacs` }; } },
  { id:"m4", n:1, f(){ const M=al(20,200,10), p=pris([15,25,30,40,60]); return { q:`Marché de ${M} millions, avancement ${p} %. Montant exécuté ?`, r:M*p/100, u:"millions", why:`${M} × ${fr(p/100)} = ${fr(M*p/100)} millions` }; } },
  { id:"m5", n:2, f(){ const V=al(100,900,50), f=pris([1.2,1.25,1.3]); return { q:`Déblai de ${V} m³ en place, coefficient de foisonnement ${fr(f)}. Volume à transporter ?`, r:V*f, u:"m³", why:`${V} × ${fr(f)} = ${fr(V*f)} m³` }; } },
  { id:"m6", n:2, f(){ const n=al(12,60), c=pris([10,12,15,20]); return { q:`${n*c} m³ foisonnés à évacuer, bennes de ${c} m³. Combien de rotations ?`, r:n, u:"rotations", tol:0, why:`${n*c} ÷ ${c} = ${n} rotations` }; } },
  { id:"m7", n:2, f(){ const C=al(300,400,10), k=pris([.45,.5,.55,.6]); return { q:`Rapport E/C de ${fr(k)}, ${C} kg de ciment par m³. Eau par m³ ?`, r:C*k, u:"litres", why:`${C} × ${fr(k)} = ${fr(C*k)} litres` }; } },
  { id:"m8", n:2, f(){ const L=al(200,900,50), l=pris([6,7,8]), e=pris([15,20,25]); return { q:`Couche de base : ${L} m de long, ${l} m de large, ${e} cm d'épaisseur. Volume compacté ?`, r:L*l*e/100, u:"m³", why:`${L} × ${l} × ${fr(e/100)} = ${fr(L*l*e/100)} m³` }; } },
  { id:"m9", n:3, f(){ const o=pris([1.9,2,2.1,2.2]), k=al(90,99); const d=+(o*k/100).toFixed(2); return { q:`Densité sèche mesurée ${fr(d)}, optimum Proctor ${fr(o)}. Taux de compactage ?`, r:d/o*100, u:"%", tol:.006, why:`${fr(d)} ÷ ${fr(o)} = ${(d/o*100).toFixed(1).replace(".",",")} %` }; } },
  { id:"m10", n:3, f(){ const c=pris([20,25,30,40]), s=pris([4,5,6,8,10]); return { q:`Poteau carré de ${c} cm de côté, contrainte moyenne ${s} MPa. Effort normal ?`, r:c*c*s/10, u:"kN", why:`${c*c} cm² × ${s} MPa ÷ 10 = ${fr(c*c*s/10)} kN` }; } },
  { id:"m11", n:3, f(){ const d=pris([8,10,12,14,16,20]), L=al(50,300,50); const r=d*d/162*L; return { q:`${L} m de barres HA${d}. Masse approximative ?`, r, u:"kg", tol:.05, why:`d²/162 = ${(d*d/162).toFixed(2).replace(".",",")} kg/m, × ${L} m ≈ ${Math.round(r)} kg (tolérance 5 %)` }; } },
  { id:"m12", n:3, f(){ const q=al(10,40,2), L=al(4,8); return { q:`Poutre sur deux appuis simples, portée ${L} m, charge répartie ${q} kN/m. Moment maximal ?`, r:q*L*L/8, u:"kN·m", why:`qL²/8 = ${q} × ${L*L} ÷ 8 = ${fr(q*L*L/8)} kN·m` }; } },
];
