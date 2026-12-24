// Colle ici la configuration Firebase (laisser vide = entraînement contre des bots)
const FIREBASE_CONFIG = { apiKey: 'AIzaSyCOfQbyzYj8Cj1iWMpDdVqFbtGKQDytylw', authDomain: 'robot-cheater.firebaseapp.com',
  databaseURL: 'https://robot-cheater-default-rtdb.europe-west1.firebasedatabase.app', projectId: 'robot-cheater', appId: '1:144959205401:web:722d72c9fcba31fdc7fa88' };

const MUSIQUES = {};
['lobby','matchmaking','combat','victoire','defaite'].forEach(n => MUSIQUES[n] = `assets/musics/musique-${n}.mp3`);
const lecteur = new Audio();
lecteur.loop = true;
lecteur.volume = .15;
function jouerMusique(nom) {
  if (typeof banni !== 'undefined' && banni) nom = 'defaite';
  if (lecteur.getAttribute('src') !== MUSIQUES[nom]) lecteur.src = MUSIQUES[nom];
  lecteur.play().catch(() => {});
}
function son(nom) { new Audio(`assets/sounds/${nom}.mp3`).play().catch(() => {}); }

const ARMES = [
  { nom: 'Pistolet', id: 'pistolet', deg: 22, cad: .3, mun: 12, rech: 1.2, c: 0x999999 },
  { nom: 'Fusil d’assaut', id: 'fusil', deg: 16, cad: .1, mun: 30, rech: 2, auto: true, c: 0x3d6b4f },
  { nom: 'AK', id: 'ak', deg: 24, cad: .14, mun: 30, rech: 2.2, auto: true, c: 0x8a5a2b },
  { nom: 'Pompe', id: 'pompe', deg: 13, cad: .9, mun: 6, rech: .45, plombs: 7, disp: .06, c: 0x33334d },
  { nom: 'Couteau', id: 'couteau', deg: 999, cad: .5, portee: 2.5, c: 0xdddddd }
];
const BUT = 15;
const $ = id => document.getElementById(id);
const hasard = n => (Math.random() - .5) * n;

// Scène
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6f78c9);
scene.fog = new THREE.Fog(0x6f78c9, 60, 260);
const camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, .05, 500);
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
// ---------- Cartes GLB et collisions (grille de triangles) ----------
const CARTES = { fps_shooter_game_arena_map_v3: 75, town_arena_tdm_shooting_map: 180, low_poly_industrial_zone: 120 };
let grille = new Map(), carte = null, demi = 20, niveauSol = 0, nomCarte = '';
const BAS = new THREE.Vector3(0, -1, 0), C = 3, cle = (x, z) => Math.floor(x / C) + ',' + Math.floor(z / C);
function toucheCarte(o, dir, loin) {
  const ray = new THREE.Ray(o, dir), vus = new Set(), p = new THREE.Vector3(), q = new THREE.Vector3();
  let mieux = null;
  const plat = Math.hypot(dir.x, dir.z), pas = plat > .01 ? 1 / plat : loin;
  for (let d = 0; d <= loin + pas; d += pas) {
    ray.at(Math.min(d, loin), q);
    const k = cle(q.x, q.z);
    if (!vus.has(k)) {
      vus.add(k);
      for (const t of grille.get(k) || []) {
        if (!ray.intersectTriangle(t.a, t.b, t.c, false, p)) continue;
        const dist = o.distanceTo(p);
        if (dist <= loin && (!mieux || dist < mieux.distance)) mieux = { distance: dist, point: p.clone() };
      }
    }
    if (mieux && mieux.distance <= d - C) break;
    if (d >= loin) break;
  }
  return mieux;
}
async function chargerCarte(nom) {
  if (nom === nomCarte) return;
  const gltf = await new THREE.GLTFLoader().loadAsync(`assets/models/maps/${nom}.glb`);
  if (carte) scene.remove(carte);
  carte = gltf.scene;
  let boite = new THREE.Box3().setFromObject(carte);
  const t = boite.getSize(new THREE.Vector3()), k = CARTES[nom] / Math.max(t.x, t.z);
  carte.scale.multiplyScalar(k);
  carte.position.copy(boite.getCenter(new THREE.Vector3()).multiplyScalar(-k));
  carte.position.y = -boite.min.y * k;
  scene.add(carte); carte.updateMatrixWorld(true);
  demi = CARTES[nom] / 2; grille = new Map();
  carte.traverse(m => {
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j).applyMatrix4(m.matrixWorld));
      const tri = { a, b, c };
      for (let x = Math.floor(Math.min(a.x, b.x, c.x) / C); x <= Math.floor(Math.max(a.x, b.x, c.x) / C); x++)
        for (let z = Math.floor(Math.min(a.z, b.z, c.z) / C); z <= Math.floor(Math.max(a.z, b.z, c.z) / C); z++) {
          const cl = x + ',' + z;
          if (!grille.has(cl)) grille.set(cl, []);
          grille.get(cl).push(tri);
        }
    }
  });
  const sols = [];
  for (let i = 0; i < 80; i++) { const h = toucheCarte(new THREE.Vector3(hasard(demi), 200, hasard(demi)), BAS, 400); if (h) sols.push(h.point.y); }
  niveauSol = sols.sort((a, b) => a - b)[Math.floor(sols.length * .3)] || 0;
  const tous = [];
  for (let i = 0; i < 500; i++) { const h = sol(hasard(demi * 1.7), niveauSol + 40, hasard(demi * 1.7)); if (h) tous.push(h.point); }
  apparitions = tous.filter(p => Math.abs(p.y - niveauSol) < 2.5);
  if (apparitions.length < 15) apparitions = tous;
  nomCarte = nom;
}
const sol = (x, y, z) => toucheCarte(new THREE.Vector3(x, y, z), BAS, 60);
function libre(p, dx, dz) {
  const d = Math.hypot(dx, dz);
  return !d || [.8, 1.5].every(h => !toucheCarte(new THREE.Vector3(p.x, p.y + h, p.z), new THREE.Vector3(dx / d, 0, dz / d), d + .35));
}
let apparitions = [];
function pointLibre(loinDe) {
  if (!apparitions.length) return new THREE.Vector3(0, niveauSol + 2, 0);
  let mieux, score = -1;
  for (let i = 0; i < 8; i++) {
    const p = apparitions[Math.floor(Math.random() * apparitions.length)];
    const d = loinDe ? p.distanceTo(loinDe) : Math.random();
    if (d > score) { score = d; mieux = p; }
  }
  return mieux.clone();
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
const cheats = { KeyF: { nom: 'F Vitesse' }, KeyV: { nom: 'V Super saut' }, KeyG: { nom: 'G Wallhack' }, KeyE: { nom: 'E Aimbot' } };
let zoom = false, banni = false, arme = 4, munitions = [], tirPret = 0, recharge = 0, clic = false;
const actif = c => !!cheats[c].on && prog.cheats.includes(c);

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
setInterval(() => $('pieces').textContent = `🪙 ${prog.pieces} pièces`, 300);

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
  e.bulle = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 10), new THREE.MeshBasicMaterial({ color: 0xff8a1f, wireframe: true, transparent: true, opacity: .7 }));
  e.bulle.position.y = .95; e.bulle.visible = false; e.bulle.raycast = () => {};
  g.add(e.bulle);
  equiper(e);
  return e;
}
function retirer(id) { scene.remove(ennemis[id].g); delete ennemis[id]; }

