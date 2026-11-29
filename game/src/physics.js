// Verlet physics for Topple Town: points, sticks, circles and static segments.
// Bodies are built from points joined by sticks, so a tower sags, a bridge bends and a
// wall crumbles instead of sliding around as one rigid lump. Circles are single points
// with a radius (balls, wheels, the wrecking ball). Everything collides against static
// ground segments and against other bodies through point-vs-segment capsule tests.

export const GRAVITY = 1500;
export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 800;
export const GROUND_Y = 712;

/** Materials: how a stick breaks, how a circle bounces, what it looks like. */
export const MATERIALS = {
  wood: { breakStrain: 0.22, density: 1.0, restitution: 0.15, color: '#b07a3e', dark: '#8a5c28', light: '#d09a58' },
  stone: { breakStrain: 0.45, density: 1.6, restitution: 0.05, color: '#8d939c', dark: '#6b7178', light: '#aab0b8' },
  metal: { breakStrain: 0.8, density: 2.0, restitution: 0.25, color: '#6f7f92', dark: '#525f6e', light: '#93a3b5' },
  glass: { breakStrain: 0.08, density: 0.7, restitution: 0.3, color: '#bfe3ea', dark: '#8fc3cf', light: '#e4f5f9' },
  rubber: { breakStrain: 1.0, density: 0.8, restitution: 0.72, color: '#e2574c', dark: '#b23a31', light: '#f2837a' },
  gold: { breakStrain: 0.3, density: 1.8, restitution: 0.2, color: '#f2c14e', dark: '#c99a2e', light: '#ffd97a' },
  rope: { breakStrain: 0.5, density: 0.5, restitution: 0.0, color: '#8a6f4d', dark: '#6b5439', light: '#a98f68' },
};

export function createWorld() {
  return {
    points: [],
    sticks: [],
    circles: [],
    statics: [],
    bodies: [],
    time: 0,
    mouse: null, // {x, y, point} — a spring that drags one point toward the pointer
    nextBodyId: 1,
  };
}

export function addPoint(world, x, y, options = {}) {
  const point = {
    x, y, px: x, py: y,
    ix: options.invMass ?? 1, // inverse mass: 0 means pinned in place
    r: options.radius ?? 3, // collision radius of the point itself
    pin: !!options.pin,
    body: options.body ?? null,
  };
  world.points.push(point);
  return world.points.length - 1;
}

export function addStick(world, a, b, options = {}) {
  const pa = world.points[a];
  const pb = world.points[b];
  const stick = {
    a, b,
    rest: options.rest ?? Math.hypot(pb.x - pa.x, pb.y - pa.y),
    stiff: options.stiff ?? 1,
    breakStrain: options.breakStrain ?? Infinity,
    mat: options.mat ?? 'wood',
    thick: options.thick ?? 5,
    dead: false,
    body: options.body ?? null,
  };
  world.sticks.push(stick);
  return world.sticks.length - 1;
}

export function addCircle(world, x, y, radius, options = {}) {
  const p = addPoint(world, x, y, { invMass: options.invMass ?? 1, radius, body: options.body ?? null });
  const circle = {
    p, r: radius,
    rest: options.restitution ?? 0.4,
    mat: options.mat ?? 'rubber',
    body: options.body ?? null,
  };
  world.circles.push(circle);
  return world.circles.length - 1;
}

/** Register an existing point as a circle (a wheel that is also a body corner). */
export function addCircleAt(world, pointIndex, radius, options = {}) {
  const circle = {
    p: pointIndex, r: radius,
    rest: options.restitution ?? 0.4,
    mat: options.mat ?? 'rubber',
    body: options.body ?? null,
  };
  world.circles.push(circle);
  return world.circles.length - 1;
}

export function addStatic(world, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  world.statics.push({ x1, y1, x2, y2, nx: -dy / len, ny: dx / len, len });
  return world.statics.length - 1;
}

/** Register a body: the group of points/sticks/circles one placed piece is made of. */
export function addBody(world, kind, mat, pointIds, stickIds, circleIds, options = {}) {
  const body = {
    id: world.nextBodyId,
    kind, mat,
    points: pointIds, sticks: stickIds, circles: circleIds,
    label: options.label ?? '',
    score: options.score ?? 10,
    broken: false,
    dead: false,
    seed: options.seed ?? Math.random(),
  };
  world.nextBodyId += 1;
  for (const i of pointIds) world.points[i].body = body.id;
  for (const i of stickIds) world.sticks[i].body = body.id;
  for (const i of circleIds) world.circles[i].body = body.id;
  world.bodies.push(body);
  return body;
}

