import type { NavGraph } from './nav';

/**
 * Map defined as an ASCII grid. One source of truth for geometry, nav and spawns.
 *  '#' wall (full height)   'c' crate (cover, blocks movement)
 *  '.' open floor           'C' CT spawn cell    'T' T spawn cell
 *  'A'/'B' site floor markers (open)
 */
export const CELL = 4; // meters per cell
export const WALL_H = 4.5;

export const GRID: string[] = [
  '########################',
  '#......#..CCCC..#......#',
  '#.AAA..#..CCCC..#..BBB.#',
  '#.AAA...........#..BBB.#',
  '#......#........#......#',
  '#......###..####.......#',
  '#......#..cc....#......#',
  '#......#..cc...........#',
  '#..c...#........#...c..#',
  '#......####..####..c...#',
  '#......#........#......#',
  '#..#####........#####..#',
  '#.........TTTT.........#',
  '#......#..TTTT..#......#',
  '#..c...#........#...c..#',
  '#......#........#......#',
  '#......................#',
  '########################',
];

export const GRID_W = GRID[0].length;
export const GRID_H = GRID.length;

export function cellAt(col: number, row: number): string {
  if (row < 0 || row >= GRID_H || col < 0 || col >= GRID_W) return '#';
  return GRID[row][col];
}

export function isOpen(col: number, row: number): boolean {
  const c = cellAt(col, row);
  return c !== '#' && c !== 'c';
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

/** Nav graph: node per open cell, edges to open 4-neighbours (+ diagonals when both orthogonals open). */
export function buildNavGraph(): { graph: NavGraph; cellNode: Map<string, number> } {
  const nodes: { x: number; z: number }[] = [];
  const cellNode = new Map<string, number>();
  for (let r = 0; r < GRID_H; r++) {
    for (let c = 0; c < GRID_W; c++) {
      if (isOpen(c, r)) {
        cellNode.set(`${c},${r}`, nodes.length);
        nodes.push(cellCenter(c, r));
      }
    }
  }
  const adj: number[][] = nodes.map(() => []);
  const tryEdge = (a: number | undefined, b: number | undefined) => {
    if (a !== undefined && b !== undefined) adj[a].push(b);
  };
  for (let r = 0; r < GRID_H; r++) {
    for (let c = 0; c < GRID_W; c++) {
      const me = cellNode.get(`${c},${r}`);
      if (me === undefined) continue;
      tryEdge(me, cellNode.get(`${c + 1},${r}`));
      tryEdge(me, cellNode.get(`${c - 1},${r}`));
      tryEdge(me, cellNode.get(`${c},${r + 1}`));
      tryEdge(me, cellNode.get(`${c},${r - 1}`));
      for (const [dc, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        if (isOpen(c + dc, r) && isOpen(c, r + dr)) {
          tryEdge(me, cellNode.get(`${c + dc},${r + dr}`));
        }
      }
    }
  }
  return { graph: { nodes, adj }, cellNode };
}
