// parts.js — the part catalog: geometry, materials, body factory, toolbar definitions.
// One job: what a part is. It never places parts or runs the sim.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// size = full extents [x, y, z] for boxes; radius/height for wheel/balloon/rocket.
export const PARTS = {
  plank:  { label: 'Wood Plank', key: '1', size: [2.4, 0.12, 0.35], mass: 1.2, mat: 'wood',   tex: 'wood',  lift: 0.62, tip: 'Light, long, great for bridges' },
  beam:   { label: 'Steel Beam', key: '2', size: [2.4, 0.16, 0.16], mass: 4.5, mat: 'steel',  tex: 'steel', lift: 0.62, tip: 'Heavy, strong welds hold' },
  crate:  { label: 'Crate',      key: '3', size: [0.7, 0.7, 0.7],   mass: 2.0, mat: 'wood',   tex: 'crate', lift: 0.35, tip: 'Sturdy building block' },
  wheel:  { label: 'Wheel',      key: '4', size: [0.38, 0.22],      mass: 1.5, mat: 'rubber', tex: 'rubber', lift: 0.38, tip: 'Rolls! Weld it as an axle' },
  rocket: { label: 'Rocket',     key: '5', size: [0.35, 0.95, 0.35], mass: 1.8, mat: 'steel', tex: 'rocketPaint', lift: 0.48, tip: 'Click it in PLAY to fire' },
  balloon:{ label: 'Balloon',    key: '6', size: [0.42],            mass: 0.3, mat: 'rubber', tex: 'balloon', lift: 0.42, tip: 'Lifts for 6 s in PLAY' },
  spring: { label: 'Spring',     key: '7', size: [0.55, 0.5, 0.55], mass: 1.0, mat: 'steel',  tex: 'steel', lift: 0.25, tip: 'Launches what lands on it' },
};
export const TOOLBAR_ORDER = ['plank', 'beam', 'crate', 'wheel', 'rocket', 'balloon', 'spring'];

export function halfExtents(type, rotY = 0) {
  // Half extents of the part's physics box after a Y rotation (for AABB checks).
  const d = PARTS[type];
  if (type === 'wheel') return [d.size[0], d.size[0], d.size[1] / 2];
  if (type === 'balloon') return [d.size[0], d.size[0], d.size[0]];
  if (type === 'rocket') return [0.17, 0.47, 0.17];
  const [hx, hy, hz] = [d.size[0] / 2, d.size[1] / 2, d.size[2] / 2];
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  return [c * hx + s * hz, hy, s * hx + c * hz];
}

export function boundingRadius(type) {
  const d = PARTS[type];
  if (!d) return 0.5;
  if (type === 'wheel') return d.size[0];
  if (type === 'balloon') return d.size[0];
  const [x, y, z] = d.size;
  return Math.sqrt(x * x + y * y + z * z) / 2;
}

export function restHeight(type) {
  // Height of the part centre above the surface it rests on.
  const d = PARTS[type];
  if (type === 'wheel') return d.size[0];
  if (type === 'balloon') return d.size[0];
  return d.size[1] / 2;
}

export function createPartMesh(type, textures) {
  const d = PARTS[type];
  let mesh;
  if (type === 'plank' || type === 'beam' || type === 'crate' || type === 'spring') {
    const geo = new THREE.BoxGeometry(d.size[0], d.size[1], d.size[2]);
    const mat = new THREE.MeshStandardMaterial({ map: textures[d.tex], roughness: type === 'spring' ? 0.35 : 0.85, metalness: type === 'spring' || type === 'beam' ? 0.55 : 0.02 });
    mesh = new THREE.Mesh(geo, mat);
    if (type === 'spring') {
      // A coil suggestion: two metal plates + a red middle band.
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(d.size[0] * 0.92, d.size[1] * 0.45, d.size[2] * 0.92),
        new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.5, metalness: 0.3 }),
      );
      mesh.add(band);
    }
  } else if (type === 'wheel') {
    const geo = new THREE.CylinderGeometry(d.size[0], d.size[0], d.size[1], 20);
    const mat = new THREE.MeshStandardMaterial({ map: textures.rubber, roughness: 0.95, metalness: 0 });
    mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2; // axle along Z, rolls along X
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(d.size[0] * 0.45, d.size[0] * 0.45, d.size[1] + 0.04, 12),
      new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.35, metalness: 0.8 }),
    );
    mesh.add(hub);
  } else if (type === 'rocket') {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ map: textures.rocketPaint, roughness: 0.45, metalness: 0.25 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.62, 14), bodyMat);
    body.position.y = -0.1;
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.17, 0.32, 14),
      new THREE.MeshStandardMaterial({ color: 0xf7b500, roughness: 0.4, metalness: 0.3 }),
    );
    nose.position.y = 0.37;
    const finMat = new THREE.MeshStandardMaterial({ color: 0xd23b2e, roughness: 0.5, metalness: 0.2 });
    for (let i = 0; i < 3; i += 1) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.16), finMat);
      const a = (i / 3) * Math.PI * 2;
      fin.position.set(Math.sin(a) * 0.17, -0.32, Math.cos(a) * 0.17);
      fin.rotation.y = a;
      group.add(fin);
    }
    group.add(body, nose);
    mesh = group;
  } else if (type === 'balloon') {
    const geo = new THREE.SphereGeometry(d.size[0], 20, 16);
    const mat = new THREE.MeshStandardMaterial({ color: 0xe23b5e, roughness: 0.35, metalness: 0 });
    mesh = new THREE.Mesh(geo, mat);
    const knot = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: 0x8f1f38, roughness: 0.5 }),
    );
    knot.position.y = -d.size[0] - 0.03;
    knot.rotation.x = Math.PI;
    mesh.add(knot);
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return mesh;
}