export function bodyById(world, id) {
  return world.bodies.find((b) => b.id === id) ?? null;
}

export function bodyCentre(world, body) {
  let x = 0;
  let y = 0;
  let n = 0;
  const seen = new Set();
  for (const i of body.points) {
    if (seen.has(i)) continue;
    seen.add(i);
    const p = world.points[i];
    x += p.x;
    y += p.y;
    n += 1;
  }
  for (const i of body.circles) {
    const pi = world.circles[i].p;
    if (seen.has(pi)) continue;
    seen.add(pi);
    const p = world.points[pi];
    x += p.x;
    y += p.y;
    n += 1;
  }
  return n === 0 ? { x: 0, y: 0 } : { x: x / n, y: y / n };
}

/** Remove a whole body (eraser tool): its sticks and circles stop simulating. Dead
 *  points stay in the arrays as inert placeholders, so no index ever shifts. */
export function removeBody(world, body) {
  body.dead = true;
  for (const i of body.sticks) world.sticks[i].dead = true;
  for (const i of body.circles) {
    const c = world.circles[i];
    c.dead = true;
    world.points[c.p].dead = true;
  }
  for (const i of body.points) world.points[i].dead = true;
  world.bodies = world.bodies.filter((b) => !b.dead);
}

// ---- collisions -----------------------------------------------------------

function closestOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: x1 + dx * t, y: y1 + dy * t, t };
}

function pushPointFromStatic(point, seg) {
  const c = closestOnSegment(point.x, point.y, seg.x1, seg.y1, seg.x2, seg.y2);
  let dx = point.x - c.x;
  let dy = point.y - c.y;
  let d = Math.hypot(dx, dy);
  if (d >= point.r) return;
  if (d < 0.001) {
    // The point sits exactly on the segment: push it back toward where it was
    // a step ago, so a piece placed on a ledge rests on it instead of falling
    // through it.
    const pc = closestOnSegment(point.px, point.py, seg.x1, seg.y1, seg.x2, seg.y2);
    dx = point.px - pc.x;
    dy = point.py - pc.y;
    d = Math.hypot(dx, dy);
    if (d < 0.001) {
      dx = seg.nx;
      dy = seg.ny;
      d = 1;
    }
  }
  const push = (point.r - d) / d;
  point.x += dx * push;
  point.y += dy * push;
  // Ground friction: scrub most of the sliding velocity out of the previous
  // position, so pieces resting on the ground stay put under a rolling cart.
  const vx = point.x - point.px;
  const vy = point.y - point.py;
  const nx = dx / (d || 1);
  const ny = dy / (d || 1);
  const vn = vx * nx + vy * ny;
  const tx = vx - vn * nx;
  const ty = vy - vn * ny;
  point.px = point.x - tx * 0.55;
  point.py = point.y - (vy - vn * ny) * 0.995;
  if (vn < 0) point.py = point.y - (vy - vn * ny * 1.1);
}

function pushPointFromStick(point, world, stick) {
  if (stick.dead) return;
  const a = world.points[stick.a];
  const b = world.points[stick.b];
  if (a === point || b === point) return;
  const c = closestOnSegment(point.x, point.y, a.x, a.y, b.x, b.y);
  let dx = point.x - c.x;
  let dy = point.y - c.y;
  const d = Math.hypot(dx, dy);
  const min = point.r + stick.thick;
  if (d >= min) return;
  if (d < 0.001) {
    // Exactly on the stick: push back toward the previous position, as above.
    const pc = closestOnSegment(point.px, point.py, a.x, a.y, b.x, b.y);
    dx = point.px - pc.x;
    dy = point.py - pc.y;
    if (Math.hypot(dx, dy) < 0.001) {
      dx = -(b.y - a.y);
      dy = b.x - a.x;
    }
    const len = Math.hypot(dx, dy) || 1;
    dx = (dx / len) * min;
    dy = (dy / len) * min;
  } else {
    const push = (min - d) / d;
    dx *= push;
    dy *= push;
  }
  const wa = a.ix;
  const wb = b.ix;
  const wp = point.ix;
  const total = wa + wb + wp || 1;
  point.x += dx * (wp / total) * 2 * 0.5;
  point.y += dy * (wp / total) * 2 * 0.5;
  const share = (1 - wp / total) * 0.5;
  a.x -= dx * share * (wa / (wa + wb || 1));
  a.y -= dy * share * (wa / (wa + wb || 1));
  b.x -= dx * share * (wb / (wa + wb || 1));
  b.y -= dy * share * (wb / (wa + wb || 1));
  // Friction between bodies: keep the push-apart (normal) velocity, scrub most
  // of the sliding (tangential) velocity, or stacked boxes creep sideways.
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const vx = point.x - point.px;
  const vy = point.y - point.py;
  const vn = vx * nx + vy * ny;
  const tx = vx - vn * nx;
  const ty = vy - vn * ny;
  point.px = point.x - (vn * nx + tx * 0.72);
  point.py = point.y - (vn * ny + ty * 0.72);
}

