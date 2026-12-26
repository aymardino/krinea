Ce guide suit une revue du premier import jusqu'au diagramme PRISMA. Chaque section indique l'onglet de la revue où se fait le travail : Données, Tri, Texte intégral, Extraction, PRISMA, Exports et Paramètres.

## Avant de commencer

**Une revue, un projet.** Créez une revue depuis votre tableau de bord, puis ouvrez les **Paramètres** :

- **Général** : le titre et la **question de recherche**. Rédigez-la tôt : l'IA la lit.
- **Critères de tri** : critères d'inclusion, critères d'exclusion et liste des motifs d'exclusion (un par ligne), ainsi que les mots-clés surlignés en vert et en rouge.
- **Équipe** : invitez des personnes par e-mail et donnez un rôle à chacune, choisissez combien de relecteurs doivent trier chaque référence (la question est aussi posée à la création de la revue), et activez ou non le mode aveugle.
- **IA** : le fournisseur et les modèles utilisés pour les suggestions et l'extraction (Google Gemini par défaut, avec `gemini-3.8-flash`).

**Les rôles.**

- *Propriétaire* et *Admin* modifient les paramètres, les critères, les mots-clés et les fichiers, et résolvent les conflits.
- *Relecteur* trie et extrait.
- *Lecteur* consulte et exporte.

**L'IA est facultative.** Les suggestions et les brouillons d'extraction utilisent votre propre clé d'API (Google Gemini, Anthropic Claude ou DeepSeek). La clé est stockée chiffrée ; vous pouvez l'ajouter dans le panneau IA de l'onglet Tri ou dans les paramètres de votre compte. L'IA propose et ne décide jamais : ses réponses sont gardées à part des décisions humaines.

**Sur téléphone.** Les onglets d'une revue sont en bas de l'écran, les moins utilisés derrière **Plus**. Krinea peut aussi s'installer : ouvrez le menu du compte (vos initiales, en haut à droite) et choisissez **Installer l'application**. Elle s'ouvre ensuite depuis sa propre icône, comme une autre application. Une connexion reste nécessaire.

## 1. Importer vos recherches (onglet Données)

Cliquez sur **Ajouter des résultats de recherche** et déposez vos exports : RIS, BibTeX, PubMed (`.nbib`), Web of Science (`.txt`), CSV, TSV ou Excel. Krinea devine la base de chaque fichier (Scopus, PubMed…) ; corrigez-la si besoin, car PRISMA compte les références de chaque base. Elle se corrige aussi après l'import. Un fichier refusé dit pourquoi et ce qu'il faut faire.

Chaque fichier reste un import distinct. Vous pouvez le supprimer, filtrer les listes par fichier, et lui donner ses propres mots-clés et champs d'extraction. Si votre revue a plusieurs sous-questions, importez **un fichier par recherche** : le reste de Krinea peut alors travailler recherche par recherche.

## 2. Retirer les doublons (onglet Données)

**Détecter les doublons** compare toutes les références :

- même DOI : toujours fusionnées ; titre identique : fusionnées aussi, sauf si les DOI diffèrent ;
- titres semblables à 95 % ou plus (réglable), avec le même premier auteur ou la même année : fusionnées automatiquement ;
- titres semblables de 85 % à 95 % : proposées dans **Paires à vérifier**, où vous répondez **Même étude**, après avoir coché la copie à garder, ou **Études différentes** ;
- en dessous de 85 % : études différentes.

Les doublons ne sont jamais supprimés : ils sont mis de côté, et **Restaurer** ou **Tout restaurer** les fait revenir.

**Quelle référence est gardée.** Dans les **Paramètres**, **Référence gardée parmi les doublons** propose trois règles :

- la référence la plus complète (par défaut) ;
- l'ordre de vos fichiers importés ;
- l'ordre des bases de données.

La référence gardée voit ses champs vides complétés par les autres, et chaque source qui a trouvé l'étude compte pour PRISMA.

**Une recherche par sous-question : choisissez l'ordre de vos fichiers.** Avec cette règle, chaque étude appartient au fichier de sa référence gardée, et à lui seul. Tout suit ce fichier : les filtres par fichier, les lancements de l'IA, les mots-clés de chaque requête, les champs d'extraction propres à chaque requête et les exports. Placez en premier les requêtes auxquelles une étude doit appartenir quand plusieurs l'ont trouvée.