function reapparaitre() {
  joueur.mort = 0; joueur.dernier = null; bandeauMort.style.display = 'none';
  joueur.pos.copy(pointLibre(joueur.pos));
  joueur.bouclier = performance.now() + 3000;
  joueur.vie = 100; joueur.vy = 0; recharge = 0;
  munitions = ARMES.map(a => a.mun);
}
function changerArme(i) {
  if (reglages.couteau || !equipees().includes(i)) i = 4;
  arme = i; recharge = 0;
  montrerArme(i);
}
function ecran(nom) {
  ['menu','attente','pause','fin','boutique','casier','touches','admin'].forEach(e => $(e).classList.toggle('cache', e !== nom));
  $('nav').classList.toggle('cache', !['menu','boutique','casier','touches'].includes(nom));
  $('hud').classList.toggle('cache', etat !== 'jeu');
}

function lancer(salle) {
  if (db && !uid) return message('Connexion à Firebase en cours. Si ça dure, vérifie ta configuration.');
  const essai = ++jeton;
  salleActuelle = salle;
  base = db && db.ref('cheatffa/' + salle);
  etat = 'matchmaking'; ecran('attente'); jouerMusique('matchmaking');
  Promise.all([chargerCarte(reglages.map), new Promise(ok => setTimeout(ok, 2000))])
    .then(() => { if (essai === jeton) entrer(); })
    .catch(() => { menu(); message(`Carte introuvable : ${reglages.map}.glb`); });
}
function entrer() {
  $('salle').textContent = salleActuelle.startsWith('public') ? 'Partie publique' : `Partie privée, code : ${salleActuelle}`;
  etat = 'jeu'; joueur.k = 0; reapparaitre(); changerArme(4);
  for (const c in cheats) cheats[c].on = false;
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
      if (j.m && !e.m) effetMort(e.g.position.clone(), e.s);
      e.w = j.w; e.m = j.m; e.g.visible = !j.m; e.k = j.k; e.b = j.b; e.g.scale.y = j.a ? .75 : 1; e.g.position.set(j.x, j.y, j.z); e.g.rotation.y = j.r;
      if (gagne) return terminer(false);
    }
  });
}
function envoyer() {
  const p = joueur.pos;
  base.child('joueurs/' + moi).set({ uid, w: arme, s: tenue, b: !!joueur.mort || joueur.bouclier > performance.now(), m: !!joueur.mort, a: !!touches[K.accroupir], x: p.x, y: p.y, z: p.z, r: camera.rotation.y, k: joueur.k });
}
function nettoyer() {
  joueur.mort = 0; bandeauMort.style.display = 'none';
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
  joueur.k++; son('elimination'); gagnerXP();
  if (joueur.k >= BUT) terminer(true);
}
function subir(n, auteur) {
  if (joueur.mort) return;
  if (performance.now() < joueur.bouclier) return;
  joueur.vie -= n; 
  if (joueur.vie > 0) return;
  if (db) base.child('coups/' + auteur).push({ kill: true });
  else if (++ennemis[auteur].k >= BUT) return terminer(false);
  mourir(ennemis[auteur]?.profil.pseudo);
}
function toucher(id, n) {
  const e = ennemis[id];
  if (!e || e.b || e.bouclier > performance.now()) return;
  $('vise').classList.add('touche');
  setTimeout(() => $('vise').classList.remove('touche'), 100);
  if (db) return base.child('coups/' + id).push({ de: moi, n });
  e.vie -= n;
  if (e.vie <= 0) { e.vie = 100; effetMort(e.g.position.clone(), e.s); e.g.position.copy(pointLibre(e.g.position)); e.cible = pointLibre(); e.bouclier = performance.now() + 3000; marquer(); }
}

const rayon = new THREE.Raycaster();
function tirer(t) {
  const a = ARMES[arme];
  if (joueur.mort || t < tirPret) return;
  if (a.mun && munitions[arme] === 0) { tirPret = t + .4; return recharger(t); }
  tirPret = t + a.cad; recharge = 0;
  if (a.mun) { munitions[arme]--; son(`arme-${a.id}-tir`); } else son('arme-couteau-attaque');
  if (a.id === 'pompe') setTimeout(() => son('arme-pompe-pompage'), 350);
  if (a.mun) modele.position.z = -.44;
  frappe = t;
  const degats = {};
  if (actif('KeyE')) viserAuto();
  camera.updateMatrixWorld();
  for (let i = 0; i < (a.plombs || 1); i++) {
    rayon.setFromCamera(new THREE.Vector2(hasard(a.disp || .01), hasard(a.disp || .01)), camera);
    rayon.far = a.portee || 100;
    scene.updateMatrixWorld();
    const h = rayon.intersectObjects(Object.values(ennemis).flatMap(e => e.g.children), false)[0];
    const mur = toucheCarte(rayon.ray.origin, rayon.ray.direction, h ? h.distance : rayon.far);
    if (a.mun) laser(mur ? mur.point : h ? h.point : rayon.ray.at(60, new THREE.Vector3()));
    if (mur || !h) continue;
    const id = h.object.userData.id;
    degats[id] = (degats[id] || 0) + a.deg * (h.object.name === 'tete' ? 2 : 1);
    effet('eclat', h.point, 250, o => { o.quaternion.copy(camera.quaternion); o.scale.setScalar(.9); });
    const s0 = sol(h.point.x, h.point.y, h.point.z);
    if (s0) effet('flaque', s0.point.setY(s0.point.y + .02), 8000, o => o.scale.setScalar(1.2));
  }
  for (const id in degats) {
    if (etat === 'jeu') toucher(id, degats[id]);
  }
}
function viserAuto() {
  const oeil = camera.position;
  const cibles = Object.values(ennemis).map(e => e.g.position.clone().setY(e.g.position.y + 1.6))
    .filter(c => !toucheCarte(oeil, c.clone().sub(oeil).normalize(), oeil.distanceTo(c)))
    .sort((a, b) => oeil.distanceTo(a) - oeil.distanceTo(b));
  if (cibles[0]) { camera.lookAt(cibles[0]); camera.rotation.z = 0; }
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
  if (e.code === K.couteau) changerArme(4);
  if (e.code === K.pistolet) changerArme(0);
  if (e.code === K.principale) changerArme(principale());
  if (e.code === K.recharger) recharger(t);
  if (e.code === K.glisser && joueur.sol) { joueur.glisse = .7; son('glissade'); }
  const c = cheats[e.code];
  if (c && prog.cheats.includes(e.code)) c.on = !c.on;
});
addEventListener('keyup', e => touches[e.code] = false);
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousedown', e => { if (e.button === 2) zoom = !!document.pointerLockElement;
  if (e.button === 0 && document.pointerLockElement) { clic = true; tirer(performance.now() / 1000); } });
