// stage.js — three.js scene, lights, camera rig, procedural textures, backdrop.
// One job: everything the eye sees that is not a part or a particle.
import * as THREE from 'three';

export function makeCanvasTexture(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

function noiseOn(g, w, h, n, alpha, dark, light) {
  for (let i = 0; i < n; i += 1) {
    const x = Math.random() * w, y = Math.random() * h, r = 1 + Math.random() * 3;
    g.fillStyle = Math.random() < 0.5 ? dark : light;
    g.globalAlpha = alpha * (0.4 + Math.random() * 0.6);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}

export function buildTextures() {
  const wood = makeCanvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#b57e3f'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 18) {
      g.fillStyle = y % 36 === 0 ? '#a06f33' : '#c08a48';
      g.fillRect(0, y, w, 9);
    }
    g.strokeStyle = 'rgba(90,55,20,0.55)'; g.lineWidth = 1.4;
    for (let i = 0; i < 26; i += 1) {
      const y = Math.random() * h;
      g.beginPath(); g.moveTo(0, y);
      g.bezierCurveTo(w * 0.3, y + (Math.random() * 8 - 4), w * 0.7, y + (Math.random() * 8 - 4), w, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(70,40,15,0.5)';
    for (let i = 0; i < 5; i += 1) { g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 5, 3, 0, 0, Math.PI * 2); g.fill(); }
  });
  const steel = makeCanvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#9aa4ad'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i += 1) {
      g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(40,50,60,0.16)';
      g.lineWidth = 1;
      const y = Math.random() * h;
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (Math.random() * 4 - 2)); g.stroke();
    }
    g.fillStyle = 'rgba(60,70,80,0.35)'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
  });
  const crate = makeCanvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#c89a5b'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 42) { g.fillStyle = '#bd8f4f'; g.fillRect(0, y, w, 4); }
    g.strokeStyle = 'rgba(90,55,20,0.6)'; g.lineWidth = 3;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.beginPath(); g.moveTo(6, 6); g.lineTo(w - 6, h - 6); g.moveTo(w - 6, 6); g.lineTo(6, h - 6); g.stroke();
    noiseOn(g, w, h, 120, 0.12, '#5a3a18', '#e8c88f');
  });
  const rubber = makeCanvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#26262b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a3a41';
    for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 7, h);
    noiseOn(g, w, h, 60, 0.15, '#000000', '#55555e');
  });
  const concrete = makeCanvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#b3aa9c'; g.fillRect(0, 0, w, h);
    noiseOn(g, w, h, 2600, 0.10, '#6f675c', '#d8d2c6');
    g.strokeStyle = 'rgba(90,80,66,0.35)'; g.lineWidth = 2;
    for (let i = 0; i < 7; i += 1) {
      const x = Math.random() * w, y = Math.random() * h;
      g.beginPath(); g.moveTo(x, y);
      g.lineTo(x + (Math.random() * 90 - 45), y + (Math.random() * 90 - 45)); g.stroke();
    }
  }, 4);
  const goldFace = makeCanvasTexture(256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#ffe27a'); grad.addColorStop(0.5, '#f5b90d'); grad.addColorStop(1, '#d99a00');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    // crown spikes along the top edge
    g.fillStyle = '#fff3b0';
    for (let i = 0; i < 3; i += 1) {
      const x = 48 + i * 80;
      g.beginPath(); g.moveTo(x, 62); g.lineTo(x + 20, 14); g.lineTo(x + 40, 62); g.closePath(); g.fill();
    }
    g.fillStyle = '#7a5200'; g.fillRect(0, 58, w, 8);
    // simple painted face: two eyes + a grin
    g.fillStyle = '#3a2a00';
    g.beginPath(); g.arc(88, 140, 13, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(168, 140, 13, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3a2a00'; g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.arc(128, 168, 42, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    // rosy cheeks
    g.fillStyle = 'rgba(220,90,40,0.55)';
    g.beginPath(); g.arc(66, 178, 12, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(190, 178, 12, 0, Math.PI * 2); g.fill();
  });
  const egg = makeCanvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#f7f2e6'; g.fillRect(0, 0, w, h);
    noiseOn(g, w, h, 90, 0.18, '#c9a878', '#ffffff');
    g.fillStyle = 'rgba(180,140,90,0.5)';
    for (let i = 0; i < 12; i += 1) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2, 0, Math.PI * 2); g.fill(); }
  });
  const flag = makeCanvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#e23b2e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(64, 64, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e23b2e';
    g.beginPath(); g.arc(64, 64, 18, 0, Math.PI * 2); g.fill();
  });
  const rocketPaint = makeCanvasTexture(128, 256, (g, w, h) => {
    g.fillStyle = '#d23b2e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2ede2'; g.fillRect(0, h * 0.42, w, h * 0.16);
    g.fillStyle = '#f7b500'; g.fillRect(0, h * 0.62, w, 10);
    g.fillStyle = '#ffffff';
    g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
    g.fillText('CW-1', w / 2, h * 0.36);
  });
  return { wood, steel, crate, rubber, concrete, goldFace, egg, flag, rocketPaint };
}

