# ALPINE FLIGHT 3D — architecture & contrats

Jeu de simulation de vol, vue 3e personne, cible : iPhone 16 Pro Max, Safari iOS, paysage, WebGL2. Three.js 0.188 (`WebGLRenderer`), modules ES en JavaScript, Vite. UI entièrement en FRANÇAIS. Aucune ressource externe : tout est procédural ou généré par nos outils. `src/core/*` appartient à l'architecte.

## Conventions
- Unités SI (m, s, kg, rad). Y en haut, **+X = est, +Z = sud, nord = -Z**. Carte centrée sur (0,0), côté `world.size` (40960 m) → x,z ∈ [-20480, 20480].
- Cap : 0 = nord, sens horaire, degrés dans les données/UI. Vecteur direction d'un cap h : (sin h, 0, -cos h).
- Repère avion (et modèles 3D) : **avant = -Z, droite = +X, haut = +Y**, origine = centre de gravité.
- Vitesse angulaire repère avion : x>0 cabre, y>0 lacet à GAUCHE, z>0 roulis à GAUCHE (main droite).
- `dt` en secondes. Physique à pas fixe 1/120 s, rendu interpolé.
- ZÉRO allocation par image dans update() (vecteurs temporaires de module). Pas de `new` par frame, pas de layout DOM par frame.

## Objet ctx (partagé, voir src/core/Game.js)
```
ctx = {
  renderer, scene, camera, canvas, uiRoot,     // uiRoot: div plein écran pour le DOM
  bus,        // EventBus: on(name,fn) → off(), emit(name,data)
  settings,   // Settings: get(key), set(key,val), onChange(key,fn) — voir DEFAULTS
  quality,    // objet preset courant (core/Quality.js); bus 'quality' quand il change
  world,      // WorldData (données pures)
  env,        // environnement, voir plus bas
  controls,   // commandes pilote normalisées (écrites par input/)
  aircraft,   // { id, spec, state, model } avion courant, null au menu
  cam,        // CameraRig : { mode:'chase'|'cockpit'|'far'|'flyby', shake(amount) , ...}
  mission,    // état mission courant ou null
  time,       // secondes de jeu (s'arrête en pause)
  frame, dt, alpha, paused, playing,
  systems     // { terrain, water, vegetation, structures, sky, clouds, lighting, post, fx, weather, camera, input, audio, hud, minimap, menu, missions, perf }
}
```
Chaque système : `export class X { constructor(ctx){} async init(onProgress){}  update(dt){}  /* optionnels: */ fixedUpdate(h){}, resize(w,h,pixelRatio){}, reset(){}, dispose(){} }`. `init` peut être long, `onProgress(0..1)`, et doit rendre la main régulièrement. Game appelle `update` à chaque image dans l'ordre de `systems` (même en pause/menu : `ctx.paused`). Un système communique par ctx/bus, jamais en important un autre système.

### ctx.controls
`{ pitch:-1..1 (+ cabre), roll:-1..1 (+ droite), yaw:-1..1 (+ droite), throttle:0..1, afterburner:bool, brake:0..1, gearDown:bool, flaps:0..1 (crans 0/.5/1), airbrake:0..1, engineOn:bool }`

### ctx.aircraft.state (src/physics/ l'écrit)
```
position:Vector3, quaternion:Quaternion, velocity:Vector3 (monde), angularVelocity:Vector3 (corps)
airspeed (m/s vrai), ias, mach, alpha (rad), beta (rad), gForce (facteur de charge nz), gLat
throttle (réel, inertie moteur), rpm (0..1.1), thrust (N), afterburner (0..1), engineOn
flaps, gear (0 rentré..1 sorti, animé), airbrake : positions réelles
elevator, aileron, rudder : -1..1 positions réelles des gouvernes
stall (0..1 progressif), buffet (0..1), turbulence (0..1)
onGround:bool, wheels:[{contact:bool, compression:0..1, spin:rad/s, skid:0..1, position:Vector3 (monde)}]
agl (hauteur radio au-dessus du relief/eau), verticalSpeed, heading (deg), pitchDeg, rollDeg
crashed:bool, damaged:bool, inCloud (0..1, écrit par weather)
```
Game expose aussi l'état interpolé pour le rendu : `ctx.aircraft.render = { position, quaternion }` — **caméra, modèle, fx, HUD utilisent render.***, jamais state.position (saccades sinon).

### ctx.env (écrit par weather/ + lighting/)
```
timeOfDay 0..24, dayLength (s, 0 = figé), sunDir:Vector3 (vers le soleil), sunColor:Color, sunIntensity, moonDir
ambientSky:Color, ambientGround:Color, night 0..1
fogDensity, fogHeightFalloff, fogColor:Color, sunScatter:Color
weatherId 'clear'|'cloudy'|'rain'|'fog'|'storm'; cloudBase, cloudTop (m), cloudCover 0..1, rain 0..1, wetness 0..1, snowfall
wind:Vector3 (vent moyen), windAt(pos:Vector3, time, out:Vector3) → vent local rafales/turbulence/relief comprises
lightning 0..1 (flash courant)
```

### Événements bus
`quality(preset)`, `state('menu'|'loading'|'flying'|'paused'|'results')`, `spawn({aircraftId})`, `reset`, `touchdown({verticalSpeed, speed, position, wheel})`, `liftoff`, `crash({reason, position, speed})`, `gear({down})`, `flaps(v)`, `stall(bool)`, `sonicBoom({position})`, `lightning({position, distance})`, `camera(mode)`, `mission:start|update|checkpoint|complete|fail`, `toast({text, kind:'info'|'success'|'warn', duration})`, `ui:*` (clics menu), `ui:hudVisible(bool)`, `cam:cycle`, `input:look({dx,dy})`, `input:zoom(delta)`, `input:lookEnd`

