// Colle ici la configuration Firebase (laisser vide = entraînement contre des bots)
const FIREBASE_CONFIG = { apiKey: '', authDomain: '', databaseURL: '', projectId: '', appId: '' };

const MUSIQUES = {};
['lobby','matchmaking','combat','victoire','defaite'].forEach(n => MUSIQUES[n] = `assets/musics/musique-${n}.mp3`);
const lecteur = new Audio();
lecteur.loop = true;
function jouerMusique(nom) {
  if (lecteur.getAttribute('src') !== MUSIQUES[nom]) lecteur.src = MUSIQUES[nom];
  lecteur.play().catch(() => {});
}
function son(nom) { new Audio(`assets/sounds/${nom}.mp3`).play().catch(() => {}); }

const ARMES = [
  { nom: 'Pistolet', id: 'pistolet', deg: 22, cad: .3, mun: 12, rech: 1.2, c: 0x999999 },
  { nom: 'Fusil d’assaut', id: 'fusil', deg: 16, cad: .1, mun: 30, rech: 2, auto: true, c: 0x3d6b4f },
  { nom: 'AK', id: 'ak', deg: 24, cad: .14, mun: 30, rech: 2.2, auto: true, c: 0x8a5a2b },
  { nom: 'Pompe', id: 'pompe', deg: 13, cad: .9, mun: 6, rech: .45, plombs: 7, disp: .06, c: 0x33334d },
  { nom: 'Couteau', id: 'couteau', deg: 55, cad: .5, portee: 2.5, c: 0xdddddd }
];
const BUT = 15;
const $ = id => document.getElementById(id);
const hasard = n => (Math.random() - .5) * n;

// Scène
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6f78c9);
scene.fog = new THREE.Fog(0x6f78c9, 30, 90);
const camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, .05, 200);
camera.rotation.order = 'YXZ';
scene.add(camera);
const rendu = new THREE.WebGLRenderer({ antialias: true });
rendu.setSize(innerWidth, innerHeight);
document.body.prepend(rendu.domElement);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  rendu.setSize(innerWidth, innerHeight);
});
scene.add(new THREE.HemisphereLight(0xffffff, 0x303060, 1));
const soleil = new THREE.DirectionalLight(0xffffff, .6);
soleil.position.set(10, 30, 5);
scene.add(soleil);

function bloc(w, h, d, couleur, x, y, z, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: couleur }));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// Carte : grande arène
bloc(60, 1, 60, 0x494d7a, 0, -.5, 0);
const murs = [
  [60,6,1,0,-30],[60,6,1,0,30],[1,6,60,-30,0],[1,6,60,30,0],
  [8,3,1,0,-10],[8,3,1,0,10],[1,3,8,-12,0],[1,3,8,12,0],
  [4,1.4,4,0,0],[3,2.5,3,-18,-18],[3,2.5,3,18,18],[6,1.4,2,-16,15],[6,1.4,2,16,-15]
].map(([w,h,d,x,z], i) => bloc(w, h, d, i < 4 ? 0x2b2e63 : 0xff3d9a, x, h / 2, z));
scene.updateMatrixWorld();
const boites = murs.map(m => new THREE.Box3().setFromObject(m));
function bloque(p) {
  const b = new THREE.Box3(new THREE.Vector3(p.x - .4, p.y + .01, p.z - .4), new THREE.Vector3(p.x + .4, p.y + 1.8, p.z + .4));
  return boites.some(o => o.intersectsBox(b));
}
function pointLibre() {
  const p = new THREE.Vector3();
  do p.set(hasard(54), 0, hasard(54)); while (bloque(p));
  return p;
}

// Arme visible
const modele = new THREE.Group(), vues = [];
modele.position.set(.16, -.2, -.5);
camera.add(modele);