**Détectez les doublons avant le tri.** Une nouvelle détection respecte vos réponses : les paires que vous avez dites différentes ne sont plus rapprochées, et celles que vous avez fusionnées le restent. Avec la règle par défaut, une référence déjà décidée est gardée avant les autres. Avec un ordre de fichiers ou de bases, une autre référence peut être gardée, et les décisions prises sur l'ancienne ne comptent plus : Krinea dit combien d'études sont concernées.

## 3. Tri sur titre et résumé (onglet Tri)

La page a trois colonnes : la liste à gauche, la référence au centre, et à droite les **critères d'éligibilité** puis les panneaux qui aident à décider. Les vues, les filtres et l'ordre de la liste sont dans une barre au-dessus des colonnes. Les boutons de décision restent en bas de la fenêtre pendant que vous lisez un long résumé ou un PDF.

**Sur téléphone**, il n'y a pas de liste : la page est la référence à décider. En haut de sa carte figurent la suggestion de l'IA et celle tirée de vos décisions, quand il y en a, puis, avant le résumé, le DOI, à toucher pour ouvrir l'article. Balayez la carte, ou utilisez les trois boutons en dessous. La ligne au-dessus des boutons ouvre le motif d'exclusion, les étiquettes et la note. Au-dessus de la carte, les flèches passent à une autre référence sans décider, **Critères** rappelle ce qu'il faut inclure et exclure, et le dernier bouton ouvre les vues, les filtres, la recherche et l'ordre décrits plus bas. L'IA, les mots-clés et les autres panneaux sont repliés sous la carte.

**La liste.**

- **Vues** : *À trier*, *Incluses par moi*, *Peut-être, par moi* et *Exclues par moi*, puis celles de l'équipe : *Conflits*, *Peut-être, à trancher*, *Incluses par l'équipe* et *Exclues par l'équipe*. Chacune dit combien de références elle contient. Cochez-en plusieurs pour voir les références de l'une ou l'autre.
- **Filtres** : fichier importé, étiquette, et une zone de recherche. Fichiers et étiquettes se cochent aussi à plusieurs. Une référence s'affiche si elle correspond à l'une des vues, à l'un des fichiers et à l'une des étiquettes cochés, ainsi qu'à la recherche.
- **Ordre de la liste** : ordre d'import, vos dernières décisions, titre, année, premier auteur, périodique, *IA : à inclure d'abord* ou *IA : à exclure d'abord*, et *Vos suggestions : à inclure d'abord* ou *à exclure d'abord* (plus bas).
- La vue, les filtres et la référence affichée sont dans l'adresse de la page : vous pouvez la garder en favori, l'envoyer à un collègue ou recharger la page sans perdre votre place.
- La liste charge 200 références à la fois. Les liens aux deux bouts de la liste, ainsi que **Suivant** et **Précédent**, passent aux suivantes.

**Décider.**

- **Inclure**, **Peut-être** ou **Exclure**. La référence part du côté de la décision (à droite pour inclure, à gauche pour exclure, vers le haut pour « peut-être ») et la suivante arrive aussitôt. Vous pouvez aussi décider ainsi, en la faisant glisser à la souris (par ses marges ou par la poignée en haut, son texte restant sélectionnable) ou en la balayant sur un écran tactile ; relâchée trop tôt, elle revient à sa place et rien n'est décidé.
- **Motif, étiquettes, note**, à côté des boutons, ouvre ce qui accompagne une décision. Le motif ne compte que pour une exclusion, et la note reste attachée à votre décision. Les étiquettes (séparées par des virgules) sont partagées avec l'équipe et servent de filtre. Ce que vous avez tapé sans décider vous attend quand vous revenez à la référence.
- Une décision prise par erreur s'annule. Le message en haut de la fenêtre porte un bouton **Annuler**, et le même bouton reste ensuite à côté des décisions (touche **Z**) : la référence revient à l'écran avec le motif et la note que vous aviez saisis, et la décision qu'elle avait remplacée revient avec sa propre date. Seule la dernière décision s'annule ainsi.
- Pour une décision plus ancienne, ouvrez la vue de vos décisions (*Incluses par moi*, *Peut-être, par moi*, *Exclues par moi*) et décidez de nouveau, ou utilisez **Effacer ma décision**, qui la retire.
- Si la connexion tombe, continuez : vos décisions attendent dans la page et partent quand elle revient. Gardez la page ouverte jusque-là ; un message dit combien attendent.
- Clavier : **I** inclure, **M** peut-être, **E** exclure, **1** à **9** exclure avec le motif de ce rang dans la liste, **A** accepter la suggestion de l'IA, **Z** annuler la dernière décision, **←** **→** (ou **J** **K**) naviguer, **P** ouvrir le PDF, **?** afficher cette liste. Les raccourcis à une touche se désactivent dans cette même fenêtre, par exemple si vous dictez vos textes.

