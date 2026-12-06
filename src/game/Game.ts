import * as THREE from 'three';
import { MODES, type HitRegion, type ModeId, type Team, type WeaponId } from './types';
import { effectiveSpread, sprayOffset } from './weapons';
import { computeDamage } from './damage';
import { buildMap, setupLighting } from './map';
import { buildNavGraph, spawnPoints, siteAt, siteCenter } from './mapgrid';
import { PhysicsWorld } from './physics';
import { Input } from './input';
import { Player } from './player';
import { Bot, BOT_NAMES, type BotContext, type Combatant } from './bots';
import { ViewModel } from './viewmodel';
import { FxManager } from './fx';
import { Match, type MatchEvent } from './round';
import { roundEndMoney, KILL_REWARD, START_MONEY, clampMoney } from './economy';
import { audio } from './audio';
import { store } from '../state/store';
import type { HudState } from '../state/store';
import { loadStats, pushMatchRecord, saveStats, type Settings } from '../persist';
import { QUALITY_PRESETS, type Quality } from './quality';

const FIXED_DT = 1 / 60;
const PLANT_TIME = 3.25;
const DEFUSE_TIME = 6;
const BOMB_FUSE = 40;
const DEFUSE_RANGE = 1.6;

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private physics: PhysicsWorld;
  private input: Input;
  private viewModel: ViewModel;
  private fx: FxManager;
  private raycaster = new THREE.Raycaster();
  private sun: THREE.DirectionalLight;

  player = new Player();
  bots: Bot[] = [];
  private match: Match | null = null;
  private nav = buildNavGraph().graph;
  private ctSpawns = spawnPoints('C');
  private tSpawns = spawnPoints('T');

  private running = false;
  private frozen = true;
  private accumulator = 0;
  private lastTime = 0;
  private hudTimer = 0;
  private footTimer = 0;
  private viewKick = 0;
  private baseFov = 75;
  private quality: Quality | null = null;
  private unsubscribeSettings: () => void;
  private expectUnlock = false;
  private rafId = 0;
  private bannerTimer = 0;

  private currentMode: ModeId = 'elim5v5';
  private bombPlanted = false;
  private bombTimer = 0;
  private bombSite: 'A' | 'B' | null = null;
  private bombPos = new THREE.Vector3();
  private bombCarrier: Bot | null = null;
  private plantProgress = 0;
  private defuseProgress = 0;
  private botDefusing = false;
  private bombMesh: THREE.Mesh;
  private bombGlow: THREE.PointLight;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 300);
    this.scene.add(this.camera);

    this.sun = setupLighting(this.scene);
    const built = buildMap();
    this.scene.add(built.group);
    // matrixWorld is only baked in on render/explicit update — force it now so the
    // merged collider is built from each mesh's real placed position, not identity.
    built.group.updateMatrixWorld(true);
    this.physics = new PhysicsWorld(built.staticMeshes);
    this.botContext = this.createBotContext();
    this.fx = new FxManager(this.scene);
    this.viewModel = new ViewModel(this.camera);

    this.bombMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x181818, emissive: 0x661100, emissiveIntensity: 0.7, roughness: 0.6, metalness: 0.3 }),
    );
    this.bombMesh.visible = false;
    this.bombMesh.castShadow = true;
    this.scene.add(this.bombMesh);
    this.bombGlow = new THREE.PointLight(0xff3300, 0, 4.5, 2);
    this.scene.add(this.bombGlow);

    this.input = new Input({
      onFireDown: () => this.tryFire(true),
      onFireUp: () => {},
      onAltFire: () => this.toggleScope(),
      onReload: () => this.reload(),
      onSlot: (s) => this.selectSlot(s),
      onQuickSwitch: () => { this.player.quickSwitch(); this.syncWeaponVisual(); },
      onBuyToggle: () => this.toggleBuyMenu(),
      onScoreboard: (down) => {
        store.getState().setScoreboardOpen(down);
        if (down) this.pushScoreboard();
      },
    });
    this.input.attach(canvas);

    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockchange', this.onLockChange);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.onResize();

    // settings take effect immediately, wherever they were changed (menu, pause screen)
    this.applySettings(store.getState().settings);
    this.unsubscribeSettings = store.subscribe((st, prev) => {
      if (st.settings !== prev.settings) this.applySettings(st.settings);
    });
  }

  /** Apply the settings that touch the engine: field of view, volume and graphics quality. */
  applySettings(s: Settings) {
    this.baseFov = s.fov;
    audio.setVolume(s.volume);
    if (s.quality !== this.quality) {
      this.quality = s.quality;
      const q = QUALITY_PRESETS[s.quality];
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
      this.sun.castShadow = q.shadows;
      if (this.sun.shadow.mapSize.x !== q.shadowSize) {
        this.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null;
      }
      this.onResize();
    }
  }

  dispose() {
    this.unsubscribeSettings();
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.input.detach(this.canvas);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    this.fx.dispose();
    this.renderer.dispose();
  }

  // ---------- match lifecycle ----------

  startMatch(modeId: ModeId) {
    const mode = MODES.find((m) => m.id === modeId)!;
    this.currentMode = modeId;
    for (const b of this.bots) this.scene.remove(b.group);
    this.bots = [];
    let n = 0;
    for (let i = 0; i < mode.ctBots; i++) {
      const bot = new Bot(BOT_NAMES[n++], 'CT', 0.35 + Math.random() * 0.3);
      this.scene.add(bot.group);
      this.bots.push(bot);
    }
    for (let i = 0; i < mode.tBots; i++) {
      const bot = new Bot(BOT_NAMES[n++], 'T', 0.35 + Math.random() * 0.3);
      this.scene.add(bot.group);
      this.bots.push(bot);
    }

    this.player = new Player();
    this.player.money = START_MONEY;
    this.match = new Match();
    store.getState().setMatchResult(null);
    store.getState().setBanner('');
    this.setupRound();
    this.startLoop();
    store.getState().setHud({ round: 1, scoreCT: 0, scoreT: 0, dead: false });
  }

  private setupRound() {
    this.fx.clearDecals();
    // spawns
    const shuffledCT = [...this.ctSpawns].sort(() => Math.random() - 0.5);
    const shuffledT = [...this.tSpawns].sort(() => Math.random() - 0.5);
    let ci = 0, ti = 0;
    const ct0 = shuffledCT[ci++];
    this.player.spawn(ct0.x, ct0.z, Math.PI); // face south toward mid
    for (const b of this.bots) {
      const p = b.team === 'CT' ? shuffledCT[ci++ % shuffledCT.length] : shuffledT[ti++ % shuffledT.length];
      b.spawn(p.x, p.z, b.team === 'CT' ? Math.PI : 0);
      b.autobuy();
      b.hasBomb = false;
    }

    this.bombPlanted = false;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.botDefusing = false;
    this.bombTimer = 0;
    this.bombSite = null;
    this.bombMesh.visible = false;
    this.bombGlow.intensity = 0;
    this.bombCarrier = null;
    this.botContext.bombSiteGoal = null;
    this.botContext.bombGoal = null;
    if (this.currentMode === 'bombDefuse') {
      const tBots = this.bots.filter((b) => b.team === 'T');
      if (tBots.length > 0) {
        this.bombCarrier = tBots[Math.floor(Math.random() * tBots.length)];
        this.bombCarrier.hasBomb = true;
        this.botContext.bombSiteGoal = siteCenter(Math.random() < 0.5 ? 'A' : 'B');
      }
    }

    this.frozen = true;
    this.viewModel.setVisible(true);
    this.syncWeaponVisual();
    store.getState().setBuyOpen(true);
    this.unlockForUI();
    audio.roundStart();
  }

  private handleMatchEvents(events: MatchEvent[]) {
    const st = store.getState();
    for (const ev of events) {
      switch (ev.type) {
        case 'roundStart':
          this.flashBanner(`ROUND ${ev.round}`, 1800);
          this.setupRound();
          break;
        case 'live':
          this.frozen = false;
          st.setBuyOpen(false);
          this.lock();
          this.flashBanner('GO GO GO', 1200);
          break;
        case 'roundEnd': {
          const playerWon = ev.winner === this.player.team;
          const reasonTxt = ev.reason === 'bombExplode' ? ' · BOMB DETONATED' : ev.reason === 'bombDefuse' ? ' · BOMB DEFUSED' : '';
          clearTimeout(this.bannerTimer);
          st.setBanner((ev.winner === 'CT' ? 'COUNTER-TERRORISTS WIN' : 'TERRORISTS WIN') + reasonTxt);
          if (playerWon) audio.roundWin(); else audio.roundLose();
          // team money
          const m = this.match!;
          const applyTeam = (team: Team) => {
            const won = ev.winner === team;
            const streakBefore = won ? 0 : m.lossStreak[team] - 1; // endRound already bumped
            const members: (Player | Bot)[] = [
              ...(this.player.team === team ? [this.player] : []),
              ...this.bots.filter((b) => b.team === team),
            ];
            for (const mem of members) {
              const r = roundEndMoney(mem.money, won, Math.max(0, streakBefore));
              mem.money = r.money;
            }
          };
          applyTeam('CT');
          applyTeam('T');
          break;
        }
        case 'matchEnd': {
          const won = ev.winner === this.player.team;
          this.frozen = true;
          st.setBanner('');
          const stats = loadStats();
          stats.kills += this.player.kills;
          stats.deaths += this.player.deaths;
          stats.headshots += this.player.headshots;
          stats.matches += 1;
          if (won) stats.wins += 1;
          saveStats(stats);
          st.setStats(stats);
          pushMatchRecord({
            date: new Date().toISOString(),
            mode: store.getState().mode,
            won,
            scoreCT: this.match!.score.CT,
            scoreT: this.match!.score.T,
            kills: this.player.kills,
            deaths: this.player.deaths,
          });
          st.setMatchResult({
            won,
            scoreCT: this.match!.score.CT,
            scoreT: this.match!.score.T,
            kills: this.player.kills,
            deaths: this.player.deaths,
          });
          this.unlockForUI();
          break;
        }
      }
    }
  }

  private flashBanner(text: string, ms: number) {
    clearTimeout(this.bannerTimer);
    store.getState().setBanner(text);
    this.bannerTimer = window.setTimeout(() => store.getState().setBanner(''), ms);
  }

  quitToMenu() {
    clearTimeout(this.bannerTimer);
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.match = null;
    const st = store.getState();
    st.setPaused(false);
    st.setBuyOpen(false);
    st.setScoreboardOpen(false);
    st.setBanner('');
    store.setState({ killFeed: [], scoreRows: [] });
    st.setMatchResult(null);
    st.setScreen('menu');
  }

  // ---------- pointer lock ----------

  lock() {
    this.expectUnlock = false;
    if (document.pointerLockElement !== this.canvas) {
      try {
        const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        // browser refused (no user gesture) — the click-to-play overlay recovers
      }
    } else {
      this.input.enabled = true;
    }
  }

  get isLocked() {
    return document.pointerLockElement === this.canvas;
  }

  private unlockForUI() {
    this.expectUnlock = true;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  private onLockChange = () => {
    const locked = document.pointerLockElement === this.canvas;
    this.input.enabled = locked;
    if (locked) {
      store.getState().setPaused(false);
    } else if (this.running && !this.expectUnlock && !store.getState().matchResult) {
      store.getState().setPaused(true);
    }
  };

  resume() {
    store.getState().setPaused(false);
    this.lock();
  }

  // ---------- player actions ----------

  private toggleBuyMenu() {
    if (!this.match || this.match.phase !== 'buy') return;
    const st = store.getState();
    if (st.buyOpen) {
      st.setBuyOpen(false);
      this.lock();
    } else {
      st.setBuyOpen(true);
      this.unlockForUI();
    }
  }

  closeBuyMenu() {
    store.getState().setBuyOpen(false);
    this.lock();
  }

  buyWeapon(id: WeaponId): boolean {
    if (!this.match || this.match.phase !== 'buy') return false;
    const ok = this.player.buy(id);
    if (ok) {
      audio.buy();
      this.syncWeaponVisual();
      this.syncHud();
    }
    return ok;
  }

  private selectSlot(n: 1 | 2 | 3) {
    const map = { 1: 'primary', 2: 'secondary', 3: 'melee' } as const;
    this.player.equip(map[n]);
    this.syncWeaponVisual();
  }

  private syncWeaponVisual() {
    this.viewModel.setWeapon(this.player.current.def.id);
    this.viewModel.cancelReload();
  }

  private reload() {
    if (this.player.startReload()) {
      this.viewModel.startReload(this.player.current.def.reloadTime);
      audio.reload();
    }
  }

  private toggleScope() {
    const w = this.player.current;
    if (!w.def.zoom || !this.player.alive) return;
    this.player.scoped = !this.player.scoped;
    store.getState().setHud({ scoped: this.player.scoped });
  }

  private tryFire(fromClick: boolean) {
    if (!this.running || this.frozen || store.getState().paused) return;
    const p = this.player;
    if (!p.alive) return;
    const w = p.current;
    if (!fromClick && !w.def.auto) return;
    if (!p.canFire()) {
      if (w.def.slot !== 'melee' && w.mag <= 0 && p.reloadTimer <= 0) this.reload();
      return;
    }
    p.onFired();
    this.viewModel.kick(w.def.id === 'sniper' ? 2 : 1);
    this.viewKick += 0.0035 * (1 + w.def.sprayScale);
    audio.shot(w.def.id);
    this.fx.muzzleFlash(this.viewModel.muzzleWorld(new THREE.Vector3()));

    // direction with spray + spread
    const spray = sprayOffset(w.def, p.shotIndex - 1);
    const speedFrac = Math.min(1, p.moveSpeed() / 5);
    const spread = effectiveSpread(w.def, speedFrac, p.crouched, p.scoped);
    const yaw = p.yaw + spray.yaw + (Math.random() - 0.5) * spread * 2;
    const pitch = p.pitch - spray.pitch + (Math.random() - 0.5) * spread * 2;
    const dir = new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    ).normalize();
    // NOTE: camera looks down -Z with yaw rotation about Y; see updateCamera
    const origin = p.eyePos();

    const wallHit = this.physics.raycastHit(origin, dir, w.def.range);
    const wallDist = wallHit ? wallHit.distance : Infinity;

    // bot hitboxes
    this.raycaster.set(origin, dir);
    this.raycaster.far = Math.min(w.def.range, wallDist);
    const meshes: THREE.Mesh[] = [];
    for (const b of this.bots) meshes.push(...b.getHitboxes());
    for (const b of this.bots) b.group.updateMatrixWorld(true);
    const hits = this.raycaster.intersectObjects(meshes, false);

    const muzzle = this.viewModel.muzzleWorld(new THREE.Vector3());
    if (hits.length > 0) {
      const hit = hits[0];
      const bot = hit.object.userData.bot as Bot;
      const region = hit.object.userData.region as HitRegion;
      if (bot.team === p.team) {
        // friendly fire is off: teammates absorb the bullet without damage
        if (w.def.id !== 'knife') this.fx.tracer(muzzle, hit.point);
        return;
      }
      const dmg = computeDamage(w.def, region, hit.distance);
      if (w.def.id !== 'knife') this.fx.tracer(muzzle, hit.point);
      this.fx.blood(hit.point, dir);
      const killed = bot.takeDamage(dmg, dir, this.botContext);
      if (region === 'head') audio.headshot();
      else audio.hit();
      store.setState({ hitmarkerAt: performance.now(), headshotAt: region === 'head' ? performance.now() : store.getState().headshotAt });
      if (killed) this.onKill(this.player, bot, w.def.id, region === 'head');
    } else if (wallHit) {
      if (w.def.id !== 'knife') {
        this.fx.tracer(muzzle, wallHit.point);
        if (wallHit.face) this.fx.impact(wallHit.point, wallHit.face.normal);
      }
    } else if (w.def.id !== 'knife') {
      this.fx.tracer(muzzle, origin.clone().addScaledVector(dir, Math.min(60, w.def.range)));
    }
  }

  private onKill(killer: Player | Bot, victim: Player | Bot, weapon: WeaponId, headshot: boolean) {
    if (killer instanceof Player) {
      killer.kills += 1;
      if (headshot) killer.headshots += 1;
      killer.money = clampMoney(killer.money + KILL_REWARD);
    } else {
      killer.money = clampMoney(killer.money + KILL_REWARD);
    }
    store.getState().pushKill({
      killer: killer.name,
      victim: victim.name,
      weapon,
      headshot,
      killerTeam: killer.team,
      victimTeam: victim.team,
    });
  }

  // ---------- bot wiring ----------

  private combatants(): Combatant[] {
    return [this.player, ...this.bots];
  }

  private botContext: BotContext;

  private createBotContext(): BotContext {
    return {
      physics: this.physics,
      nav: this.nav,
      frozen: true,
      bombSiteGoal: null,
      bombGoal: null,
      enemiesOf: (team: Team) => this.combatants().filter((c) => c.team !== team),
      dealDamage: (target, dmg, region, shooter) => {
        if (target instanceof Bot) {
          const dir = target.bodyPos().sub(shooter.bodyPos()).normalize();
          const killed = target.takeDamage(dmg, dir, this.botContext);
          if (killed) this.onKill(shooter, target, shooter.weapon.id, region === 'head');
          return killed;
        }
        // player hit
        const p = this.player;
        if (!p.alive) return false;
        p.hp -= dmg;
        audio.hurt();
        store.setState({ damagedAt: performance.now() });
        if (p.hp <= 0) {
          p.hp = 0;
          p.onDeath();
          this.viewModel.setVisible(false);
          store.getState().setHud({ dead: true, scoped: false });
          this.onKill(shooter, p, shooter.weapon.id, region === 'head');
          return true;
        }
        this.syncHud();
        return false;
      },
      onShot: (pos, weapon) => {
        const { pan, dist } = this.panDist(pos);
        audio.shot(weapon, pan, dist);
        this.fx.muzzleFlash(pos);
      },
      onFootstep: (pos) => {
        const { pan, dist } = this.panDist(pos);
        if (dist < 25) audio.footstep(pan, dist);
      },
      tracer: (a, b) => this.fx.tracer(a, b),
      impact: (p, n) => this.fx.impact(p, n),
      blood: (p, d) => this.fx.blood(p, d),
    };
  }

  private panDist(pos: THREE.Vector3): { pan: number; dist: number } {
    const p = this.player.eyePos();
    const dx = pos.x - p.x;
    const dz = pos.z - p.z;
    const dist = Math.hypot(dx, dz);
    // project onto right vector of view
    const rightX = Math.cos(this.player.yaw);
    const rightZ = Math.sin(this.player.yaw);
    const pan = dist > 0.5 ? THREE.MathUtils.clamp(-(dx * rightX + dz * rightZ) / dist, -1, 1) : 0;
    return { pan, dist };
  }

  // ---------- loop ----------

  private startLoop() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    const frame = (t: number) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(frame);
      const dtRaw = Math.min(0.1, (t - this.lastTime) / 1000);
      this.lastTime = t;
      if (!store.getState().paused) {
        this.accumulator += dtRaw;
        while (this.accumulator >= FIXED_DT) {
          this.tick(FIXED_DT);
          this.accumulator -= FIXED_DT;
        }
      }
      this.render(dtRaw);
    };
    this.rafId = requestAnimationFrame(frame);
  }

  private tick(dt: number) {
    if (!this.match) return;
    const p = this.player;

    // look
    const { dx, dy } = this.input.consumeMouse();
    const settings = store.getState().settings;
    p.applyLook(dx, settings.invertY ? -dy : dy, settings.sensitivity);

    // movement
    p.updateMovement(dt, this.input, this.physics, this.frozen);
    if (p.finishReloadIfDue(dt)) this.syncHud();

    // auto fire
    if (this.input.firing && p.current.def.auto) this.tryFire(false);

    // footsteps
    const speed = p.moveSpeed();
    if (p.grounded && speed > 3 && p.alive && !this.input.walk) {
      this.footTimer -= dt;
      if (this.footTimer <= 0) {
        this.footTimer = 0.36;
        audio.footstep(0, 1.2);
      }
    }

    // bots
    this.botContext.frozen = this.frozen;
    for (const b of this.bots) b.update(dt, this.botContext);

    // bomb (bomb-defuse mode only)
    if (this.currentMode === 'bombDefuse' && !this.frozen && this.match.phase === 'live') this.updateBomb(dt);

    // match state
    const aliveCT = this.bots.filter((b) => b.team === 'CT' && b.alive).length + (p.alive ? 1 : 0);
    const aliveT = this.bots.filter((b) => b.team === 'T' && b.alive).length;
    const events = this.match.update(dt, aliveCT, aliveT, this.bombPlanted);
    if (events.length > 0) this.handleMatchEvents(events);

    // view kick decay
    this.viewKick = Math.max(0, this.viewKick - this.viewKick * 6 * dt - dt * 0.01);

    // HUD
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1;
      this.syncHud();
      if (store.getState().scoreboardOpen) this.pushScoreboard();
    }
  }

  // ---------- bomb defuse mode ----------

  private updateBomb(dt: number) {
    if (!this.bombPlanted) {
      if (!this.bombCarrier || !this.bombCarrier.alive) {
        const candidates = this.bots.filter((b) => b.team === 'T' && b.alive);
        for (const b of this.bots) b.hasBomb = false;
        this.bombCarrier = candidates.length > 0 ? candidates[Math.floor(Math.random() * candidates.length)] : null;
        if (this.bombCarrier) this.bombCarrier.hasBomb = true;
        this.plantProgress = 0;
      }
      if (!this.bombCarrier) this.plantProgress = 0;
      if (this.bombCarrier && this.bombCarrier.alive) {
        const site = siteAt(this.bombCarrier.pos.x, this.bombCarrier.pos.z);
        if (site && this.bombCarrier.state !== 'engage') {
          this.bombSite = site;
          const before = this.plantProgress;
          this.plantProgress += dt;
          if (Math.floor(this.plantProgress * 3) !== Math.floor(before * 3)) audio.defuseTick();
          if (this.plantProgress >= PLANT_TIME) this.plantBomb(site, this.bombCarrier.pos);
        } else {
          this.plantProgress = Math.max(0, this.plantProgress - dt * 2);
        }
      }
      return;
    }

    this.bombTimer -= dt;
    this.bombGlow.intensity = 0.6 + Math.sin(performance.now() * 0.02) * 0.35;

    const p = this.player;
    const nearBomb = p.alive && p.pos.distanceTo(this.bombPos) < DEFUSE_RANGE;
    // one defuse progress bar: player (holding E) or any CT bot at the bomb; defusers don't stack
    const botDefusing = this.bots.some(
      (b) => b.team === 'CT' && b.alive && b.defusing && b.pos.distanceTo(this.bombPos) < DEFUSE_RANGE,
    );
    this.botDefusing = botDefusing;
    if ((nearBomb && this.input.defuse) || botDefusing) {
      const before = this.defuseProgress;
      this.defuseProgress += dt;
      if (Math.floor(this.defuseProgress * 2) !== Math.floor(before * 2)) audio.defuseTick();
      if (this.defuseProgress >= DEFUSE_TIME) { this.defuseBomb(); return; }
    } else {
      this.defuseProgress = Math.max(0, this.defuseProgress - dt * 1.5);
    }

    if (this.bombTimer <= 0) { this.explodeBomb(); return; }

    const aliveCT = this.bots.filter((b) => b.team === 'CT' && b.alive).length + (p.alive ? 1 : 0);
    if (aliveCT === 0) this.explodeBomb();
  }

  private plantBomb(site: 'A' | 'B', pos: THREE.Vector3) {
    this.bombPlanted = true;
    this.bombSite = site;
    this.defuseProgress = 0;
    this.bombPos.set(pos.x, 0.12, pos.z);
    this.bombTimer = BOMB_FUSE;
    this.botContext.bombGoal = { x: pos.x, z: pos.z };
    this.bombMesh.position.copy(this.bombPos);
    this.bombMesh.visible = true;
    this.bombGlow.position.copy(this.bombPos).setY(0.4);
    this.bombGlow.intensity = 0.8;
    audio.bombPlanted();
    this.flashBanner(`BOMB PLANTED — SITE ${site}`, 2000);
  }

  private defuseBomb() {
    this.bombPlanted = false;
    this.botContext.bombGoal = null;
    this.botDefusing = false;
    this.bombMesh.visible = false;
    this.bombGlow.intensity = 0;
    audio.bombDefused();
    const events = this.match!.forceRoundEnd('CT', 'bombDefuse');
    if (events.length > 0) this.handleMatchEvents(events);
  }

  private explodeBomb() {
    this.bombPlanted = false;
    this.botContext.bombGoal = null;
    this.botDefusing = false;
    this.bombMesh.visible = false;
    this.bombGlow.intensity = 0;
    audio.bombExploded();
    this.fx.impact(this.bombPos.clone(), new THREE.Vector3(0, 1, 0));
    const events = this.match!.forceRoundEnd('T', 'bombExplode');
    if (events.length > 0) this.handleMatchEvents(events);
  }

  private syncHud() {
    if (!this.match) return;
    const p = this.player;
    const w = p.current;
    const aliveCT = this.bots.filter((b) => b.team === 'CT' && b.alive).length + (p.alive ? 1 : 0);
    const aliveT = this.bots.filter((b) => b.team === 'T' && b.alive).length;

    const speedFrac = Math.min(1, p.moveSpeed() / 5);
    const recoilBloom = w.def.sprayScale > 0 ? Math.min(1, p.shotIndex / 12) * 0.02 : 0;
    const spread = effectiveSpread(w.def, speedFrac, p.crouched, p.scoped) + recoilBloom;

    const canDefuse = this.bombPlanted && p.alive && p.pos.distanceTo(this.bombPos) < DEFUSE_RANGE;
    let bombPhase: HudState['bombPhase'] = 'none';
    if (this.bombPlanted) bombPhase = (canDefuse && this.input.defuse) || this.botDefusing ? 'defusing' : 'planted';
    else if (this.plantProgress > 0) bombPhase = 'planting';

    store.getState().setHud({
      hp: Math.max(0, Math.ceil(p.hp)),
      money: p.money,
      weapon: w.def.id,
      owned: [p.slots.primary?.def.id, p.slots.secondary?.def.id].filter((id): id is WeaponId => !!id),
      weaponName: w.def.name,
      mag: Number.isFinite(w.mag) ? w.mag : -1,
      reserve: Number.isFinite(w.reserve) ? w.reserve : -1,
      reloading: p.reloadTimer > 0,
      phase: this.match.phase,
      timer: Math.max(0, this.match.timer),
      round: this.match.round,
      scoreCT: this.match.score.CT,
      scoreT: this.match.score.T,
      aliveCT,
      aliveT,
      scoped: p.scoped,
      dead: !p.alive,
      spread,
      bombPhase,
      bombSite: this.bombSite,
      bombTimer: Math.max(0, this.bombTimer),
      bombProgress: this.bombPlanted ? this.defuseProgress : this.plantProgress,
      bombProgressMax: this.bombPlanted ? DEFUSE_TIME : PLANT_TIME,
      canDefuse,
    });
  }

  private pushScoreboard() {
    const rows = [
      {
        name: this.player.name, team: this.player.team, kills: this.player.kills,
        deaths: this.player.deaths, money: this.player.money, alive: this.player.alive, isPlayer: true,
      },
      ...this.bots.map((b) => ({
        name: b.name, team: b.team, kills: b.kills, deaths: b.deaths,
        money: b.money, alive: b.alive, isPlayer: false,
      })),
    ].sort((a, b) => (a.team === b.team ? b.kills - a.kills : a.team === 'CT' ? -1 : 1));
    store.getState().setScoreRows(rows);
  }

  private render(dt: number) {
    const p = this.player;
    // camera from player state
    this.camera.position.set(p.pos.x, p.eyeY, p.pos.z);
    this.camera.rotation.set(0, 0, 0);
    this.camera.rotateY(p.yaw);
    this.camera.rotateX(p.pitch + this.viewKick);
    if (!p.alive) {
      this.camera.position.y = p.pos.y + 0.6;
      this.camera.rotateZ(0.25);
    }

    // fov / scope
    const targetFov = p.scoped ? 20 : this.baseFov;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
    this.camera.updateProjectionMatrix();

    // keep the shadow frustum centred on the player now that the map is bigger than it
    this.sun.target.position.set(p.pos.x, 0, p.pos.z);
    this.sun.position.set(p.pos.x + 35, 60, p.pos.z - 25);

    this.viewModel.setVisible(p.alive && !p.scoped);
    const speedFrac = Math.min(1, p.moveSpeed() / 5);
    this.viewModel.update(dt, speedFrac, p.grounded);
    this.fx.update(dt);

    this.renderer.render(this.scene, this.camera);
  }

  setFov(fov: number) {
    this.baseFov = fov;
  }

  private onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };
}