let salleActuelle = 'public', etat = 'lobby', jeton = 0, db = null, base = null, moi = null, dernierEnvoi = 0;
if (FIREBASE_CONFIG.apiKey) {
  firebase.initializeApp(FIREBASE_CONFIG);
  db = firebase.database();
}
const joueur = { pos: new THREE.Vector3(), vy: 0, vie: 100, k: 0, sol: true, glisse: 0 };
const ennemis = {};
const touches = {};
const cheats = { KeyF: { nom: 'F Vitesse' }, KeyV: { nom: 'V Super saut' }, KeyG: { nom: 'G Vision' } };
let arme = 0, munitions = [], tirPret = 0, recharge = 0, clic = false;
const actif = c => cheats[c].fin > performance.now();

// Profil : pseudo et photo (PP)
const PP_DEFAUT = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#ff3d9a"/><circle cx="48" cy="36" r="18" fill="#fff"/><path d="M14 96a34 34 0 0 1 68 0" fill="#fff"/></svg>');
const profil = { pseudo: 'Joueur', pp: PP_DEFAUT };
const fs = db ? firebase.firestore() : null;
let uid = null;
const message = texte => $('message').textContent = texte;
function afficherProfil() { $('pp').src = profil.pp; $('pseudo').value = profil.pseudo; }
function sauver() {
  afficherProfil();
  if (uid) fs.doc('profils/' + uid).set({ pseudo: profil.pseudo, pp: profil.pp })
    .catch(e => message(`Profil non enregistré : ${e.code}`));
}
afficherProfil();
if (fs) firebase.auth().onAuthStateChanged(async u => {
  if (!u) return firebase.auth().signInAnonymously().catch(e => message(`Connexion impossible : ${e.code}`));
  uid = u.uid;
  try {
    const d = await fs.doc('profils/' + uid).get();
    if (d.exists) Object.assign(profil, d.data());
    message('');
  } catch (e) { message(`Profil illisible : ${e.code}`); }
  afficherProfil();
});
$('pseudo').onchange = () => { profil.pseudo = $('pseudo').value.trim().slice(0, 16) || 'Joueur'; sauver(); };
$('choisir').onclick = () => $('fichier').click();
$('fichier').onchange = async () => {
  const f = $('fichier').files[0];
  if (!f) return;
  try {
    const img = await createImageBitmap(f), c = document.createElement('canvas');
    const cote = Math.min(img.width, img.height);
    c.width = c.height = 96;
    c.getContext('2d').drawImage(img, (img.width - cote) / 2, (img.height - cote) / 2, cote, cote, 0, 0, 96, 96);
    profil.pp = c.toDataURL('image/jpeg', .8);
    sauver();
  } catch { message('Image illisible, choisis un JPG ou un PNG.'); }
};
function majListe() {
  if (etat !== 'jeu') return;
  const tous = [{ ...profil, k: joueur.k }, ...Object.values(ennemis).map(e => ({ ...e.profil, k: e.k }))];
  $('liste').replaceChildren(...tous.sort((a, b) => b.k - a.k).map(j => {
    const ligne = document.createElement('p'), img = new Image();
    img.src = String(j.pp).startsWith('data:image/') ? j.pp : PP_DEFAUT;
    img.alt = '';
    ligne.append(img, `${j.pseudo}  ${j.k}`);
    return ligne;
  }));
}
setInterval(majListe, 500);

function creerEnnemi(id, infos) {
  const g = new THREE.Group();
  bloc(.7, 1.4, .5, 0xffd23f, 0, .7, 0, g);
  bloc(.45, .45, .45, 0xf4c7a1, 0, 1.65, 0, g).name = 'tete';
  g.children.forEach(m => m.userData.id = id);
  g.position.set(infos.x || 0, infos.y || 0, infos.z || 0);
  scene.add(g);
  const e = ennemis[id] = { g, vie: 100, k: 0, tir: 0, cible: pointLibre(), ...infos,
    profil: { pseudo: id.startsWith('bot') ? 'Bot ' + (+id.slice(3) + 1) : 'Joueur', pp: PP_DEFAUT } };
  if (fs && infos.uid) fs.doc('profils/' + infos.uid).get()
    .then(d => { if (d.exists) e.profil = d.data(); }).catch(() => {});
  equiper(e);
  return e;
}
function retirer(id) { scene.remove(ennemis[id].g); delete ennemis[id]; }

