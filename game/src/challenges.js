// challenges.js — the three challenges + free build: setups, win/fail checks,
// result banners, stars, the wrecking ball, ROLL and SWING.
// One job: what "winning" means. It never draws the HUD itself.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createCrownBody, createCrownMesh, createEggBody, createEggMesh, createPartBody, createPartMesh } from './parts.js';

export const CHALLENGES = {
  free:   { name: 'FREE BUILD',        chip: 'FREE BUILD',        budget: 99 },
  crown:  { name: 'TOPPLE THE CROWN',  chip: 'TOPPLE THE CROWN',  budget: 8 },
  bridge: { name: 'BRIDGE THE CHASM',  chip: 'BRIDGE THE CHASM', budget: 12 },
  cargo:  { name: 'FRAGILE CARGO',     chip: 'FRAGILE CARGO',     budget: 10 },
};

export function createChallenges(ctx) {
  const { stage, scene, phys } = ctx;
  let groundMeshes = [];
  let props = []; // challenge props: {mesh, body, kind, home}
  let ball = null; // {mesh, body, anchor, constraint, rope, born}
  let cart = null; // bridge cart {group, body, wheels[]}
  let flag = null;
  let egg = null;
  let crown = null;
  let state = 'idle'; // idle | playing | won | lost
  let ballDrops = 0;
  let lastBallAt = 0;
  let swingAt = 0;
  let rollAt = 0;
  let cartRolling = false;
  let stallSince = 0;
  let playStartedAt = 0;
  let lastResult = null;
  let crownStartY = 2.82; // crown rest height in setupCrown; the meter drains from here

  const groundMat = stage.groundMat;

  function addGroundMesh(cx, topY, cz, hx, hz, dark = false) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(hx * 2, 1, hz * 2),
      dark
        ? new THREE.MeshStandardMaterial({ color: 0x3a2f26, roughness: 1 })
        : groundMat,
    );
    m.position.set(cx, topY - 0.5, cz);
    m.receiveShadow = true;
    scene.add(m);
    groundMeshes.push(m);
  }

  function clearChallenge() {
    for (const p of props) {
      scene.remove(p.mesh);
      if (p.body) phys.world.removeBody(p.body);
      if (p.extra) for (const e of p.extra) scene.remove(e);
    }
    props = [];
    for (const m of groundMeshes) scene.remove(m);
    groundMeshes = [];
    phys.clearGround();
    removeBall();
    cart = null; flag = null; egg = null; crown = null;
    state = 'idle'; lastResult = null;
    ballDrops = 0; swingAt = 0; rollAt = 0; stallSince = 0;
  }

  function setGround(kind) {
    if (kind === 'bridge') {
      // Two slabs with a 4 m chasm between x=-2 and x=+2, plus a deep dark floor.
      phys.addSlab(-8, 0, 0, 6, 8);
      phys.addSlab(8, 0, 0, 6, 8);
      phys.addSlab(0, -6, 0, 14, 8);
      addGroundMesh(-8, 0, 0, 6, 8);
      addGroundMesh(8, 0, 0, 6, 8);
      addGroundMesh(0, -6, 0, 14, 8, true);
      // Chasm edge warning stripes.
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd23b2e, roughness: 0.7 });
      for (const x of [-2.05, 2.05]) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 16), stripeMat);
        s.position.set(x, 0.02, 0);
        scene.add(s); groundMeshes.push(s);
      }
    } else {
      phys.addSlab(0, 0, 0, 14, 8);
      addGroundMesh(0, 0, 0, 14, 8);
    }
  }

  function addProp(mesh, body, kind, extra) {
    mesh.castShadow = true;
    scene.add(mesh);
    if (body) {
      phys.world.addBody(body);
      phys.watchBody(body);
    }
    const p = { mesh, body, kind, extra: extra || null, home: body ? { pos: body.position.clone(), quat: body.quaternion.clone() } : null };
    props.push(p);
    return p;
  }

  // --- setups ---------------------------------------------------------------
  function setupFree() {
    setGround('free');
  }

  function setupCrown() {
    setGround('free');
    // A deliberately tippy tower: crate base, planks, crates, crown on top.
    const defs = [
      ['crate', -0.4, 0.35, 0], ['crate', 0.4, 0.35, 0],
      ['plank', 0, 0.76, 0],
      ['crate', -0.3, 1.17, 0], ['crate', 0.35, 1.17, 0],
      ['plank', 0, 1.58, 0],
      ['crate', 0, 1.99, 0],
      ['plank', 0, 2.4, 0],
    ];
    for (const [type, x, y, z] of defs) {
      const mesh = createPartMesh(type, stage.textures);
      mesh.position.set(x, y, z);
      const body = createPartBody(type, phys, { x, y, z });
      addProp(mesh, body, 'tower');
    }
    const crownMesh = createCrownMesh(stage.textures);
    crownMesh.position.set(0, 2.82, 0);
    const crownBody = createCrownBody(phys, { x: 0, y: 2.82, z: 0 });
    crown = addProp(crownMesh, crownBody, 'crown');
    // A couple of loose crates nearby as spare ammo for the eye.
    for (const [x, z] of [[-3.4, 2.2], [-2.6, 2.6]]) {
      const mesh = createPartMesh('crate', stage.textures);
      mesh.position.set(x, 0.35, z);
      const body = createPartBody('crate', phys, { x, y: 0.35, z });
      addProp(mesh, body, 'tower');
    }
  }

  function setupBridge() {
    setGround('bridge');
    // Cart: crate body on four visual wheels, waiting on the near side.
    const group = new THREE.Group();
    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.28, 0.95),
      new THREE.MeshStandardMaterial({ map: stage.textures.wood, roughness: 0.85 }),
    );
    bed.position.y = 0.32; bed.castShadow = true;
    const load = createPartMesh('crate', stage.textures);
    load.position.y = 0.8;
    group.add(bed, load);
    const wheels = [];
    for (const [wx, wz] of [[-0.55, 0.5], [0.55, 0.5], [-0.55, -0.5], [0.55, -0.5]]) {
      const w = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.14, 16),
        new THREE.MeshStandardMaterial({ map: stage.textures.rubber, roughness: 0.95 }),
      );
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.26, wz);
      w.castShadow = true;
      group.add(w);
      wheels.push(w);
    }
    // A red balloon tied to the cart (visual; it rides along). It lives in
    // the scene, NOT in the cart group: the group inherits the rolling body's
    // quaternion, which would swing the balloon under the cart mid-crossing.
    // syncVisuals parks it above the cart in world space every frame.
    const balloonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0xe23b5e, roughness: 0.35 }),
    );
    balloonMesh.position.set(-6.2, 1.75, 0);
    balloonMesh.castShadow = true;
    scene.add(balloonMesh);
    const stringGeo = new THREE.BufferGeometry();
    stringGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([ -6.2, 1.33, 0, -6.2, 0.75, 0 ]), 3));
    const stringLine = new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: 0x333333 }));
    stringLine.frustumCulled = false;
    scene.add(stringLine);
    group.position.set(-6, 0, 0);
    scene.add(group);
    // Round physics body: a cylinder rolls up over the deck's 0.12 m lip, where
    // a box face-plants into it and shoves the bridge apart.
    const body = new CANNON.Body({ mass: 6, material: phys.mats.steel });
    const cylShape = new CANNON.Cylinder(0.45, 0.45, 0.96, 14);
    const cylQ = new CANNON.Quaternion();
    cylQ.setFromEuler(Math.PI / 2, 0, 0); // axis Y -> Z, rolls along X
    body.addShape(cylShape, new CANNON.Vec3(0, 0, 0), cylQ);
    body.position.set(-6, 0.45, 0);
    body.allowSleep = false; // the motor must never let it doze off mid-roll
    body.userData = { kind: 'cart' };
    phys.world.addBody(body);
    phys.watchBody(body);
    cart = { group, body, wheels, balloonMesh, stringLine, home: { pos: body.position.clone(), quat: body.quaternion.clone() } };
    props.push({ mesh: group, body, kind: 'cart', home: cart.home, extra: [balloonMesh, stringLine] });
    // Flag platform on the far side.
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.8 }),
    );
    pole.position.set(6.4, 1.3, 0);
    pole.castShadow = true;
    scene.add(pole);
    const flagMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 0.62),
      new THREE.MeshStandardMaterial({ map: stage.textures.flag, side: THREE.DoubleSide, roughness: 0.7 }),
    );
    flagMesh.position.set(5.88, 2.3, 0);
    scene.add(flagMesh);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.1, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x2e7d4f, roughness: 0.8 }),
    );
    pad.position.set(6.4, 0.05, 0);
    pad.receiveShadow = true;
    scene.add(pad);
    flag = { pole, flagMesh, pad };
    props.push({ mesh: pole, body: null, kind: 'flag', extra: [flagMesh, pad] });
  }

  function setupCargo() {
    setGround('free');
    // A low nest disc, not a tall pedestal: a tall pedestal's rim shields the
    // egg from the swinging ball, so an unprotected egg could never lose.
    const nest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.62, 0.12, 14),
      new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.9 }),
    );
    nest.position.set(0, 0.06, 0);
    nest.castShadow = true; nest.receiveShadow = true;
    scene.add(nest);
    const nestBody = new CANNON.Body({ mass: 0, material: phys.mats.ground });
    nestBody.addShape(new CANNON.Cylinder(0.55, 0.62, 0.12, 12));
    nestBody.position.set(0, 0.06, 0);
    phys.world.addBody(nestBody);
    props.push({ mesh: nest, body: nestBody, kind: 'nest' });
    const eggMesh = createEggMesh(stage.textures);
    eggMesh.position.set(0, 0.4, 0);
    const eggBody = createEggBody(phys, { x: 0, y: 0.4, z: 0 });
    egg = addProp(eggMesh, eggBody, 'egg');
    egg.homePos = new THREE.Vector3(0, 0.4, 0);
  }

  function setup(name) {
    clearChallenge();
    ctx.challenge = name;
    ctx.usedParts = 0;
    ctx.budget = CHALLENGES[name].budget;
    if (name === 'crown') setupCrown();
    else if (name === 'bridge') setupBridge();
    else if (name === 'cargo') setupCargo();
    else setupFree();
    ctx.hud.setChallenge(name);
    ctx.hud.setPartsUsed(0, ctx.budget);
    // Progress meter starts full for the active challenge; free build has none.
    if (name === 'crown') ctx.hud.setMeter('CROWN HEIGHT', 1, '100%');
    else if (name === 'bridge') ctx.hud.setMeter('CART PROGRESS', 0, '0%');
    else if (name === 'cargo') ctx.hud.setMeter('CARGO INTEGRITY', 1, '100%');
    else ctx.hud.hideMeter();
  }

  // --- wrecking ball ----------------------------------------------------------
  function removeBall() {
    if (!ball) return;
    scene.remove(ball.mesh);
    scene.remove(ball.rope);
    phys.world.removeBody(ball.body);
    phys.world.removeBody(ball.anchor);
    phys.world.removeConstraint(ball.constraint);
    ball = null;
  }

  function spawnBall(x, z, opts = {}) {
    // Crown challenge: only 3 balls per attempt — the lose condition.
    if (ctx.challenge === 'crown' && ballDrops >= 3) {
      ctx.hud.flash('No balls left — RESET to try again');
      return null;
    }
    removeBall();
    const pivotY = opts.pivotY || 7.6;
    const rope = opts.rope || 4.0;
    const swingFrom = opts.swingFrom !== undefined ? opts.swingFrom : 2.2;
    const drop = Math.sqrt(Math.max(0.5, rope * rope - swingFrom * swingFrom));
    const pivot = new THREE.Vector3(x, pivotY, z);
    const anchor = new CANNON.Body({ mass: 0 });
    anchor.position.set(pivot.x, pivot.y, pivot.z);
    phys.world.addBody(anchor);
    const body = new CANNON.Body({ mass: 30, material: phys.mats.steel });
    body.addShape(new CANNON.Sphere(0.55));
    body.position.set(pivot.x + swingFrom, pivot.y - drop, pivot.z);
    body.linearDamping = 0.08;
    body.angularDamping = 0.2;
    body.userData = { kind: 'ball' };
    phys.world.addBody(body);
    phys.watchBody(body);
    const constraint = new CANNON.DistanceConstraint(anchor, body, rope, 1e5);
    phys.world.addConstraint(constraint);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 20, 14),
      new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: 0.35, metalness: 0.85 }),
    );
    mesh.castShadow = true;
    scene.add(mesh);
    const ropeGeo = new THREE.BufferGeometry();
    ropeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const ropeLine = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0x1c1c1c }));
    ropeLine.frustumCulled = false;
    scene.add(ropeLine);
    ball = { mesh, body, anchor, constraint, rope: ropeLine, pivot, born: ctx.nowMs() };
    ballDrops += 1;
    lastBallAt = ctx.nowMs();
    return ball;
  }

  function updateBall() {
    if (!ball) return;
    ball.mesh.position.set(ball.body.position.x, ball.body.position.y, ball.body.position.z);
    const p = ball.rope.geometry.attributes.position.array;
    p[0] = ball.pivot.x; p[1] = ball.pivot.y; p[2] = ball.pivot.z;
    p[3] = ball.body.position.x; p[4] = ball.body.position.y; p[5] = ball.body.position.z;
    ball.rope.geometry.attributes.position.needsUpdate = true;
  }

  // --- win / fail -------------------------------------------------------------
  function starsFor(partsUsed, timeSec) {
    if (partsUsed <= 4 && timeSec < 75) return 3;
    if (partsUsed <= 7) return 2;
    return 1;
  }

  function win(title, sub) {
    if (state !== 'playing') return;
    state = 'won';
    const secs = (ctx.nowMs() - playStartedAt) / 1000;
    const stars = starsFor(ctx.usedParts, secs);
    lastResult = { outcome: 'win', title, stars };
    ctx.hud.showBanner(title, sub, stars);
    ctx.sfx.win();
    ctx.effects.burst(new THREE.Vector3(0, 2, 0), 30, 2.5, 0xffd76a);
    // The win moment: slow-motion + a confetti volley at the winning object,
    // so the achievement reads in play and in a screenshot alike.
    const hero = crown || cart || egg;
    const hp = hero && hero.body ? hero.body.position : null;
    const at = hp ? new THREE.Vector3(hp.x, Math.max(1.2, hp.y + 0.4), hp.z) : new THREE.Vector3(0, 2, 0);
    ctx.effects.celebrate(at);
    if (ctx.startCelebration) ctx.startCelebration();
  }

  function lose(title, sub) {
    if (state !== 'playing') return;
    state = 'lost';
    lastResult = { outcome: 'lose', title };
    ctx.hud.showBanner(title, sub, 0);
    ctx.sfx.lose();
  }

  function check(now) {
    if (state !== 'playing') return;
    if (ctx.challenge === 'crown' && crown) {
      if (crown.body.position.y < 0.62) {
        win('CROWN TOPPLED!', `The crown hit the dirt — ${ctx.usedParts} parts used.`);
      } else if (ballDrops >= 3 && now - lastBallAt > 12000) {
        lose('STILL STANDING!', 'Three swings, crown still up. Rebuild and try again.');
      }
    } else if (ctx.challenge === 'bridge' && cart) {
      const b = cart.body;
      if (b.position.x > 5.6 && b.position.y > -0.5) {
        win('BRIDGE HELD!', 'The cart rolled across to the flag.');
      } else if (b.position.y < -2) {
        lose('INTO THE DEEP!', 'The cart took a swim. Shore up that bridge.');
      } else if (rollAt > 0 && b.velocity.length() < 0.12) {
        if (!stallSince) stallSince = now;
        else if (now - stallSince > 2000 && b.position.x < 5.6) lose('STALLED!', 'The cart stopped short of the flag.');
      } else stallSince = 0;
    } else if (ctx.challenge === 'cargo' && egg) {
      if (egg.cracked) {
        lose('SCRAMBLED!', 'The egg cracked under the hit.');
      } else if (swingAt > 0 && now - swingAt > 4500) {
        const d = egg.body.position.distanceTo(egg.homePos);
        if (d < 0.6) win('CARGO SAFE!', `The egg never moved more than ${d.toFixed(2)} m.`);
        else lose('SCRAMBLED!', `The egg rolled ${d.toFixed(2)} m from its nest.`);
      }
    }
  }

  function onPlayStart() {
    state = 'playing';
    playStartedAt = ctx.nowMs();
    swingAt = 0; rollAt = 0; stallSince = 0;
  }

  function rollCart() {
    if (!cart || ctx.challenge !== 'bridge') return;
    rollAt = ctx.nowMs();
    cartRolling = true;
    cart.body.velocity.set(2.5, 0.4, 0);
    cart.body.wakeUp();
    ctx.sfx.whoosh();
  }

  function swingBall() {
    if (ctx.challenge !== 'cargo') return;
    swingAt = ctx.nowMs();
    // Pivot low, long rope: the ball's lowest point (~0.7 m) is egg height, so
    // an unprotected egg is hit dead-on; a cage wall stops it first.
    spawnBall(0, 0, { swingFrom: 3.5, rope: 4.5, pivotY: 5.2 });
    ctx.sfx.whoosh();
  }

  // Per-frame challenge upkeep in PLAY: the cart's motor pushes it toward the
  // flag. A finite force (not a forced velocity) so a collapsed bridge can
  // still stop it — and the cart's round body rolls over the deck's lip.
  // Live progress meter: crown height / cart progress / cargo integrity,
  // pushed every upkeep tick so it moves in play and in staged shots alike.
  function updateMeter() {
    if (!ctx.hud) return;
    if (ctx.challenge === 'crown' && crown) {
      const f = Math.max(0, Math.min(1, crown.body.position.y / crownStartY));
      ctx.hud.setMeter('CROWN HEIGHT', f, `${Math.round(f * 100)}%`);
    } else if (ctx.challenge === 'bridge' && cart) {
      const f = Math.max(0, Math.min(1, (cart.body.position.x + 6) / 11.6));
      ctx.hud.setMeter('CART PROGRESS', f, `${Math.round(f * 100)}%`);
    } else if (ctx.challenge === 'cargo' && egg) {
      const d = egg.body.position.distanceTo(egg.homePos);
      const f = Math.max(0, Math.min(1, 1 - d / 0.6));
      ctx.hud.setMeter('CARGO INTEGRITY', egg.cracked ? 0 : f, egg.cracked ? 'CRACKED' : `${Math.round(f * 100)}%`);
    }
  }

  function update() {
    updateMeter();
    if (cartRolling && cart && ctx.mode === 'play' && state === 'playing') {
      const b = cart.body;
      if (b.position.x < 5.6 && b.position.y > -2 && b.velocity.x < 3.5) {
        b.applyForce(new CANNON.Vec3(40, 0, 0));
      }
      if (b.position.x > 5.6 || b.position.y < -2) cartRolling = false;
    }
  }

  function syncVisuals() {
    for (const p of props) {
      if (!p.body) continue;
      p.mesh.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
      p.mesh.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
    }
    if (cart) {
      cart.group.position.set(cart.body.position.x, cart.body.position.y - 0.45, cart.body.position.z);
      // The group stays upright: the rolling body's quaternion would pitch
      // the bed and load through a full tumble as the cart crosses (the same
      // bug that swung the balloon under the bridge). The wheels carry the
      // rolling read on their own spin.
      cart.group.quaternion.identity();
      const spin = cart.body.velocity.x * 0.016 / 0.26;
      for (const w of cart.wheels) w.rotation.y += spin;
      // The balloon floats above the cart in world space, whatever the
      // rolling body does: string from the crate load up to the balloon.
      if (cart.balloonMesh) {
        const bx = cart.body.position.x - 0.2;
        const by = cart.body.position.y + 1.3;
        const bz = cart.body.position.z;
        cart.balloonMesh.position.set(bx, by, bz);
        const sp = cart.stringLine.geometry.attributes.position.array;
        sp[0] = bx; sp[1] = by - 0.44; sp[2] = bz;
        sp[3] = bx; sp[4] = cart.body.position.y + 0.72; sp[5] = bz;
        cart.stringLine.geometry.attributes.position.needsUpdate = true;
      }
    }
    updateBall();
  }

  function resetProps() {
    for (const p of props) {
      if (!p.body || !p.home) continue;
      p.body.position.copy(p.home.pos);
      p.body.quaternion.copy(p.home.quat);
      p.body.velocity.setZero();
      p.body.angularVelocity.setZero();
      p.body.wakeUp();
      p.mesh.position.set(p.home.pos.x, p.home.pos.y, p.home.pos.z);
      p.mesh.quaternion.set(p.home.quat.x, p.home.quat.y, p.home.quat.z, p.home.quat.w);
    }
    if (egg) { egg.cracked = false; }
    removeBall();
    cartRolling = false;
    state = 'idle';
    ballDrops = 0; swingAt = 0; rollAt = 0; stallSince = 0;
    lastResult = null;
  }

  return {
    setup, clearChallenge, setupFree, setupCrown, setupBridge, setupCargo,
    spawnBall, removeBall, updateBall, check, update, win, lose,
    onPlayStart, rollCart, swingBall, syncVisuals, resetProps,
    get state() { return state; },
    get lastResult() { return lastResult; },
    get ballDrops() { return ballDrops; },
    get ball() { return ball; },
    get cart() { return cart; },
    get egg() { return egg; },
    get crown() { return crown; },
    get props() { return props; },
  };
}