**Les mots-clés.** Les mots qui parlent en faveur de l'inclusion sont surlignés en vert et soulignés d'un trait, ceux qui parlent en faveur de l'exclusion en rouge et soulignés de tirets ; leur liste est sous la référence. La revue a les siens, et chaque recherche importée peut ajouter les siens quand son fichier est sélectionné. Cliquez sur un mot-clé pour ne montrer que les références qui le contiennent ; avec plusieurs mots-clés, choisissez *Tous* ou *Au moins un*. Les mots-clés ne sont qu'une aide visuelle : l'IA ne les lit jamais.

**Travailler à plusieurs.** Avec deux relecteurs ou plus par référence (**Paramètres**, **Équipe**), une référence attend que chacun ait décidé. Ensuite :

- tous disent la même chose : c'est la décision de l'équipe ;
- l'un inclut et l'autre exclut : la référence passe dans **Conflits** ;
- l'un dit « peut-être » : elle passe dans **Peut-être, à trancher**.

Un admin ouvre alors l'une de ces vues. Les décisions de chacun s'affichent avec leurs motifs et leurs notes, au-dessus des boutons, et **Inclure** ou **Exclure** tranche pour l'équipe. Les décisions de chacun restent telles quelles, et un arbitrage peut être annulé.

**Le mode aveugle.** Rien ne dit à un relecteur ce que les autres ont décidé, ni même qu'il y a un conflit. Un admin, qui décide aussi, ne voit les décisions des autres sur une référence qu'après avoir donné la sienne ; la page dit seulement combien de personnes ont décidé.