function reapparaitre() {
  joueur.pos.copy(pointLibre());
  joueur.vie = 100; joueur.vy = 0; recharge = 0;
  munitions = ARMES.map(a => a.mun);
}
function changerArme(i) {
  arme = i; recharge = 0;
  montrerArme(i);
}
function ecran(nom) {
  ['menu','attente','pause','fin'].forEach(e => $(e).classList.toggle('cache', e !== nom));
  $('hud').classList.toggle('cache', etat !== 'jeu');
}

function lancer(salle) {
  if (db && !uid) return message('Connexion à Firebase en cours. Si ça dure, vérifie ta configuration.');
  const essai = ++jeton;
  salleActuelle = salle;
  base = db && db.ref('cheatffa/' + salle);
  etat = 'matchmaking'; ecran('attente'); jouerMusique('matchmaking');
  setTimeout(() => { if (essai === jeton) entrer(); }, 3000);
}
function entrer() {
  $('salle').textContent = salleActuelle === 'public' ? 'Partie publique' : `Partie privée, code : ${salleActuelle}`;
  etat = 'jeu'; joueur.k = 0; reapparaitre(); changerArme(0);
  for (const c in cheats) cheats[c].fin = cheats[c].pret = 0;
  jouerMusique('combat'); ecran('pause');
  if (!db) { for (let i = 0; i < 4; i++) creerEnnemi('bot' + i, pointLibre()); return; }
  moi = base.child('joueurs').push().key;
  const fiche = base.child('joueurs/' + moi), coups = base.child('coups/' + moi);
  fiche.onDisconnect().remove(); coups.onDisconnect().remove();
  coups.on('child_added', s => {
    const c = s.val(); s.ref.remove();
    if (etat !== 'jeu') return;
    if (c.kill) marquer(); else subir(c.n, c.de);
  });
  base.child('joueurs').on('value', s => {
    if (etat !== 'jeu') return;
    const tous = s.val() || {};
    for (const id in ennemis) if (!tous[id]) retirer(id);
    for (const id in tous) {
      if (id === moi) continue;
      const j = tous[id], e = ennemis[id] || creerEnnemi(id, j);
      const gagne = e.k < BUT && j.k >= BUT;
      e.k = j.k; e.g.position.set(j.x, j.y, j.z); e.g.rotation.y = j.r;
      if (gagne) return terminer(false);
    }
  });
}
function envoyer() {
  const p = joueur.pos;
  base.child('joueurs/' + moi).set({ uid, x: p.x, y: p.y, z: p.z, r: camera.rotation.y, k: joueur.k });
}
function nettoyer() {
  for (const id in ennemis) retirer(id);
  if (db && moi) {
    const fiche = base.child('joueurs/' + moi), coups = base.child('coups/' + moi);
    base.child('joueurs').off(); coups.off();
    // Court délai pour que les autres voient le score final
    setTimeout(() => { fiche.remove(); coups.remove(); }, 1500);
    moi = null;
  }
}
function terminer(victoire) {
  etat = 'fin'; clic = false;
  if (db) envoyer();
  nettoyer(); document.exitPointerLock();
  $('resultat').textContent = victoire ? 'Victoire' : 'Défaite';
  ecran('fin'); jouerMusique(victoire ? 'victoire' : 'defaite');
}
function menu() {
  jeton++;
  if (etat === 'jeu') nettoyer();
  etat = 'lobby'; ecran('menu'); jouerMusique('lobby');
}

function marquer() {
  joueur.k++; son('elimination');
  if (joueur.k >= BUT) terminer(true);
}
function subir(n, auteur) {
  joueur.vie -= n; 
  if (joueur.vie > 0) return;
  if (db) base.child('coups/' + auteur).push({ kill: true });
  else if (++ennemis[auteur].k >= BUT) return terminer(false);
  reapparaitre();
}
function toucher(id, n) {
  const e = ennemis[id];
  if (!e) return;
  $('vise').classList.add('touche');
  setTimeout(() => $('vise').classList.remove('touche'), 100);
  if (db) return base.child('coups/' + id).push({ de: moi, n });
  e.vie -= n;
  if (e.vie <= 0) { e.vie = 100; e.g.position.copy(pointLibre()); marquer(); }
}