addEventListener('mouseup', e => { if (e.button === 2) zoom = false; if (e.button === 0) clic = false; });
addEventListener('mousemove', e => {
  if (!document.pointerLockElement) return;
  camera.rotation.y -= e.movementX * (zoom ? .0012 : .0022);
  camera.rotation.x = Math.max(-1.5, Math.min(1.5, camera.rotation.x - e.movementY * (zoom ? .0012 : .0022)));
});
document.addEventListener('pointerlockchange', () => {
  clic = zoom = false;
  if (etat === 'jeu') ecran(document.pointerLockElement ? null : 'pause');
});
// Partie publique : on remplit le serveur 1 (16 joueurs) avant d'ouvrir le 2
$('jouer').onclick = async () => {
  lire();
  if (!db) return lancer('public');
  if (!uid) return message('Connexion en cours…');
  $('jouer').disabled = true;
  try {
    for (let n = 1; ; n++) {
      const salle = 'public-' + n;
      const nb = (await db.ref(`cheatffa/${salle}/joueurs`).once('value')).numChildren();
      if (nb >= 16) continue;
      const ref = db.ref(`cheatffa/${salle}/infos`);
      let infos;
      if (nb) infos = (await ref.once('value')).val();
      else infos = (await ref.transaction(c => c && Date.now() - c.t < 10000 ? c
        : { map: reglages.map, couteau: reglages.couteau, max: 16, t: Date.now() })).snapshot.val();
      if (etat === 'lobby') { Object.assign(reglages, infos || {}); lancer(salle); }
      break;
    }
  } catch (e) { message(`Impossible de rejoindre : ${e.code || e.message}`); }
  finally { $('jouer').disabled = false; }
};
$('creer').onclick = () => {
  if (!db) return message('Les parties privées demandent la configuration Firebase.');
  const lettres = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  if (!uid) return message('Connexion en cours…');
  lire();
  lancer(Array.from(crypto.getRandomValues(new Uint8Array(6)), n => lettres[n % 32]).join(''));
  base.child('infos').set(reglages);
};
$('rejoindre').onclick = async () => {
  if (!db || !uid) return message('Connexion Firebase nécessaire.');
  const code = $('code').value.trim().toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(code)) return message('Le code contient 6 caractères.');
  try {
    const s = await db.ref(`cheatffa/${code}/joueurs`).once('value');
    if (!s.exists()) return message('Aucune partie avec ce code.');
    const infos = (await db.ref(`cheatffa/${code}/infos`).once('value')).val();
    if (!infos) return message('Partie invalide.');
    if (s.numChildren() >= infos.max) return message('Partie pleine.');
    if (etat === 'lobby') { message(''); Object.assign(reglages, infos); lancer(code); }
  } catch (e) { message(`Impossible de rejoindre : ${e.code || e.message}`); }
};
$('reprendre').onclick = () => rendu.domElement.requestPointerLock();
$('quitter').onclick = $('retour').onclick = menu;
addEventListener('pointerdown', () => { if (etat === 'lobby') jouerMusique('lobby'); }, { once: true });

function bouger(dt) {
  const av = (touches.KeyW ? 1 : 0) - (touches.KeyS ? 1 : 0);
  const cote = (touches.KeyD ? 1 : 0) - (touches.KeyA ? 1 : 0);
  joueur.glisse = Math.max(0, joueur.glisse - dt);
  const v = (joueur.glisse ? 13 : touches[K.accroupir] ? 3.5 : 7) * (actif('KeyF') ? 1.7 : 1) * dt / (Math.hypot(av, cote) || 1);
  const s = Math.sin(camera.rotation.y), c = Math.cos(camera.rotation.y), p = joueur.pos;
  for (const [dx, dz] of [[(-s * av + c * cote) * v, 0], [0, (-c * av - s * cote) * v]])
    if (libre(p, dx, dz)) { p.x += dx; p.z += dz; }
  if (touches.Space && joueur.sol) { joueur.vy = actif('KeyV') ? 13 : 7.5; son('saut'); }
  joueur.vy -= 20 * dt;
  p.y += joueur.vy * dt;
  const h = sol(p.x, p.y + .7, p.z);
  joueur.sol = !!h && joueur.vy <= 0 && p.y <= h.point.y + .05;
  if (joueur.sol) { p.y = h.point.y; joueur.vy = 0; joueur.dernier = p.clone(); }
  if (p.y < niveauSol - 8) {
    joueur.k = Math.max(0, joueur.k - 1);
    son('mort');
    mourir();
  }
  camera.position.set(p.x, p.y + (joueur.glisse ? 1 : touches[K.accroupir] ? 1.1 : 1.65), p.z);
}
function bots(dt, t) {
  for (const id in ennemis) {
    const e = ennemis[id], p = e.g.position;
    const dir = e.cible.clone().sub(p).setY(0);
    const suivant = p.clone().addScaledVector(dir.normalize(), 3 * dt);
    const h = sol(suivant.x, p.y + .7, suivant.z);
    if (!h || !libre(p, suivant.x - p.x, suivant.z - p.z) || Math.hypot(e.cible.x - p.x, e.cible.z - p.z) < 1) e.cible = pointLibre();
    else { p.copy(suivant).setY(h.point.y); e.g.rotation.y = Math.atan2(-dir.x, -dir.z); }
    if (t < e.tir) continue;
    e.tir = t + 1 + Math.random();
    const oeil = p.clone().setY(p.y + 1.6), vers = camera.position.clone().sub(oeil);
    rayon.set(oeil, vers.clone().normalize()); rayon.far = vers.length();
    if (vers.length() < 30 && !toucheCarte(oeil, rayon.ray.direction, rayon.far) && Math.random() < .35) subir(9, id);
    if (etat !== 'jeu') return;
  }
}