export function createPartBody(type, phys, pos, quatY = 0) {
  const d = PARTS[type];
  const body = new CANNON.Body({ mass: d.mass, material: phys.mats[d.mat] });
  body.sleepSpeedLimit = 0.25;
  body.sleepTimeLimit = 0.6;
  if (type === 'wheel') {
    const shape = new CANNON.Cylinder(d.size[0], d.size[0], d.size[1], 14);
    const q = new CANNON.Quaternion();
    q.setFromEuler(Math.PI / 2, 0, 0); // cylinder axis Y -> Z, matches the mesh
    body.addShape(shape, new CANNON.Vec3(0, 0, 0), q);
  } else if (type === 'balloon') {
    body.addShape(new CANNON.Sphere(d.size[0]));
  } else if (type === 'rocket') {
    body.addShape(new CANNON.Box(new CANNON.Vec3(0.17, 0.47, 0.17)));
  } else {
    body.addShape(new CANNON.Box(new CANNON.Vec3(d.size[0] / 2, d.size[1] / 2, d.size[2] / 2)));
  }
  body.position.set(pos.x, pos.y, pos.z);
  body.quaternion.setFromEuler(0, quatY, 0);
  body.userData = { kind: 'part', type };
  return body;
}

// --- challenge props (not in the toolbar) ---------------------------------
export function createCrownMesh(textures) {
  // A real crown, not a gold box: a metallic band, a rim ring, six triangular
  // teeth around the rim and a red jewel on the front — reads as a crown at
  // screenshot distance. Overall ~0.70 tall, ~0.86 across, centred on origin
  // so the existing box body (0.72) stays a fair fit.
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5b90d, roughness: 0.28, metalness: 0.9 });
  const goldDark = new THREE.MeshStandardMaterial({ color: 0xd99a00, roughness: 0.38, metalness: 0.85 });
  const group = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.43, 0.34, 14), goldDark);
  band.position.y = -0.19;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.07, 14), gold);
  rim.position.y = -0.03;
  group.add(band, rim);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.36, 4), gold);
    tooth.position.set(Math.sin(a) * 0.34, 0.16, Math.cos(a) * 0.34);
    tooth.rotation.y = a + Math.PI / 4;
    group.add(tooth);
  }
  const jewel = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xc22333, roughness: 0.2, metalness: 0.3 }),
  );
  jewel.position.set(0, -0.19, 0.42);
  group.add(jewel);
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return group;
}
export function createCrownBody(phys, pos) {
  const body = new CANNON.Body({ mass: 1.6, material: phys.mats.steel });
  body.addShape(new CANNON.Box(new CANNON.Vec3(0.36, 0.36, 0.36)));
  body.position.set(pos.x, pos.y, pos.z);
  body.userData = { kind: 'crown' };
  return body;
}
export function createEggMesh(textures) {
  const geo = new THREE.SphereGeometry(0.28, 18, 14);
  geo.scale(1, 1.25, 1);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: textures.egg, roughness: 0.4, metalness: 0 }));
  mesh.castShadow = true;
  return mesh;
}
export function createEggBody(phys, pos) {
  const body = new CANNON.Body({ mass: 0.4, material: phys.mats.rubber });
  body.addShape(new CANNON.Sphere(0.28));
  body.position.set(pos.x, pos.y, pos.z);
  body.userData = { kind: 'egg' };
  return body;
}