const rayon = new THREE.Raycaster();
function tirer(t) {
  const a = ARMES[arme];
  if (t < tirPret) return;
  if (a.mun && munitions[arme] === 0) { tirPret = t + .4; return recharger(t); }
  tirPret = t + a.cad; recharge = 0;
  if (a.mun) { munitions[arme]--; son(`arme-${a.id}-tir`); } else son('arme-couteau-attaque');
  if (a.id === 'pompe') setTimeout(() => son('arme-pompe-pompage'), 350);
  modele.position.z = -.44;
  frappe = t;
  const degats = {};
  camera.updateMatrixWorld();
  for (let i = 0; i < (a.plombs || 1); i++) {
    rayon.setFromCamera(new THREE.Vector2(hasard(a.disp || .01), hasard(a.disp || .01)), camera);
    rayon.far = a.portee || 100;
    scene.updateMatrixWorld();
    const h = rayon.intersectObjects([...murs, ...Object.values(ennemis).flatMap(e => e.g.children)], false)[0];
    if (!h) continue;
    const id = h.object.userData.id;
    if (id) degats[id] = (degats[id] || 0) + a.deg * (h.object.name === 'tete' ? 2 : 1);
  }
  for (const id in degats) {
    if (etat === 'jeu') toucher(id, degats[id]);
  }
}
function recharger(t) {
  const a = ARMES[arme];
  if (!a.mun || recharge || munitions[arme] >= a.mun) return;
  recharge = t + a.rech;
  son(`arme-${a.id}-rechargement`);
}

// Commandes
addEventListener('keydown', e => {
  touches[e.code] = true;
  if (etat !== 'jeu' || e.repeat) return;
  const t = performance.now() / 1000;
  const n = ['Digit1','Digit2','Digit3','Digit4','Digit5'].indexOf(e.code);
  if (n >= 0) changerArme(n);
  if (e.code === 'KeyR') recharger(t);
  if ((e.code === 'ShiftLeft' || e.code === 'KeyC') && joueur.sol) { joueur.glisse = .7; son('glissade'); }
  const c = cheats[e.code];
  if (c && performance.now() > (c.pret || 0)) { c.fin = performance.now() + 5000; c.pret = performance.now() + 20000; }
});
addEventListener('keyup', e => touches[e.code] = false);
addEventListener('mousedown', () => { if (document.pointerLockElement) { clic = true; tirer(performance.now() / 1000); } });
addEventListener('mouseup', () => clic = false);
addEventListener('mousemove', e => {
  if (!document.pointerLockElement) return;
  camera.rotation.y -= e.movementX * .0022;
  camera.rotation.x = Math.max(-1.5, Math.min(1.5, camera.rotation.x - e.movementY * .0022));
});
document.addEventListener('pointerlockchange', () => {
  clic = false;
  if (etat === 'jeu') ecran(document.pointerLockElement ? null : 'pause');
});
$('jouer').onclick = () => lancer('public');
$('creer').onclick = () => {
  if (!db) return message('Les parties privées demandent la configuration Firebase.');
  const lettres = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  lancer(Array.from(crypto.getRandomValues(new Uint8Array(6)), n => lettres[n % 32]).join(''));
};
$('rejoindre').onclick = async () => {
  if (!db || !uid) return message('Connexion Firebase nécessaire.');
  const code = $('code').value.trim().toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(code)) return message('Le code contient 6 caractères.');
  try {
    const s = await db.ref(`cheatffa/${code}/joueurs`).once('value');
    if (!s.exists()) return message('Aucune partie avec ce code.');
    if (etat === 'lobby') { message(''); lancer(code); }
  } catch (e) { message(`Impossible de rejoindre : ${e.code || e.message}`); }
};
$('reprendre').onclick = () => rendu.domElement.requestPointerLock();
$('quitter').onclick = $('retour').onclick = menu;
addEventListener('pointerdown', () => { if (etat === 'lobby') jouerMusique('lobby'); }, { once: true });

