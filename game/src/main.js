// main.js — boot, mode switch, main loop, pointer/keyboard input.
// One job: glue. The rules live in the modules it wires together.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createStage } from './stage.js';
import { createPhysics } from './physics.js';
import { PARTS, boundingRadius, createPartBody, createPartMesh, restHeight } from './parts.js';
import { createBuildTools } from './build-tools.js';
import { CHALLENGES, createChallenges } from './challenges.js';
import { createEffects } from './effects.js';
import { createHud } from './hud.js';
import { sfx, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const challengeParam = params.get('challenge');

const stage = createStage(canvas);
const effects = createEffects(stage.scene, (a) => stage.addShake(a));

// --- shared context ----------------------------------------------------------
const ctx = {
  stage, scene: stage.scene, sfx, effects,
  mode: 'title', // title | build | play
  challenge: 'free',
  parts: [], // player parts: {id, type, mesh, body, welds[], home:{pos,quat}}
  welds: [],
  selectedPart: 'plank',
  tool: 'place',
  budget: 99,
  usedParts: 0,
  slowMo: false,
  frozen: false, // shot staging: render but do not step physics
  clock: { t: 0 }, // physics time, seconds: every challenge timer reads this,
  // never the wall clock, so slow rendering cannot outrun the simulation.
  nextId: 1,
  phys: null, challenges: null, tools: null, hud: null,
  partMeshes() {
    const out = [];
    for (const p of ctx.parts) {
      if (p.removed) continue;
      p.mesh.traverse((o) => { if (o.isMesh) out.push(o); });
    }
    return out;
  },
};

// Physics + impact feedback (dust, sound, egg crack, spring launch).
ctx.phys = createPhysics((body, other, speed, point) => {
  const p = { x: point.x, y: point.y, z: point.z };
  const kind = body.userData && body.userData.kind;
  const otherKind = other.userData && other.userData.kind;
  const otherType = other.userData && other.userData.type;
  if (speed > 1.2) {
    effects.impact(p, speed, speed > 8);
    if (speed > 3.5) {
      if ((kind === 'part' && body.userData.type === 'beam') || (otherKind === 'part' && otherType === 'beam')) sfx.clang(speed);
      else if (kind === 'crown' || otherKind === 'crown') sfx.clang(speed);
      else if (kind === 'ball' || otherKind === 'ball') sfx.thud(speed);
      else sfx.knock(speed);
    }
  }
  // Fragile egg: a hard knock cracks it.
  const eggBody = kind === 'egg' ? body : otherKind === 'egg' ? other : null;
  if (eggBody && speed > 3.2) {
    const egg = ctx.challenges.egg;
    if (egg && !egg.cracked) {
      egg.cracked = true;
      sfx.crack();
      effects.burst({ x: eggBody.position.x, y: eggBody.position.y, z: eggBody.position.z }, 22, 1.6, 0xfff6d8);
    }
  }
  // Spring: launches whatever lands on it in PLAY.
  const springBody = (kind === 'part' && body.userData.type === 'spring') ? body
    : (otherKind === 'part' && otherType === 'spring') ? other : null;
  if (springBody && ctx.mode === 'play') {
    const otherBody = springBody === body ? other : body;
    if (otherBody.type === CANNON.Body.DYNAMIC && otherBody.velocity.y < -1) {
      otherBody.velocity.y = 6.5;
      otherBody.wakeUp();
      sfx.pop();
      effects.burst({ x: otherBody.position.x, y: otherBody.position.y, z: otherBody.position.z }, 8, 1.2, 0xffffff);
    }
  }
  // Creak under load: heavy stack settling.
  if (speed > 5 && Math.random() < 0.4) sfx.creak();
});

ctx.challenges = createChallenges(ctx);
ctx.tools = createBuildTools(ctx);
ctx.hud = createHud(ctx);

// --- parts -------------------------------------------------------------------
function addPart(type, pos, rotY = 0, opts = {}) {
  if (ctx.mode === 'play' && !opts.force) return null;
  if (ctx.usedParts >= ctx.budget && !opts.free) {
    ctx.hud.flash(`Budget reached — ${ctx.budget} parts max for this challenge`);
    return null;
  }
  const mesh = createPartMesh(type, stage.textures);
  mesh.position.set(pos.x, pos.y, pos.z);
  mesh.rotation.y = rotY;
  stage.scene.add(mesh);
  const body = createPartBody(type, ctx.phys, pos, rotY);
  if (ctx.mode === 'build' || ctx.mode === 'title') ctx.phys.setDynamic(body, false);
  ctx.phys.world.addBody(body);
  ctx.phys.watchBody(body);
  const part = {
    id: ctx.nextId, type, mesh, body, welds: [],
    home: { pos: new CANNON.Vec3(pos.x, pos.y, pos.z), quat: body.quaternion.clone() },
    removed: false,
  };
  mesh.traverse((o) => { o.userData.partRef = part; });
  ctx.nextId += 1;
  ctx.parts.push(part);
  if (!opts.free) {
    ctx.usedParts += 1;
    ctx.hud.setPartsUsed(ctx.usedParts, ctx.budget);
  }
  if (opts.silent !== true) sfx.place();
  return part;
}

function removePart(part) {
  if (part.removed) return;
  part.removed = true;
  for (const w of [...part.welds]) removeWeld(w);
  stage.scene.remove(part.mesh);
  ctx.phys.world.removeBody(part.body);
  ctx.parts = ctx.parts.filter((p) => p !== part);
  if (ctx.usedParts > 0) {
    ctx.usedParts -= 1;
    ctx.hud.setPartsUsed(ctx.usedParts, ctx.budget);
  }
}

function removeWeld(w) {
  ctx.phys.world.removeConstraint(w.constraint);
  stage.scene.remove(w.bolt);
  ctx.welds = ctx.welds.filter((x) => x !== w);
  w.a.welds = w.a.welds.filter((x) => x !== w);
  w.b.welds = w.b.welds.filter((x) => x !== w);
}

function clearPlayerParts() {
  for (const p of [...ctx.parts]) removePart(p);
  ctx.usedParts = 0;
  ctx.hud.setPartsUsed(0, ctx.budget);
}

ctx.addPart = addPart;
ctx.removePart = removePart;
ctx.nowMs = () => ctx.clock.t * 1000;
// Fast-forward the simulation by N physics-seconds, running the exact loop
// body (step, special parts, challenge upkeep, win/fail checks) without
// rendering. Used by the headless play-test; the live game never calls it.
ctx.ff = function ff(seconds) {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i += 1) {
    if (ctx.mode !== 'play' || ctx.frozen) break;
    ctx.phys.step(1 / 60);
    ctx.clock.t += 1 / 60;
    updateSpecialParts(ctx.nowMs(), 1 / 60);
    ctx.challenges.update();
    ctx.challenges.check(ctx.nowMs());
  }
  syncParts();
  ctx.challenges.syncVisuals();
};