// ---------- Réglages, boutique, battle pass ----------
const reglages = { map: Object.keys(CARTES)[0], max: 8, couteau: false };
const lire = () => Object.assign(reglages, { map: $('map').value, max: +$('max').value, couteau: $('couteau').checked });
const prog = { xp: 0, pieces: 300, cheats: [], armes: [], reclame: 1, jour: '' };
const BOUTIQUE = { KeyF: ['Vitesse', 'Commun', 200], KeyV: ['Super saut', 'Rare', 400], KeyG: ['Wallhack', 'Épique', 800], KeyE: ['Aimbot', 'Légendaire', 1500] };
const sauverProg = () => uid && fs.doc('progression/' + uid).set(prog).catch(e => message(`Progression non enregistrée : ${e.code}`));
if (fs) firebase.auth().onAuthStateChanged(async u => {
  if (!u) return;
  try { const d = await fs.doc('progression/' + u.uid).get(); if (d.exists) Object.assign(prog, d.data()); }
  catch (e) { message(`Progression illisible : ${e.code}`); }
});
const niveau = () => 1 + Math.floor(prog.xp / 300);
function gagnerXP() {
  prog.xp += 100; prog.pieces += 50;
  sauverProg();
}
const aujourdhui = () => new Date().toLocaleDateString('fr-CA');
const recompense = n => n === 50 ? 'AK' : n % 5 === 0 ? 'Coffre' : '100 pièces';
function donnerArme() {
  const reste = ['pistolet', 'fusil', 'pompe'].filter(a => !prog.armes.includes(a));
  if (!reste.length) { prog.pieces += 250; return 'doublon, +250 pièces'; }
  const a = reste[Math.floor(Math.random() * reste.length)];
  prog.armes.push(a);
  return ARMES.find(x => x.id === a).nom + ' débloqué';
}
$('coffre').onclick = () => {
  if (prog.pieces < 500) return boutique('Il faut 500 pièces.');
  prog.pieces -= 500;
  const gain = donnerArme(); sauverProg(); boutique(`Coffre : ${gain}`);
};
$('cadeau').onclick = () => {
  if (prog.jour === aujourdhui()) return;
  prog.jour = aujourdhui(); prog.pieces += 200; sauverProg(); boutique('Cadeau du jour : +200 pièces');
};
$('reclamer').onclick = () => {
  const gains = [];
  while (prog.reclame < Math.min(niveau(), 50)) {
    const n = ++prog.reclame;
    if (n === 50) { prog.armes.push('ak'); gains.push('AK débloquée'); }
    else if (n % 5 === 0) gains.push(donnerArme());
    else prog.pieces += 100;
  }
  sauverProg(); boutique(['Récompenses récupérées', ...gains].join(', '));
};
function debloquer(k) { prog.cheats.push(k); sauverProg(); }
function boutique(info = '') {
  ecran('boutique');
  $('solde').textContent = `${prog.pieces} pièces · Niveau ${niveau()} · ${prog.xp % 300}/300 XP`;
  $('passe').replaceChildren(...Array.from({ length: 49 }, (_, i) => {
    const n = i + 2, d = document.createElement('div');
    d.textContent = `Niv. ${n}\n${recompense(n)}${n <= prog.reclame ? '\n✓' : ''}`;
    d.className = n <= prog.reclame ? 'pris' : n <= niveau() ? 'dispo' : '';
    return d;
  }));
  $('reclamer').disabled = Math.min(niveau(), 50) <= prog.reclame;
  $('cadeau').disabled = prog.jour === aujourdhui();
  $('resultatPack').textContent = info;
  $('articles').replaceChildren(...Object.entries(BOUTIQUE).map(([k, [nom, rarete, prix]]) => {
    const b = document.createElement('button'), a = prog.cheats.includes(k);
    b.textContent = `${nom} (${rarete}) : ${a ? 'possédé' : prix}`;
    b.disabled = a || prog.pieces < prix;
    b.onclick = () => { prog.pieces -= prix; debloquer(k); boutique(); };
    return b;
  }));
}
$('ouvrirBoutique').onclick = () => boutique();
$('fermer').onclick = () => ecran('menu');
$('pack').onclick = () => {
  if (prog.pieces < 300) return boutique('Il faut 300 pièces.');
  prog.pieces -= 300;
  const n = Math.random() * 100, k = n < 55 ? 'KeyF' : n < 85 ? 'KeyV' : n < 97 ? 'KeyG' : 'KeyE';
  $('resultatPack').textContent = 'Ouverture…'; $('pack').disabled = true;
  setTimeout(() => {
    const [nom, rarete] = BOUTIQUE[k], double = prog.cheats.includes(k);
    if (double) { prog.pieces += 100; sauverProg(); } else debloquer(k);
    $('pack').disabled = false;
    boutique(`${rarete.toUpperCase()} : ${nom}${double ? ' (doublon, +100 pièces)' : ''}`);
  }, 1500);
};

// ---------- Sang et laser ----------
const effets = {};
for (const [n, f] of [['laser', 'laser_shot'], ['eclat', 'blood_splash_flat'], ['flaque', 'small_blood_splatter']])
  new THREE.GLTFLoader().load(`assets/models/effects/${f}.glb`, g => {
    const b = new THREE.Box3().setFromObject(g.scene), t = b.getSize(new THREE.Vector3());
    g.scene.position.sub(b.getCenter(new THREE.Vector3()));
    const axe = new THREE.Group(), fin = new THREE.Group();
    axe.add(g.scene);
    if (n === 'laser') { if (t.x > t.z && t.x > t.y) axe.rotation.y = Math.PI / 2; else if (t.y > t.z) axe.rotation.x = Math.PI / 2; }
    axe.scale.setScalar(1 / Math.max(t.x, t.y, t.z));
    fin.add(axe); effets[n] = fin;
  });
function effet(nom, point, duree, regler) {
  if (!effets[nom]) return;
  const o = effets[nom].clone();
  o.position.copy(point); regler(o); scene.add(o);
  setTimeout(() => scene.remove(o), duree);
}
function laser(fin) {
  const debut = camera.localToWorld(new THREE.Vector3(.16, -.17, -.9));
  effet('laser', debut.clone().lerp(fin, .5), 80, o => { o.lookAt(fin); o.scale.set(1, 1, debut.distanceTo(fin)); });
}

// ---------- Modèles 3D ----------
rendu.outputEncoding = THREE.sRGBEncoding;
const loader = new THREE.GLTFLoader();
const charger = (chemin, ok) => loader.load('assets/models/' + chemin + '.glb', ok, undefined,
  () => message(`Modèle introuvable : ${chemin}.glb (lance le jeu depuis un serveur)`));
