// Topple Town: the game itself. Boots the canvas, wires the toolbar and the
// keyboard, runs the fixed-step loop, scores the destruction and switches the
// three challenges. In screenshot mode (?shot=name) it stages one frozen scene
// instead of playing, and raises window.__shotReady for the screenshot script.
import {
  GROUND_Y, WORLD_HEIGHT, WORLD_WIDTH, bodyCentre, checkBrokenBodies,
  createWorld, stepWorld,
} from './physics.js';
import { checkWin, challengeById, setupChallenge, starsFor } from './challenges.js';
import { makeCannonball, makeCart } from './parts.js';
import { makeClouds, renderScene } from './render.js';
import { createPointer, detonateBomb, plantBombBody, toolById } from './tools.js';
import { isMuted, playBoom, playCrack, playPop, playThud, playWin, setMuted, unlockAudio } from './audio.js';
import { mulberry32, pick } from './rng.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const DEBRIS_COLORS = ['#b07a3e', '#8d939c', '#6f7f92', '#bfe3ea', '#e2574c'];

export class Game {
  constructor(canvas, elements) {
    this.canvas = canvas;
    this.el = elements;
    this.ctx = canvas.getContext('2d');
    this.world = createWorld();
    this.random = mulberry32(20261129);
    this.clouds = makeClouds(mulberry32(7), 6);
    this.fx = { particles: [], rings: [], popups: [], shake: 0 };
    this.tool = 'grab';
    this.material = 'wood';
    this.paused = false;
    this.challenge = null;
    this.challengeState = null;
    this.fixtureIds = new Set();
    this.cannon = null;
    this.crane = null;
    this.ghost = null;
    this.bombs = [];
    this.messageTimer = 0;
    this.lastCrack = 0;
    this.pointer = createPointer(this);
    this.shotMode = new URLSearchParams(window.location.search).get('shot');
    this.raf = 0;
    this.accumulator = 0;
    this.lastTime = 0;
  }

