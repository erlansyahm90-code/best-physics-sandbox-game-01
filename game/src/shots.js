// shots.js — staged screenshot scenes behind ?shot=cover|bridge|build|cargo.
// Each one plays the real rules forward from a fresh setup for a fixed number
// of physics steps, so the frame is what the game really looks like, and the
// same scene always stages the same way. It renders, then the caller sets
// window.__shotReady.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

function stepN(ctx, n) {
  for (let i = 0; i < n; i += 1) {
    ctx.phys.step(1 / 60);
    ctx.clock.t += 1 / 60;
    // The main loop's per-frame upkeep (cart motor) also runs while staging.
    if (ctx.mode === 'play') ctx.challenges.update();
  }
  syncAll(ctx);
}

function syncAll(ctx) {
  for (const p of ctx.parts) {
    if (p.removed) continue;
    p.mesh.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
    p.mesh.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
  }
  ctx.challenges.syncVisuals();
  ctx.effects.update(1 / 60);
}

function setCamera(ctx, tx, ty, tz, radius, theta, phi) {
  ctx.stage.rig.target.set(tx, ty, tz);
  ctx.stage.rig.radius = radius;
  ctx.stage.rig.theta = theta;
  ctx.stage.rig.phi = phi;
  ctx.stage.applyCamera();
}

function weld(ctx, a, b) {
  return ctx.weldParts(a, b);
}

export function stageShot(name, ctx) {
  ctx.frozen = false;
  if (name === 'bridge') return stageBridge(ctx);
  if (name === 'build') return stageBuild(ctx);
  if (name === 'cargo') return stageCargo(ctx);
  return stageCover(ctx);
}

function stageCover(ctx) {
  ctx.selectChallenge('crown');
  // Player junk: a leaning ram of planks + crates, welded, against the tower.
  const c1 = ctx.placeAt('crate', -2.2, 0.35, 1.6);
  const c2 = ctx.placeAt('crate', -2.2, 1.05, 1.6);
  const p1 = ctx.placeAt('plank', -1.2, 1.5, 1.2, 0.6);
  const p2 = ctx.placeAt('plank', -1.4, 0.9, 0.4, -0.4);
  weld(ctx, c1, c2); weld(ctx, c2, p1); weld(ctx, p1, p2);
  // Launch pad at the back-right edge: two stacked crates and a rocket
  // tilted up-left, fired the moment play starts so the cover catches it
  // mid-flight across the sky while the tower collapses in front.
  ctx.placeAt('crate', 9.6, 0.35, -4.6);
  ctx.placeAt('crate', 9.6, 1.05, -4.6);
  const rocket = ctx.placeAt('rocket', 9.6, 1.88, -4.6);
  const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.62));
  if (rocket) {
    rocket.body.quaternion.set(tilt.x, tilt.y, tilt.z, tilt.w);
    rocket.mesh.quaternion.copy(tilt);
  }
  // Wrecking ball released high on the right, swinging into the tower.
  ctx.challenges.spawnBall(0, 0, { pivotY: 7.0, rope: 4.5, swingFrom: 2.6 });
  ctx.setMode('play');
  if (rocket) ctx.fireRocket(rocket);
  // stepN does not run the main loop's special-parts upkeep, so the rocket's
  // 26 N thrust (the same force fireRocket uses in live play) is applied by
  // hand for the burn, with an exhaust puff trailing behind it.
  const axis = new THREE.Vector3(0, 1, 0);
  if (rocket) axis.applyQuaternion(tilt);
  for (let i = 0; i < 70; i += 1) {
    if (rocket && i < 66) {
      rocket.body.applyForce(new CANNON.Vec3(axis.x * 26, axis.y * 26, axis.z * 26));
    }
    ctx.phys.step(1 / 60);
    ctx.clock.t += 1 / 60;
    ctx.challenges.update();
    if (rocket && i % 5 === 0) {
      const rp = rocket.body.position;
      ctx.effects.burst(
        { x: rp.x - axis.x * 0.55, y: rp.y - axis.y * 0.55, z: rp.z },
        2, 0.7, 0xffc060, 0.3,
      );
    }
  }
  syncAll(ctx);
  // Dust burst at the breaking weld + a couple of chips, frozen mid-burst.
  ctx.effects.burst({ x: 0.4, y: 1.6, z: 0 }, 22, 2.2, 0xcbb59a);
  ctx.effects.chips({ x: 0.4, y: 1.6, z: 0 }, 5);
  ctx.effects.update(0.12);
  // The game's own feedback toast, staged on the near-win moment.
  ctx.hud.flash('SO CLOSE!', 30000);
  setCamera(ctx, 0, 1.8, 0, 11.5, -0.55, 1.02);
  ctx.frozen = true;
  syncAll(ctx);
  return Promise.resolve();
}