function pushCircleFromStatic(circle, world, seg) {
  const p = world.points[circle.p];
  const c = closestOnSegment(p.x, p.y, seg.x1, seg.y1, seg.x2, seg.y2);
  let dx = p.x - c.x;
  let dy = p.y - c.y;
  let d = Math.hypot(dx, dy);
  if (d >= circle.r) return;
  if (d < 0.001) {
    // The circle sits exactly on the segment: push it back toward where it was.
    const pc = closestOnSegment(p.px, p.py, seg.x1, seg.y1, seg.x2, seg.y2);
    dx = p.px - pc.x;
    dy = p.py - pc.y;
    d = Math.hypot(dx, dy);
    if (d < 0.001) {
      dx = seg.nx;
      dy = seg.ny;
      d = 1;
    }
  }
  const nx = dx / d;
  const ny = dy / d;
  const push = circle.r - d;
  p.x += nx * push;
  p.y += ny * push;
  // Bounce: reflect the velocity along the normal, damped by restitution.
  const vx = p.x - p.px;
  const vy = p.y - p.py;
  const vn = vx * nx + vy * ny;
  if (vn < 0) {
    const bounce = -vn * (1 + circle.rest);
    p.px = p.x - (vx + nx * bounce) * 0.995;
    p.py = p.y - (vy + ny * bounce) * 0.995;
  }
  // Rolling friction on the ground.
  p.px = p.x - (p.x - p.px) * 0.995;
}

function collideCircles(world) {
  const circles = world.circles;
  for (let i = 0; i < circles.length; i += 1) {
    const c1 = circles[i];
    if (c1.dead) continue;
    const p1 = world.points[c1.p];
    for (let j = i + 1; j < circles.length; j += 1) {
      const c2 = circles[j];
      if (c2.dead) continue;
      const p2 = world.points[c2.p];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const min = c1.r + c2.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 < 0.001) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      const w1 = p1.ix;
      const w2 = p2.ix;
      const total = w1 + w2 || 1;
      p1.x -= nx * push * (w1 / total) * 2;
      p1.y -= ny * push * (w1 / total) * 2;
      p2.x += nx * push * (w2 / total) * 2;
      p2.y += ny * push * (w2 / total) * 2;
    }
  }
}

// ---- explosions and stepping ----------------------------------------------

/**
 * Blast: shove every point inside the radius away from the centre, snap sticks that
 * were already strained or sit close to the blast, and report what broke.
 */
export function explode(world, x, y, radius, power, onBreak) {
  let broken = 0;
  for (const point of world.points) {
    if (point.dead || point.pin || point.ix === 0) continue;
    const dx = point.x - x;
    const dy = point.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius || d < 1) continue;
    const fall = 1 - d / radius;
    const kick = power * fall;
    const nx = dx / d;
    const ny = dy / d;
    point.px -= nx * kick;
    point.py -= ny * kick * 0.9 - kick * 0.25; // a little upward lift, it reads as a blast
  }
  for (const stick of world.sticks) {
    if (stick.dead || stick.breakStrain === Infinity) continue;
    const a = world.points[stick.a];
    const b = world.points[stick.b];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const d = Math.hypot(mx - x, my - y);
    if (d < radius * 0.75) {
      stick.dead = true;
      broken += 1;
      onBreak?.(stick, mx, my);
    }
  }
  return broken;
}