## Monde
`public/world/` : fichiers cuits par `tools/bake-world.mjs` (érosion hydraulique etc., déterministe) + `world.json`. `src/world/WorldData.js` (utilisable sous node ET navigateur, aucune dépendance au rendu) :
```
class WorldData {
  static async load(fetchFn?) → WorldData
  size, seaLevel
  heightAt(x,z) → m          // DOIT coïncider avec le maillage affiché (<0.3 m près de la caméra), eau exclue
  normalAt(x,z,out:{x,y,z})
  waterHeightAt(x,z) → m ou -Infinity     // lac/rivière
  surfaceAt(x,z) → 'asphalt'|'grass'|'dirt'|'rock'|'snow'|'water'|'forest'|'gravel'
  slopeAt(x,z) 0..1 ; maskAt(x,z,out) → { forest, snow, rock, grass, urban, road } 0..1
  meta // = world.json
}
```
`world.json` :
```
{ size, res, minHeight, maxHeight, snowLine, treeLine,
  airports:[{id,name,icao,type:'airport'|'airfield'|'altiport',x,z,elevation,
     runways:[{id:'18/36',x,y,z (centre),heading (deg vrai, sens préférentiel),length,width,surface:'asphalt'|'grass'|'snow',slope (dy/dm le long du cap)}],
     apron:{x,z,heading,w,d}}],
  lakes:[{id,name,level,polygon:[[x,z]...], x,z,radius}],
  rivers:[{id,name,points:[[x,y,z,width]...]}],
  waterfalls:[{x,z,top,bottom,width,heading}],
  towns:[{id,name,x,z,radius,population,type:'city'|'town'|'village'|'hamlet'}],
  roads:[{id,type:'motorway'|'road'|'mountain',points:[[x,y,z]...],width}],
  bridges:[{id,name,type:'viaduct'|'arch'|'suspension'|'road',a:[x,y,z],b:[x,y,z],width,clearance}],
  canyons:[{id,name,points:[[x,y,z]...],width}],   // y = fond
  peaks:[{name,x,y,z}] }
```
Le relief sous une piste est EXACTEMENT le plan de la piste (marge ≥ 60 m).

Obstacles : `ctx.colliders` (src/physics/Colliders.js, grille spatiale) : `addBox({x,y,z (centre),hx,hy,hz,yaw,kind})`, `addCapsule({a:[..],b:[..],r,kind})`, `query(pos,radius,cb)`, `sweep(p0,p1,r)→hit|null`. Structures (ponts, bâtiments, pylônes) les remplissent ; troncs d'arbres : test procédural `vegetation.treeHit?(p,r)`.

## Rendu
- `src/render/atmosphere.js` : uniforms PARTAGÉS (`atmos`), perspective aérienne/brouillard commun. Tout matériau intégré three est patché automatiquement par Game (`patchScene`). Un `ShaderMaterial` maison : `...atmos` dans ses uniforms + `${ATMOS_PARS}` + `color = applyAtmos(color, vWorldPos);` dans le fragment. Éclairage de shaders maison : uniforms atmos (uSunDir, uSunColor, uAmbSky, uAmbGround). Couleurs en linéaire ; rendu final : tone mapping + sRGB (par `post` si actif, sinon chunks three `<tonemapping_fragment>`/`<colorspace_fragment>` qu'il faut donc TOUJOURS inclure).
- Matériau temps partagé : `uTime` dans atmos.
- Ombres : une DirectionalLight unique gérée par `lighting` ; objets proches : `castShadow`. Couche de rendu 0 partout.
- Budget Équilibré/Élevé sur iPhone 16 Pro Max : ≤ 1,2 M triangles, ≤ 250 draw calls, ≤ 300 Mo de textures GPU, CPU jeu ≤ 5 ms.
- iOS : pas de `OES_texture_float_linear` garanti, pas de geometry shaders, éviter > 8 varyings vec4 et les précisions implicites (`precision highp float; highp sampler2D`), éviter readPixels et compilations de shaders en vol (tout doit être compilé au chargement).

## Tester (IMPORTANT : 4 cœurs, pas de GPU, SwiftShader partagé)
- Logique pure : tests node dans `test/<module>.test.mjs` (`node --test test/<module>.test.mjs`).
- Images : `npm run shot -- --url "?..." --out shots/<module>/a.png [--w 932 --h 430] [--dpr 1] [--steps N] [--eval "js"]` : sérialise via un verrou, lance son propre serveur, arrête la boucle, avance N pas simulés, capture. Attendre si le verrou est pris. JAMAIS plusieurs navigateurs à la fois. Paramètres d'URL gérés par src/core/debug.js : `plane=trainer|aero|fighter`, `x,y,z,hdg,pitch,speed`, `start=runway:<airportId>|air`, `weather`, `time`, `quality=eco|balanced|high|ultra`, `cam=chase|cockpit|far|flyby`, `hud=0`, `auto=1` (saute le menu), `loop=0`, `mission=<id>`. Pages isolées permises : `dev/<module>.html` (`--page dev/x.html`, exposer `window.__ready=true`).
- `window.__game` : `ctx`, `advance(seconds, controls?)` (simule sans rendre), `renderOnce()`.
- Regarder réellement chaque image (Read) et itérer sur la qualité.
- Ne pas faire de commit ; l'architecte s'en charge. Ne modifier QUE ses fichiers. Besoin d'un changement ailleurs → le signaler dans le rapport final.
