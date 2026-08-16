export interface NavNode { x: number; z: number }

export interface NavGraph {
  nodes: NavNode[];
  adj: number[][]; // adjacency list of node indices
}

export function dist(a: NavNode, b: NavNode): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function nearestNode(graph: NavGraph, x: number, z: number): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < graph.nodes.length; i++) {
    const d = Math.hypot(graph.nodes[i].x - x, graph.nodes[i].z - z);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** A* over the nav graph. Returns node index path including start and goal, or [] if unreachable. */
export function findPath(graph: NavGraph, start: number, goal: number): number[] {
  if (start === goal) return [start];
  const n = graph.nodes.length;
  const g = new Array<number>(n).fill(Infinity);
  const f = new Array<number>(n).fill(Infinity);
  const came = new Array<number>(n).fill(-1);
  const open = new Set<number>([start]);
  const closed = new Set<number>();
  g[start] = 0;
  f[start] = dist(graph.nodes[start], graph.nodes[goal]);

  while (open.size > 0) {
    let current = -1;
    let bestF = Infinity;
    for (const i of open) if (f[i] < bestF) { bestF = f[i]; current = i; }
    if (current === goal) {
      const path: number[] = [];
      for (let c = goal; c !== -1; c = came[c]) path.push(c);
      return path.reverse();
    }
    open.delete(current);
    closed.add(current);
    for (const nb of graph.adj[current]) {
      if (closed.has(nb)) continue;
      const tentative = g[current] + dist(graph.nodes[current], graph.nodes[nb]);
      if (tentative < g[nb]) {
        came[nb] = current;
        g[nb] = tentative;
        f[nb] = tentative + dist(graph.nodes[nb], graph.nodes[goal]);
        open.add(nb);
      }
    }
  }
  return [];
}
