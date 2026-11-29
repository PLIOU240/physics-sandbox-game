// Tools: what the pointer does. Grab drags a piece, Box and Plank are placed by
// dragging out their size, Ball and Bomb drop with a click, Cannon aims and fires,
// Pin nails a piece in place, Erase removes a whole body. One tool is active at a
// time; the toolbar and the number keys switch between them.
import { GROUND_Y, explode, removeBody } from './physics.js';
import { makeBall, makeBox, makeCannonball, makePlank } from './parts.js';

export const TOOLS = [
  { id: 'grab', name: 'Grab', key: '1', hint: 'Drag any piece to pull it, fling it, or hold it up.' },
  { id: 'box', name: 'Box', key: '2', hint: 'Drag on the ground to size a box, release to drop it in.' },
  { id: 'plank', name: 'Plank', key: '3', hint: 'Drag to set a plank\'s length and angle, release to place it.' },
  { id: 'ball', name: 'Ball', key: '4', hint: 'Click to drop a bouncy ball. It rolls, bounces, and knocks things over.' },
  { id: 'bomb', name: 'Bomb', key: '5', hint: 'Click to plant a bomb. It blows after a short fuse — stand back!' },
  { id: 'cannon', name: 'Cannon', key: '6', hint: 'Move to aim, click to fire. Watch the dotted arc: that is where it flies.' },
  { id: 'pin', name: 'Pin', key: '7', hint: 'Click a piece to nail it in place. Click a nailed piece to free it.' },
  { id: 'erase', name: 'Erase', key: '8', hint: 'Click a piece to remove it from the yard.' },
];

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

/** The nearest live point within `radius` of (x, y), or null. */
export function nearestPoint(world, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (let i = 0; i < world.points.length; i += 1) {
    const p = world.points[i];
    if (p.dead || p.pin) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** The topmost body whose points or circles sit near (x, y). */
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const body = world.bodies[i];
    if (body.dead) continue;
    for (const pi of body.points) {
      const p = world.points[pi];
      if (!p.dead && Math.hypot(p.x - x, p.y - y) < 34) return body;
    }
    for (const ci of body.circles) {
      const c = world.circles[ci];
      if (c.dead) continue;
      const p = world.points[c.p];
      if (Math.hypot(p.x - x, p.y - y) < c.r + 12) return body;
    }
  }
  return null;
}

/**
 * Create the pointer controller. `game` is the running game: it owns the world,
 * the score, the cannon and the effects. Returns handlers the canvas wires up.
 */
