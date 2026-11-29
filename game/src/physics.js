// physics.js — cannon-es world, materials, contact events.
// One job: the simulation. It knows nothing about meshes or the DOM.
import * as CANNON from 'cannon-es';

export function createPhysics(onImpact) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = true;
  world.solver.iterations = 14;
  world.defaultContactMaterial.friction = 0.45;

  const matGround = new CANNON.Material('ground');
  const matWood = new CANNON.Material('wood');
  const matSteel = new CANNON.Material('steel');
  const matRubber = new CANNON.Material('rubber');
  const mats = { ground: matGround, wood: matWood, steel: matSteel, rubber: matRubber };

  function cm(a, b, friction, restitution) {
    const c = new CANNON.ContactMaterial(a, b, { friction, restitution });
    world.addContactMaterial(c);
    return c;
  }
  cm(matWood, matGround, 0.55, 0.12);
  cm(matSteel, matGround, 0.4, 0.08);
  cm(matRubber, matGround, 0.95, 0.05);
  cm(matWood, matWood, 0.5, 0.1);
  cm(matSteel, matSteel, 0.35, 0.08);
  cm(matWood, matSteel, 0.45, 0.1);
  cm(matRubber, matWood, 0.8, 0.05);
  cm(matRubber, matSteel, 0.8, 0.05);

  const groundBodies = [];
  function clearGround() {
    for (const b of groundBodies) world.removeBody(b);
    groundBodies.length = 0;
  }
  // A static ground slab: centre (cx, topY, cz), half extents (hx, hz), thickness 1.
  function addSlab(cx, topY, cz, hx, hz) {
    const body = new CANNON.Body({ mass: 0, material: matGround });
    body.addShape(new CANNON.Box(new CANNON.Vec3(hx, 0.5, hz)));
    body.position.set(cx, topY - 0.5, cz);
    body.userData = { kind: 'ground' };
    world.addBody(body);
    groundBodies.push(body);
    return body;
  }

  function step(dt) {
    world.step(1 / 60, dt, 3);
  }

  // Attach impact reporting to a body: onImpact(body, otherBody, speed, point).
  function watchBody(body) {
    body.addEventListener('collide', (e) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (v < 0.8) return;
      const p = e.contact.ri ? e.contact.ri : null;
      const point = p
        ? new CANNON.Vec3(body.position.x + p.x, body.position.y + p.y, body.position.z + p.z)
        : body.position;
      onImpact(body, e.body, v, point);
    });
  }

  function setDynamic(body, dynamic) {
    if (dynamic) {
      body.type = CANNON.Body.DYNAMIC;
      body.updateMassProperties();
      body.wakeUp();
    } else {
      body.type = CANNON.Body.STATIC;
      body.velocity.setZero();
      body.angularVelocity.setZero();
      body.updateMassProperties();
    }
    body.aabbNeedsUpdate = true;
  }

  return { world, mats, step, addSlab, clearGround, watchBody, setDynamic, groundBodies };
}