// --- modes -------------------------------------------------------------------
function setMode(mode) {
  ctx.mode = mode;
  ctx.hud.setMode(mode === 'title' ? 'build' : mode);
  stage.setGridVisible(mode !== 'play');
  if (mode === 'play') {
    for (const p of ctx.parts) {
      if (p.removed) continue;
      ctx.phys.setDynamic(p.body, true);
    }
    for (const prop of ctx.challenges.props) {
      if (prop.body && prop.body.type !== CANNON.Body.STATIC) ctx.phys.setDynamic(prop.body, true);
    }
    // Challenge props that must stay dynamic even though they were built static.
    if (ctx.challenges.cart) ctx.phys.setDynamic(ctx.challenges.cart.body, true);
    ctx.challenges.onPlayStart();
    ctx.hud.hideBanner();
  } else {
    for (const p of ctx.parts) {
      if (p.removed) continue;
      ctx.phys.setDynamic(p.body, false);
    }
    ctx.challenges.removeBall();
  }
  ctx.tools.clearGhost();
  if (mode === 'build') ctx.tools.setGhost(ctx.selectedPart);
}

function togglePlay() {
  unlockAudio();
  if (ctx.mode === 'play') { setMode('build'); ctx.hud.flash('Back to BUILD — physics frozen'); }
  else if (ctx.mode === 'build') { setMode('play'); ctx.hud.flash('PLAY — physics is live!'); }
}
ctx.togglePlay = togglePlay;
ctx.setMode = setMode;

function toggleSlowMo() {
  ctx.slowMo = !ctx.slowMo;
  ctx.hud.flash(ctx.slowMo ? 'SLOW-MO on' : 'SLOW-MO off');
}
ctx.toggleSlowMo = toggleSlowMo;