**Suggestions d'après vos décisions.** Dès que vous avez fait 50 inclusions ou exclusions, dont au moins 5 de chaque (*Peut-être* ne compte pas), le panneau **D'après vos décisions** peut suggérer une décision pour chaque référence, apprise de vos propres décisions dans cette revue. Il n'utilise aucun service d'IA et ne coûte rien : un petit modèle statistique (TF-IDF et régression logistique, comme en proposent d'autres outils de tri) lit les titres, mots-clés et résumés sur le serveur.

- Cliquez sur **Calculer les suggestions**. Quand elles sont prêtes, la liste montre d'abord les références que vous inclurez le plus probablement (*Vos suggestions : à inclure d'abord*) ; *Vos suggestions : à exclure d'abord* montre d'abord les autres.
- Chaque référence affiche la suggestion et son score sur 100, à côté de la suggestion de l'IA s'il y en a une. Une exclusion probable vient avec le motif d'exclusion des références qui lui ressemblent, déjà choisi pour vous.
- Une exclusion n'est suggérée que pour une référence dont le score est inférieur à celui de 19 de vos inclusions sur 20, dans un test sur des décisions que le modèle n'a pas apprises.
- Le panneau indique la fiabilité des suggestions (l'AUC : la probabilité qu'une référence incluse ait un meilleur score qu'une référence exclue) et les mots qui pèsent le plus. Plus vous décidez, meilleures elles sont : recalculez-les de temps en temps ; le panneau compte les décisions prises depuis.
- Elles ne sont qu'à vous : les suggestions de chaque relecteur n'apprennent que de ses propres décisions, si bien que le mode aveugle cache autant qu'avant. Elles n'existent qu'au tri sur titre et résumé et ne comptent jamais comme une décision.

## 4. Suggestions de l'IA (onglets Tri et Texte intégral)

**Ce que l'IA reçoit pour chaque référence :**

- la question de recherche ;
- les critères de la revue ;
- la consigne tapée pour le lancement, s'il y en a une (ci-dessous) ;
- la liste des motifs d'exclusion ;
- la référence : titre, résumé, mots-clés, etc.

Au texte intégral, elle reçoit aussi le texte du PDF, jusqu'à 120 000 caractères ; pour un document plus long, le début et la fin. Elle ne reçoit jamais les mots-clés surlignés.

**Une consigne pour un lancement.** Au-dessus du bouton, une zone reçoit ce que vous voulez dire à l'IA sur les références de ce lancement, en plus de la question et des critères : un cas limite à inclure, une précision sur la requête dont elles viennent. Elle est envoyée avec chaque référence du lancement et n'est pas gardée pour le suivant. Le panneau l'affiche sous le résultat de votre dernier passage, où **La reprendre** la remet dans la zone. 4 000 caractères au plus. Ce qui vaut pour toute la revue a sa place dans sa question et ses critères (**Paramètres**) : une consigne propre à une seule requête peut faire exclure une étude qu'une autre requête devrait garder.

**La lancer.** Dans le panneau IA :

- réglez **Références par lancement** : 50 par défaut au tri sur titre et résumé, 1 au texte intégral. **Toute la liste** inscrit le maximum que permet la liste.
- Cliquez sur **Demander des suggestions à l'IA**.

Le lancement commence par la référence affichée et suit la liste telle qu'elle est filtrée et triée, en repartant du haut à la fin. Il saute les références que vous avez déjà décidées et celles qui ont déjà une suggestion, sauf si vous cochez **Refaire aussi celles qui ont déjà une suggestion**. Au-delà de 500 références, une confirmation est demandée. Les longs lancements continuent en arrière-plan, et vous pouvez continuer à travailler.

**Utiliser une suggestion.** La référence affiche la décision de l'IA, sa confiance et ses raisons. **Accepter la suggestion** l'enregistre comme votre propre décision. Sinon, une suggestion ne compte jamais comme une décision.

**Le coût.** Chaque référence est un appel facturé sur la clé utilisée, sauf si l'offre gratuite du fournisseur le couvre. Un quota quotidien peut arrêter un lancement ; le suivant reprend là où il s'était arrêté.

## 5. Tri sur texte intégral (onglet Texte intégral)

Cet onglet contient les références incluses au tri sur titre et résumé.

**Obtenir les PDF :**

- **Téléverser le PDF** ;
- **Chercher un PDF en accès libre** (il faut un DOI) ;
- une fois le PDF en place, **Remplacer le PDF** ou **Retirer le PDF**.

**Plusieurs PDF d'un coup.** Dans le panneau **PDF** à droite, **Ajouter plusieurs PDF** prend autant de fichiers que vous en choisissez, ou en déposez. Krinea lit chacun et retrouve son étude parmi celles incluses au tri sur titre et résumé :

- par son DOI, dans les métadonnées du fichier, sur sa première page ou dans son nom (la bibliographie n'est jamais lue : ses DOI sont ceux d'autres articles) ;
- sinon par son titre, trouvé en haut de ses premières pages ;
- sinon par le nom du fichier, tel que l'écrivent Zotero ou Mendeley (*Auteur - Année - Titre.pdf*).

Rien n'est encore ajouté : une liste montre chaque fichier avec l'étude trouvée et comment. Changez une étude ou laissez un fichier de côté, puis cliquez sur **Ajouter**. Quand deux études conviennent autant, aucune n'est choisie et les deux sont proposées en premier. Une étude déjà choisie pour un fichier ne peut pas l'être pour un autre, et une étude qui a déjà un PDF le garde, sauf si vous la choisissez vous-même. Le même bouton se trouve dans l'onglet Extraction.

Les vues **Sans PDF** et **Introuvables** listent ce qui manque.

**Les rapports introuvables.** Cliquez sur **Introuvable**. La référence sort de *À trier* et du compte de ce qu'il vous reste, et PRISMA la compte parmi les *rapports non récupérés* : elle n'a besoin ni de décision ni de motif. Cliquez de nouveau pour annuler.

**Décider** fonctionne comme au tri sur titre et résumé, avec un motif pour chaque exclusion. PRISMA liste les motifs d'exclusion au texte intégral.

**L'IA au texte intégral** ne prend que les références qui ont un PDF. Un PDF scanné sans texte est mis de côté sans interroger l'IA, et le panneau IA indique combien.

## 6. Extraction des données (onglet Extraction)

### La grille (Paramètres, Grille d'extraction)

La grille est la même pour toutes les études de la revue, et ceux qui administrent la revue la modifient dans ses paramètres. Sur la page d'extraction, **Modifier la grille** les y conduit.

Chaque champ a :

- une **Clé** : son identifiant, qui sert à enregistrer les données, de nom de colonne dans les exports et dans ce que lit l'IA ;
- un **Libellé** : le nom que vous lisez dans la vue d'extraction ;
- un **Type** ;
- des **Options**, pour les types enum et multi ;
- une **Consigne pour l'IA** ;
- des **Requêtes** : les requêtes auxquelles le champ appartient ;
- **Obligatoire** : s'il doit être rempli.

Les flèches règlent l'ordre des champs : l'ordre de la grille, des consignes données à l'IA et des colonnes des exports. Les **Modèles** proposent pour démarrer une grille PICO ou une grille de modélisation énergétique.

**Depuis un tableur.** **Un fichier CSV ou Excel…** remplit la grille à partir d'un fichier avec une ligne par champ et le nom des colonnes sur la première ligne : Clé, Libellé, Type, Options, Consigne pour l'IA, Obligatoire, Requêtes (les noms anglais marchent aussi). Les requêtes sont des noms de fichiers, séparés par `;` ou `|`. Rien n'est enregistré tant que vous ne cliquez pas sur **Enregistrer**, et Krinea indique ce qu'il n'a pas pu lire. **Télécharger la grille (Excel)** donne un modèle à remplir.

**Les types.**

| Type | Ce que renvoie l'IA |
|---|---|
| text | un texte court |
| sentences | une ou deux phrases |
| number | un nombre |
| year | une année |
| yesno | oui ou non (yes ou no) |
| enum | une des options |
| multi | une ou plusieurs des options |
| list | une liste séparée par des virgules |
| search | rien : Krinea le remplit |
| doi | rien : Krinea le remplit |

Un champ *search* est rempli par Krinea avec la requête de l'étude, c'est-à-dire le nom du fichier de sa référence gardée. Il n'est jamais demandé à l'IA. Ajoutez-le seulement si vous voulez cette colonne.

Un champ *doi* est rempli par Krinea avec le lien du DOI de la référence de l'étude, par exemple `https://doi.org/10.1016/...`, cliquable dans la vue d'extraction et dans l'export Excel. La référence est plus sûre que le PDF, qui n'imprime pas toujours son DOI. Une étude dont la référence n'a pas de DOI affiche une case pour le saisir : il va alors dans la référence, et dans tous les exports.

**Les champs de certaines requêtes.** Laissez **Requêtes** sur *Toutes* pour un champ demandé à toutes les études, ou cochez une ou plusieurs requêtes. Une étude n'affiche, ne fait extraire et ne contrôle alors que les champs généraux et ceux de sa propre requête.

**Ne renommez pas une clé une fois des études extraites :** leurs valeurs sont enregistrées sous cette clé. Changez plutôt le libellé.

### Extraire et vérifier

**Comment l'IA extrait.** L'IA lit le PDF de chaque étude une seule fois, avec tous ses champs ensemble, et renvoie chaque valeur avec une courte citation exacte du texte. Une consigne peut donc faire référence à un autre champ par sa clé, par exemple « Volets touchés autres que main_strand » ; placez le champ cité en premier.

**Lancer l'IA.** Le bouton **Extraire les études affichées avec l'IA** traite les études affichées qui ont un PDF et pas encore de brouillon ; filtrez la liste pour en traiter moins. Les filtres par fichier, étiquette et statut acceptent plusieurs valeurs, comme au tri, et la liste peut suivre l'ordre d'import ou être classée par titre, année, premier auteur ou revue. Dans une étude ouverte, **Relancer l'IA** ne refait que celle-ci.

**Vérifier.** Ouvrez une étude pour voir les valeurs à côté du PDF et de son texte extrait. Les erreurs et avertissements signalent ce qu'il faut regarder : un champ obligatoire vide, une valeur hors des options, une citation manquante. Une réponse de l'IA qui n'est pas une des options s'affiche en orange, marquée « hors liste », à garder ou à remplacer. Les options sont reconnues sans tenir compte des majuscules, des accents, des espaces, des tirets et des tirets bas. Si la réponse de l'IA s'arrête avant les derniers champs, l'étude l'indique : relancez l'IA. Corrigez ce qui doit l'être, puis cliquez sur **Enregistrer comme vérifiée**. Les valeurs de l'IA sont gardées à côté des valeurs vérifiées.

**Rien ne se perd.** Ce que vous saisissez est enregistré comme brouillon au fur et à mesure, et reste dans le navigateur si la connexion tombe. Relancer l'IA ne remplace pas des valeurs saisies ou vérifiées sans vous le demander, et les valeurs remplacées peuvent être reprises.

## 7. Exports (onglet Exports)

**Choisissez l'étape :**

- tri sur titre et résumé : toutes les références restantes une fois les doublons retirés ;
- tri sur texte intégral : les références retenues sur titre et résumé ;
- extraction des données : les études incluses au texte intégral.

**Filtres.** Décision, motif d'exclusion, PDF (au texte intégral), fichier importé et étiquette. Chaque filtre accepte plusieurs valeurs : une référence est gardée si elle correspond à l'une des valeurs cochées dans un filtre, et à chaque filtre utilisé. Le nombre de références s'affiche avant le téléchargement.

**Formats.** RIS pour un gestionnaire de références, CSV, ou Excel. Pour lire un export dans un tableur, prenez le fichier Excel : il s'ouvre tel quel. Un fichier CSV sépare ses colonnes par des virgules et est encodé en UTF-8, ce qui convient aux scripts (R, Python), mais un tableur réglé sur un autre séparateur, comme Excel en français, l'affiche dans une seule colonne.

- **Les exports du tri** donnent pour chaque référence sa décision et son motif aux deux étapes, son PDF, ses étiquettes et notes, le fichier dont vient la référence gardée (`file`) et tous les fichiers qui l'ont trouvée (`files`).
- **Les exports de l'extraction** contiennent les extractions vérifiées, ou toutes les études incluses avec l'état de leur extraction. Le fichier Excel a trois feuilles : les valeurs, les citations et la grille.

Dans les fichiers Excel, les DOI et les adresses web sont des liens cliquables.

**Autres exports.** Le journal des décisions, les comptages PRISMA, et les références, doublons compris (avec le fichier d'où vient chacune), chacun en CSV ou en Excel. Choisissez un ou plusieurs fichiers pour les limiter à ces recherches : les références que ces fichiers ont importées, les décisions sur les études qui comptent pour eux, et leurs propres comptages PRISMA. Ceux-ci comptent comme identifiées les références importées par ces fichiers, comme triées les études qui comptent pour eux, et la différence comme doublons retirés.

En mode aveugle, les relecteurs n'exportent que leurs propres décisions et motifs.

## 8. PRISMA 2020 (onglet PRISMA)

Les comptages et le diagramme de flux sont calculés à partir de vos décisions : rien à recopier. Les cases ne comptent que les décisions tranchées. Tant qu'il reste du travail, la page dit que le diagramme est provisoire et ce qui manque, et le fichier téléchargé le dit aussi, avec la date. Choisissez l'un des quatre gabarits officiels (nouvelle revue ou revue mise à jour, bases de données seules ou avec d'autres méthodes), puis **Télécharger en SVG** ou **Télécharger en PNG**. La page montre aussi les notices trouvées dans chaque source et les motifs d'exclusion au texte intégral.

## Bonnes pratiques

- Importez un fichier par recherche, et réglez l'ordre de vos fichiers avant de détecter les doublons.
- Rédigez la question de recherche et les critères avant de lancer l'IA. Vérifiez quelques suggestions avant un gros lancement.
- Exportez votre travail régulièrement et gardez vos propres copies.
