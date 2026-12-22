# Monde cuit (généré par `npm run bake`, ne pas éditer)

Carte 40960 m centrée sur (0,0), +X est, +Z sud ; altitudes 385.6 à 4318.7 m ; neige ~2350 m, forêts jusqu'à ~1900 m.
Fichiers : height (2048², 0,1 m), outer (1024² sur 163.84 km), masks, world.json, minimap.jpg (1024², nord en haut, couvre toute la carte). Lire via WorldData.
Coordonnées ci-dessous : (x, z) en m, y = altitude. `flats` : rectangles rigoureusement plans autour des pistes. Les `roads` sont coupées au droit des `bridges` (tablier a→b, y = chaussée).

## Aérodromes
- `valmont` Valmont-Arvane International LFVA (-4750, 5023) y 430.9 : piste 08/26, cap 82.4°, 2800×45 m asphalt, pente 0.0 % ; parking (-4717, 5271)
- `saint-orsin` Saint-Orsin LFSO (13670, -6155) y 762.2 : piste 35/17, cap 352.68°, 1200×30 m asphalt, pente 2.5 % ; parking (13765, -6167)
- `treveil` Tréveil-Dorane LFTD (11755, 14417) y 757.6 : piste 35/17, cap 353.32°, 900×23 m asphalt, pente -2.5 % ; parking (11840, 14408)
- `veronne` Val Véronne LFVV (-11914, 9898) y 524.5 : piste 16/34, cap 161.39°, 800×40 m grass, pente 2.5 % ; parking (-12004, 9928)
- `montsereine` Montsereine-le-Lac LFMS (-18970, -14997) y 671.9 : piste 32/14, cap 324.22°, 760×40 m grass, pente 0.6 % ; parking (-18893, -15052)
- `ourse` Plateau de l'Ourse LFPO (2583, 13128) y 1478.7 : piste 23/05, cap 227.16°, 680×36 m grass, pente -0.9 % ; parking (2522, 13062)
- `aiguilles` Altiport des Aiguilles LFLG (-11108, -15945) y 1870.7 : piste 33/15, cap 330.84°, 450×25 m asphalt, pente 11.9 % ; parking (-11137, -16123)

## Lacs
- Lac de Montsereine (-13174, -9401) niveau 640, rayon 5913 m
- Lac de Tréveil (10212, 10430) niveau 678, rayon 2072 m
- Lac des Nants (-5900, -14696) niveau 1092, rayon 1878 m
- Lac Bleu (17443, 6884) niveau 1693, rayon 156 m
- Lac Noir (-5015, 18220) niveau 1872, rayon 161 m
- Lac Gelé (8323, -11550) niveau 2136, rayon 175 m

## Canyons volables
- Grand canyon de l'Ourse, 190 m : amont (1700, 15600) y 930 → aval (-86, 5137) y 448
- Gorges de la Sereine, 170 m : amont (-9000, -4700) y 637 → aval (-7787, 4262) y 427
- Couloir de l'Aigle, 150 m : amont (19600, -4250) y 1112 → aval (14933, -3177) y 696

## Ponts volables (tirant d'air ≥ 25 m) — 93 ouvrages au total
- Pont de l'Ourse [arch] (-872, 12069) tablier y 1070, portée 260 m, tirant 248 m
- Viaduc de Combe-Perdue [viaduct] (-856, 8458) tablier y 860, portée 290 m, tirant 232 m
- Pont de la Sereine [suspension] (-8447, -2956) tablier y 956, portée 380 m, tirant 338 m
- Viaduc des Gorges [viaduct] (-6782, 2132) tablier y 702, portée 210 m, tirant 226 m
- Pont de l'Aigle [arch] (16687, -3888) tablier y 1161, portée 210 m, tirant 268 m
- Grand pont de Montsereine [suspension] (-11814, -7864) tablier y 703, portée 1560 m, tirant 60 m
- Pont suspendu de Tréveil [suspension] (10591, 9490) tablier y 769, portée 1210 m, tirant 89 m
- Viaduc des Houchères [viaduct] (-7920, 2585) tablier y 819, portée 542 m, tirant 79 m
- Viaduc du Nant Noir [viaduct] (11277, 10042) tablier y 831, portée 552 m, tirant 79 m
- Pont du Diable [viaduct] (-7987, -3746) tablier y 997, portée 368 m, tirant 48 m
- Viaduc de la Combe aux Loups [viaduct] (19484, -4483) tablier y 1577, portée 560 m, tirant 37 m
- Viaduc de Sainte-Aubierge [viaduct] (18329, -1850) tablier y 1669, portée 551 m, tirant 40 m
- Pont des Moines [viaduct] (-11412, -16220) tablier y 1993, portée 369 m, tirant 56 m

