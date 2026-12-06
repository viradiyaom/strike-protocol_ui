export interface InputCallbacks {
  onFireDown: () => void;
  onFireUp: () => void;
  onAltFire: () => void;
  onReload: () => void;
  onSlot: (slot: 1 | 2 | 3) => void;
  onQuickSwitch: () => void;
  onBuyToggle: () => void;
  onScoreboard: (down: boolean) => void;
}

export class Input {
  keys = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  firing = false;
  private _enabled = false;
  /** True only while pointer-locked gameplay. Disabling releases held fire. */
  get enabled() { return this._enabled; }
  set enabled(v: boolean) {
    if (this._enabled && !v && this.firing) {
      this.firing = false;
      this.cb.onFireUp();
    }
    this._enabled = v;
  }

  constructor(private cb: InputCallbacks) {}

  attach(el: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    el.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  detach(el: HTMLElement) {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    el.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  consumeMouse(): { dx: number; dy: number } {
    const d = { dx: this.mouseDX, dy: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return d;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    this.keys.add(e.code);
    if (!this.enabled) {
      // Buy menu must toggle even while unlocked (menu itself is unlocked)
      if (e.code === 'KeyB') this.cb.onBuyToggle();
      return;
    }
    switch (e.code) {
      case 'KeyR': this.cb.onReload(); break;
      case 'Digit1': this.cb.onSlot(1); break;
      case 'Digit2': this.cb.onSlot(2); break;
      case 'Digit3': this.cb.onSlot(3); break;
      case 'KeyQ': this.cb.onQuickSwitch(); break;
      case 'KeyB': this.cb.onBuyToggle(); break;
      case 'Space':
        e.preventDefault();
        break;
      case 'Tab':
        e.preventDefault();
        this.cb.onScoreboard(true);
        break;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    // macOS swallows the keyup of other keys while Cmd is held; avoid stuck movement
    if (e.code === 'MetaLeft' || e.code === 'MetaRight') this.keys.clear();
    this.keys.delete(e.code);
    if (e.code === 'Tab') this.cb.onScoreboard(false);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.enabled) return;
    if (e.button === 0) { this.firing = true; this.cb.onFireDown(); }
    if (e.button === 2) this.cb.onAltFire();
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) { this.firing = false; this.cb.onFireUp(); }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.enabled) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  };

  private onBlur = () => {
    this.keys.clear();
    if (this.firing) { this.firing = false; this.cb.onFireUp(); }
    this.cb.onScoreboard(false);
  };

  private onVisibility = () => {
    if (document.hidden) this.onBlur();
  };

  get forward() { return this.keys.has('KeyW'); }
  get back() { return this.keys.has('KeyS'); }
  get left() { return this.keys.has('KeyA'); }
  get right() { return this.keys.has('KeyD'); }
  get walk() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }
  get crouch() { return this.keys.has('ControlLeft') || this.keys.has('KeyC'); }
  get jump() { return this.keys.has('Space'); }
  get defuse() { return this.keys.has('KeyE'); }
}