function bouger(dt) {
  const av = (touches.KeyW ? 1 : 0) - (touches.KeyS ? 1 : 0);
  const cote = (touches.KeyD ? 1 : 0) - (touches.KeyA ? 1 : 0);
  joueur.glisse = Math.max(0, joueur.glisse - dt);
  const v = (joueur.glisse ? 13 : 7) * (actif('KeyF') ? 1.7 : 1) * dt / (Math.hypot(av, cote) || 1);
  const s = Math.sin(camera.rotation.y), c = Math.cos(camera.rotation.y), p = joueur.pos;
  for (const [axe, d] of [['x', (-s * av + c * cote) * v], ['z', (-c * av - s * cote) * v]]) {
    p[axe] += d;
    if (bloque(p)) p[axe] -= d;
  }
  if (touches.Space && joueur.sol) { joueur.vy = actif('KeyV') ? 13 : 7.5; son('saut'); }
  joueur.vy -= 20 * dt;
  const y = p.y;
  p.y += joueur.vy * dt;
  joueur.sol = false;
  if (p.y <= 0 || bloque(p)) {
    joueur.sol = joueur.vy < 0;
    p.y = p.y <= 0 ? 0 : y;
    joueur.vy = 0;
  }
  camera.position.set(p.x, p.y + (joueur.glisse ? 1 : 1.65), p.z);
}
function bots(dt, t) {
  for (const id in ennemis) {
    const e = ennemis[id], p = e.g.position;
    const dir = e.cible.clone().sub(p).setY(0);
    const suivant = p.clone().addScaledVector(dir.normalize(), 3 * dt);
    if (bloque(suivant) || p.distanceTo(e.cible) < 1) e.cible = pointLibre();
    else { p.copy(suivant); e.g.rotation.y = Math.atan2(-dir.x, -dir.z); }
    if (t < e.tir) continue;
    e.tir = t + 1 + Math.random();
    const oeil = p.clone().setY(p.y + 1.6), vers = camera.position.clone().sub(oeil);
    rayon.set(oeil, vers.clone().normalize()); rayon.far = vers.length();
    if (vers.length() < 30 && !rayon.intersectObjects(murs).length && Math.random() < .35) subir(9, id);
    if (etat !== 'jeu') return;
  }
}

// ---------- Modèles 3D ----------
rendu.outputEncoding = THREE.sRGBEncoding;
const loader = new THREE.GLTFLoader();
const charger = (chemin, ok) => loader.load('assets/models/' + chemin + '.glb', ok, undefined,
  () => message(`Modèle introuvable : ${chemin}.glb (lance le jeu depuis un serveur)`));
const SKINS = [null, 0xffd23f, 0xff3d9a, 0x3dd6ff];
let skin = 0, frappe = -9, robot = null, bras = null;
const matieres = (o, f) => o.traverse(m => m.isMesh && [].concat(m.material).forEach(f));
const adoucir = o => matieres(o, m => { if ('metalness' in m) m.metalness = Math.min(m.metalness, .3); });