## Cascades (42)
(12003, -17079) 1242→1191 ; (15533, -11379) 1226→1121 ; (9754, -11913) 1182→1103 ; (1403, -13364) 1928→1843 ; (16857, -5185) 1387→1285 ; (16265, -5327) 1146→1086 ; (15355, -2916) 731→681 ; (12957, 18203) 962→898 ; (14681, 3868) 1173→1105 ; (14813, -1317) 684→638 ; (-4429, -10672) 1449→1382 ; (9338, 10200) 801→742 ; (-5288, -11584) 1402→1320 ; (-5662, -11076) 1198→1143 ; (1698, -10155) 1593→1503 ; (-10356, -13288) 887→834 ; (12491, 7555) 1018→871 ; (5930, -5766) 1582→1508 ; (3639, -4196) 1496→1435 ; (4006, -3735) 1282→1195 ; (1599, 15426) 1131→912 ; (-1151, -9685) 1165→1077 ; (5215, -2717) 1289→1221 ; (-629, -8193) 1015→944 ; (8538, 1387) 862→790 ; (7880, 2445) 585→521 ; (3620, 11195) 1255→1185 ; (4179, 10978) 989→868 ; (-10666, -8043) 708→657 ; (138, 9643) 1146→1044 ; (-8137, -695) 952→852 ; (-944, 5733) 490→443 ; (-5088, 6394) 503→444 ; (-15857, 13498) 781→722 ; (-7738, 9097) 744→674 ; (19899, -10322) 1052→1010 ; (-8876, -20237) 1395→1332 ; (18565, -19924) 1482→1436 ; (19686, 4801) 1321→1248 ; (20374, 4698) 1128→1076 ; (-1335, -19933) 1686→1635 ; (13423, -20079) 1540→1374

## Localités
Valmont [city] (3067, 3502) ; Montsereine-les-Bains [town] (-9118, -5464) ; Saint-Orsin [town] (14386, -3810) ; Rochefort-en-Arvane [town] (-16077, 6954) ; Tréveil [town] (10582, 13044) ; Les Aiguilles-1900 [village] (-11250, -18087) ; Les Houchères [village] (-8871, 4122) ; Argençon [village] (202, 10206) ; Praz-Nant [village] (9713, 3108) ; La Clusette [village] (-2374, 3898) ; Bourg-d'Ourse [village] (-18681, -13828) ; Villard-Rion [village] (-3881, -15603) ; Le Bessey [village] (13729, -10384) ; Champfleuri [village] (4969, 11802) ; Notre-Dame-du-Glacier [village] (584, 4913) ; Les Contaminières [hamlet] (-5003, 15303) ; Pralognard [hamlet] (-8050, -1242) ; Vaujourd [hamlet] (15568, 8654) ; La Giétraz [hamlet] (13493, -15384) ; Montroc-le-Haut [hamlet] (2566, 11456) ; Séez-les-Praz [hamlet] (-9745, 17937) ; Le Reposoir-Blanc [hamlet] (18617, -3445) ; Entremonts [hamlet] (5422, -5321) ; Le Tour-Noir [hamlet] (15810, 15089) ; Saint-Véran-la-Combe [hamlet] (1447, -15176)

## Sommets
Aiguille Blanche de Valmont (4100, -7820) 4319 m ; Grand Pic de la Sereine (7480, -10720) 3602 m ; Dent du Nant (1240, -11480) 3519 m ; La Grande Rousse (16940, 5540) 3507 m ; Pointe des Aiguilles (11520, -13780) 3435 m ; Mont Orsin (16860, -18240) 3428 m ; Aiguille du Tour-Noir (6940, -7240) 3411 m ; Le Grand Bec (620, -6920) 3399 m ; Pic de la Dorane (16160, 10360) 3340 m ; Dôme des Neiges (8400, -17020) 3318 m ; Tête de l’Ourse (3260, -19280) 3254 m ; Roc des Aigles (18540, -400) 3240 m ; Les Trois Évêques (9320, -4840) 3209 m ; Pointe de Tréveil (-2500, -11780) 3209 m ; Mont Véronne (15360, -9520) 3135 m ; Dent de Rochefort (14140, 5900) 3058 m ; Pic Gelé (19080, 19240) 2967 m ; La Meijère (17580, 2320) 2955 m ; Aiguille des Houchères (4200, -14840) 2936 m ; Rocher de Praz-Nant (7460, -520) 2929 m ; Le Buet d’Arvane (10400, -1320) 2893 m ; Crête des Chamois (-6180, -12140) 2882 m ; Pointe Percée du Lac (-5300, -17800) 2812 m ; Mont Clusaz-Noir (9880, -8780) 2741 m

Rivières : 142 ; routes : 131 tronçons.
