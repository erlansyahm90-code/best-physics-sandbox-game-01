// effects.js — impact dust bursts, debris chips, camera shake, hit-pause.
// One job: make weight and impact read true. No gameplay logic lives here.
import * as THREE from 'three';

const MAX_POINTS = 420;
const MAX_DEBRIS = 26;

export function createEffects(scene, addShake) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX_POINTS * 3);
  const col = new Float32Array(MAX_POINTS * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  const parts = [];
  for (let i = 0; i < MAX_POINTS; i += 1) parts.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1 });
  let cursor = 0;

  const debris = [];
  const debrisGeo = new THREE.BoxGeometry(0.09, 0.05, 0.12);
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.9 });
  for (let i = 0; i < MAX_DEBRIS; i += 1) {
    const m = new THREE.Mesh(debrisGeo, debrisMat);
    m.visible = false;
    m.castShadow = true;
    scene.add(m);
    debris.push({ mesh: m, alive: false, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, life: 0 });
  }
  let debrisCursor = 0;

  let hitPause = 0;

  function burst(p, n, speed, colorHex, up = 1.6) {
    const c = new THREE.Color(colorHex);
    for (let k = 0; k < n; k += 1) {
      const pt = parts[cursor]; cursor = (cursor + 1) % MAX_POINTS;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      pt.alive = true;
      pt.x = p.x; pt.y = p.y; pt.z = p.z;
      pt.vx = Math.cos(a) * s; pt.vz = Math.sin(a) * s;
      pt.vy = up * (0.5 + Math.random());
      pt.max = pt.life = 0.45 + Math.random() * 0.5;
      pt.r = c.r; pt.g = c.g; pt.b = c.b;
    }
  }

  function chips(p, n) {
    for (let k = 0; k < n; k += 1) {
      const d = debris[debrisCursor]; debrisCursor = (debrisCursor + 1) % MAX_DEBRIS;
      d.alive = true;
      d.mesh.visible = true;
      d.mesh.position.set(p.x, p.y + 0.05, p.z);
      const a = Math.random() * Math.PI * 2;
      d.vx = Math.cos(a) * (1 + Math.random() * 2.5);
      d.vz = Math.sin(a) * (1 + Math.random() * 2.5);
      d.vy = 2 + Math.random() * 3;
      d.rx = (Math.random() - 0.5) * 9; d.rz = (Math.random() - 0.5) * 9;
      d.life = 0.9 + Math.random() * 0.5;
    }
  }

  function impact(p, speed, hard) {
    const n = Math.min(36, 5 + Math.floor(speed * 3.2));
    burst(p, n, 1.35 + speed * 0.38, 0xcbb59a);
    if (speed > 4) chips(p, Math.min(7, Math.floor(speed / 2)));
    addShake(Math.min(0.44, speed * 0.045));
    if (hard) hitPause = 0.06; // 0,06 s hit-pause ONLY on very hard hits
  }

  // Win celebration: a three-colour confetti volley + chips, fired at the
  // winning object so the moment reads even in a still frame.
  function celebrate(p) {
    burst(p, 30, 3.1, 0xffd76a, 2.7);
    burst(p, 22, 2.6, 0xff8a5a, 2.3);
    burst(p, 22, 2.6, 0x9fd8ff, 2.3);
    chips(p, 6);
  }

  function update(dt) {
    if (hitPause > 0) hitPause -= dt;
    for (let i = 0; i < MAX_POINTS; i += 1) {
      const pt = parts[i];
      if (!pt.alive) { pos[i * 3 + 1] = -100; continue; }
      pt.life -= dt;
      if (pt.life <= 0) { pt.alive = false; pos[i * 3 + 1] = -100; continue; }
      pt.vy -= 6.5 * dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      if (pt.y < 0.03) { pt.y = 0.03; pt.vy *= -0.3; pt.vx *= 0.7; pt.vz *= 0.7; }
      pos[i * 3] = pt.x; pos[i * 3 + 1] = pt.y; pos[i * 3 + 2] = pt.z;
      const fade = Math.min(1, pt.life / pt.max);
      col[i * 3] = pt.r * fade; col[i * 3 + 1] = pt.g * fade; col[i * 3 + 2] = pt.b * fade;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    for (const d of debris) {
      if (!d.alive) continue;
      d.life -= dt;
      if (d.life <= 0) { d.alive = false; d.mesh.visible = false; continue; }
      d.vy -= 9.82 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.mesh.position.y < 0.04) { d.mesh.position.y = 0.04; d.vy *= -0.35; d.vx *= 0.6; d.vz *= 0.6; }
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.z += d.rz * dt;
    }
  }

  return { burst, chips, impact, celebrate, update, getHitPause: () => hitPause };
}