function resetBuild() {
  // Rebuild the exact build: player parts return to placed transforms.
  if (ctx.mode === 'play') setMode('build');
  const snapshot = ctx.parts.filter((p) => !p.removed).map((p) => ({
    type: p.type, pos: p.home.pos.clone(), rotY: 0, quat: p.home.quat.clone(),
  }));
  const weldPairs = ctx.welds.map((w) => [w.a.id, w.b.id]);
  const idToIndex = new Map(snapshot.map((s, i) => [ctx.parts.filter((p) => !p.removed)[i].id, i]));
  for (const p of [...ctx.parts]) removePart(p);
  const rebuilt = snapshot.map((s) => {
    const part = addPart(s.type, { x: s.pos.x, y: s.pos.y, z: s.pos.z }, 0, { silent: true, free: false });
    part.body.quaternion.copy(s.quat);
    part.mesh.quaternion.set(s.quat.x, s.quat.y, s.quat.z, s.quat.w);
    part.home.quat.copy(s.quat);
    return part;
  });
  for (const [aId, bId] of weldPairs) {
    const a = rebuilt[idToIndex.get(aId)];
    const b = rebuilt[idToIndex.get(bId)];
    if (!a || !b) continue;
    const c = new CANNON.LockConstraint(a.body, b.body, { maxForce: 1e4 });
    ctx.phys.world.addConstraint(c);
    const pa = a.mesh.position, pb = b.mesh.position;
    const mid = new THREE.Vector3().addVectors(pa, pb).multiplyScalar(0.5);
    const len = pa.distanceTo(pb);
    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, len, 8),
      new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: 0.35, metalness: 0.85 }),
    );
    bolt.position.copy(mid);
    bolt.lookAt(pb);
    bolt.rotateX(Math.PI / 2);
    stage.scene.add(bolt);
    const weld = { a, b, constraint: c, bolt };
    ctx.welds.push(weld);
    a.welds.push(weld); b.welds.push(weld);
  }
  ctx.challenges.resetProps();
  ctx.challenges.removeBall();
  ctx.hud.hideBanner();
  ctx.hud.flash('RESET — build restored');
  sfx.click();
}
ctx.resetBuild = resetBuild;

function selectChallenge(name) {
  unlockAudio();
  if (!CHALLENGES[name]) name = 'free';
  clearPlayerParts();
  ctx.challenges.setup(name);
  ctx.hud.hideBanner();
  setMode('build');
  ctx.tools.selectPart('plank');
  ctx.hud.flash(`${CHALLENGES[name].name} — budget ${CHALLENGES[name].budget} parts`);
}
ctx.selectChallenge = selectChallenge;

