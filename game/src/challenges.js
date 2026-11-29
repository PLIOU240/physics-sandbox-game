// Challenges: the goals beyond free play. Each one builds its own scene in the
// same sandbox and names what winning looks like, so the player always has a
// reason to build, break and build again.
import { GROUND_Y, addBody, addCircle, addPoint, addStatic, addStick, bodyCentre } from './physics.js';
import { buildCastle, buildTower, makeBox, makeCrown } from './parts.js';

export const CHALLENGES = [
  {
    id: 'crown',
    name: 'Crown Topple',
    tagline: 'Knock the golden crown off its tower — 3 cannonballs, no more.',
    goal: 'Knock the crown off the pedestal',
  },
  {
    id: 'bridge',
    name: 'Bridge Run',
    tagline: 'Span the gap with planks, then roll the cart across to the flag.',
    goal: 'Get the cart to the flag',
  },
  {
    id: 'free',
    name: 'Free Play',
    tagline: 'A castle, a crane and a wrecking ball. Break things. No rules.',
    goal: 'Break stuff — every smashed piece scores',
  },
];

export function challengeById(id) {
  return CHALLENGES.find((c) => c.id === id) ?? CHALLENGES[0];
}

/**
 * Build a challenge's scene into a fresh world and return its live state:
 * cannon, crane, counters and the win check. `random` is seeded, so the same
 * challenge always opens the same way.
 */
export function setupChallenge(world, id, random) {
  world.points = [];
  world.sticks = [];
  world.circles = [];
  world.statics = [];
  world.bodies = [];
  world.nextBodyId = 1;
  world.time = 0;
  world.mouse = null;

  const state = {
    id,
    won: false,
    winTimer: 0,
    score: 0,
    brokenCount: 0,
    ballsLeft: 0,
    planksLeft: 0,
    cart: null,
    cartRolling: false,
    crown: null,
    crownHome: null,
    crane: null,
    cannon: null,
    message: '',
  };

  if (id === 'crown') {
    addStatic(world, 0, GROUND_Y, 1280, GROUND_Y);
    // Pedestal and tower on the right; the crown sits on top. Each layer rests
    // one collision-gap above the one below, so the tower stands still until hit.
    makeBox(world, 950, GROUND_Y - 24, 300, 40, 'stone', { seed: random() });
    buildTower(world, 950, GROUND_Y - 44, 4, 62, 'wood', random);
    const towerTopY = GROUND_Y - 44 - 31 - 8 - 3 * 70 - 30;
    const capY = towerTopY - 8 - 31;
    const crownY = capY - 31 - 8 - 22;
    makeBox(world, 950, capY, 130, 62, 'stone', { seed: random() });
    state.crown = makeCrown(world, 950, crownY);
    state.crownHome = { x: 950, y: crownY };
    // A loose glass block beside the pedestal to tempt the player.
    makeBox(world, 750, GROUND_Y - 35, 62, 62, 'glass', { seed: random() });
    state.cannon = { x: 110, y: GROUND_Y - 26, angle: -0.42 };
    state.ballsLeft = 3;
  } else if (id === 'bridge') {
    addStatic(world, 0, GROUND_Y, 520, GROUND_Y);
    addStatic(world, 780, GROUND_Y, 1280, GROUND_Y);
    // The pit floor, so anything that falls in lands somewhere visible.
    addStatic(world, 520, 786, 780, 786);
    // Gentle ramps onto the bridge deck, so the cart's wheels roll up onto a
    // plank instead of smacking into its end and flipping the cart.
    addStatic(world, 470, GROUND_Y, 520, GROUND_Y - 16);
    addStatic(world, 780, GROUND_Y - 16, 830, GROUND_Y);
    // One long plank (300) spans the 260-wide gap; the player has 12 planks
    // and may also pin joints or build a fancier bridge.
    state.planksLeft = 12;
    state.cannon = null;
    state.flagX = 1010;
  } else {
    addStatic(world, 0, GROUND_Y, 1280, GROUND_Y);
    buildCastle(world, 800, GROUND_Y, random);
    // Crane with a wrecking ball on a chain, top left.
    const craneBall = makeWreckingBall(world, 300, 330);
    state.crane = { x: 210, y: 120, ball: craneBall };
    state.cannon = { x: 110, y: GROUND_Y - 26, angle: -0.42 };
    state.ballsLeft = Infinity;
  }
  return state;
}

// The wrecking ball hangs from the crane on a short chain of rope sticks.
export function makeWreckingBall(world, x, y) {
  const bodyId = world.nextBodyId;
  const anchor = addPoint(world, 300, 124, { invMass: 0, body: bodyId, radius: 2 });
  const link1 = addPoint(world, 300, 190, { invMass: 0.9, body: bodyId, radius: 3 });
  const link2 = addPoint(world, 300, 256, { invMass: 0.9, body: bodyId, radius: 3 });
  const ball = addCircle(world, x, y, 34, { mat: 'metal', body: bodyId, restitution: 0.2, invMass: 0.25 });
  const ballPoint = world.circles[ball].p;
  const s1 = addStick(world, anchor, link1, { mat: 'rope', body: bodyId, breakStrain: 0.9, thick: 3 });
  const s2 = addStick(world, link1, link2, { mat: 'rope', body: bodyId, breakStrain: 0.9, thick: 3 });
  const s3 = addStick(world, link2, ballPoint, { mat: 'rope', body: bodyId, breakStrain: 0.9, thick: 3 });
  const body = addBody(world, 'wrecking', 'metal', [anchor, link1, link2], [s1, s2, s3], [ball], {
    label: 'wrecking ball', score: 0, seed: 0.25,
  });
  body.anchor = anchor;
  return world.points[ballPoint];
}

/** Has this challenge been won? Checked every frame while it is not yet won. */
export function checkWin(world, state) {
  if (state.won) return false;
  if (state.id === 'crown' && state.crown) {
    const c = bodyCentre(world, state.crown);
    const fallen = c.y > GROUND_Y - 30 || Math.abs(c.x - state.crownHome.x) > 130;
    const offPedestal = c.y > state.crownHome.y + 90;
    if (fallen || offPedestal) {
      state.won = true;
      state.winTimer = 0;
      return true;
    }
  }
  if (state.id === 'bridge' && state.cart) {
    const c = bodyCentre(world, state.cart);
    if (c.x > state.flagX) {
      state.won = true;
      state.winTimer = 0;
      return true;
    }
    if (c.y > GROUND_Y + 40) {
      // The cart fell in the gap: it respawns on the left bank, one plank fewer.
      state.cartRolling = false;
      state.message = 'The cart fell in the gap! Build it stronger.';
      state.cart = null;
    }
  }
  return false;
}

/** Stars for a win: 3 for a clean win, fewer when the player spent more. */
export function starsFor(state) {
  if (!state.won) return 0;
  if (state.id === 'crown') return state.ballsLeft >= 2 ? 3 : state.ballsLeft === 1 ? 2 : 1;
  if (state.id === 'bridge') return state.planksLeft >= 6 ? 3 : state.planksLeft >= 3 ? 2 : 1;
  return 0;
}