// rot : tourne le canon vers l'avant ; long : longueur en mètres ; d / g : main droite / gauche
[['g17', 0, .24, [0,-.06,.07], [-.03,-.09,.06]],
 ['fx-05_fusil_de_asalto_mexicano_low_poly', 0, .7, [0,-.07,.12], [0,-.05,-.14]],
 ['ak-47', Math.PI / 2, .72, [0,-.07,.1], [0,-.04,-.15]],
 ['low-poly_spas-12', Math.PI / 2, .72, [0,-.07,.1], [0,-.04,-.15]],
 ['utility_knife', -Math.PI / 2, .28, [0,-.02,.08], [-.3,-.2,.1]]
].forEach(([f, rot, long, d, g], i) => charger('weapons/' + f, gltf => {
  const axe = new THREE.Group(), groupe = new THREE.Group();
  axe.add(gltf.scene); axe.rotation.y = rot;
  const boite = new THREE.Box3().setFromObject(axe), taille = boite.getSize(new THREE.Vector3());
  const k = long / taille.z;
  axe.scale.setScalar(k);
  axe.position.copy(boite.getCenter(new THREE.Vector3())).multiplyScalar(-k);
  groupe.add(axe);
  adoucir(groupe);
  matieres(groupe, m => m.userData.base = m.color.getHex());
  groupe.traverse(o => o.frustumCulled = false);
  vignette(groupe, i);
  const pieces = ['Magazine_1', 'bm_magazine_low', 'bm_magazineBottom_low', 'Cube_Material006_0']
    .map(n => groupe.getObjectByName(n)).filter(Boolean);
  const culasse = groupe.getObjectByName('Slide_2');
  [...pieces, culasse].forEach(o => o && (o.userData.repos = o.position.clone()));
  vues[i] = { groupe, pieces, culasse, d: new THREE.Vector3(...d), g: new THREE.Vector3(...g) };
  modele.add(groupe);
  montrerArme(arme);
}));

// Image de chaque modèle dans sa case
for (let i = 0; i < 5; i++) $('cases').append(Object.assign(new Image(), { alt: ARMES[i].nom }));
function vignette(objet, i) {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(192, 104);
  const s = new THREE.Scene(), t = new THREE.Box3().setFromObject(objet).getSize(new THREE.Vector3());
  const l = Math.max(t.z, t.y * 1.85) * .55;
  const c = new THREE.OrthographicCamera(-l, l, l / 1.85, -l / 1.85, .01, 10);
  c.position.set(2, 0, 0); c.lookAt(0, 0, 0);
  s.add(new THREE.HemisphereLight(0xffffff, 0x666666, 1.6), objet);
  r.render(s, c);
  $('cases').children[i].src = r.domElement.toDataURL();
  s.remove(objet); r.dispose(); r.forceContextLoss();
}
function montrerArme(i) {
  vues.forEach((v, n) => v.groupe.visible = n === i);
  [...$('cases').children].forEach((c, n) => c.classList.toggle('choisie', n === i));
}
addEventListener('keydown', e => {
  if (e.code !== 'KeyT' || etat !== 'jeu' || !vues[arme]) return;
  skin = (skin + 1) % SKINS.length;
  matieres(vues[arme].groupe, m => m.color.setHex(SKINS[skin] ?? m.userData.base));
});

// ---------- Robot ----------
function preparer(scene3d) {
  const sol = [];
  scene3d.traverse(o => { if (o.name.startsWith('Ground')) sol.push(o); if (o.isMesh) o.frustumCulled = false; });
  sol.forEach(o => o.removeFromParent());
  adoucir(scene3d);
  scene3d.updateMatrixWorld(true);
  const os = debut => { let r; scene3d.traverse(o => { if (!r && o.isBone && o.name.startsWith(debut)) r = o; }); return r; };
  const y = n => os(n).getWorldPosition(new THREE.Vector3()).y;
  const pied = y('Bip001_L_Toe0'), k = 1.65 / (y('Bip001_Head') - pied);
  scene3d.scale.multiplyScalar(k);
  scene3d.rotation.y = Math.PI;
  return { os, pied: pied * k };
}
charger('characters/biped_robot', gltf => {
  robot = gltf;
  Object.values(ennemis).forEach(equiper);
});
function equiper(e) {
  if (!robot || e.mixer) return;
  const s = THREE.SkeletonUtils.clone(robot.scene), { pied } = preparer(s);
  s.position.y = .05 - pied;
  e.g.children.forEach(m => m.material.visible = false); // les boîtes restent pour les tirs
  e.g.add(s);
  e.mixer = new THREE.AnimationMixer(s);
  e.mixer.clipAction(robot.animations[0]).play();
  e.avant = e.g.position.clone();
}