// --- input -------------------------------------------------------------------
let pointerDown = null;
let dragging = false;
let orbiting = false;
let panning = false;
let lastX = 0, lastY = 0;

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  canvas.setPointerCapture(e.pointerId);
  pointerDown = { x: e.clientX, y: e.clientY, button: e.button, t: performance.now() };
  lastX = e.clientX; lastY = e.clientY;
  if (e.button === 2) orbiting = true;
  else if (e.button === 1) { panning = true; e.preventDefault(); }
  else if (e.button === 0 && ctx.mode === 'build' && ctx.tool === 'place') dragging = false;
});
canvas.addEventListener('pointermove', (e) => {
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  if (orbiting) { stage.orbit(dx, dy); return; }
  if (panning) { stage.pan(dx, dy); return; }
  if (ctx.mode !== 'build') return;
  const ndc = ctx.tools.ndcFromEvent(e, canvas);
  if (ctx.tool === 'place') ctx.tools.updateGhost(ndc);
  if (pointerDown && pointerDown.button === 0 && dragging) ctx.tools.dragTo(ndc);
});
canvas.addEventListener('pointerup', (e) => {
  if (orbiting) { orbiting = false; pointerDown = null; return; }
  if (panning) { panning = false; pointerDown = null; return; }
  if (!pointerDown) return;
  const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
  const wasClick = moved < 6 && performance.now() - pointerDown.t < 600;
  pointerDown = null;
  if (dragging) { ctx.tools.endDrag(); dragging = false; return; }
  if (!wasClick || e.button !== 0) return;
  const ndc = ctx.tools.ndcFromEvent(e, canvas);
  if (ctx.mode === 'play') {
    if (ctx.tool === 'ball') {
      const p = ctx.tools.targetPoint(ndc);
      if (p) {
        const b = ctx.challenges.spawnBall(p.x, p.z, { pivotY: 7.0, rope: 4.5, swingFrom: 2.6 });
        if (b) { sfx.whoosh(); ctx.hud.flash(`Wrecking ball away! (${ctx.challenges.ballDrops}/3)`); }
      }
      return;
    }
    // Click a rocket in PLAY to fire it.
    const part = ctx.tools.pickPart(ndc);
    if (part && part.type === 'rocket') fireRocket(part);
    return;
  }
  if (ctx.mode !== 'build') return;
  if (ctx.tool === 'place') {
    ctx.tools.updateGhost(ndc);
    const placed = ctx.tools.placeGhost();
    if (placed) ctx.hud.flash(`Placed ${PARTS[placed.type].label} (${ctx.usedParts}/${ctx.budget})`);
  } else if (ctx.tool === 'weld') {
    const part = ctx.tools.pickPart(ndc);
    if (part) ctx.tools.weldClick(part);
  } else if (ctx.tool === 'delete') {
    const part = ctx.tools.pickPart(ndc);
    if (part) ctx.tools.deletePart(part);
  } else if (ctx.tool === 'ball') {
    ctx.hud.flash('The ball is a PLAY tool — hit PLAY first');
  } else {
    // Click-drag a placed part to move it.
    const part = ctx.tools.pickPart(ndc);
    if (part) { ctx.tools.startDrag(part, ndc); dragging = true; }
  }
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  stage.zoom(e.deltaY > 0 ? 1.1 : 0.9);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); togglePlay(); }
  else if (k === 'r') ctx.tools.rotateGhost();
  else if (k === 'w') ctx.tools.selectTool('weld');
  else if (k === 'x') ctx.tools.selectTool('delete');
  else if (k === 'escape') { ctx.tools.selectTool('place'); ctx.hud.hideBanner(); }
  else if (ctx.mode === 'build') {
    for (const [type, d] of Object.entries(PARTS)) {
      if (d.key === k) { ctx.tools.selectPart(type); break; }
    }
  }
});

// Win celebration window (physics clock): while it runs, the loop drops to
// slow motion so the confetti volley and the banner land together.
ctx.celebrateUntil = 0;
ctx.startCelebration = function startCelebration() {
  ctx.celebrateUntil = ctx.nowMs() + 2200;
};

// Rocket thrust: 1,2 s along the rocket's own axis.
const rocketsFiring = new Map(); // partId -> until timestamp
function fireRocket(part) {
  rocketsFiring.set(part.id, ctx.nowMs() + 1200);
  sfx.whoosh();
  effects.burst(
    { x: part.mesh.position.x, y: part.mesh.position.y - 0.4, z: part.mesh.position.z },
    12, 1.8, 0xffa040,
  );
  ctx.hud.flash('ROCKET!');
}

// Balloon lift: negative gravity for 6 s in PLAY.
const balloonsLift = new Map(); // partId -> until timestamp
function updateSpecialParts(now, dt) {
  for (const p of ctx.parts) {
    if (p.removed || ctx.mode !== 'play') continue;
    if (p.type === 'rocket' && rocketsFiring.has(p.id)) {
      if (now > rocketsFiring.get(p.id)) { rocketsFiring.delete(p.id); continue; }
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.mesh.quaternion);
      p.body.applyForce(new CANNON.Vec3(up.x * 26, up.y * 26, up.z * 26));
      // Exhaust trail every frame of the burn: a bright flame core at the
      // nozzle, then a paler smoke puff a step behind it.
      const nx = p.mesh.position.x - up.x * 0.55, ny = p.mesh.position.y - up.y * 0.55, nz = p.mesh.position.z - up.z * 0.55;
      effects.burst({ x: nx, y: ny, z: nz }, 3, 0.9, 0xffa040, 0.5);
      effects.burst({ x: nx - up.x * 0.3, y: ny - up.y * 0.3, z: nz - up.z * 0.3 }, 2, 0.55, 0xbfae94, 0.8);
    }
    if (p.type === 'balloon') {
      if (!balloonsLift.has(p.id)) balloonsLift.set(p.id, now + 6000);
      if (now < balloonsLift.get(p.id)) {
        p.body.applyForce(new CANNON.Vec3(0, p.body.mass * (9.82 + 1.6), 0));
      }
    }
  }
}