// Perimeter dressing — the "junkyard circus" identity: tire stacks, traffic
// cones, junk piles and a string of bunting flags around the yard edge.
// Visual only (no physics bodies), parked outside the play area, built from
// the textures and geometries already in the project so first load stays put.
function buildDressing(scene, textures) {
  const g = new THREE.Group();
  const rubberMat = new THREE.MeshStandardMaterial({ map: textures.rubber, roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.85 });
  const crateMat = new THREE.MeshStandardMaterial({ map: textures.crate, roughness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ map: textures.steel, roughness: 0.5, metalness: 0.5 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xc96a35, roughness: 0.7 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.7 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 });

  function dress(mesh, x, y, z, ry = 0) {
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  }

  // Tire stacks along the edges.
  const tireGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.26, 16);
  for (const [x, z, n] of [[-11.8, -6.6, 3], [11.9, -6.4, 2], [-12.4, 3.4, 2], [12.6, 4.2, 3], [-6.5, -7.1, 2], [7.8, 6.9, 2]]) {
    for (let i = 0; i < n; i += 1) dress(new THREE.Mesh(tireGeo, rubberMat), x, 0.13 + i * 0.27, z, i * 0.7);
  }

  // Traffic cones dotted around the rim.
  const coneGeo = new THREE.ConeGeometry(0.22, 0.55, 12);
  const coneBandGeo = new THREE.CylinderGeometry(0.125, 0.16, 0.12, 12);
  const coneBaseGeo = new THREE.BoxGeometry(0.4, 0.04, 0.4);
  for (const [x, z, r] of [[-9.5, -6.9, 0.4], [9.8, -7.0, 1.2], [-12.8, -2.5, 2.1], [13.0, -1.5, 0.9], [5.5, -7.2, 1.7], [-3.8, 7.3, 2.8]]) {
    const cone = new THREE.Group();
    const c = new THREE.Mesh(coneGeo, coneMat); c.position.y = 0.3;
    const b = new THREE.Mesh(coneBandGeo, bandMat); b.position.y = 0.3;
    const bs = new THREE.Mesh(coneBaseGeo, coneMat); bs.position.y = 0.02;
    cone.add(c, b, bs);
    dress(cone, x, 0, z, r);
  }

  // Junk piles in the corners: crates, a leaning plank, a steel barrel.
  const barrelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.9, 12);
  const crateGeo = new THREE.BoxGeometry(0.7, 0.7, 0.7);
  const plankGeo = new THREE.BoxGeometry(2.4, 0.12, 0.35);
  for (const [x, z, flip] of [[-11.6, 6.8, 1], [11.9, 6.7, -1], [-12.9, -5.2, 1]]) {
    dress(new THREE.Mesh(crateGeo, crateMat), x, 0.35, z, 0.3 * flip);
    dress(new THREE.Mesh(crateGeo, crateMat), x + 0.55 * flip, 0.35, z - 0.4, -0.2 * flip);
    dress(new THREE.Mesh(crateGeo, crateMat), x + 0.2 * flip, 1.05, z - 0.15, 0.8 * flip);
    dress(new THREE.Mesh(barrelGeo, steelMat), x - 0.7 * flip, 0.45, z + 0.3);
    const lean = dress(new THREE.Mesh(plankGeo, woodMat), x + 0.3 * flip, 0.75, z + 0.55, 0.5 * flip);
    lean.rotation.z = 0.5 * flip;
  }

  // Bunting: three poles across the back edge, two sagging strings of
  // triangular flags in desaturated circus colours.
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.07, 3.4, 8);
  for (const x of [-12.8, 0, 12.8]) dress(new THREE.Mesh(poleGeo, poleMat), x, 1.7, -7.45);
  const flagCols = [0xc96f4a, 0xd9b36a, 0x7a9cc4, 0x9db38a, 0xbf8a70];
  const triGeo = new THREE.BufferGeometry();
  triGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -0.17, 0, 0, 0.17, 0, 0, 0, -0.36, 0,
  ]), 3));
  triGeo.computeVertexNormals();
  const linePts = [];
  let flagIdx = 0;
  for (const [x0, x1] of [[-12.8, 0], [0, 12.8]]) {
    const z = -7.45, y0 = 3.32, sag = 0.55, steps = 26;
    let prev = null;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const p = new THREE.Vector3(
        x0 + (x1 - x0) * t,
        y0 - Math.sin(t * Math.PI) * sag,
        z + Math.sin(t * Math.PI) * 0.3,
      );
      if (prev) linePts.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
      prev = p;
      if (i > 0 && i < steps && i % 2 === 0) {
        const flag = new THREE.Mesh(triGeo, new THREE.MeshBasicMaterial({
          color: flagCols[flagIdx % flagCols.length], side: THREE.DoubleSide, fog: true,
        }));
        flagIdx += 1;
        flag.position.copy(p);
        flag.rotation.y = (flagIdx % 3 - 1) * 0.22;
        g.add(flag);
      }
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(linePts), 3));
  const buntingLine = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x4a3a28, fog: true }));
  buntingLine.frustumCulled = false;
  g.add(buntingLine);

  scene.add(g);
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xf6cf9e, 34, 78);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);

  // Warm late-afternoon sun + soft sky fill.
  const sun = new THREE.DirectionalLight(0xffd9a0, 2.6);
  sun.position.set(14, 20, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
  sun.shadow.camera.far = 60;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x8a6f4d, 0.85));
  const fill = new THREE.DirectionalLight(0x9db8e8, 0.35);
  fill.position.set(-10, 8, -12);
  scene.add(fill);

  // Sky dome: warm gradient, horizon glow near the sun side.
  const skyGeo = new THREE.SphereGeometry(110, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x6ea3dd) },
      mid: { value: new THREE.Color(0xf7c98d) },
      bot: { value: new THREE.Color(0xe8a06a) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){ float h = normalize(vP).y; vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.65, h)) : mix(bot, mid, smoothstep(-0.08, 0.12, h)); gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Distant workshop silhouettes: flat dark shapes on the horizon.
  const silMat = new THREE.MeshBasicMaterial({ color: 0x5d4a38, fog: true });
  const silhouettes = new THREE.Group();
  const silDefs = [
    [ -26, 2.2, -20, 10, 4.4, 4 ], [ -14, 1.6, -26, 7, 3.2, 4 ], [ 4, 2.8, -28, 12, 5.6, 5 ],
    [ 18, 1.9, -24, 8, 3.8, 4 ], [ 28, 2.5, -16, 9, 5, 4 ], [ -30, 1.4, 6, 6, 2.8, 5 ],
    [ 30, 1.7, 10, 7, 3.4, 5 ],
  ];
  for (const [x, y, z, w, h, d] of silDefs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), silMat);
    m.position.set(x, y, z);
    silhouettes.add(m);
  }
  // Water tower + crane silhouettes.
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 2.4, 10), silMat);
  tower.position.set(-20, 6.4, -14); silhouettes.add(tower);
  const towerLeg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.4, 0.5), silMat);
  towerLeg.position.set(-20, 2.7, -14); silhouettes.add(towerLeg);
  const craneArm = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 0.5), silMat);
  craneArm.position.set(24, 9.5, -20); craneArm.rotation.z = 0.12; silhouettes.add(craneArm);
  const craneMast = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9.5, 0.6), silMat);
  craneMast.position.set(17, 4.75, -20); silhouettes.add(craneMast);
  // A cable + hanging crate off the crane arm, so the silhouette reads as a crane.
  const craneCable = new THREE.Mesh(new THREE.BoxGeometry(0.09, 3.6, 0.09), silMat);
  craneCable.position.set(29.5, 7.6, -20); silhouettes.add(craneCable);
  const craneLoad = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), silMat);
  craneLoad.position.set(29.5, 5.1, -20); craneLoad.rotation.y = 0.4; silhouettes.add(craneLoad);
  scene.add(silhouettes);

  const textures = buildTextures();
  buildDressing(scene, textures);

  // Ground slab (rebuilt per challenge by challenges.js through setGround).
  const groundMat = new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.95, metalness: 0 });
  const groundGroup = new THREE.Group();
  scene.add(groundGroup);
  const grid = new THREE.GridHelper(28, 28, 0x3a6ea8, 0x7a9cc4);
  grid.position.y = 0.02;
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  scene.add(grid);

  // Camera orbit rig.
  const rig = {
    target: new THREE.Vector3(0, 1.1, 0),
    radius: 17, theta: -0.62, phi: 1.02,
    shake: 0,
  };
  function applyCamera() {
    const sp = Math.sin(rig.phi), cp = Math.cos(rig.phi);
    camera.position.set(
      rig.target.x + rig.radius * sp * Math.sin(rig.theta),
      rig.target.y + rig.radius * cp,
      rig.target.z + rig.radius * sp * Math.cos(rig.theta),
    );
    if (rig.shake > 0.001) {
      camera.position.x += (Math.random() - 0.5) * rig.shake;
      camera.position.y += (Math.random() - 0.5) * rig.shake;
      camera.position.z += (Math.random() - 0.5) * rig.shake;
    }
    camera.lookAt(rig.target);
  }
  function orbit(dx, dy) {
    rig.theta -= dx * 0.005;
    rig.phi = Math.min(1.45, Math.max(0.25, rig.phi - dy * 0.005));
  }
  function zoom(f) { rig.radius = Math.min(34, Math.max(6, rig.radius * f)); }
  function pan(dx, dy) {
    const s = rig.radius * 0.0011;
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).negate();
    rig.target.addScaledVector(right, -dx * s);
    rig.target.addScaledVector(fwd, dy * s);
    rig.target.x = Math.max(-14, Math.min(14, rig.target.x));
    rig.target.z = Math.max(-12, Math.min(12, rig.target.z));
    rig.target.y = Math.max(0.2, Math.min(6, rig.target.y));
  }
  function addShake(amount) { rig.shake = Math.min(0.55, rig.shake + amount); }
  function updateShake(dt) { rig.shake = Math.max(0, rig.shake - dt * 1.6); }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  applyCamera(); // position the camera now: shots stage before the first frame

  return {
    renderer, scene, camera, textures, groundGroup, groundMat, grid, rig,
    applyCamera, orbit, zoom, pan, addShake, updateShake, resize,
    setGridVisible(v) { grid.visible = v; },
  };
}