  boot() {
    const params = new URLSearchParams(window.location.search);
    const challengeId = params.get('challenge') ?? 'crown';
    this.loadChallenge(challengeId);
    this.wireDom();
    window.__game = this;
    if (this.shotMode) {
      // Screenshot mode: stage one frozen scene, draw it once, signal ready.
      // The win banner stays hidden: the shot is the game, not the modal.
      const screen = stageShot(this.shotMode, this);
      this.el.winOverlay?.classList.add('hidden');
      this.updateHud(true);
      this.render();
      window.__shotScreen = screen;
      window.__shotReady = true;
      return;
    }
    this.lastTime = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      const elapsed = Math.min(0.1, (now - this.lastTime) / 1000);
      this.lastTime = now;
      if (!this.paused) {
        this.accumulator += elapsed;
        while (this.accumulator >= STEP) {
          this.accumulator -= STEP;
          this.tick(STEP);
        }
      }
      this.render();
      this.updateHud();
    };
    this.raf = requestAnimationFrame(loop);
  }

  loadChallenge(id) {
    const challenge = challengeById(id);
    this.challenge = challenge;
    this.challengeState = setupChallenge(this.world, challenge.id, mulberry32(20261129));
    this.cannon = this.challengeState.cannon;
    this.crane = this.challengeState.crane;
    this.fixtureIds = new Set(this.world.bodies.map((b) => b.id));
    this.bombs = [];
    this.fx.particles = [];
    this.fx.rings = [];
    this.fx.popups = [];
    this.fx.shake = 0;
    this.setMessage(challenge.tagline, 5);
    this.setStatus(`${challenge.name}. ${challenge.goal}.`);
    this.updateHud(true);
  }

  wireDom() {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      unlockAudio();
      canvas.setPointerCapture(e.pointerId);
      this.pointer.pointerDown(e);
    });
    canvas.addEventListener('pointermove', (e) => this.pointer.pointerMove(e));
    canvas.addEventListener('pointerup', (e) => this.pointer.pointerUp(e));
    canvas.addEventListener('pointercancel', () => { this.world.mouse = null; });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const tool = { Digit1: 'grab', Digit2: 'box', Digit3: 'plank', Digit4: 'ball', Digit5: 'bomb', Digit6: 'cannon', Digit7: 'pin', Digit8: 'erase' }[e.code];
      if (tool) this.setTool(tool);
      else if (e.code === 'KeyR') this.loadChallenge(this.challenge.id);
      else if (e.code === 'KeyP') this.togglePause();
      else if (e.code === 'KeyM') this.toggleSound();
      else if (e.code === 'Space') {
        e.preventDefault();
        if (this.tool === 'cannon') this.fireCannon();
        else if (this.challenge.id === 'bridge') this.rollCart();
      }
    });
    this.el.toolButtons?.forEach((button) => {
      button.addEventListener('click', () => this.setTool(button.dataset.tool));
    });
    this.el.materialButtons?.forEach((button) => {
      button.addEventListener('click', () => {
        this.material = button.dataset.material;
        this.el.materialButtons.forEach((b) => b.classList.toggle('active', b === button));
        this.setStatus(`Material: ${this.material}.`);
      });
    });
    this.el.challengeTabs?.forEach((tab) => {
      tab.addEventListener('click', () => this.loadChallenge(tab.dataset.challenge));
    });
    this.el.pauseButton?.addEventListener('click', () => this.togglePause());
    this.el.soundButton?.addEventListener('click', () => this.toggleSound());
    this.el.resetButton?.addEventListener('click', () => this.loadChallenge(this.challenge.id));
    this.el.clearButton?.addEventListener('click', () => this.clearPlayerPieces());
    this.el.rollButton?.addEventListener('click', () => this.rollCart());
    this.el.winAgainButton?.addEventListener('click', () => {
      this.el.winOverlay?.classList.add('hidden');
      this.loadChallenge(this.challenge.id);
    });
  }

  setTool(id) {
    this.tool = id;
    const tool = toolById(id);
    this.el.toolButtons?.forEach((b) => b.classList.toggle('active', b.dataset.tool === id));
    this.setHint(tool.hint);
    this.setStatus(`Tool: ${tool.name}. ${tool.hint}`);
  }

  setHint(text) {
    if (this.el.hint) this.el.hint.textContent = text;
  }

  setStatus(text) {
    if (this.el.status) this.el.status.textContent = text;
  }

  setMessage(text, seconds = 3) {
    this.challengeState.message = text;
    this.messageTimer = seconds;
  }

  togglePause() {
    this.paused = !this.paused;
    this.setStatus(this.paused ? 'Paused. Press P to keep playing.' : 'Playing.');
    if (this.el.pauseButton) this.el.pauseButton.textContent = this.paused ? '▶ Play' : '⏸ Pause';
  }

  toggleSound() {
    setMuted(!isMuted());
    if (this.el.soundButton) this.el.soundButton.textContent = isMuted() ? '🔇 Sound off' : '🔊 Sound on';
  }

  clearPlayerPieces() {
    const doomed = this.world.bodies.filter((b) => !this.fixtureIds.has(b.id));
    for (const body of doomed) this.spawnDebris(body, 4);
    for (const body of doomed) {
      const index = this.world.bodies.indexOf(body);
      if (index !== -1) this.world.bodies.splice(index, 1);
      body.dead = true;
      for (const i of body.sticks) this.world.sticks[i].dead = true;
      for (const i of body.circles) {
        this.world.circles[i].dead = true;
        this.world.points[this.world.circles[i].p].dead = true;
      }
      for (const i of body.points) this.world.points[i].dead = true;
    }
    this.bombs = [];
    this.setMessage('Yard cleared — build something new.', 3);
  }

  fireCannon() {
    const state = this.challengeState;
    if (!this.cannon) return;
    if (state.ballsLeft !== Infinity && state.ballsLeft <= 0) {
      this.setMessage('Out of cannonballs! Press R to reset the challenge.', 3);
      return;
    }
    const angle = this.cannon.angle;
    const mx = this.cannon.x + Math.cos(angle) * 86;
    const my = this.cannon.y + Math.sin(angle) * 86;
    const speed = 820;
    makeCannonball(this.world, mx, my, Math.cos(angle) * speed, Math.sin(angle) * speed);
    if (state.ballsLeft !== Infinity) state.ballsLeft -= 1;
    this.fx.shake = Math.max(this.fx.shake, 5);
    this.spawnBlast(mx, my, 8);
    playBoom();
  }

  plantBomb(x, y) {
    const body = plantBombBody(this.world, x, y);
    this.bombs.push(body);
    playPop();
  }

  rollCart() {
    const state = this.challengeState;
    if (state.id !== 'bridge') return;
    if (state.cart) return;
    state.cart = makeCart(this.world, 150, GROUND_Y - 34);
    state.cartRolling = true;
    this.setMessage('Cart rolling! Hold your breath…', 3);
    playPop();
  }

  onPlaced(kind) {
    playPop();
    if (kind === 'plank' && this.challenge.id === 'bridge') {
      this.challengeState.planksLeft = Math.max(0, this.challengeState.planksLeft - 1);
      if (this.challengeState.planksLeft === 0) this.setMessage('That was your last plank — make it count!', 3);
    }
  }

  onStickBreak(stick, x, y) {
    const now = performance.now();
    if (now - this.lastCrack > 70) {
      this.lastCrack = now;
      playCrack();
    }
    const color = DEBRIS_COLORS[Math.floor(Math.random() * DEBRIS_COLORS.length)];
    for (let i = 0; i < 3; i += 1) {
      this.fx.particles.push({
        type: 'debris', x, y,
        vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 140 - 20,
        size: 3 + Math.random() * 4, color,
        life: 0.7, maxLife: 0.7,
      });
    }
  }

  spawnDebris(body, count) {
    const c = bodyCentre(this.world, body);
    const mat = { wood: '#b07a3e', stone: '#8d939c', metal: '#6f7f92', glass: '#bfe3ea', rubber: '#e2574c', gold: '#f2c14e' }[body.mat] ?? '#888';
    for (let i = 0; i < count; i += 1) {
      this.fx.particles.push({
        type: 'debris', x: c.x + (Math.random() - 0.5) * 30, y: c.y + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 220, vy: -Math.random() * 200 - 30,
        size: 3 + Math.random() * 5, color: mat,
        life: 0.8, maxLife: 0.8,
      });
    }
  }

  spawnBlast(x, y, count = 26) {
    const fire = ['#ffdd55', '#ff9a2a', '#ff5a1f', '#ffd97a'];
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 260;
      this.fx.particles.push({
        type: 'fire', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60,
        size: 6 + Math.random() * 10, color: pick(Math.random, fire),
        life: 0.5 + Math.random() * 0.3, maxLife: 0.8,
      });
    }
    for (let i = 0; i < 10; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 20 + Math.random() * 70;
      this.fx.particles.push({
        type: 'smoke', x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 50,
        size: 10 + Math.random() * 12, color: 'rgba(90,90,90,0.55)',
        life: 1.1, maxLife: 1.1,
      });
    }
  }

  addScore(points, x, y) {
    this.challengeState.score += points;
    this.fx.popups.push({ text: `+${points}`, x, y, life: 1.1, maxLife: 1.1 });
  }

  tick(dt) {
    const world = this.world;
    const state = this.challengeState;
    // Bombs tick down and blow.
    for (const bomb of [...this.bombs]) {
      bomb.fuse -= dt;
      if (bomb.fuse <= 0) {
        this.bombs = this.bombs.filter((b) => b !== bomb);
        playBoom();
        detonateBomb(this, bomb);
      }
    }
    stepWorld(world, dt, (stick, x, y) => this.onStickBreak(stick, x, y));
    checkBrokenBodies(world, (body) => {
      state.brokenCount += 1;
      const c = bodyCentre(world, body);
      this.addScore(body.score, c.x, c.y - 20);
      this.spawnDebris(body, 8);
    });
    // Cart motor: drive the wheels only, to a steady speed — the bed is towed
    // behind on its axles. Pushing the bed's own points too torques it into a
    // tumble, because the axles anchor its bottom corners to the slower wheels.
    if (state.cartRolling && state.cart && !state.cart.dead) {
      const target = 3.0; // px per step, about 180 px/s
      for (const ci of state.cart.circles) {
        const c = world.circles[ci];
        if (c.dead) continue;
        const p = world.points[c.p];
        if (p.x - p.px < target) p.px = p.x - target;
      }
    }
    // Thuds: a fast point hitting the ground makes dust and a soft sound.
    for (const p of world.points) {
      if (p.dead || p.pin) continue;
      const vy = p.y - p.py;
      if (p.y > GROUND_Y - p.r - 1 && vy > 9) {
        playThud(vy / 22);
        this.fx.particles.push({
          type: 'dust', x: p.x, y: GROUND_Y - 4,
          vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 20,
          size: 5 + Math.random() * 5, color: 'rgba(210,190,160,0.8)',
          life: 0.5, maxLife: 0.5,
        });
        p.py = p.y - vy * 0.4; // swallow the bounce so it does not thud every frame
      }
    }
    // Clouds drift; shake and messages decay.
    for (const c of this.clouds) {
      c.x += c.v * dt;
      if (c.x > WORLD_WIDTH + 90) c.x = -90;
    }
    this.fx.shake = Math.max(0, this.fx.shake - dt * 34);
    if (this.messageTimer > 0) this.messageTimer -= dt;
    for (const list of [this.fx.particles, this.fx.popups]) {
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const pt = list[i];
        pt.life -= dt;
        pt.x += (pt.vx ?? 0) * dt;
        pt.y += (pt.vy ?? 0) * dt;
        if (pt.vy !== undefined) pt.vy += 420 * dt;
        if (pt.life <= 0) list.splice(i, 1);
      }
    }
    for (let i = this.fx.rings.length - 1; i >= 0; i -= 1) {
      this.fx.rings[i].life -= dt;
      if (this.fx.rings[i].life <= 0) this.fx.rings.splice(i, 1);
    }
    // Win check and the win banner.
    if (checkWin(world, state)) {
      state.cartRolling = false; // the cart stops where it won
      const stars = starsFor(state);
      const bonus = state.id === 'crown' ? state.ballsLeft * 100 : state.id === 'bridge' ? state.planksLeft * 25 : 0;
      state.score += bonus;
      playWin();
      if (this.el.winTitle) this.el.winTitle.textContent = `${this.challenge.name} — cleared!`;
      if (this.el.winStars) this.el.winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      if (this.el.winScore) this.el.winScore.textContent = `Score ${state.score} · ${state.brokenCount} pieces smashed`;
      this.el.winOverlay?.classList.remove('hidden');
      this.setStatus(`${this.challenge.name} cleared with ${stars} stars. Score ${state.score}.`);
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    renderScene(ctx, this);
  }

  updateHud(force = false) {
    const state = this.challengeState;
    if (!state) return;
    const set = (el, text) => { if (el && (force || el.textContent !== text)) el.textContent = text; };
    set(this.el.score, `Score ${state.score}`);
    set(this.el.stars, state.won ? '★'.repeat(starsFor(state)) + '☆'.repeat(3 - starsFor(state)) : '');
    set(this.el.goal, `🎯 ${this.challenge.goal}`);
    const ammo = state.id === 'crown'
      ? `Cannonballs: ${'●'.repeat(Math.max(0, state.ballsLeft))}${'○'.repeat(Math.max(0, 3 - state.ballsLeft))}`
      : state.id === 'bridge'
        ? `Planks left: ${state.planksLeft}`
        : `Smashed: ${state.brokenCount}`;
    set(this.el.ammo, ammo);
    set(this.el.message, this.messageTimer > 0 ? state.message : '');
    this.el.challengeTabs?.forEach((t) => t.classList.toggle('active', t.dataset.challenge === this.challenge.id));
    if (this.el.rollButton) this.el.rollButton.classList.toggle('hidden', this.challenge.id !== 'bridge');
  }
}

/** Boot the game from the page's DOM. */
export function bootGame() {
  const canvas = document.getElementById('game');
  const elements = {
    hint: document.getElementById('hint'),
    status: document.getElementById('status'),
    score: document.getElementById('score'),
    stars: document.getElementById('stars'),
    goal: document.getElementById('goal'),
    ammo: document.getElementById('ammo'),
    message: document.getElementById('message'),
    toolButtons: [...document.querySelectorAll('[data-tool]')],
    materialButtons: [...document.querySelectorAll('[data-material]')],
    challengeTabs: [...document.querySelectorAll('[data-challenge]')],
    pauseButton: document.getElementById('btn-pause'),
    soundButton: document.getElementById('btn-sound'),
    resetButton: document.getElementById('btn-reset'),
    clearButton: document.getElementById('btn-clear'),
    rollButton: document.getElementById('btn-roll'),
    winOverlay: document.getElementById('win-overlay'),
    winTitle: document.getElementById('win-title'),
    winStars: document.getElementById('win-stars'),
    winScore: document.getElementById('win-score'),
    winAgainButton: document.getElementById('btn-again'),
  };
  const game = new Game(canvas, elements);
  game.boot();
  game.setTool('grab');
  return game;
}
