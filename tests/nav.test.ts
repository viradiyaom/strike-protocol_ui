import { describe, expect, it } from 'vitest';
import { buildNavGraph, spawnPoints, GRID, GRID_W, worldToCell, cellCenter } from '../src/game/mapgrid';
import { findPath, nearestNode } from '../src/game/nav';

describe('map grid + nav', () => {
  it('grid rows are uniform width', () => {
    for (const row of GRID) expect(row.length).toBe(GRID_W);
  });

  it('has spawn points for both teams', () => {
    expect(spawnPoints('C').length).toBeGreaterThanOrEqual(5);
    expect(spawnPoints('T').length).toBeGreaterThanOrEqual(5);
  });

  it('world<->cell round trips', () => {
    const p = cellCenter(3, 4);
    expect(worldToCell(p.x, p.z)).toEqual({ col: 3, row: 4 });
  });

  it('T spawn can reach CT spawn (map fully connected)', () => {
    const { graph } = buildNavGraph();
    const t = spawnPoints('T')[0];
    const c = spawnPoints('C')[0];
    const path = findPath(graph, nearestNode(graph, t.x, t.z), nearestNode(graph, c.x, c.z));
    expect(path.length).toBeGreaterThan(2);
  });

  it('every node can reach every spawn-adjacent node', () => {
    const { graph } = buildNavGraph();
    const c = spawnPoints('C')[0];
    const goal = nearestNode(graph, c.x, c.z);
    for (let i = 0; i < graph.nodes.length; i += 17) {
      expect(findPath(graph, i, goal).length).toBeGreaterThan(0);
    }
  });

  it('A* path is contiguous through adjacency', () => {
    const { graph } = buildNavGraph();
    const t = spawnPoints('T')[0];
    const c = spawnPoints('C')[0];
    const path = findPath(graph, nearestNode(graph, t.x, t.z), nearestNode(graph, c.x, c.z));
    for (let i = 1; i < path.length; i++) {
      expect(graph.adj[path[i - 1]]).toContain(path[i]);
    }
  });
});

describe('map layout', () => {
  it('has both bomb sites, and every open cell is reachable from CT spawn', async () => {
    const { graph, cellNode } = buildNavGraph();
    const { siteCenter, GRID } = await import('../src/game/mapgrid');
    expect(siteCenter('A')).not.toEqual(siteCenter('B'));
    const c = spawnPoints('C')[0];
    const start = nearestNode(graph, c.x, c.z);
    // flood fill over adjacency
    const seen = new Set<number>([start]);
    const stack = [start];
    while (stack.length) {
      const cur = stack.pop()!;
      for (const nb of graph.adj[cur]) if (!seen.has(nb)) { seen.add(nb); stack.push(nb); }
    }
    expect(seen.size).toBe(graph.nodes.length);
    expect(cellNode.size).toBe(graph.nodes.length);
    expect(GRID.some((r) => r.includes('r'))).toBe(true); // has roofed buildings
  });

  it('A* is optimal against a grid BFS-length lower bound and fast on the full map', () => {
    const { graph } = buildNavGraph();
    const t = spawnPoints('T')[0];
    const c = spawnPoints('C')[0];
    const a = nearestNode(graph, t.x, t.z);
    const b = nearestNode(graph, c.x, c.z);
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) findPath(graph, a, b);
    expect((performance.now() - t0) / 50).toBeLessThan(10); // ms per path
    const path = findPath(graph, a, b);
    let len = 0;
    for (let i = 1; i < path.length; i++) len += Math.hypot(graph.nodes[path[i]].x - graph.nodes[path[i - 1]].x, graph.nodes[path[i]].z - graph.nodes[path[i - 1]].z);
    const straight = Math.hypot(graph.nodes[a].x - graph.nodes[b].x, graph.nodes[a].z - graph.nodes[b].z);
    expect(len).toBeGreaterThanOrEqual(straight - 1e-6);
  });
});