// Bras à la première personne : on ne garde que les triangles des bras
charger('characters/biped_robot', gltf => {
  const s = gltf.scene, { os } = preparer(s);
  s.traverse(m => {
    if (!m.isSkinnedMesh) return;
    const geo = m.geometry, idx = geo.index, j = geo.attributes.skinIndex, w = geo.attributes.skinWeight, garde = [];
    const poids = (v, c) => [w.getX(v), w.getY(v), w.getZ(v), w.getW(v)][c];
    const estBras = v => {
      let n = 0;
      for (let c = 1; c < 4; c++) if (poids(v, c) > poids(v, n)) n = c;
      return /UpperArm|Forearm|Hand|Finger/.test(m.skeleton.bones[[j.getX(v), j.getY(v), j.getZ(v), j.getW(v)][n]].name);
    };
    const total = idx ? idx.count : geo.attributes.position.count;
    for (let t = 0; t < total; t += 3) {
      const tri = [0, 1, 2].map(c => idx ? idx.getX(t + c) : t + c);
      if (tri.every(estBras)) garde.push(...tri);
    }
    geo.setIndex(garde);
  });
  camera.add(s);
  camera.updateMatrixWorld(true);
  const milieu = new THREE.Vector3(), p = new THREE.Vector3();
  for (const c of 'LR') milieu.add(os(`Bip001_${c}_UpperArm`).getWorldPosition(p));
  s.position.add(new THREE.Vector3(.04, -.27, -.04).sub(camera.worldToLocal(milieu.multiplyScalar(.5))));
  bras = { s };
  for (const c of 'LR') {
    const b = n => os(`Bip001_${c}_${n}`);
    const doigts = ['Finger1_', 'Finger11', 'Finger12', 'Finger2_', 'Finger21', 'Finger22', 'Finger01', 'Finger02'].map(b);
    bras[c] = { haut: b('UpperArm'), avant: b('Forearm'), main: b('Hand'), index: b('Finger1_'), doigts };
  }
  [bras.L, bras.R].forEach(m => {
    [m.haut, m.avant, m.main, ...m.doigts].forEach(o => o.userData.q = o.quaternion.clone());
  });
});

