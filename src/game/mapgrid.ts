import type { NavGraph, NavNode } from './nav';

/**
 * Map defined as an ASCII grid. One source of truth for geometry, nav and spawns.
 *  '#' wall (full height)   'c' crate (cover, blocks movement)
 *  '.' open floor           'C' CT spawn cell    'T' T spawn cell
 *  'A'/'B' site floor markers (open)
 *  'h' tall building wall (blocks like '#')   'r' roofed building interior (open floor)
 *  '<' '>' '^' 'v' ramp cells (open, two per ramp, rising toward the arrow) — see GRID_UP
 */
export const CELL = 4; // meters per cell
export const WALL_H = 4.5;
export const BUILDING_H = 6.5;
export const ROOF_T = 0.4;
export const FLOOR_H = 3.6; // height of the upper floor surface
export const SLAB_T = 0.3;

export const GRID: string[] = [
  '################################################',
  '#.............#...############...#.............#',
  '#.............#...#.CCCCCCCC.#...#.............#',
  '#...............#...CCCCCCCC...#...............#',
  '#...............#...CCCCCCCC...#...............#',
  '#......cc.........#.CCCCCCCC.#.........cc......#',
  '#......cc.....#...#..........#...#.....cc......#',
  '#.............#...####....####...#.............#',
  '#....AAAAAAA..#.c..............c.#..BBBBBBB....#',
  '#....AAAAAAAc.#..................#.cBBBBBBB....#',
  '#..ccAAccAAAc.#..####......####..#.cBBBccBBcc..#',
  '#..ccAAccAAA..##................##..BBBccBBcc..#',
  '#....AAAAAAAc##.......cccc.......##cBBBBBBB....#',
  '##.###...######..................######...###.##',
  '#..................c..#..#..c..................#',
  '#..........#..........#..#..........#..........#',
  '#.....hhhrrhhhh......hhrrhh......hhhhrrhhh.....#',
  '#.....hrrrrrrrh......hrrrrh......hrrrrrrrh.....#',
  '#.cc..hrrrrrrrr......rrhhrr......rrrrrrrrh..cc.#',
  '#.cc..hrrrrrrrr......rrhhrr......rrrrrrrrh..cc.#',
  '#.cc..hrrrr<<rh......hrrrrh......hr>>rrrrh..cc.#',
  '#.....hrrrrrrrh......hhrrhh......hrrrrrrrh.....#',
  '#.....hhrrhhhhh..................hhhhhrrhh.....#',
  '#.cc.............##..........##.............cc.#',
  '#.cc...........#.##....##....##.#...........cc.#',
  '#.............#..................#.............#',
  '##...hhhrrrhhh..c..............c..hhhrrrhhh...##',
  '#....hrrrrrrrh....................hrrrrrrrh....#',
  '#....hrrrrrrrh........c..c........hrrrrrrrh....#',
  '#....hrrrrrrrr........#..#........rrrrrrrrh....#',
  '#....hrrrrrrrr..cc............cc..rrrrrrrrh....#',
  '#....hrrrr<<rh...c............c...hr>>rrrrh....#',
  '#....hrrrrrrrh....####....####....hrrrrrrrh....#',
  '#....hhhhhhhhh....#..........#....hhhhhhhhh....#',
  '#...............#...TTTTTTTT...#...............#',
  '#...............#...TTTTTTTT...#...............#',
  '#..ccc............#.TTTTTTTT.#............ccc..#',
  '#..ccc............#.TTTTTTTT.#............ccc..#',
  '#.................############.................#',
  '################################################',
];

/**
 * Upper floor layer (same dimensions as GRID). Buildings with an upper level have a slab at FLOOR_H.
 *  'u' walkable upper floor (slab)       '.' no upper structure
 *  'W' upper-floor wall on a slab         'w' wall above a door (lintel, no slab)
 * Ramps ('<' '>' '^' 'v' in GRID, two cells long, rising toward the arrow) connect the levels; the
 * cell beyond a ramp's high end must be 'u'.
 */
export const GRID_UP: string[] = [
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '.........ww..........................ww.........',
  '.......uuuuuuu....................uuuuuuu.......',
  '.......uuWWWuuw..................wuuWWWuu.......',
  '.......uuuuuuuw..................wuuuuuuu.......',
  '.......uuuu..u....................u..uuuu.......',
  '.......uuuuuuu....................uuuuuuu.......',
  '........ww............................ww........',
  '................................................',
  '................................................',
  '................................................',
  '........www..........................www........',
  '......uuuuuuu......................uuuuuuu......',
  '......uuuuuuu......................uuuuuuu......',
  '......uuWWWuuw....................wuuWWWuu......',
  '......uuuuuuuw....................wuuuuuuu......',
  '......uuuu..u......................u..uuuu......',
  '......uuuuuuu......................uuuuuuu......',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
];

export const GRID_W = GRID[0].length;
export const GRID_H = GRID.length;

export function cellAt(col: number, row: number): string {
  if (row < 0 || row >= GRID_H || col < 0 || col >= GRID_W) return '#';
  return GRID[row][col];
}

export function isOpen(col: number, row: number): boolean {
  const c = cellAt(col, row);
  return c !== '#' && c !== 'c' && c !== 'h';
}

export function cellCenter(col: number, row: number): { x: number; z: number } {
  return {
    x: (col - GRID_W / 2 + 0.5) * CELL,
    z: (row - GRID_H / 2 + 0.5) * CELL,
  };
}

export function worldToCell(x: number, z: number): { col: number; row: number } {
  return {
    col: Math.floor(x / CELL + GRID_W / 2),
    row: Math.floor(z / CELL + GRID_H / 2),
  };
}

