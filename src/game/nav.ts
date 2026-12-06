export interface NavNode { x: number; z: number; y?: number; level?: number }

export interface NavGraph {
  nodes: NavNode[];
  adj: number[][]; // adjacency list of node indices
}

export function dist(a: NavNode, b: NavNode): number {
  return Math.hypot(a.x - b.x, a.z - b.z, (a.y ?? 0) - (b.y ?? 0));
}

/** Nearest node to a point; `y` (feet height, default ground) picks the right floor when levels overlap in plan. */
export function nearestNode(graph: NavGraph, x: number, z: number, y = 0): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < graph.nodes.length; i++) {
    const n = graph.nodes[i];
    const d = Math.hypot(n.x - x, n.z - z) + 6 * Math.abs((n.y ?? 0) - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** Min-heap of [priority, node] pairs (lazy deletion: stale entries are skipped when popped). */
class MinHeap {
  private pri: number[] = [];
  private val: number[] = [];
  get size() { return this.val.length; }

  push(p: number, v: number) {
    let i = this.val.length;
    this.pri.push(p);
    this.val.push(v);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.pri[parent] <= this.pri[i]) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    const top = this.val[0];
    const lastP = this.pri.pop()!;
    const lastV = this.val.pop()!;
    const n = this.val.length;
    if (n > 0) {
      this.pri[0] = lastP;
      this.val[0] = lastV;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < n && this.pri[l] < this.pri[m]) m = l;
        if (r < n && this.pri[r] < this.pri[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }

  private swap(a: number, b: number) {
    [this.pri[a], this.pri[b]] = [this.pri[b], this.pri[a]];
    [this.val[a], this.val[b]] = [this.val[b], this.val[a]];
  }
}

/** A* over the nav graph. Returns node index path including start and goal, or [] if unreachable. */
export function findPath(graph: NavGraph, start: number, goal: number): number[] {
  if (start === goal) return [start];
  const n = graph.nodes.length;
  const g = new Array<number>(n).fill(Infinity);
  const came = new Array<number>(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new MinHeap();
  g[start] = 0;
  open.push(dist(graph.nodes[start], graph.nodes[goal]), start);

  while (open.size > 0) {
    const current = open.pop();
    if (closed[current]) continue;
    if (current === goal) {
      const path: number[] = [];
      for (let c = goal; c !== -1; c = came[c]) path.push(c);
      return path.reverse();
    }
    closed[current] = 1;
    for (const nb of graph.adj[current]) {
      if (closed[nb]) continue;
      const tentative = g[current] + dist(graph.nodes[current], graph.nodes[nb]);
      if (tentative < g[nb]) {
        came[nb] = current;
        g[nb] = tentative;
        open.push(tentative + dist(graph.nodes[nb], graph.nodes[goal]), nb);
      }
    }
  }
  return [];
}
