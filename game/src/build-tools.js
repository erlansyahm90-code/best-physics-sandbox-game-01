// build-tools.js — BUILD-mode interaction: ghost preview, place/rotate/drag,
// weld tool, delete tool. One job: turn pointer input into builds.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PARTS, TOOLBAR_ORDER, boundingRadius, createPartBody, createPartMesh, halfExtents, restHeight } from './parts.js';

const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const tmpV = new THREE.Vector3();

function ndcFromEvent(e, canvas) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * 2 - 1,
    y: -((e.clientY - r.top) / r.height) * 2 + 1,
  };
}

export function createBuildTools(ctx) {
  const { stage, scene } = ctx;
  let ghost = null;
  let ghostType = null;
  let ghostRotY = 0;
  let ghostValid = false;
  let ghostPos = new THREE.Vector3(0, 0, 0);
  let dragPart = null;
  let weldFirst = null;
  const boltMat = new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: 0.35, metalness: 0.85 });

  function setGhost(type) {
    clearGhost();
    if (!type) return;
    ghostType = type;
    ghost = createPartMesh(type, stage.textures);
    ghost.traverse((o) => {
      if (o.isMesh) {
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0.55;
        o.material.depthWrite = false;
        o.castShadow = false;
      }
    });
    ghost.visible = false;
    scene.add(ghost);
  }

  function clearGhost() {
    if (ghost) { scene.remove(ghost); ghost = null; }
    ghostType = null;
  }

  function snap(v) { return Math.round(v / 0.25) * 0.25; }

  function overlaps(pos, type, rotY) {
    const [hx, hy, hz] = halfExtents(type, rotY);
    for (const p of ctx.parts) {
      if (p.removed) continue;
      const [hx2, hy2, hz2] = halfExtents(p.type, p.mesh.rotation.y);
      const dx = Math.abs(p.mesh.position.x - pos.x);
      const dy = Math.abs(p.mesh.position.y - pos.y);
      const dz = Math.abs(p.mesh.position.z - pos.z);
      if (dx < hx + hx2 - 0.02 && dy < hy + hy2 - 0.02 && dz < hz + hz2 - 0.02) return true;
    }
    return false;
  }

  function updateGhost(ndc) {
    if (!ghost || !ghostType) return;
    raycaster.setFromCamera(ndc, stage.camera);
    // Prefer the top face of an existing part, else the ground plane.
    const hits = raycaster.intersectObjects(ctx.partMeshes(), false);
    let baseY = 0;
    if (hits.length > 0) {
      baseY = hits[0].point.y;
      ghostPos.copy(hits[0].point);
    } else if (raycaster.ray.intersectPlane(groundPlane, tmpV)) {
      ghostPos.copy(tmpV);
      baseY = 0;
    } else {
      ghost.visible = false;
      return;
    }
    ghostPos.x = snap(ghostPos.x);
    ghostPos.z = snap(ghostPos.z);
    ghostPos.y = baseY + restHeight(ghostType);
    ghost.position.copy(ghostPos);
    ghost.rotation.y = ghostRotY;
    const inBounds = Math.abs(ghostPos.x) < 12.5 && Math.abs(ghostPos.z) < 7.5 && ghostPos.y < 9;
    ghostValid = inBounds && !overlaps(ghostPos, ghostType, ghostRotY);
    ghost.traverse((o) => {
      if (o.isMesh) o.material.color.set(ghostValid ? 0x7dff8a : 0xff5a4a);
    });
    ghost.visible = true;
  }

  function placeGhost() {
    if (!ghost || !ghostType || !ghostValid) return null;
    return ctx.addPart(ghostType, ghostPos.clone(), ghostRotY);
  }

  function pickPart(ndc) {
    raycaster.setFromCamera(ndc, stage.camera);
    const hits = raycaster.intersectObjects(ctx.partMeshes(), false);
    if (hits.length === 0) return null;
    return hits[0].object.userData.partRef || null;
  }

  function startDrag(part, ndc) {
    dragPart = part;
  }
  function dragTo(ndc) {
    if (!dragPart) return;
    raycaster.setFromCamera(ndc, stage.camera);
    if (!raycaster.ray.intersectPlane(groundPlane, tmpV)) return;
    const p = dragPart;
    const y = p.home.pos.y; // keep its resting height while dragging on the ground
    p.mesh.position.set(snap(tmpV.x), y, snap(tmpV.z));
    p.body.position.set(snap(tmpV.x), y, snap(tmpV.z));
    p.home.pos.set(snap(tmpV.x), y, snap(tmpV.z));
  }
  function endDrag() { dragPart = null; }

  function weldClick(part) {
    if (!weldFirst) {
      weldFirst = part;
      ctx.hud.flash(`WELD: picked ${PARTS[part.type].label} — click a second part`);
      return;
    }
    if (weldFirst === part) { weldFirst = null; ctx.hud.flash('WELD cancelled'); return; }
    const a = weldFirst, b = part;
    weldFirst = null;
    const c = new CANNON.LockConstraint(a.body, b.body, { maxForce: 1e4 });
    ctx.phys.world.addConstraint(c);
    // Visible bolt link between the two part centres.
    const pa = a.mesh.position, pb = b.mesh.position;
    const mid = new THREE.Vector3().addVectors(pa, pb).multiplyScalar(0.5);
    const len = pa.distanceTo(pb);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 8), boltMat);
    bolt.position.copy(mid);
    bolt.lookAt(pb);
    bolt.rotateX(Math.PI / 2);
    bolt.castShadow = true;
    scene.add(bolt);
    const weld = { a, b, constraint: c, bolt };
    ctx.welds.push(weld);
    a.welds.push(weld); b.welds.push(weld);
    ctx.hud.flash(`WELDED: ${PARTS[a.type].label} + ${PARTS[b.type].label}`);
    ctx.sfx.weld();
  }

  function deletePart(part) {
    ctx.removePart(part);
    ctx.hud.flash(`Deleted ${PARTS[part.type].label}`);
  }

  function rotateGhost() {
    ghostRotY += Math.PI / 12; // 15°
    if (ghost) ghost.rotation.y = ghostRotY;
  }

  function selectPart(type) {
    if (!TOOLBAR_ORDER.includes(type)) return;
    ctx.selectedPart = type;
    ctx.tool = 'place';
    setGhost(type);
    ctx.hud.setSelectedPart(type);
    ctx.hud.setSelectedTool('place');
  }

  function selectTool(tool) {
    ctx.tool = tool;
    if (tool !== 'place') clearGhost();
    else if (ctx.selectedPart) setGhost(ctx.selectedPart);
    weldFirst = null;
    ctx.hud.setSelectedTool(tool);
  }

  function groundPoint(ndc) {
    raycaster.setFromCamera(ndc, stage.camera);
    if (raycaster.ray.intersectPlane(groundPlane, tmpV)) return tmpV.clone();
    return null;
  }

  // Where the player is aiming: the first thing the ray hits — a part, a
  // challenge prop (the crown tower), or the ground plane — as {x, z}.
  // The wrecking ball drops over the clicked thing, not past it.
  function targetPoint(ndc) {
    raycaster.setFromCamera(ndc, stage.camera);
    const meshes = [...ctx.partMeshes()];
    for (const prop of ctx.challenges.props) {
      if (prop.mesh) prop.mesh.traverse((o) => { if (o.isMesh) meshes.push(o); });
      if (prop.extra) for (const e of prop.extra) e.traverse((o) => { if (o.isMesh) meshes.push(o); });
    }
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) return { x: hits[0].point.x, z: hits[0].point.z };
    const g = groundPoint(ndc);
    return g ? { x: g.x, z: g.z } : null;
  }

  return {
    setGhost, clearGhost, updateGhost, placeGhost, pickPart,
    startDrag, dragTo, endDrag, weldClick, deletePart, rotateGhost,
    selectPart, selectTool, groundPoint, targetPoint, ndcFromEvent,
    get ghostValid() { return ghostValid; },
    get ghostType() { return ghostType; },
  };
}