let frappe = -9, robot = null, bras = null;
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
  [...$('cases').children].forEach((c, n) => { c.classList.toggle('choisie', n === i); c.style.display = equipees().includes(n) ? '' : 'none'; c.classList.toggle('bloquee', n !== 4 && !prog.armes.includes(ARMES[n].id)); });
}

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
  gltf.animations.forEach(a => a.tracks = a.tracks.filter(p => !(p.name.endsWith('.position') && /rootJoint|Bip001_0|Pelvis/.test(p.name))));
  robot = gltf;
  Object.values(ennemis).forEach(equiper);
});
function equiper(e) {
  if (e.habille) return;
  if (e.s && TENUES[e.s]) {
    e.habille = true;
    e.g.children.forEach(m => { if (m !== e.bulle && m.material) m.material.visible = false; });
    chargerTenue(e.s).then(o => { e.corps = o; e.g.add(o); }).catch(() => {});
    return;
  }
  if (!robot) return;
  e.habille = true;
  const s = THREE.SkeletonUtils.clone(robot.scene), { pied } = preparer(s);
  s.position.y = .05 - pied;
  e.g.children.forEach(m => { if (m !== e.bulle && m.material) m.material.visible = false; }); // les boîtes restent pour les tirs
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
  s.userData.bras = true;
  brasRobot = bras;
  brasDe(tenue);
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
  if (m.index) viser(m.main, m.index, pos(m.main).add(avant));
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
  for (const e of Object.values(ennemis)) {
    e.avant ||= e.g.position.clone();
    if (e.avant.distanceToSquared(e.g.position) > 1e-5) {
      const u = e.corps?.userData;
      if (u?.mixer) u.mixer.update(dt);
      else if (u) marcher(u, u.temps += dt);
      if (e.mixer) e.mixer.update(dt);
    }
    e.avant.copy(e.g.position);
  }
  Object.values(ennemis).forEach(armer);
  const v = vues[arme];
  if (!v) return;
  const a = ARMES[arme];
  const p = recharge ? THREE.MathUtils.clamp(1 - (recharge - t) / a.rech, 0, 1) : 0;
  const penche = lisse(0, .2, p) * (1 - lisse(.8, 1, p));
  const sorti = lisse(.15, .35, p) * (1 - lisse(.55, .75, p));
  const coup = a.mun ? 0 : Math.sin(Math.min(1, (t - frappe) / .3) * Math.PI);
  modele.rotation.set(penche * .25 - coup * .5, coup * .7, penche * .55);
  modele.position.x = (zoom && a.mun ? 0 : .16) - coup * .12;
  modele.position.y = zoom && a.mun ? -.16 : -.2;
  if (!a.mun) modele.position.z = -.5 - coup * .18;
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

// ---------- Casier, touches, boîtes ----------
const K = { couteau: 'Digit1', pistolet: 'Digit2', principale: 'Digit3', recharger: 'KeyR', accroupir: 'KeyC', glisser: 'ShiftLeft' };
let choix = 'fusil';
try { const d = JSON.parse(localStorage.getItem('cheatffa') || '{}'); Object.assign(K, d.K); choix = d.choix || choix; } catch {}
const garder = () => { try { localStorage.setItem('cheatffa', JSON.stringify({ K, choix })); } catch {} };
function principale() {
  const id = prog.armes.includes(choix) ? choix : ['fusil', 'ak', 'pompe'].find(a => prog.armes.includes(a));
  return id ? ARMES.findIndex(a => a.id === id) : -1;
}
const equipees = () => [4, prog.armes.includes('pistolet') ? 0 : -1, principale()].filter(i => i >= 0);
addEventListener('wheel', e => {
  if (etat !== 'jeu' || !document.pointerLockElement) return;
  const l = equipees();
  changerArme(l[(l.indexOf(arme) + (e.deltaY > 0 ? 1 : l.length - 1)) % l.length]);
});
const bouton = (texte, clic, inactif) => Object.assign(document.createElement('button'), { textContent: texte, onclick: clic, disabled: !!inactif });
let casier = function () {
  ecran('casier');
  const pris = principale();
  $('principales').replaceChildren(...[1, 2, 3].map(i => {
    const a = ARMES[i], a_moi = prog.armes.includes(a.id);
    return bouton(`${a.nom}${!a_moi ? ' (verrouillée)' : i === pris ? ' ✓' : ''}`, () => { choix = a.id; garder(); casier(); }, !a_moi);
  }));
  $('fixes').textContent = `Couteau ✓  |  Pistolet ${prog.armes.includes('pistolet') ? '✓' : 'verrouillé (coffre)'}`;
}
let attend = null;
const libelle = c => c.startsWith('Digit') ? c.slice(5) + ' / ' + '&é"\'('[+c.slice(5) - 1] : c.replace('Key', '');
function menuTouches() {
  ecran('touches');
  $('listeTouches').replaceChildren(...Object.keys(K).map(a => bouton(`${a} : ${attend === a ? 'appuie sur une touche…' : libelle(K[a])}`, () => { attend = a; menuTouches(); })));
}
addEventListener('keydown', e => {
  if (!attend) return;
  e.preventDefault();
  // Ctrl ferme l'onglet avec Z (W) ; les autres sont déjà prises
  if (!/^Control|^Meta|^Escape$|^Key[WASDFVGE]$|^Space$/.test(e.code)) {
    const autre = Object.keys(K).find(a => K[a] === e.code);
    if (autre) K[autre] = K[attend];
    K[attend] = e.code; garder();
  }
  attend = null; menuTouches();
});
$('ouvrirCasier').onclick = casier;
$('ouvrirTouches').onclick = menuTouches;
$('fermerCasier').onclick = $('fermerTouches').onclick = () => { attend = null; ecran('menu'); };

function ouvrirBoite(texte, couleur) {
  const b = $('boite');
  b.style.setProperty('--c', couleur);
  $('gain').textContent = texte;
  b.className = ''; void b.offsetWidth; b.className = 'ouvre';
  setTimeout(() => b.onclick = () => { b.className = 'cache'; b.onclick = null; boutique(); }, 2200);
}
$('pack').onclick = () => {
  if (prog.pieces < 300) return boutique('Il faut 300 pièces.');
  prog.pieces -= 300;
  const n = Math.random() * 100, k = n < 55 ? 'KeyF' : n < 85 ? 'KeyV' : n < 97 ? 'KeyG' : 'KeyE';
  const [nom, rarete] = BOUTIQUE[k], double = prog.cheats.includes(k);
  if (double) { prog.pieces += 100; sauverProg(); } else debloquer(k);
  ouvrirBoite(`${rarete} : ${nom}${double ? ' (doublon, +100)' : ''}`, { KeyF: '#b8c4d6', KeyV: '#3d9bff', KeyG: '#b45cff', KeyE: '#ffd23f' }[k]);
};
$('coffre').onclick = () => {
  if (prog.pieces < 500) return boutique('Il faut 500 pièces.');
  prog.pieces -= 500;
  const gain = donnerArme(); sauverProg(); ouvrirBoite(gain, '#ff8a1f');
};
function boucliers(t) {
  $('bouclier').className = etat === 'jeu' && performance.now() < joueur.bouclier ? '' : 'cache';
  for (const e of Object.values(ennemis)) {
    e.bulle.visible = !!e.b || e.bouclier > performance.now();
    e.bulle.scale.setScalar(1 + Math.sin(t * 12) * .08);
    e.bulle.rotation.y = t * 3;
  }
}

// ---------- Tenues et viseurs ----------
const TENUES = {
  robot: ['biped_robot', 'Robot'],
  franklin: ['franklin_male_character__low_poly', 'Urbain'], tactique: ['military_tactical_suit_lowpolygameready', 'Tactique'],
  civil: ['citizen_suit_mw2', 'Civil'], humain: ['rigged_t-pose_human_male_w_50_face_blendshapes', 'Classique'],
  araignee: ['miles_morales_-_blender_cycles_with_rig', 'Miles'], cqc: ['cod_mwii_-_shadow_company_cqc_specialist_gmod', 'CQC'],
  zombie: ['zombie', 'Zombie']
};
const VISEURS = { plus: ['+', '#fff'], point: ['•', '#3dffb0'], cercle: ['◎', '#ffd23f'], croix: ['✕', '#ff3d9a'], carre: ['⊡', '#3dd6ff'] };
let tenue = 'robot', viseur = 'plus';
try { const d = JSON.parse(localStorage.getItem('cheatffa-look2') || '{}'); tenue = d.tenue || tenue; viseur = d.viseur || viseur; } catch {}
const cache3d = {};
// Modèle sans squelette (Franklin) : on plie les bras en déplaçant les points
function baisserBras(scene3d) {
  scene3d.updateMatrixWorld(true);
  const boite = new THREE.Box3().setFromObject(scene3d), t = boite.getSize(new THREE.Vector3()), c = boite.getCenter(new THREE.Vector3());
  const ax = t.x > t.z ? 'x' : 'z', H = t.y, sortie = new THREE.Group();
  scene3d.traverse(m => {
    if (!m.isMesh) return;
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i), dx = v[ax] - c[ax], cote = Math.sign(dx);
      if (v.y < boite.min.y + .62 * H) continue;
      const angle = 1.35 * THREE.MathUtils.smoothstep(Math.abs(dx), .09 * H, .15 * H);
      if (!angle) continue;
      const px = cote * .11 * H, py = boite.min.y + .8 * H, x = dx - px, y = v.y - py;
      v[ax] = c[ax] + px + x * Math.cos(angle) + cote * y * Math.sin(angle);
      v.y = py - cote * x * Math.sin(angle) + y * Math.cos(angle);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    sortie.add(new THREE.Mesh(geo, m.material));
  });
  return sortie;
}
// Modèle avec squelette : bras le long du corps, repères pour la marche
function poser(o) {
  const os = [];
  o.traverse(n => { if (n.isBone && !/_\d+_\d+$/.test(n.name)) os.push(n); });
  const centre = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).x, membres = [];
  for (const haut of os.filter(n => /upper_?arm|(Left|Right)Arm/i.test(n.name))) {
    const coude = os.find(n => /fore_?arm/i.test(n.name) && n.parent && (n.parent === haut || n.parent.parent === haut));
    if (!coude) continue;
    const p = pos(haut), cote = Math.sign(p.x - centre) || 1;
    viser(haut, coude, p.clone().add(new THREE.Vector3(cote * .18, -1, 0)));
    membres.push({ os: haut, sens: -cote * .5 });
  }
  for (const n of os.filter(n => /thigh|UpLeg/i.test(n.name)))
    if (!membres.some(m => m.os.name.slice(0, -4) === n.name.slice(0, -4))) membres.push({ os: n, sens: Math.sign(pos(n).x - centre) || 1 });
  membres.forEach(m => m.repos = m.os.quaternion.clone());
  return membres;
}
function marcher(u, temps) {
  for (const m of u.membres) {
    const parent = m.os.parent.getWorldQuaternion(new THREE.Quaternion());
    const axe = new THREE.Vector3(1, 0, 0).applyQuaternion(parent.invert());
    m.os.quaternion.copy(m.repos).premultiply(new THREE.Quaternion().setFromAxisAngle(axe, Math.sin(temps * 9) * .55 * m.sens));
  }
}
async function chargerTenue(id) {
  cache3d[id] ||= new THREE.GLTFLoader().loadAsync(`assets/models/characters/${TENUES[id][0]}.glb`).then(g => {
    const sol = []; let squelette = false;
    g.scene.traverse(n => { if (n.name.startsWith('Ground')) sol.push(n); if (n.isBone) squelette = true; });
    sol.forEach(n => n.removeFromParent());
    g.animations.forEach(a => a.tracks = a.tracks.filter(p => !(p.name.endsWith('.position') && /rootJoint|Bip001_0|Pelvis|Hips/.test(p.name))));
    if (!squelette) g.scene = baisserBras(g.scene);
    return g;
  });
  const gltf = await cache3d[id], o = THREE.SkeletonUtils.clone(gltf.scene), u = { membres: [], mixer: null, temps: 0 };
  if (gltf.animations.length) {
    u.mixer = new THREE.AnimationMixer(o);
    u.mixer.clipAction(gltf.animations[0]).play();
    u.mixer.update(.01);
  }
  o.updateMatrixWorld(true);
  if (!u.mixer) { u.membres = poser(o); o.updateMatrixWorld(true); }
  const boite = new THREE.Box3(), p = new THREE.Vector3();
  o.traverse(n => { if (n.isBone) boite.expandByPoint(n.getWorldPosition(p)); if (n.isMesh) n.frustumCulled = false; });
  if (boite.isEmpty()) boite.setFromObject(o);
  const k = 1.75 / (boite.max.y - boite.min.y), c = boite.getCenter(new THREE.Vector3());
  o.scale.multiplyScalar(k);
  o.position.set(-c.x * k, -boite.min.y * k, -c.z * k);
  const g = new THREE.Group(); g.add(o); g.rotation.y = Math.PI; adoucir(g);
  g.userData = u;
  return g;
}