const pos = o => o.getWorldPosition(new THREE.Vector3());
function viser(os, enfant, cible) {
  const o = pos(os), q = new THREE.Quaternion().setFromUnitVectors(pos(enfant).sub(o).normalize(), cible.clone().sub(o).normalize());
  q.multiply(os.getWorldQuaternion(new THREE.Quaternion()));
  os.quaternion.copy(os.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
  os.updateMatrixWorld(true);
}
function poserBras(m, cible, cote, serrage, gachette) {
  [m.haut, m.avant, m.main, ...m.doigts].forEach(o => o.quaternion.copy(o.userData.q));
  m.haut.updateMatrixWorld(true);
  const s = pos(m.haut), e = pos(m.avant), l1 = s.distanceTo(e), l2 = e.distanceTo(pos(m.main));
  const dir = cible.clone().sub(s), d = Math.min(dir.length(), (l1 + l2) * .999);
  dir.normalize();
  const coude = new THREE.Vector3(cote * .7, -1, .1).applyQuaternion(camera.quaternion);
  coude.addScaledVector(dir, -coude.dot(dir)).normalize();
  const a = Math.acos(THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  viser(m.haut, m.avant, s.clone().addScaledVector(dir, Math.cos(a) * l1).addScaledVector(coude, Math.sin(a) * l1));
  viser(m.avant, m.main, cible);
  const avant = new THREE.Vector3(-cote * .6, .1, -1).applyQuaternion(camera.quaternion);
  viser(m.main, m.index, pos(m.main).add(avant));
  // Doigts : pliage autour de l'axe Z du squelette Biped
  m.doigts.forEach((o, n) => o.rotateZ(n >= 6 ? serrage * .4 : n < 3 && gachette !== null ? gachette : serrage));
  m.haut.updateMatrixWorld(true);
}
function bougerPiece(o, bas, arriere) {
  o.position.copy(o.userData.repos);
  o.parent.updateWorldMatrix(true, false);
  const v = new THREE.Vector3(0, -bas, arriere).applyQuaternion(modele.getWorldQuaternion(new THREE.Quaternion()));
  o.position.copy(o.parent.worldToLocal(o.parent.localToWorld(o.position.clone()).add(v)));
}
const lisse = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
function animer(dt, t) {
  for (const e of Object.values(ennemis)) if (e.mixer) {
    if (e.avant.distanceToSquared(e.g.position) > 1e-5) e.mixer.update(dt);
    e.avant.copy(e.g.position);
  }
  const v = vues[arme];
  if (!v) return;
  const a = ARMES[arme];
  const p = recharge ? THREE.MathUtils.clamp(1 - (recharge - t) / a.rech, 0, 1) : 0;
  const penche = lisse(0, .2, p) * (1 - lisse(.8, 1, p));
  const sorti = lisse(.15, .35, p) * (1 - lisse(.55, .75, p));
  const coup = a.mun ? 0 : Math.sin(Math.min(1, (t - frappe) / .3) * Math.PI);
  modele.rotation.set(penche * .25 - coup * .5, coup * .7, penche * .55);
  modele.position.x = .16 - coup * .12;
  modele.updateWorldMatrix(true, true);
  v.pieces.forEach(o => bougerPiece(o, sorti * .22, 0));
  if (v.culasse) bougerPiece(v.culasse, 0, Math.max(0, 1 - (t - frappe) / .1) * .035);
  if (!bras) return;
  camera.updateMatrixWorld(true);
  const gauche = v.g.clone();
  // La main gauche va chercher le chargeur (ou la cartouche) puis revient
  if (recharge) gauche.lerp(new THREE.Vector3(-.02, -.1 - sorti * .22, a.id === 'pompe' ? .02 : -.02), penche);
  if (a.id === 'pompe' && !recharge) gauche.z += Math.sin(THREE.MathUtils.clamp((t - frappe - .35) / .35, 0, 1) * Math.PI) * .09;
  poserBras(bras.R, modele.localToWorld(v.d.clone()), 1, .85, t - frappe < .12 ? .8 : .35);
  poserBras(bras.L, modele.localToWorld(gauche), -1, a.mun ? .7 : .3, null);
}

let avant = performance.now();
function boucle(maintenant) {
  requestAnimationFrame(boucle);
  const dt = Math.min((maintenant - avant) / 1000, .05), t = maintenant / 1000;
  avant = maintenant;
  if (etat === 'jeu' && (db || document.pointerLockElement)) {
    bouger(dt);
    if (!db) bots(dt, t);
    if (clic && ARMES[arme].auto) tirer(t);
    if (recharge && t >= recharge) {
      const a = ARMES[arme];
      recharge = 0;
      munitions[arme] = a.id === 'pompe' ? munitions[arme] + 1 : a.mun;
      if (a.id === 'pompe') recharger(t);
    }
    if (db && etat === 'jeu' && t - dernierEnvoi > .08) { dernierEnvoi = t; envoyer(); }
  }
  if (etat === 'jeu') {
    modele.position.z += (-.5 - modele.position.z) * .2;
    animer(dt, t);
    const rival = Math.max(0, ...Object.values(ennemis).map(e => e.k));
    $('score').textContent = `Toi ${joueur.k} / ${BUT}   Meilleur rival ${rival}`;
    $('vie').textContent = `Vie ${Math.ceil(joueur.vie)}`;
    $('arme').textContent = `${ARMES[arme].nom} ${ARMES[arme].mun ? munitions[arme] + '/' + ARMES[arme].mun : ''}${recharge ? ' (recharge)' : ''}`;
    $('pouvoirs').textContent = Object.keys(cheats).map(k => {
      const c = cheats[k], reste = Math.ceil(((c.pret || 0) - performance.now()) / 1000);
      return `${c.nom} : ${actif(k) ? 'actif' : reste > 0 ? reste + ' s' : 'prêt'}`;
    }).join('\n');
    for (const e of Object.values(ennemis))
      e.g.traverse(m => { if (!m.isMesh) return; [].concat(m.material).forEach(x => x.depthTest = !actif('KeyG')); m.renderOrder = actif('KeyG') ? 1 : 0; });
  }
  rendu.render(scene, camera);
}
requestAnimationFrame(boucle);
