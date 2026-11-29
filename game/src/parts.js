// Part factories: everything the player can place or that a challenge builds, made
// from the physics world's points and sticks. A box is four corner points with edge
// sticks and two diagonals, so it holds its shape until it is hit hard enough to fold.
import {
  MATERIALS, addBody, addCircle, addCircleAt, addPoint, addStick,
} from './physics.js';

function stickFor(world, a, b, mat, bodyId, thick) {
  return addStick(world, a, b, {
    mat, body: bodyId, thick,
    breakStrain: MATERIALS[mat].breakStrain,
  });
}

/** A rigid box of width w and height h, centred on (cx, cy). */
export function makeBox(world, cx, cy, w, h, mat = 'wood', options = {}) {
  const bodyId = world.nextBodyId;
  const hw = w / 2;
  const hh = h / 2;
  const inv = 1 / MATERIALS[mat].density;
  const tl = addPoint(world, cx - hw, cy - hh, { invMass: inv, body: bodyId, radius: 4 });
  const tr = addPoint(world, cx + hw, cy - hh, { invMass: inv, body: bodyId, radius: 4 });
  const br = addPoint(world, cx + hw, cy + hh, { invMass: inv, body: bodyId, radius: 4 });
  const bl = addPoint(world, cx - hw, cy + hh, { invMass: inv, body: bodyId, radius: 4 });
  const sticks = [
    stickFor(world, tl, tr, mat, bodyId, 4),
    stickFor(world, tr, br, mat, bodyId, 4),
    stickFor(world, br, bl, mat, bodyId, 4),
    stickFor(world, bl, tl, mat, bodyId, 4),
    stickFor(world, tl, br, mat, bodyId, 3),
    stickFor(world, tr, bl, mat, bodyId, 3),
  ];
  return addBody(world, 'box', mat, [tl, tr, br, bl], sticks, [], {
    label: options.label ?? '',
    score: options.score ?? Math.round((w * h) / 160),
    seed: options.seed ?? Math.random(),
  });
}

/** A plank: two points and one long stick. It bends, sags and snaps. */
export function makePlank(world, x1, y1, x2, y2, mat = 'wood', options = {}) {
  const bodyId = world.nextBodyId;
  const a = addPoint(world, x1, y1, { invMass: 1 / MATERIALS[mat].density, body: bodyId, radius: 4 });
  const b = addPoint(world, x2, y2, { invMass: 1 / MATERIALS[mat].density, body: bodyId, radius: 4 });
  const sticks = [stickFor(world, a, b, mat, bodyId, 6)];
  return addBody(world, 'plank', mat, [a, b], sticks, [], {
    label: options.label ?? '',
    score: options.score ?? 8,
    seed: options.seed ?? Math.random(),
  });
}

/** A bouncy ball. */
export function makeBall(world, x, y, radius = 18, mat = 'rubber', options = {}) {
  const bodyId = world.nextBodyId;
  const c = addCircle(world, x, y, radius, {
    mat, body: bodyId,
    restitution: MATERIALS[mat].restitution,
    invMass: options.invMass ?? (1 / MATERIALS[mat].density),
  });
  return addBody(world, 'ball', mat, [], [], [c], {
    label: options.label ?? '',
    score: options.score ?? 5,
    seed: options.seed ?? Math.random(),
  });
}

/** A cannonball: heavy, barely bouncy, made to knock things over. */
export function makeCannonball(world, x, y, vx, vy) {
  const body = makeBall(world, x, y, 16, 'metal', { invMass: 0.45, score: 0 });
  const p = world.points[world.circles[body.circles[0]].p];
  p.px = p.x - vx / 60;
  p.py = p.y - vy / 60;
  body.kind = 'cannonball';
  return body;
}

/** A cart: a box body whose bottom corners ARE the wheels, so it is one rigid
 *  body and the bed can never pitch away from its wheels. Bottom-heavy, so it
 *  tracks straight instead of tumbling. */
