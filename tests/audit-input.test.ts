import { describe, expect, it, vi } from 'vitest';
import { Input } from '../src/game/input';

function make() {
  const cb = {
    onFireDown: vi.fn(), onFireUp: vi.fn(), onAltFire: vi.fn(), onReload: vi.fn(), onSlot: vi.fn(),
    onQuickSwitch: vi.fn(), onBuyToggle: vi.fn(), onScoreboard: vi.fn(),
  };
  const input = new Input(cb);
  return { cb, input: input as any };
}
const key = (code: string) => ({ code, repeat: false, preventDefault() {} });

describe('input stuck state', () => {
  it('blur releases scoreboard and fire', () => {
    const { cb, input } = make();
    input.enabled = true;
    input.onKeyDown(key('Tab'));
    input.onMouseDown({ button: 0 });
    input.onBlur();
    expect(cb.onScoreboard).toHaveBeenLastCalledWith(false);
    expect(cb.onFireUp).toHaveBeenCalled();
    expect(input.firing).toBe(false);
    expect(input.keys.size).toBe(0);
  });

  it('losing pointer lock stops auto-fire', () => {
    const { input } = make();
    input.enabled = true;
    input.onMouseDown({ button: 0 });
    expect(input.firing).toBe(true);
    input.enabled = false;
    expect(input.firing).toBe(false);
  });

  it('releasing Meta clears keys whose keyup the OS swallows', () => {
    const { input } = make();
    input.enabled = true;
    input.onKeyDown(key('KeyW'));
    input.onKeyDown(key('MetaLeft'));
    input.onKeyUp(key('MetaLeft'));
    expect(input.forward).toBe(false);
  });

  it('prevents default on Tab and Space while playing', () => {
    const { input } = make();
    input.enabled = true;
    const pd = vi.fn();
    input.onKeyDown({ code: 'Space', repeat: false, preventDefault: pd });
    expect(pd).toHaveBeenCalled();
  });
});