export function createPointer(game) {
  const state = { down: false, startX: 0, startY: 0, x: 0, y: 0 };
  const world = game.world;

  function toWorld(event) {
    const rect = game.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 800,
    };
  }

  function ghostFor(pos) {
    const tool = game.tool;
    if (tool === 'box') {
      const w = Math.abs(pos.x - state.startX);
      const h = Math.abs(pos.y - state.startY);
      game.ghost = state.down
        ? { shape: 'box', mat: game.material, x: (pos.x + state.startX) / 2, y: (pos.y + state.startY) / 2, w: Math.max(20, w), h: Math.max(20, h) }
        : { shape: 'box', mat: game.material, x: pos.x, y: pos.y - 30, w: 64, h: 64 };
    } else if (tool === 'plank') {
      if (state.down) {
        const len = Math.hypot(pos.x - state.startX, pos.y - state.startY);
        game.ghost = {
          shape: 'plank', mat: game.material,
          x: (pos.x + state.startX) / 2, y: (pos.y + state.startY) / 2,
          len: Math.max(40, Math.min(320, len)),
          angle: Math.atan2(pos.y - state.startY, pos.x - state.startX),
        };
      } else {
        game.ghost = { shape: 'plank', mat: game.material, x: pos.x, y: pos.y, len: 140, angle: 0 };
      }
    } else if (tool === 'ball') {
      game.ghost = { shape: 'ball', mat: 'rubber', x: pos.x, y: pos.y, r: 18 };
    } else if (tool === 'bomb') {
      game.ghost = { shape: 'bomb', mat: 'metal', x: pos.x, y: pos.y };
    } else {
      game.ghost = null;
    }
  }

  function pointerDown(event) {
    const pos = toWorld(event);
    state.down = true;
    state.startX = pos.x;
    state.startY = pos.y;
    state.x = pos.x;
    state.y = pos.y;
    const tool = game.tool;
    if (tool === 'grab') {
      const p = nearestPoint(world, pos.x, pos.y, 60);
      if (p !== null) world.mouse = { x: pos.x, y: pos.y, point: p };
    } else if (tool === 'ball') {
      makeBall(world, pos.x, pos.y, 18, 'rubber');
      game.onPlaced('ball');
    } else if (tool === 'bomb') {
      game.plantBomb(pos.x, pos.y);
    } else if (tool === 'cannon') {
      game.fireCannon();
    } else if (tool === 'pin') {
      const body = bodyAt(world, pos.x, pos.y);
      if (body) {
        const pinned = body.points.some((i) => world.points[i].pin);
        for (const i of body.points) world.points[i].pin = !pinned;
        game.onPlaced(pinned ? 'unpin' : 'pin');
      }
    } else if (tool === 'erase') {
      const body = bodyAt(world, pos.x, pos.y);
      if (body) {
        game.spawnDebris(body, 6);
        removeBody(world, body);
        game.onPlaced('erase');
      }
    }
    ghostFor(pos);
  }

  function pointerMove(event) {
    const pos = toWorld(event);
    state.x = pos.x;
    state.y = pos.y;
    if (world.mouse) {
      world.mouse.x = pos.x;
      world.mouse.y = pos.y;
    }
    if (game.tool === 'cannon' && game.cannon) {
      game.cannon.angle = Math.atan2(pos.y - game.cannon.y, pos.x - game.cannon.x);
      game.cannon.angle = Math.max(-Math.PI * 0.55, Math.min(0.12, game.cannon.angle));
    }
    ghostFor(pos);
  }

  function pointerUp(event) {
    const pos = toWorld(event);
    state.down = false;
    world.mouse = null;
    const tool = game.tool;
    if (tool === 'box') {
      const w = Math.max(24, Math.min(180, Math.abs(pos.x - state.startX)));
      const h = Math.max(24, Math.min(180, Math.abs(pos.y - state.startY)));
      const cx = (pos.x + state.startX) / 2;
      const cy = Math.min((pos.y + state.startY) / 2, GROUND_Y - h / 2 - 4);
      makeBox(world, cx, cy, w, h, game.material);
      game.onPlaced('box');
    } else if (tool === 'plank') {
      const len = Math.hypot(pos.x - state.startX, pos.y - state.startY);
      if (len > 30) {
        const angle = Math.atan2(pos.y - state.startY, pos.x - state.startX);
        const cx = (pos.x + state.startX) / 2;
        const cy = (pos.y + state.startY) / 2;
        const half = Math.min(160, len / 2);
        makePlank(world, cx - Math.cos(angle) * half, cy - Math.sin(angle) * half, cx + Math.cos(angle) * half, cy + Math.sin(angle) * half, game.material);
        game.onPlaced('plank');
      }
    }
    game.ghost = null;
  }

  return {
    pointerDown, pointerMove, pointerUp,
    get down() { return state.down; },
  };
}

/** A bomb is a circle that detonates on a fuse: the game ticks it down. */
export function plantBombBody(world, x, y) {
  const body = makeBall(world, x, y, 15, 'metal', { invMass: 0.8, score: 0 });
  body.kind = 'bomb';
  body.fuse = 0.7;
  return body;
}

/** Detonate a bomb body: blast, fire, smoke, shake and a score popup. */
export function detonateBomb(game, body) {
  const p = game.world.points[game.world.circles[body.circles[0]].p];
  const { x, y } = p;
  explode(game.world, x, y, 190, 26, (stick, mx, my) => game.onStickBreak(stick, mx, my));
  game.fx.rings.push({ x, y, r: 190, life: 0.45, maxLife: 0.45 });
  game.fx.shake = Math.max(game.fx.shake, 16);
  game.spawnBlast(x, y);
  removeBody(game.world, body);
}