function stageBridge(ctx) {
  ctx.selectChallenge('bridge');
  // A 3-wide plank deck across the chasm, welded into one bridge.
  const rows = [-0.4, 0, 0.4];
  const centres = [-2.6, -0.1, 2.4];
  const deck = [];
  for (const z of rows) {
    for (const x of centres) deck.push(ctx.placeAt('plank', x, 0.06, z));
  }
  // Weld neighbours along each row and across rows at the joints.
  for (let r = 0; r < 3; r += 1) {
    weld(ctx, deck[r * 3], deck[r * 3 + 1]);
    weld(ctx, deck[r * 3 + 1], deck[r * 3 + 2]);
  }
  weld(ctx, deck[0], deck[3]); weld(ctx, deck[1], deck[4]); weld(ctx, deck[2], deck[5]);
  weld(ctx, deck[3], deck[6]); weld(ctx, deck[4], deck[7]); weld(ctx, deck[5], deck[8]);
  // The balloon rides on the cart itself (added to the cart group in setup).
  ctx.setMode('play');
  ctx.challenges.rollCart();
  stepN(ctx, 140); // ~2.33 s: cart halfway across, deck dipping under it
  setCamera(ctx, 0, 0.9, 0, 16, -0.72, 1.08);
  ctx.frozen = true;
  syncAll(ctx);
  return Promise.resolve();
}

function stageBuild(ctx) {
  ctx.selectChallenge('free');
  // A rocket car: crate body, four welded wheels, a rocket on top.
  const body = ctx.placeAt('crate', 0, 0.35, 0);
  const wheels = [];
  for (const [x, z] of [[-0.55, 0.48], [0.55, 0.48], [-0.55, -0.48], [0.55, -0.48]]) {
    wheels.push(ctx.placeAt('wheel', x, 0.38, z));
  }
  const rocket = ctx.placeAt('rocket', 0, 1.18, 0);
  for (const w of wheels) weld(ctx, body, w);
  weld(ctx, body, rocket);
  // A couple of spare planks stacked beside the car.
  ctx.placeAt('plank', -3.2, 0.06, -1.5, 0.3);
  ctx.placeAt('plank', -3.2, 0.2, -1.5, -0.2);
  // Ghost steel beam, green, hovering over the car — as if about to place it.
  ctx.tools.setGhost('beam');
  const sp = ctx.screenPos(0, 2.1, 0);
  const rect = document.getElementById('game').getBoundingClientRect();
  const ndc = {
    x: ((sp.x - rect.left) / rect.width) * 2 - 1,
    y: -((sp.y - rect.top) / rect.height) * 2 + 1,
  };
  ctx.tools.updateGhost(ndc);
  // WELD tool highlighted in the toolbar, as the brief's frame shows.
  ctx.hud.setSelectedTool('weld');
  setCamera(ctx, 0, 1.0, 0, 11.5, -0.5, 1.08);
  ctx.frozen = true;
  syncAll(ctx);
  return Promise.resolve();
}

function stageCargo(ctx) {
  ctx.selectChallenge('cargo');
  // A cage of crates + a plank roof around the egg; the +X wall is stacked
  // two high and welded to the pedestal so it stops the ball.
  const w1 = ctx.placeAt('crate', 1.35, 0.35, 0);
  const w2 = ctx.placeAt('crate', 1.35, 1.05, 0);
  const w3 = ctx.placeAt('crate', -1.35, 0.35, 0);
  const w4 = ctx.placeAt('crate', -1.35, 1.05, 0);
  const s1 = ctx.placeAt('crate', 0, 0.35, 0.95);
  const s2 = ctx.placeAt('crate', 0, 0.35, -0.95);
  const roof = ctx.placeAt('plank', 0, 1.85, 0);
  weld(ctx, w1, w2); weld(ctx, w3, w4);
  weld(ctx, w1, s1); weld(ctx, w2, roof); weld(ctx, w4, roof);
  ctx.setMode('play');
  ctx.challenges.swingBall();
  // Step until the ball has smashed into the cage wall and is rebounding
  // back out, then freeze on that instant: ball mid-swing, hard against the
  // cage it failed to break — the swing reads as real, not as a no-show.
  let hitAt = null;
  for (let i = 0; i < 240; i += 1) {
    ctx.phys.step(1 / 60);
    ctx.clock.t += 1 / 60;
    ctx.challenges.update();
    const b = ctx.challenges.ball;
    if (!b) break;
    const p = b.body.position, v = b.body.velocity;
    if (hitAt === null && v.x > 0.6 && p.x > 1.5 && p.x < 2.6 && p.y < 1.9) hitAt = { x: p.x, y: p.y };
    else if (hitAt !== null && p.x > hitAt.x + 0.7) break; // clearly on its way back out, clear of the banner
  }
  syncAll(ctx);
  // Impact dust where the ball met the cage wall, frozen mid-burst.
  ctx.effects.burst({ x: 1.05, y: 1.0, z: 0 }, 16, 1.8, 0xcbb59a);
  ctx.effects.chips({ x: 1.05, y: 1.0, z: 0 }, 4);
  ctx.effects.update(0.1);
  const egg = ctx.challenges.egg;
  const d = egg ? egg.body.position.distanceTo(egg.homePos) : 99;
  if (egg && !egg.cracked && d < 0.6) {
    ctx.challenges.win('CARGO SAFE!', `The egg never moved more than ${d.toFixed(2)} m.`);
  }
  setCamera(ctx, -0.2, 1.15, 0, 11.5, -0.55, 1.05);
  ctx.frozen = true;
  syncAll(ctx);
  return Promise.resolve();
}
