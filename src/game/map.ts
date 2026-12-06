import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDING_H, CELL, FLOOR_H, GRID, GRID_H, GRID_UP, GRID_W, ROOF_T, SLAB_T, WALL_H, cellCenter, rampAt } from './mapgrid';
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

  const buildingWallMat = new THREE.MeshStandardMaterial({ map: concreteTexture(), color: 0xcfc3a8, roughness: 0.95, metalness: 0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6f6657, emissive: 0x40382c, roughness: 1, metalness: 0 });

  // merge contiguous horizontal runs of one tile kind per row into single boxes (fewer draw calls)
  const addRuns = (
    match: (ch: string) => boolean, height: number, y: number, mat: THREE.Material, uvScale: boolean, shadow: boolean,
    layer: string[] = GRID,
  ) => {
    for (let r = 0; r < GRID_H; r++) {
      let runStart = -1;
      for (let c = 0; c <= GRID_W; c++) {
        const hit = c < GRID_W && match(layer[r][c]);
        if (hit && runStart === -1) runStart = c;
        if (!hit && runStart !== -1) {
          const len = c - runStart;
          const a = cellCenter(runStart, r);
          const b = cellCenter(c - 1, r);
          const w = len * CELL;
          const geo = new THREE.BoxGeometry(w, height, CELL);
          if (uvScale) {
            // scale UVs so texture density is uniform across different run lengths
            // BoxGeometry face order: +x,-x,+y,-y,+z,-z (4 verts each); scale per face so the texel density stays uniform
            const uv = geo.attributes.uv as THREE.BufferAttribute;
            const faceUV = [[1, height], [1, height], [w, 1], [w, 1], [w, height], [w, height]];
            for (let i = 0; i < uv.count; i++) {
              const f = faceUV[Math.floor(i / 4)];
              uv.setXY(i, (uv.getX(i) * f[0]) / CELL, (uv.getY(i) * f[1]) / CELL);
            }
          }
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set((a.x + b.x) / 2, y, a.z);
          mesh.castShadow = shadow;
          mesh.receiveShadow = true;
          group.add(mesh);
          staticMeshes.push(mesh);
          runStart = -1;
        }
      }
    }
  };
  addRuns((ch) => ch === '#', WALL_H, WALL_H / 2, wallMat, true, true);
  addRuns((ch) => ch === 'h', BUILDING_H, BUILDING_H / 2, buildingWallMat, true, true);
  // roofs over building interiors, sitting on top of the building walls
  const roofed = (ch: string) => ch === 'r' || '<>^v'.includes(ch);
  addRuns(roofed, ROOF_T, BUILDING_H - ROOF_T / 2, roofMat, false, true);

  // upper floors: slabs, upper-floor partitions and door lintels
  const slabMat = new THREE.MeshStandardMaterial({ map: concreteTexture(), color: 0xb8ad95, emissive: 0x2a251d, roughness: 1, metalness: 0 });
  addRuns((ch) => ch === 'u' || ch === 'W', SLAB_T, FLOOR_H - SLAB_T / 2, slabMat, true, true, GRID_UP);
  const upperWallH = BUILDING_H - ROOF_T - FLOOR_H;
  addRuns((ch) => ch === 'W' || ch === 'w', upperWallH, FLOOR_H + upperWallH / 2, buildingWallMat, true, true, GRID_UP);

  // ramps: solid wedges (so nothing can walk or hide under them), two cells long, rising FLOOR_H
  const rampLen = 2 * CELL;
  const rampShape = new THREE.Shape();
  rampShape.moveTo(0, 0); rampShape.lineTo(rampLen, 0); rampShape.lineTo(rampLen, FLOOR_H); rampShape.closePath();
  // ExtrudeGeometry is non-indexed; the collider merge needs every static mesh indexed like Box/Plane
  const rampGeo = mergeVertices(new THREE.ExtrudeGeometry(rampShape, { depth: CELL, bevelEnabled: false }));
  rampGeo.translate(-rampLen / 2, 0, -CELL / 2);
  const rampTex = concreteTexture();
  rampTex.repeat.set(1 / CELL, 1 / CELL); // ExtrudeGeometry UVs are in metres
  const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, color: 0xcfc3a8, emissive: 0x2a251d, roughness: 0.95, metalness: 0 });
  for (let r = 0; r < GRID_H; r++) {
    for (let c = 0; c < GRID_W; c++) {
      const ramp = rampAt(c, r);
      if (!ramp || !ramp.low) continue;
      const [dc, dr] = ramp.dir;
      const a = cellCenter(c, r);
      const b = cellCenter(c + dc, r + dr);
      const mesh = new THREE.Mesh(rampGeo, rampMat);
      mesh.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
      // wedge rises toward local +x; rotateY(t) maps +x to (cos t, 0, -sin t)
      mesh.rotation.y = Math.atan2(-dr, dc);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      staticMeshes.push(mesh);
    }
  }

  // interior lights: one warm point light per ~8 cells of each roofed building so interiors are not pitch black
  const seenR = new Set<number>();
  for (let r0 = 0; r0 < GRID_H; r0++) {
    for (let c0 = 0; c0 < GRID_W; c0++) {
      if (!roofed(GRID[r0][c0]) || seenR.has(r0 * GRID_W + c0)) continue;
      const cells: [number, number][] = [];
      const stack: [number, number][] = [[c0, r0]];
      seenR.add(r0 * GRID_W + c0);
      while (stack.length) {
        const [c, r] = stack.pop()!;
        cells.push([c, r]);
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = c + dc, nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= GRID_W || nr >= GRID_H) continue;
          if (roofed(GRID[nr][nc]) && !seenR.has(nr * GRID_W + nc)) { seenR.add(nr * GRID_W + nc); stack.push([nc, nr]); }
        }
      }
      // one light at the building centroid (two for big halls); lights are unshadowed so they stay cheap
      const mx = cells.reduce((t, k) => t + k[0], 0) / cells.length;
      const mz = cells.reduce((t, k) => t + k[1], 0) / cells.length;
      const spots = cells.length >= 40 ? [-0.2, 0.2] : [0];
      for (const off of spots) {
        const p = cellCenter(mx + off * 8, mz);
        const light = new THREE.PointLight(0xffe2b8, 110, 30, 2);
        light.position.set(p.x, BUILDING_H - 1.5, p.z);
        group.add(light);
      }
    }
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

export function setupLighting(scene: THREE.Scene): THREE.DirectionalLight {
  scene.background = new THREE.Color(0xdccfae);
  scene.fog = new THREE.Fog(0xdccfae, 50, 190);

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
  scene.add(sun.target);
  return sun;
}