// ---------- Élimination façon battle royale ----------
const morts = [];
const bandeauMort = document.createElement('div');
bandeauMort.style.cssText = 'position:fixed;left:0;right:0;bottom:18%;display:none;text-align:center;font-size:44px;font-weight:700;pointer-events:none;background:linear-gradient(90deg,transparent,#d4001acc,transparent);padding:12px';
document.body.append(bandeauMort);
function effetMort(point, id) {
  const g = new THREE.Group(), bleu = new THREE.MeshBasicMaterial({ color: 0x55d6ff, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending });
  g.position.copy(point);
  const rayonBleu = new THREE.Mesh(new THREE.CylinderGeometry(.6, .9, 8, 20, 1, true), bleu);
  rayonBleu.position.y = 4;
  const cubes = Array.from({ length: 45 }, () => {
    const c = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1), bleu);
    c.position.set(hasard(.9), Math.random() * 1.8, hasard(.9));
    c.userData.v = 1 + Math.random() * 3;
    g.add(c); return c;
  });
  g.add(rayonBleu); scene.add(g);
  const m = { g, cubes, rayonBleu, age: 0, corps: null };
  morts.push(m);
  chargerTenue(TENUES[id] ? id : 'robot').then(c => { m.corps = c; g.add(c); }).catch(() => {});
}
function animerMorts(dt) {
  for (let i = morts.length - 1; i >= 0; i--) {
    const m = morts[i];
    m.age += dt;
    const p = THREE.MathUtils.smoothstep(m.age, .5, 2.2);
    m.cubes.forEach(c => { c.position.y += c.userData.v * dt * p * 2; c.rotation.x += dt * 5; });
    m.rayonBleu.scale.x = m.rayonBleu.scale.z = Math.min(1, m.age * 4) * (1 - p * .8);
    if (m.corps) { m.corps.position.y = p * p * 3; m.corps.scale.set(1 - p, 1 + p * .6, 1 - p); m.corps.rotation.y += dt * p * 12; }
    if (m.age > 2.4) { scene.remove(m.g); morts.splice(i, 1); }
  }
}
function mourir(par) {
  joueur.mort = performance.now() + 2600; clic = zoom = false;
  joueur.lieu = (joueur.dernier || joueur.pos).clone();
  effetMort(joueur.lieu, tenue);
  bandeauMort.textContent = par ? `ÉLIMINÉ par ${par}` : 'ÉLIMINÉ';
  bandeauMort.style.display = 'block';
}
function spectateur(t) {
  const c = joueur.lieu;
  camera.position.set(c.x + Math.sin(t) * 3.5, c.y + 2.4, c.z + Math.cos(t) * 3.5);
  camera.lookAt(c.x, c.y + 1.2, c.z);
  camera.rotation.z = 0;
  if (performance.now() >= joueur.mort) { reapparaitre(); camera.rotation.x = 0; }
}