export function makeCart(world, x, y) {
  const bodyId = world.nextBodyId;
  const tl = addPoint(world, x - 32, y - 18, { invMass: 1.0, body: bodyId, radius: 4 });
  const tr = addPoint(world, x + 32, y - 18, { invMass: 1.0, body: bodyId, radius: 4 });
  const br = addPoint(world, x + 32, y + 18, { invMass: 0.6, body: bodyId, radius: 14 });
  const bl = addPoint(world, x - 32, y + 18, { invMass: 0.6, body: bodyId, radius: 14 });
  const sticks = [
    stickFor(world, tl, tr, 'metal', bodyId, 4),
    stickFor(world, tr, br, 'metal', bodyId, 4),
    stickFor(world, br, bl, 'metal', bodyId, 4),
    stickFor(world, bl, tl, 'metal', bodyId, 4),
    stickFor(world, tl, br, 'metal', bodyId, 3),
    stickFor(world, tr, bl, 'metal', bodyId, 3),
  ];
  const wl = addCircleAt(world, bl, 14, { mat: 'rubber', body: bodyId, restitution: 0.3 });
  const wr = addCircleAt(world, br, 14, { mat: 'rubber', body: bodyId, restitution: 0.3 });
  const body = addBody(world, 'cart', 'metal', [tl, tr, br, bl], sticks, [wl, wr], {
    label: 'cart', score: 0, seed: Math.random(),
  });
  body.motor = true;
  return body;
}

/** The golden crown: the prize block of the Crown Topple challenge. */
export function makeCrown(world, x, y) {
  const crown = makeBox(world, x, y, 44, 44, 'gold', { label: 'crown', score: 500, seed: 0.5 });
  crown.kind = 'crown';
  return crown;
}

/** A stack of boxes: rows of `cols` boxes, each row one fewer, like a pyramid.
 *  Rows sit one collision-gap above the row below (point radius 4 + stick half
 *  thickness 4), so the stack settles instead of popping apart on the first step. */
export function buildTower(world, baseX, groundY, rows, boxSize, mat, random) {
  const bodies = [];
  const step = boxSize + 8; // neighbours need the same collision-gap sideways
  for (let row = 0; row < rows; row += 1) {
    const cols = rows - row;
    const y = groundY - boxSize / 2 - 8 - row * (boxSize + 8);
    const rowWidth = cols * step - 8;
    for (let c = 0; c < cols; c += 1) {
      const x = baseX - rowWidth / 2 + boxSize / 2 + c * step;
      const jitter = random ? (random() - 0.5) * 2 : 0;
      bodies.push(makeBox(world, x + jitter, y, boxSize - 2, boxSize - 2, mat, { seed: random ? random() : Math.random() }));
    }
  }
  return bodies;
}

/** A little castle for free play: two towers, a wall between them, a gate arch.
 *  Rows sit one collision-gap above the row below, and neighbours one gap apart
 *  sideways, as in buildTower. */
export function buildCastle(world, baseX, groundY, random) {
  const bodies = [];
  const s = 46;
  const step = s + 8;
  const rowY = (row) => groundY - s / 2 - 4 - row * (s + 8);
  // Left tower: 3 high, 2 wide.
  for (let row = 0; row < 3; row += 1) {
    for (let c = 0; c < 2; c += 1) {
      bodies.push(makeBox(world, baseX - 170 + c * step, rowY(row), s - 2, s - 2, 'stone', { seed: random() }));
    }
  }
  // Right tower: 4 high, 2 wide, one glass window block.
  for (let row = 0; row < 4; row += 1) {
    for (let c = 0; c < 2; c += 1) {
      const mat = row === 2 && c === 0 ? 'glass' : 'stone';
      bodies.push(makeBox(world, baseX + 210 + c * step, rowY(row), s - 2, s - 2, mat, { seed: random() }));
    }
  }
  // Wall between the towers, two rows of wood with a stone cap.
  for (let c = 0; c < 5; c += 1) {
    bodies.push(makeBox(world, baseX - 60 + c * step, rowY(0), s - 2, s - 2, 'wood', { seed: random() }));
    bodies.push(makeBox(world, baseX - 60 + c * step, rowY(1), s - 2, s - 2, 'wood', { seed: random() }));
  }
  bodies.push(makeBox(world, baseX + 55, rowY(1) - s / 2 - 8 - 10, 120, 20, 'stone', { seed: random() }));
  // A flag pole on the tall tower, resting on its top edge.
  const towerTop = rowY(3) - s / 2;
  const poleX = baseX + 210 + step;
  bodies.push(makePlank(world, poleX, towerTop - 8, poleX, towerTop - 64, 'metal'));
  bodies.push(makeBall(world, poleX, towerTop - 72, 10, 'gold'));
  return bodies;
}