/** Bomb site letter ('A'/'B') at a world position, or null if not on a site. */
export function siteAt(x: number, z: number): 'A' | 'B' | null {
  const { col, row } = worldToCell(x, z);
  const c = cellAt(col, row);
  return c === 'A' || c === 'B' ? c : null;
}

/** Average world center of all cells belonging to a bomb site. */
export function siteCenter(kind: 'A' | 'B'): { x: number; z: number } {
  let sx = 0, sz = 0, n = 0;
  for (let r = 0; r < GRID_H; r++) {
    for (let c = 0; c < GRID_W; c++) {
      if (GRID[r][c] === kind) {
        const p = cellCenter(c, r);
        sx += p.x; sz += p.z; n++;
      }
    }
  }
  return n > 0 ? { x: sx / n, z: sz / n } : { x: 0, z: 0 };
}

export function spawnPoints(kind: 'C' | 'T'): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let r = 0; r < GRID_H; r++) {
    for (let c = 0; c < GRID_W; c++) {
      if (GRID[r][c] === kind) out.push(cellCenter(c, r));
    }
  }
  return out;
}

const RAMP_DIR: Record<string, readonly [number, number]> = { '>': [1, 0], '<': [-1, 0], 'v': [0, 1], '^': [0, -1] };

/** Ramp info for a cell: rise direction (dc, dr) and whether it is the low or high half. null if not a ramp. */
export function rampAt(col: number, row: number): { dir: readonly [number, number]; low: boolean } | null {
  const ch = cellAt(col, row);
  const dir = RAMP_DIR[ch];
  if (!dir) return null;
  // the low half is the one whose next cell along the rise direction is the other half of the same ramp
  return { dir, low: cellAt(col + dir[0], row + dir[1]) === ch };
}

export function cellUp(col: number, row: number): string {
  if (row < 0 || row >= GRID_H || col < 0 || col >= GRID_W) return '.';
  return GRID_UP[row][col];
}

export function isUpperOpen(col: number, row: number): boolean {
  return cellUp(col, row) === 'u';
}

/** Open, flat (non-ramp) ground cell. */
function isFlat(col: number, row: number): boolean {
  return isOpen(col, row) && !rampAt(col, row);
}

/**
 * Nav graph over both levels: a node per open ground cell and per walkable upper-floor cell.
 * Edges to 4-neighbours (+ diagonals when both orthogonals are open) within a level; ramps link the
 * flat cell before a ramp -> low half -> high half -> the upper-floor cell beyond it.
 */
export function buildNavGraph(): { graph: NavGraph; cellNode: Map<string, number> } {
  const nodes: NavNode[] = [];
  const cellNode = new Map<string, number>(); // key: "col,row,level"
  const key = (c: number, r: number, l: number) => `${c},${r},${l}`;
  for (let r = 0; r < GRID_H; r++) {
    for (let c = 0; c < GRID_W; c++) {
      if (isOpen(c, r)) {
        const ramp = rampAt(c, r);
        cellNode.set(key(c, r, 0), nodes.length);
        nodes.push({ ...cellCenter(c, r), y: ramp ? FLOOR_H * (ramp.low ? 0.25 : 0.75) : 0, level: 0 });
      }
      if (isUpperOpen(c, r)) {
        cellNode.set(key(c, r, 1), nodes.length);
        nodes.push({ ...cellCenter(c, r), y: FLOOR_H, level: 1 });
      }
    }
  }
  const adj: number[][] = nodes.map(() => []);
  const link = (a: number | undefined, b: number | undefined) => {
    if (a === undefined || b === undefined) return;
    if (!adj[a].includes(b)) adj[a].push(b);
    if (!adj[b].includes(a)) adj[b].push(a);
  };
  const orth = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  for (let r = 0; r < GRID_H; r++) {
    for (let c = 0; c < GRID_W; c++) {
      // ground level (flat cells only)
      if (isFlat(c, r)) {
        const me = cellNode.get(key(c, r, 0));
        for (const [dc, dr] of orth) if (isFlat(c + dc, r + dr)) link(me, cellNode.get(key(c + dc, r + dr, 0)));
        for (const [dc, dr] of diag) {
          if (isFlat(c + dc, r + dr) && isFlat(c + dc, r) && isFlat(c, r + dr)) link(me, cellNode.get(key(c + dc, r + dr, 0)));
        }
      }
      // upper level
      if (isUpperOpen(c, r)) {
        const me = cellNode.get(key(c, r, 1));
        for (const [dc, dr] of orth) if (isUpperOpen(c + dc, r + dr)) link(me, cellNode.get(key(c + dc, r + dr, 1)));
        for (const [dc, dr] of diag) {
          if (isUpperOpen(c + dc, r + dr) && isUpperOpen(c + dc, r) && isUpperOpen(c, r + dr)) link(me, cellNode.get(key(c + dc, r + dr, 1)));
        }
      }
      // ramps
      const ramp = rampAt(c, r);
      if (ramp) {
        const me = cellNode.get(key(c, r, 0));
        const [dc, dr] = ramp.dir;
        if (ramp.low) {
          link(me, cellNode.get(key(c + dc, r + dr, 0))); // low -> high half
          if (isFlat(c - dc, r - dr)) link(me, cellNode.get(key(c - dc, r - dr, 0))); // flat approach
        } else if (isUpperOpen(c + dc, r + dr)) {
          link(me, cellNode.get(key(c + dc, r + dr, 1))); // high half -> upper floor
        }
      }
    }
  }
  return { graph: { nodes, adj }, cellNode };
}
