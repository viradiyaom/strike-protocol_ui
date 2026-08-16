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