const vitrine = new THREE.Group();
vitrine.position.set(.9, -1.1, -2.4); camera.add(vitrine);
function habiller() {
  brasDe(tenue);
  try { localStorage.setItem('cheatffa-look2', JSON.stringify({ tenue, viseur })); } catch {}
  $('vise').textContent = VISEURS[viseur][0]; $('vise').style.color = VISEURS[viseur][1];
  const voulu = tenue;
  chargerTenue(voulu).then(g => { if (voulu === tenue) { vitrine.clear(); g.rotation.y = 0; vitrine.add(g); } })
    .catch(() => message(`Tenue introuvable : ${TENUES[voulu][0]}.glb`));
}
if (!TENUES[tenue]) tenue = 'robot';
habiller();
const possede = (liste, base) => [base, ...(liste === 'skins' ? ['robot'] : []), ...(prog[liste] || [])];
const casierArmes = casier;
casier = () => {
  casierArmes();
  $('tenues').replaceChildren(...Object.entries(TENUES).map(([id, [, nom]]) =>
    bouton(nom + (id === tenue ? ' ✓' : ''), () => { tenue = id; habiller(); casier(); }, !possede('skins', 'franklin').includes(id))));
  $('viseurs').replaceChildren(...Object.entries(VISEURS).map(([id, [signe]]) =>
    bouton(signe + (id === viseur ? ' ✓' : ''), () => { viseur = id; habiller(); casier(); }, !possede('viseurs', 'plus').includes(id))));
};
$('ouvrirCasier').onclick = casier;
function tirage(prix, liste, base, choix, nom) {
  if (prog.pieces < prix) return boutique(`Il faut ${prix} pièces.`);
  const reste = Object.keys(choix).filter(id => !possede(liste, base).includes(id));
  if (!reste.length) return boutique('Tu as déjà tout.');
  const id = reste[Math.floor(Math.random() * reste.length)];
  prog.pieces -= prix; (prog[liste] ||= []).push(id); sauverProg();
  ouvrirBoite(nom(id), '#3dd6ff');
}
$('boiteTenue').onclick = () => tirage(1000, 'skins', 'franklin', TENUES, id => `Tenue : ${TENUES[id][1]}`);
$('packViseur').onclick = () => tirage(300, 'viseurs', 'plus', VISEURS, id => `Viseur : ${VISEURS[id][0]}`);

// ---------- Onglets ----------
$('lancerMenu').onclick = () => $('lancement').classList.toggle('cache');
$('ongletJouer').onclick = () => ecran('menu');
$('ongletPass').onclick = () => { boutique(); $('passe').scrollIntoView(); };

// ---------- Pseudo, bannissements, admin ----------
const ADMIN = 'admin@cheatffa.app'; // le mot de passe reste dans Firebase, jamais dans ce fichier
const sur = texte => confirm(`Êtes-vous sûr ? ${texte}`);
$('pseudo').onchange = () => {
  const p = $('pseudo').value.trim().slice(0, 16);
  if (!uid || !p || p === profil.pseudo) return afficherProfil();
  if (profil.pseudo === 'Joueur') {
    if (sur(`« ${p} » sera verrouillé.`)) { profil.pseudo = p; sauver(); db.ref('annuaire/' + uid).set(p); }
  } else if (sur(`Demander à changer pour « ${p} » ?`)) fs.doc('demandes/' + uid).set({ pseudo: p }).then(() => message('Demande envoyée.'));
  afficherProfil();
};
if (fs) firebase.auth().onAuthStateChanged(async u => {
  if (!u) return;
  db.ref('bans/' + u.uid).on('value', s => {
    if (!s.exists()) { if (banni) location.reload(); return; }
    if (etat !== 'lobby') menu();
    banni = true; document.exitPointerLock();
    $('banni').className = ''; lecteur.volume = .8; jouerMusique('defaite');
  });
  const d = await fs.doc('profils/' + u.uid).get().catch(() => null);
  db.ref('annuaire/' + u.uid).set(d?.data()?.pseudo || 'Joueur');
});
addEventListener('pointerdown', () => { if (banni) lecteur.play().catch(() => {}); });
let adm = null;
$('pieces').onclick = () => { if (etat === 'lobby') ecran('admin'); };
$('connexion').onclick = async () => {
  if (!db) return;
  adm ||= firebase.initializeApp(FIREBASE_CONFIG, 'admin');
  try {
    await adm.auth().setPersistence('none');
    await adm.auth().signInWithEmailAndPassword(ADMIN, $('mdp').value);
    $('mdp').value = ''; $('outils').className = ''; listeAdmin();
  } catch (e) { $('infoAdmin').textContent = 'Connexion refusée : ' + (e.code || e.message); }
};
async function listeAdmin() {
  const base2 = adm.database(), texte = $('recherche').value.trim().toLowerCase();
  try {
    const [noms, bans, demandes] = await Promise.all([base2.ref('annuaire').once('value'), base2.ref('bans').once('value'), adm.firestore().collection('demandes').get()]);
    const interdits = bans.val() || {};
    const ligne = (libelle, action) => bouton(libelle, async () => {
      if (!sur(libelle)) return;
      try { await action(); listeAdmin(); } catch (e) { $('infoAdmin').textContent = e.code || e.message; }
    });
    const nomDe = id => `${(noms.val() || {})[id] || 'Inconnu'} (${id.slice(0, 4)})`;
    $('joueursAdmin').replaceChildren(...Object.keys(noms.val() || {})
      .filter(id => id !== uid && !interdits[id] && nomDe(id).toLowerCase().includes(texte))
      .map(id => ligne(`Bannir ${nomDe(id)}`, () => base2.ref('bans/' + id).set(true))));
    const bannis = Object.keys(interdits).filter(id => nomDe(id).toLowerCase().includes(texte));
    listeBannis.replaceChildren(Object.assign(document.createElement('h2'), { textContent: bannis.length ? 'Bannis' : 'Aucun banni' }),
      ...bannis.map(id => ligne(`Débannir ${nomDe(id)}`, () => base2.ref('bans/' + id).remove())));
    $('demandes').replaceChildren(...demandes.docs.flatMap(d => [
      ligne(`Accepter le pseudo « ${d.data().pseudo} » (${d.id.slice(0, 4)})`, async () => {
        await adm.firestore().doc('profils/' + d.id).set({ pseudo: d.data().pseudo }, { merge: true });
        await base2.ref('annuaire/' + d.id).set(d.data().pseudo);
        await d.ref.delete();
      }),
      ligne(`Refuser « ${d.data().pseudo} »`, () => d.ref.delete())
    ]));
  } catch (e) { $('infoAdmin').textContent = e.code || e.message; }
}
$('recherche').oninput = () => listeAdmin();
// Cadeaux admin (pour ton propre compte) et liste des bannis
const listeBannis = Object.assign(document.createElement('div'), { className: 'ligne' });
const cadeaux = Object.assign(document.createElement('div'), { className: 'ligne' });
cadeaux.append(
  bouton('Me donner 10 000 pièces', () => { prog.pieces += 10000; sauverProg(); $('infoAdmin').textContent = `Tu as ${prog.pieces} pièces.`; }),
  bouton('Tout débloquer', () => {
    Object.assign(prog, {
      cheats: Object.keys(BOUTIQUE), armes: ['pistolet', 'fusil', 'pompe', 'ak'],
      skins: Object.keys(TENUES), viseurs: Object.keys(VISEURS), reclame: 50, xp: Math.max(prog.xp, 14700)
    });
    sauverProg(); montrerArme(arme); $('infoAdmin').textContent = 'Tout est débloqué.';
  }));