// Sync meshes to bodies every frame.
function syncParts() {
  for (const p of ctx.parts) {
    if (p.removed) continue;
    p.mesh.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
    p.mesh.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
  }
}

// --- main loop ----------------------------------------------------------------
let lastT = performance.now();
let acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const paused = effects.getHitPause() > 0;
  if (ctx.mode === 'play' && !paused && !ctx.frozen) {
    const celebrating = ctx.celebrateUntil && ctx.nowMs() < ctx.celebrateUntil;
    const scale = ctx.slowMo ? 0.35 : celebrating ? 0.22 : 1;
    acc += dt * scale;
    while (acc >= 1 / 60) {
      ctx.phys.step(1 / 60);
      ctx.clock.t += 1 / 60;
      acc -= 1 / 60;
    }
    updateSpecialParts(ctx.nowMs(), dt);
    ctx.challenges.update();
    ctx.challenges.check(ctx.nowMs());
  }
  if (ctx.mode === 'play' || ctx.mode === 'build') {
    syncParts();
    ctx.challenges.syncVisuals();
  }
  effects.update(dt);
  stage.updateShake(dt);
  stage.applyCamera();
  stage.renderer.render(stage.scene, stage.camera);
}

// --- play-test hooks (also used by shots.js) ----------------------------------
// Assigned BEFORE boot: stageShot runs during boot and uses these.
ctx.screenPos = function screenPos(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(stage.camera);
  const r = canvas.getBoundingClientRect();
  return { x: (v.x + 1) / 2 * r.width + r.left, y: (1 - v.y) / 2 * r.height + r.top, visible: v.z < 1 };
};
ctx.placeAt = function placeAt(type, x, y, z, rotY = 0) {
  return addPart(type, { x, y, z }, rotY, { force: ctx.mode === 'play' });
};
ctx.fireRocket = fireRocket;
ctx.weldParts = function weldParts(a, b) {
  const c = new CANNON.LockConstraint(a.body, b.body, { maxForce: 1e4 });
  ctx.phys.world.addConstraint(c);
  const weld = { a, b, constraint: c, bolt: new THREE.Object3D() };
  ctx.welds.push(weld);
  a.welds.push(weld); b.welds.push(weld);
  return weld;
};
ctx.state = function state() {
  return {
    mode: ctx.mode,
    challenge: ctx.challenge,
    parts: ctx.parts.filter((p) => !p.removed).map((p) => ({
      id: p.id, type: p.type,
      x: +p.body.position.x.toFixed(3), y: +p.body.position.y.toFixed(3), z: +p.body.position.z.toFixed(3),
    })),
    welds: ctx.welds.length,
    usedParts: ctx.usedParts,
    budget: ctx.budget,
    result: ctx.challenges.lastResult,
    challengeState: ctx.challenges.state,
    ballDrops: ctx.challenges.ballDrops,
    crown: ctx.challenges.crown ? { y: +ctx.challenges.crown.body.position.y.toFixed(3) } : null,
    cart: ctx.challenges.cart ? { x: +ctx.challenges.cart.body.position.x.toFixed(3), y: +ctx.challenges.cart.body.position.y.toFixed(3) } : null,
    egg: ctx.challenges.egg ? { cracked: !!ctx.challenges.egg.cracked, y: +ctx.challenges.egg.body.position.y.toFixed(3) } : null,
    errors: window.__errors || [],
  };
};
window.__game = ctx;
window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => window.__errors.push('rejection: ' + String(e.reason)));

// --- boot ---------------------------------------------------------------------
function resize() {
  stage.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

selectChallenge(challengeParam && CHALLENGES[challengeParam] ? challengeParam : 'free');
if (shotName) {
  // Staged screenshot: deterministic scene, then freeze on the decisive frame.
  stageShot(shotName, ctx).then(() => {
    stage.resize(1280, 720);
    stage.applyCamera();
    stage.renderer.render(stage.scene, stage.camera);
    window.__shotReady = true;
  });
  requestAnimationFrame(loop);
} else {
  ctx.hud.showTitle();
  setMode('build');
  ctx.tools.selectPart('plank');
  requestAnimationFrame(loop);
}
