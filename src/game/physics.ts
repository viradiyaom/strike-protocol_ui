import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { StaticGeometryGenerator } from 'three-mesh-bvh';

THREE.Mesh.prototype.raycast = acceleratedRaycast;

const tmpBox = new THREE.Box3();
const tmpSeg = new THREE.Line3();
const tmpVec = new THREE.Vector3();
const tmpVec2 = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);

export class PhysicsWorld {
  collider: THREE.Mesh;
  private raycaster = new THREE.Raycaster();

  constructor(staticMeshes: THREE.Mesh[]) {
    const gen = new StaticGeometryGenerator(staticMeshes);
    gen.attributes = ['position'];
    const merged = gen.generate();
    merged.boundsTree = new MeshBVH(merged);
    this.collider = new THREE.Mesh(merged);
    this.collider.visible = false;
    this.raycaster.firstHitOnly = true;
  }

  /**
   * Resolve a capsule (feet at pos, given radius/height) against the world.
   * Mutates and returns corrected position; reports grounded state and the
   * strongest surface normal hit (for velocity clipping against walls).
   *
   * Runs a few depenetration passes: a single shapecast can leave residual
   * overlap where two triangles meet (wall corners, wall/floor seams), so one
   * pass alone lets the capsule creep into geometry there. Iterating a couple
   * more times against the corrected position converges on a clean solve.
   */
  collideCapsule(pos: THREE.Vector3, radius: number, height: number): { grounded: boolean; normal: THREE.Vector3 | null } {
    const bvh = this.collider.geometry.boundsTree!;
    let grounded = false;
    let normal: THREE.Vector3 | null = null;

    for (let pass = 0; pass < 3; pass++) {
      // capsule segment from (feet+radius) to (head-radius)
      tmpSeg.start.set(pos.x, pos.y + radius, pos.z);
      tmpSeg.end.set(pos.x, pos.y + height - radius, pos.z);
      tmpBox.makeEmpty();
      tmpBox.expandByPoint(tmpSeg.start);
      tmpBox.expandByPoint(tmpSeg.end);
      tmpBox.min.addScalar(-radius);
      tmpBox.max.addScalar(radius);

      let hitAny = false;
      bvh.shapecast({
        intersectsBounds: (box) => box.intersectsBox(tmpBox),
        intersectsTriangle: (tri) => {
          const triPoint = tmpVec;
          const capPoint = tmpVec2;
          const d = tri.closestPointToSegment(tmpSeg, triPoint, capPoint);
          if (d < radius) {
            hitAny = true;
            const depth = radius - d;
            const dir = d > 1e-7 ? capPoint.sub(triPoint).normalize() : new THREE.Vector3(0, 1, 0);
            tmpSeg.start.addScaledVector(dir, depth);
            tmpSeg.end.addScaledVector(dir, depth);
            if (dir.y > 0.35) grounded = true;
            if (!normal || dir.y > normal.y) normal = dir.clone();
          }
        },
      });

      pos.x = tmpSeg.start.x;
      pos.y = tmpSeg.start.y - radius;
      pos.z = tmpSeg.start.z;
      if (!hitAny) break;
    }

    // flat ground plane at y=0 is part of the mesh, but guard anyway
    if (pos.y <= 0.001) {
      pos.y = Math.max(pos.y, 0);
      grounded = true;
    }
    return { grounded, normal };
  }

  /** True if a capsule at `pos` penetrates world geometry by more than `eps` (non-mutating). */
  overlapsCapsule(pos: THREE.Vector3, radius: number, height: number, eps = 0.02): boolean {
    const bvh = this.collider.geometry.boundsTree!;
    const seg = new THREE.Line3(
      new THREE.Vector3(pos.x, pos.y + radius, pos.z),
      new THREE.Vector3(pos.x, pos.y + height - radius, pos.z),
    );
    const box = new THREE.Box3().makeEmpty();
    box.expandByPoint(seg.start);
    box.expandByPoint(seg.end);
    box.min.addScalar(-radius);
    box.max.addScalar(radius);
    const tp = new THREE.Vector3();
    const cp = new THREE.Vector3();
    return bvh.shapecast({
      intersectsBounds: (b) => b.intersectsBox(box),
      intersectsTriangle: (tri) => tri.closestPointToSegment(seg, tp, cp) < radius - eps,
    });
  }

  /** Distance to first static hit along a ray, Infinity if none within range. */
  raycastDistance(origin: THREE.Vector3, dir: THREE.Vector3, far: number): number {
    this.raycaster.set(origin, dir);
    this.raycaster.far = far;
    const hits = this.raycaster.intersectObject(this.collider, false);
    return hits.length > 0 ? hits[0].distance : Infinity;
  }

  /** Full hit info against static world. */
  raycastHit(origin: THREE.Vector3, dir: THREE.Vector3, far: number): THREE.Intersection | null {
    this.raycaster.set(origin, dir);
    this.raycaster.far = far;
    const hits = this.raycaster.intersectObject(this.collider, false);
    return hits.length > 0 ? hits[0] : null;
  }

  /**
   * Height of the walkable surface under (x, z), probing from `above` metres over `y` down to `below`
   * metres under it. Lets bots follow ramps and floors without per-bot gravity. null if nothing is hit.
   */
  groundHeight(x: number, y: number, z: number, above = 1, below = 6): number | null {
    const origin = tmpVec.set(x, y + above, z);
    this.raycaster.set(origin, DOWN);
    this.raycaster.far = above + below;
    const hits = this.raycaster.intersectObject(this.collider, false);
    return hits.length > 0 ? origin.y - hits[0].distance : null;
  }

  /** Line of sight between two points (eye positions). */
  hasLOS(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dir = tmpVec.copy(b).sub(a);
    const dist = dir.length();
    if (dist < 0.001) return true;
    dir.normalize();
    return this.raycastDistance(a, dir, dist) === Infinity;
  }
}
