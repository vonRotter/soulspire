// A model studio for tests/models.mjs: one model at a time on a plain floor, lit like a late evening in the vale, seen
// from a few sides. Served by vite, so it uses the same three.js as the game.
import * as THREE from 'three';

export function studio(renderer, make, { angles = [0.5, Math.PI * 0.5, Math.PI + 0.4], pose = null, h = null } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a2430);
  scene.add(new THREE.HemisphereLight(0xb8b0d8, 0x3a3028, 1.3));
  const sun = new THREE.DirectionalLight(0xffd8a8, 2.4);
  sun.position.set(4, 7, 5);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8a9aff, 1.0);
  rim.position.set(-5, 3, -6);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 40), new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const g = make();
  scene.add(g);
  const anim = g.userData && g.userData.anim;
  if (anim) anim({ t: 1.3, move: 0, wind: -1, strike: 0, guardOff: 0, fade: 0, ...(pose || {}) });
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g, true), size = box.getSize(new THREE.Vector3());
  const tall = h || Math.max(size.y, size.x * 0.8, size.z * 0.8);
  let tris = 0, draws = 0;
  g.traverse((o) => { if (o.isMesh) { draws++; const geo = o.geometry; tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3; } });
  const cam = new THREE.PerspectiveCamera(30, renderer.domElement.width / renderer.domElement.height, 0.05, 50);
  const shots = [];
  const prev = renderer.getRenderTarget();
  for (const a of angles) {
    const d = tall * 2.3;
    cam.position.set(Math.sin(a) * d, box.min.y + size.y * 0.62 + tall * 0.25, Math.cos(a) * d);
    cam.lookAt(0, box.min.y + size.y * 0.48, 0);
    renderer.setRenderTarget(null);
    renderer.render(scene, cam);
    shots.push(renderer.domElement.toDataURL('image/png'));
  }
  renderer.setRenderTarget(prev);
  return { shots, tall, tris: Math.round(tris), draws, size: [size.x, size.y, size.z].map((v) => +v.toFixed(2)) };
}