$('outils').prepend(cadeaux);
$('outils').append(listeBannis);
$('fermerAdmin').onclick = () => { if (adm) adm.auth().signOut(); $('outils').className = 'cache'; ecran('menu'); };

// ---------- Bras de ta tenue et armes des adversaires ----------
function membresBras(racine) {
  const os = [];
  racine.traverse(n => { if (n.isBone && !/_\d+_\d+$/.test(n.name)) os.push(n); });
  const sous = (parent, motif) => { let r; parent.traverse(n => { if (!r && n !== parent && n.isBone && motif.test(n.name)) r = n; }); return r; };
  return os.filter(n => /upper_?arm|(Left|Right)Arm/i.test(n.name)).map(haut => {
    const coude = sous(haut, /fore_?arm/i), main = coude && sous(coude, /hand/i);
    return main && { haut, avant: coude, main, index: main.children.find(c => c.isBone), doigts: [] };
  }).filter(Boolean);
}
// Tenue sans squelette : deux bras simples à la bonne couleur
function brasSimples() {
  const s = new THREE.Group(), res = { s };
  for (const [c, x] of [['L', -.2], ['R', .2]]) {
    const haut = new THREE.Group(), coude = new THREE.Group(), main = new THREE.Group();
    haut.position.set(x, -.27, -.04); coude.position.y = -.3; main.position.y = -.28;
    const tube = (parent, long, couleur) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, long, 10), new THREE.MeshLambertMaterial({ color: couleur }));
      m.position.y = -long / 2; parent.add(m);
    };
    tube(haut, .3, 0x2f3444); tube(coude, .28, 0x2f3444); tube(main, .09, 0x9a6a4a);
    haut.add(coude); coude.add(main); s.add(haut);
    res[c] = { haut, avant: coude, main, doigts: [] };
  }
  return res;
}
var brasRobot = null, voulus = '';
function mettreBras(nouveau) {
  camera.children.filter(o => o.userData.bras).forEach(o => camera.remove(o));
  nouveau.s.userData.bras = true;
  camera.add(nouveau.s);
  for (const m of [nouveau.L, nouveau.R]) [m.haut, m.avant, m.main].forEach(o => o.userData.q ||= o.quaternion.clone());
  bras = nouveau;
}
async function brasDe(id) {
  voulus = id;
  if (id === 'robot') { if (brasRobot) mettreBras(brasRobot); return; }
  const s = await chargerTenue(id).catch(() => null);
  if (!s || voulus !== id) return;
  camera.add(s); camera.updateMatrixWorld(true);
  const membres = membresBras(s);
  if (membres.length < 2) { camera.remove(s); mettreBras(brasSimples()); return; }
  const gardes = new Set();
  membres.forEach(m => m.haut.traverse(o => gardes.add(o)));
  s.traverse(m => {
    if (!m.isSkinnedMesh) return;
    m.geometry = m.geometry.clone();
    const geo = m.geometry, idx = geo.index, j = geo.attributes.skinIndex, w = geo.attributes.skinWeight, tri = [];
    const estBras = v => {
      const poids = [w.getX(v), w.getY(v), w.getZ(v), w.getW(v)];
      return gardes.has(m.skeleton.bones[[j.getX(v), j.getY(v), j.getZ(v), j.getW(v)][poids.indexOf(Math.max(...poids))]]);
    };
    const total = idx ? idx.count : geo.attributes.position.count;
    for (let t = 0; t < total; t += 3) {
      const t3 = [0, 1, 2].map(c => idx ? idx.getX(t + c) : t + c);
      if (t3.every(estBras)) tri.push(...t3);
    }
    geo.setIndex(tri);
  });
  const local = o => camera.worldToLocal(pos(o));
  membres.sort((a, b) => local(a.haut).x - local(b.haut).x);
  const L = membres[0], R = membres[membres.length - 1];
  s.position.add(new THREE.Vector3(.04, -.27, -.04).sub(local(L.haut).add(local(R.haut)).multiplyScalar(.5)));
  mettreBras({ s, L, R });
}
// Les adversaires tiennent leur arme devant eux
function armer(e) {
  const i = reglages.couteau ? 4 : e.w ?? 4, v = vues[i];
  if (!v) return;
  if (e.armeVue !== i) {
    if (e.objetArme) e.g.remove(e.objetArme);
    e.objetArme = THREE.SkeletonUtils.clone(v.groupe);
    e.objetArme.visible = true;
    e.objetArme.position.set(.12, 1.2, -.42);
    e.g.add(e.objetArme);
    e.armeVue = i;
  }
  const corps = e.corps || e.g;
  if (e.membresDe !== corps || !e.membres.length) { e.membresDe = corps; e.membres = membresBras(corps); }
  if (!e.membres.length) return;
  e.g.updateMatrixWorld(true);
  for (const m of e.membres) {
    const cote = e.g.worldToLocal(pos(m.haut)).x > 0 ? 1 : -1;
    viser(m.haut, m.avant, e.g.localToWorld(new THREE.Vector3(cote * .3, 1.1, -.1)));
    viser(m.avant, m.main, e.g.localToWorld(new THREE.Vector3(cote > 0 ? .13 : .06, 1.15, cote > 0 ? -.34 : -.55)));
  }
}

let avant = performance.now();
function boucle(maintenant) {
  requestAnimationFrame(boucle);
  const dt = Math.min((maintenant - avant) / 1000, .05), t = maintenant / 1000;
  avant = maintenant;
  if (etat === 'jeu' && (db || document.pointerLockElement)) {
    if (joueur.mort) spectateur(t); else bouger(dt);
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
    if (ARMES[arme].mun) modele.position.z += (-.5 - modele.position.z) * .2;
    animer(dt, t);
    camera.fov += ((zoom ? 50 : 80) - camera.fov) * .2;
    camera.updateProjectionMatrix();
    const rival = Math.max(0, ...Object.values(ennemis).map(e => e.k));
    $('score').textContent = `Toi ${joueur.k} / ${BUT}   Meilleur rival ${rival}`;
    $('vie').textContent = `Vie ${Math.ceil(joueur.vie)}`;
    $('arme').textContent = `${ARMES[arme].nom} ${ARMES[arme].mun ? munitions[arme] + '/' + ARMES[arme].mun : ''}${recharge ? ' (recharge)' : ''}`;
    $('pouvoirs').textContent = Object.keys(cheats).map(k => {
      return `${cheats[k].nom} : ${!prog.cheats.includes(k) ? 'boutique' : actif(k) ? 'ACTIF' : 'off'}`;
    }).join('\n');
    for (const e of Object.values(ennemis))
      e.g.traverse(m => { if (!m.isMesh) return; [].concat(m.material).forEach(x => x.depthTest = !actif('KeyG')); m.renderOrder = actif('KeyG') ? 1 : 0; });
  }
  animerMorts(dt);
  modele.visible = etat === 'jeu' && !joueur.mort;
  if (bras) bras.s.visible = etat === 'jeu' && !joueur.mort;
  boucliers(t);
  vitrine.visible = etat === 'lobby';
  if (carte) carte.visible = etat !== 'lobby';
  vitrine.rotation.y = Math.sin(t * .5) * .5;
  rendu.render(scene, camera);
}
requestAnimationFrame(boucle);
