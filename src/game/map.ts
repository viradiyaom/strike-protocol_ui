import * as THREE from 'three';
import { CELL, GRID, GRID_H, GRID_W, WALL_H, cellCenter } from './mapgrid';
import { concreteTexture, crateTexture, sandstoneTexture } from './textures';

export interface BuiltMap {
  group: THREE.Group; // all visual meshes
  staticMeshes: THREE.Mesh[]; // collidable meshes for BVH
}

const CRATE_H = 1.5;

export function buildMap(): BuiltMap {
  const group = new THREE.Group();
  const staticMeshes: THREE.Mesh[] = [];

  const sand = sandstoneTexture();
  const wallMat = new THREE.MeshStandardMaterial({ map: sand, roughness: 0.95, metalness: 0 });
  const floorTex = concreteTexture();
  floorTex.repeat.set(GRID_W, GRID_H);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 1, metalness: 0 });
  const crateMat = new THREE.MeshStandardMaterial({ map: crateTexture(), roughness: 0.9, metalness: 0 });

  // floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(GRID_W * CELL, GRID_H * CELL), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  staticMeshes.push(floor);

  // merge contiguous horizontal wall runs per row into single boxes (fewer draw calls)
  const wallGeo: { x: number; z: number; w: number }[] = [];
  for (let r = 0; r < GRID_H; r++) {
    let runStart = -1;
    for (let c = 0; c <= GRID_W; c++) {
      const isWall = c < GRID_W && GRID[r][c] === '#';
      if (isWall && runStart === -1) runStart = c;
      if (!isWall && runStart !== -1) {
        const len = c - runStart;
        const a = cellCenter(runStart, r);
        const b = cellCenter(c - 1, r);
        wallGeo.push({ x: (a.x + b.x) / 2, z: a.z, w: len * CELL });
        runStart = -1;
      }
    }
  }
  for (const w of wallGeo) {
    const geo = new THREE.BoxGeometry(w.w, WALL_H, CELL);
    // scale UVs so texture density is uniform across different run lengths
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * (w.w / CELL), uv.getY(i) * (WALL_H / CELL));
    }
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(w.x, WALL_H / 2, w.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    staticMeshes.push(mesh);
  }

  // crates
  const crateGeo = new THREE.BoxGeometry(CELL * 0.85, CRATE_H, CELL * 0.85);
  for (let r = 0; r < GRID_H; r++) {
    for (let c = 0; c < GRID_W; c++) {
      if (GRID[r][c] === 'c') {
        const p = cellCenter(c, r);
        const mesh = new THREE.Mesh(crateGeo, crateMat);
        mesh.position.set(p.x, CRATE_H / 2, p.z);
        mesh.rotation.y = ((r * 31 + c * 17) % 10) * 0.06 - 0.3;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        staticMeshes.push(mesh);
        // stack a second smaller crate on some
        if ((r + c) % 3 === 0) {
          const top = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.55, CRATE_H * 0.7, CELL * 0.55), crateMat);
          top.position.set(p.x + 0.3, CRATE_H + (CRATE_H * 0.7) / 2, p.z - 0.2);
          top.rotation.y = 0.4;
          top.castShadow = true;
          top.receiveShadow = true;
          group.add(top);
          staticMeshes.push(top);
        }
      }
    }
  }

  // site marker paint on floor (A / B zones) — decorative quads
  const markMat = new THREE.MeshBasicMaterial({ color: 0x3a3527, transparent: true, opacity: 0.35 });
  for (let r = 0; r < GRID_H; r++) {
    for (let c = 0; c < GRID_W; c++) {
      const ch = GRID[r][c];
      if (ch === 'A' || ch === 'B') {
        const p = cellCenter(c, r);
        const quad = new THREE.Mesh(new THREE.PlaneGeometry(CELL, CELL), markMat);
        quad.rotation.x = -Math.PI / 2;
        quad.position.set(p.x, 0.02, p.z);
        group.add(quad);
      }
    }
  }

  return { group, staticMeshes };
}

export function setupLighting(scene: THREE.Scene) {
  scene.background = new THREE.Color(0xdccfae);
  scene.fog = new THREE.Fog(0xdccfae, 40, 130);

  const hemi = new THREE.HemisphereLight(0xf5e8cf, 0x6b5f4a, 0.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0d8, 2.0);
  sun.position.set(35, 60, -25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const ext = 60;
  sun.shadow.camera.left = -ext;
  sun.shadow.camera.right = ext;
  sun.shadow.camera.top = ext;
  sun.shadow.camera.bottom = -ext;
  sun.shadow.camera.far = 160;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
}