/**
 * Advance the world by dt seconds. `onBreak` fires for every stick that snaps, so the
 * game can spawn debris, play a crack and score the destruction.
 */
export function stepWorld(world, dt, onBreak) {
  const sub = 2;
  const h = dt / sub;
  for (let s = 0; s < sub; s += 1) {
    world.time += h;
    // Integrate: verlet, with gravity and a whisper of air drag.
    for (const p of world.points) {
      if (p.dead || p.pin || p.ix === 0) continue;
      const vx = (p.x - p.px) * 0.999;
      const vy = (p.y - p.py) * 0.999;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY * h * h;
    }
    // Mouse spring: drag the grabbed point toward the pointer, hard.
    if (world.mouse?.point) {
      const p = world.points[world.mouse.point];
      if (p) {
        p.x += (world.mouse.x - p.x) * 0.55;
        p.y += (world.mouse.y - p.y) * 0.55;
      }
    }
    // Solve constraints several times: sticks hold their length, bodies hold together.
    for (let iter = 0; iter < 4; iter += 1) {
      for (const stick of world.sticks) {
        if (stick.dead) continue;
        const a = world.points[stick.a];
        const b = world.points[stick.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const strain = Math.abs(d - stick.rest) / stick.rest;
        if (strain > stick.breakStrain) {
          stick.dead = true;
          onBreak?.(stick, (a.x + b.x) / 2, (a.y + b.y) / 2);
          continue;
        }
        const diff = ((d - stick.rest) / d) * stick.stiff * 0.5;
        const wa = a.ix;
        const wb = b.ix;
        const total = wa + wb || 1;
        a.x += dx * diff * 2 * (wa / total);
        a.y += dy * diff * 2 * (wa / total);
        b.x -= dx * diff * 2 * (wb / total);
        b.y -= dy * diff * 2 * (wb / total);
      }
      for (const p of world.points) {
        if (p.dead || p.pin || p.ix === 0) continue;
        for (const seg of world.statics) pushPointFromStatic(p, seg);
      }
      for (const c of world.circles) {
        if (c.dead) continue;
        for (const seg of world.statics) pushCircleFromStatic(c, world, seg);
      }
      collideCircles(world);
      for (const p of world.points) {
        if (p.dead || p.pin || p.ix === 0) continue;
        for (const stick of world.sticks) pushPointFromStick(p, world, stick);
      }
      for (const c of world.circles) {
        if (c.dead) continue;
        const p = world.points[c.p];
        for (const stick of world.sticks) {
          if (stick.dead) continue;
          const a = world.points[stick.a];
          const b = world.points[stick.b];
          if (a === p || b === p) continue;
          const close = closestOnSegment(p.x, p.y, a.x, a.y, b.x, b.y);
          const dx = p.x - close.x;
          const dy = p.y - close.y;
          const d = Math.hypot(dx, dy);
          const min = c.r + stick.thick;
          if (d < min && d > 0.001) {
            const push = (min - d) / d;
            p.x += dx * push;
            p.y += dy * push;
            // Rolling friction on a plank: scrub sliding, keep the push-apart.
            const nx = dx / d;
            const ny = dy / d;
            const vx = p.x - p.px;
            const vy = p.y - p.py;
            const vn = vx * nx + vy * ny;
            const tx = vx - vn * nx;
            const ty = vy - vn * ny;
            p.px = p.x - (vn * nx + tx * 0.8);
            p.py = p.y - (vn * ny + ty * 0.8);
          }
        }
      }
    }
    // Keep everything inside the world.
    for (const p of world.points) {
      if (p.x < 0) p.x = 0;
      if (p.x > WORLD_WIDTH) p.x = WORLD_WIDTH;
      if (p.y > WORLD_HEIGHT + 60) {
        p.y = WORLD_HEIGHT + 60;
        p.py = p.y;
      }
    }
  }
}

/** A body counts as broken once half its sticks have snapped. */
export function checkBrokenBodies(world, onBroken) {
  for (const body of world.bodies) {
    if (body.broken || body.sticks.length === 0) continue;
    let dead = 0;
    for (const i of body.sticks) if (world.sticks[i]?.dead) dead += 1;
    if (dead * 2 >= body.sticks.length) {
      body.broken = true;
      onBroken?.(body);
    }
  }
}
