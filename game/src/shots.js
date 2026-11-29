// Screenshot scenes: each one plays the real game forward from a fresh world for
// a fixed number of steps, so the frame is what a short game really looks like —
// a tower mid-collapse, a cart halfway across a bridge, a wrecking ball mid-swing.
// The game reads ?shot=name and stages one of these, then raises __shotReady.
import { GROUND_Y, explode } from './physics.js';
import { makePlank } from './parts.js';
import { detonateBomb, plantBombBody } from './tools.js';

const STEP = 1 / 60;

function settle(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) game.tick(STEP);
}

/** Crown Topple, one second in: the cannonball is rolling into the tower's base
 *  just as a bomb goes off inside it, and the whole stack starts to come down. */
function stageCover(game) {
  game.loadChallenge('crown');
  game.setTool('cannon');
  game.fireCannon();
  settle(game, 0.5);
  explode(game.world, 880, GROUND_Y - 160, 190, 26, (stick, x, y) => game.onStickBreak(stick, x, y));
  game.spawnBlast(880, GROUND_Y - 160);
  game.fx.rings.push({ x: 880, y: GROUND_Y - 160, r: 190, life: 0.45, maxLife: 0.45 });
  game.fx.shake = 10;
  game.addScore(250, 920, 420);
  settle(game, 0.35);
  return 'play';
}

/** Bridge Run: one long plank spans the gap and the cart is halfway across it,
 *  wheels on the plank, the flag waiting on the far bank. */
function stageBridge(game) {
  game.loadChallenge('bridge');
  game.setTool('plank');
  makePlank(game.world, 495, 696, 795, 696, 'wood');
  game.challengeState.planksLeft = 11;
  settle(game, 0.4);
  game.rollCart();
  settle(game, 2.1);
  return 'play';
}

/** Free Play: the wrecking ball is swung hard into the castle's left tower,
 *  stone flying, while a bomb pops on the wall. */
function stageFree(game) {
  game.loadChallenge('free');
  game.setTool('grab');
  const ball = game.crane.ball;
  ball.px = ball.x + 7; // fling it right, into the castle
  ball.py = ball.y + 5;
  settle(game, 1.15);
  const bomb = plantBombBody(game.world, 700, GROUND_Y - 120);
  game.bombs.push(bomb);
  bomb.fuse = 0.01;
  settle(game, 0.45);
  game.addScore(120, 700, 480);
  return 'play';
}

/** Free Play, all at once: two bombs inside the castle as the wrecking ball
 *  comes through — the castle mid-collapse, not yet gone. */
function stageBoom(game) {
  game.loadChallenge('free');
  game.setTool('bomb');
  const ball = game.crane.ball;
  ball.px = ball.x + 7;
  ball.py = ball.y + 5;
  const spots = [
    [700, GROUND_Y - 100],
  ];
  for (const [x, y] of spots) {
    const bomb = plantBombBody(game.world, x, y);
    detonateBomb(game, bomb);
  }
  game.addScore(480, 830, 380);
  settle(game, 0.35);
  return 'play';
}

/**
 * Set the game to the named scene (cover, bridge, free or boom; any other name
 * is cover) and return the screen to draw over it.
 */
export function stageShot(name, game) {
  if (name === 'bridge') return stageBridge(game);
  if (name === 'free') return stageFree(game);
  if (name === 'boom') return stageBoom(game);
  return stageCover(game);
}
