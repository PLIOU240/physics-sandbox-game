// Rendering for Topple Town: a painted sky, hills and grass, then every body drawn
// from its live physics points, so a box that tips over really tips on screen.
// Materials get their own texture: wood grain, stone speckle, metal rivets, glass shine.
import { GROUND_Y, MATERIALS, WORLD_HEIGHT, WORLD_WIDTH, bodyCentre } from './physics.js';

/** Clouds drift slowly; their positions come from the game's seeded random. */
export function makeClouds(random, count) {
  const clouds = [];
  for (let i = 0; i < count; i += 1) {
    clouds.push({
      x: random() * WORLD_WIDTH,
      y: 40 + random() * 150,
      s: 0.6 + random() * 0.9,
      v: 4 + random() * 7,
    });
  }
  return clouds;
}

function drawCloud(ctx, c) {
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, 52 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
  ctx.ellipse(c.x - 34 * c.s, c.y + 6 * c.s, 30 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
  ctx.ellipse(c.x + 36 * c.s, c.y + 6 * c.s, 32 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawHills(ctx) {
  ctx.fillStyle = '#a8cf8e';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(220, GROUND_Y - 120, 480, GROUND_Y);
  ctx.quadraticCurveTo(760, GROUND_Y - 150, 1040, GROUND_Y);
  ctx.quadraticCurveTo(1180, GROUND_Y - 60, WORLD_WIDTH, GROUND_Y);
  ctx.lineTo(WORLD_WIDTH, GROUND_Y + 4);
  ctx.lineTo(0, GROUND_Y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8fbf74';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(320, GROUND_Y - 70, 640, GROUND_Y);
  ctx.quadraticCurveTo(960, GROUND_Y - 90, WORLD_WIDTH, GROUND_Y);
  ctx.lineTo(WORLD_WIDTH, GROUND_Y + 4);
  ctx.lineTo(0, GROUND_Y + 4);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx, world) {
  // Dirt and grass under each ground-level static; the gap between two banks
  // is a pit, drawn dark with rocky walls, so the hole reads as a hole.
  const grounds = world.statics.filter((s) => s.y1 === GROUND_Y && s.y2 === GROUND_Y);
  for (const seg of grounds) {
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(seg.x1, GROUND_Y, seg.x2 - seg.x1, WORLD_HEIGHT - GROUND_Y);
    ctx.fillStyle = '#5d3d22';
    for (let x = seg.x1 + 12; x < seg.x2; x += 46) {
      ctx.beginPath();
      ctx.ellipse(x, GROUND_Y + 34, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#5da244';
    ctx.fillRect(seg.x1, GROUND_Y - 6, seg.x2 - seg.x1, 12);
    ctx.fillStyle = '#79bd58';
    ctx.fillRect(seg.x1, GROUND_Y - 6, seg.x2 - seg.x1, 5);
  }
  if (grounds.length > 1) {
    const sorted = [...grounds].sort((a, b) => a.x1 - b.x1);
    for (let i = 0; i < sorted.length - 1; i += 1) {
      const gapL = sorted[i].x2;
      const gapR = sorted[i + 1].x1;
      ctx.fillStyle = '#3d2b18';
      ctx.fillRect(gapL, GROUND_Y, gapR - gapL, WORLD_HEIGHT - GROUND_Y);
      ctx.fillStyle = '#5d3d22';
      ctx.fillRect(gapL, GROUND_Y, 6, WORLD_HEIGHT - GROUND_Y);
      ctx.fillRect(gapR - 6, GROUND_Y, 6, WORLD_HEIGHT - GROUND_Y);
    }
  }
  // Static platforms the challenges add (the pit floor) get a stone cap.
  for (const seg of world.statics) {
    if (seg.y1 === GROUND_Y && seg.y2 === GROUND_Y) continue; // the ground itself
    ctx.strokeStyle = '#9aa0a8';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
    ctx.strokeStyle = '#c6ccd2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1 - 3);
    ctx.lineTo(seg.x2, seg.y2 - 3);
    ctx.stroke();
  }
}

function speckles(ctx, x, y, w, h, seed, color, n) {
  ctx.fillStyle = color;
  let s = seed * 10000 + 7;
  for (let i = 0; i < n; i += 1) {
    s = (s * 16807) % 2147483647;
    const px = x + ((s / 2147483647) * w);
    s = (s * 16807) % 2147483647;
    const py = y + ((s / 2147483647) * h);
    ctx.fillRect(px, py, 2.5, 2.5);
  }
}

function drawBoxBody(ctx, world, body) {
  // A body that has come apart is debris, not a box: drawing its quad would
  // stretch it across the screen. Its points live on as invisible rubble
  // until the particles and the pieces around it tell the story instead.
  if (body.broken) return;
  const pts = body.points.map((i) => world.points[i]);
  if (pts.some((p) => p.dead)) return;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  if (Math.max(...xs) - Math.min(...xs) > 300 || Math.max(...ys) - Math.min(...ys) > 300) return;
  const mat = MATERIALS[body.mat];
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = mat.color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = mat.dark;
  ctx.stroke();
  // Texture inside the quad, clipped to it.
  ctx.save();
  ctx.clip();
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  if (body.mat === 'wood') {
    ctx.strokeStyle = 'rgba(122,84,36,0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i += 1) {
      const yy = minY + ((i + 1) * h) / 4;
      ctx.beginPath();
      ctx.moveTo(minX + 3, yy);
      ctx.lineTo(minX + w - 3, yy + (body.seed - 0.5) * 6);
      ctx.stroke();
    }
  } else if (body.mat === 'stone' || body.mat === 'metal') {
    speckles(ctx, minX, minY, w, h, body.seed, 'rgba(0,0,0,0.16)', 10);
    if (body.mat === 'metal') {
      ctx.fillStyle = mat.light;
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (body.mat === 'glass') {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(minX + w * 0.2, minY + h * 0.8);
    ctx.lineTo(minX + w * 0.45, minY + h * 0.2);
    ctx.stroke();
  } else if (body.mat === 'gold') {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const c = bodyCentre(world, body);
    ctx.fillText('♛', c.x, c.y + 1);
  }
  ctx.restore();
  if (body.label === 'crown') {
    const c = bodyCentre(world, body);
    ctx.strokeStyle = 'rgba(255,217,122,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 34 + Math.sin(world.time * 3) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawPlankBody(ctx, world, body) {
  const stick = world.sticks[body.sticks[0]];
  if (!stick || stick.dead) return; // a snapped plank is debris, not a plank
  const a = world.points[body.points[0]];
  const b = world.points[body.points[1]];
  if (!a || !b || a.dead || b.dead) return;
  const rest = stick.rest || 1;
  if (Math.hypot(b.x - a.x, b.y - a.y) > rest * 1.6) return;
  const mat = MATERIALS[body.mat];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const half = 7;
  ctx.beginPath();
  ctx.moveTo(a.x + nx * half, a.y + ny * half);
  ctx.lineTo(b.x + nx * half, b.y + ny * half);
  ctx.lineTo(b.x - nx * half, b.y - ny * half);
  ctx.lineTo(a.x - nx * half, a.y - ny * half);
  ctx.closePath();
  ctx.fillStyle = mat.color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = mat.dark;
  ctx.stroke();
  ctx.strokeStyle = mat.light;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x + nx * 2, a.y + ny * 2);
  ctx.lineTo(b.x + nx * 2, b.y + ny * 2);
  ctx.stroke();
}

function drawBallBody(ctx, world, body) {
  const c = world.circles[body.circles[0]];
  if (!c || c.dead) return;
  const p = world.points[c.p];
  const mat = MATERIALS[body.mat];
  const grad = ctx.createRadialGradient(p.x - c.r * 0.35, p.y - c.r * 0.4, c.r * 0.15, p.x, p.y, c.r);
  grad.addColorStop(0, mat.light);
  grad.addColorStop(0.6, mat.color);
  grad.addColorStop(1, mat.dark);
  ctx.beginPath();
  ctx.arc(p.x, p.y, c.r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = mat.dark;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, c.r * 0.55, Math.PI * 1.15, Math.PI * 1.65);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawCannon(ctx, cannon) {
  if (!cannon) return;
  const { x, y, angle } = cannon;
  ctx.save();
  ctx.translate(x, y);
  // Wooden base.
  ctx.fillStyle = '#7a5230';
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.lineTo(34, 0);
  ctx.lineTo(24, -26);
  ctx.lineTo(-24, -26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5d3d22';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8a5c28';
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  // Barrel, aimed where the mouse points.
  ctx.rotate(angle);
  const grad = ctx.createLinearGradient(0, -13, 0, 13);
  grad.addColorStop(0, '#8b98a8');
  grad.addColorStop(0.5, '#4c5866');
  grad.addColorStop(1, '#2f3844');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(0, -13, 74, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#2f3844';
  ctx.beginPath();
  ctx.arc(74, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#161c22';
  ctx.beginPath();
  ctx.arc(74, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Aim dots: a dotted arc from the muzzle.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const vx = Math.cos(angle);
  const vy = Math.sin(angle);
  for (let i = 1; i <= 7; i += 1) {
    const t = i * 0.32;
    const px = x + 74 * vx + vx * 90 * t;
    const py = y + 74 * vy + vy * 90 * t + 0.5 * 560 * t * t;
    ctx.beginPath();
    ctx.arc(px, py, 4 - i * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCrane(ctx, crane) {
  if (!crane) return;
  const { x, y, ball } = crane;
  ctx.strokeStyle = '#4c5866';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 130, y);
  ctx.lineTo(x + 170, y);
  ctx.stroke();
  ctx.fillStyle = '#37424e';
  ctx.fillRect(x - 138, y - 26, 26, 34);
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CRANE', x - 125, y - 32);
  if (ball) {
    const p = ball;
    ctx.strokeStyle = '#8a6f4d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 90, y + 4);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    const grad = ctx.createRadialGradient(p.x - 12, p.y - 14, 6, p.x, p.y, 34);
    grad.addColorStop(0, '#9aa5b2');
    grad.addColorStop(0.6, '#4c5866');
    grad.addColorStop(1, '#232c35');
    ctx.beginPath();
    ctx.arc(p.x, p.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#232c35';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - 22, p.y - 6);
    ctx.lineTo(p.x - 8, p.y - 20);
    ctx.lineTo(p.x + 10, p.y - 22);
    ctx.stroke();
  }
}

/** Draw the whole scene: sky, world, cannon, crane, particles and floating texts. */
export function renderScene(ctx, game) {
  const { world, fx, clouds, cannon, crane } = game;
  ctx.save();
  if (fx.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.55, '#a8d8f5');
  sky.addColorStop(0.78, '#d8ecf7');
  sky.addColorStop(1, '#eef7e6');
  ctx.fillStyle = sky;
  ctx.fillRect(-20, -20, WORLD_WIDTH + 40, WORLD_HEIGHT + 40);
  // Sun.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 96, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,217,77,0.35)';
  ctx.beginPath();
  ctx.arc(1120, 96, 62, 0, Math.PI * 2);
  ctx.fill();
  for (const c of clouds) drawCloud(ctx, c);
  drawHills(ctx);
  drawGround(ctx, world);
  // The Bridge Run flag on the far bank, waving.
  if (game.challenge?.id === 'bridge' && game.challengeState?.flagX) {
    const fx = game.challengeState.flagX;
    ctx.strokeStyle = '#37424e';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx, GROUND_Y);
    ctx.lineTo(fx, GROUND_Y - 96);
    ctx.stroke();
    const wave = Math.sin(world.time * 5) * 5;
    ctx.fillStyle = '#e2574c';
    ctx.beginPath();
    ctx.moveTo(fx, GROUND_Y - 96);
    ctx.lineTo(fx - 52, GROUND_Y - 82 + wave);
    ctx.lineTo(fx, GROUND_Y - 66);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(fx, GROUND_Y - 96, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bodies, back to front by kind: planks under boxes under balls.
  for (const body of world.bodies) {
    if (body.dead || body.kind === 'plank') continue;
    if (body.kind === 'box' || body.kind === 'crown') drawBoxBody(ctx, world, body);
  }
  for (const body of world.bodies) {
    if (body.dead || body.kind !== 'plank') continue;
    drawPlankBody(ctx, world, body);
  }
  for (const body of world.bodies) {
    if (body.dead) continue;
    if (body.kind === 'ball' || body.kind === 'cannonball' || body.kind === 'cart') {
      if (body.kind === 'cart') {
        drawBoxBody(ctx, world, { ...body, points: body.points.slice(0, 4), mat: 'metal' });
        for (const ci of body.circles) {
          const c = world.circles[ci];
          if (c && !c.dead) drawBallBody(ctx, world, { circles: [ci], mat: 'rubber', seed: body.seed });
        }
      } else {
        drawBallBody(ctx, world, body);
      }
    }
  }
  drawCannon(ctx, cannon);
  drawCrane(ctx, crane);
  // Pinned points wear a little nail.
  for (const p of world.points) {
    if (p.dead || !p.pin) continue;
    ctx.fillStyle = '#37424e';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c6ccd2';
    ctx.beginPath();
    ctx.arc(p.x - 1, p.y - 1, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Particles: dust, debris, fire, smoke.
  for (const pt of fx.particles) {
    const life = pt.life / pt.maxLife;
    ctx.globalAlpha = Math.max(0, life);
    if (pt.type === 'fire') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.5 + life), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.type === 'smoke') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.6 - life * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
  }
  ctx.globalAlpha = 1;
  // Blast rings.
  for (const ring of fx.rings) {
    const life = ring.life / ring.maxLife;
    ctx.strokeStyle = `rgba(255,180,60,${life * 0.9})`;
    ctx.lineWidth = 5 * life + 1;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r * (1 - life * 0.7) + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Floating score popups.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const pop of fx.popups) {
    const life = pop.life / pop.maxLife;
    ctx.globalAlpha = Math.min(1, life * 2);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(40,60,30,0.8)';
    ctx.lineWidth = 4;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.globalAlpha = 1;
  // Ghost preview of the piece about to be placed.
  if (game.ghost) drawGhost(ctx, game.ghost);
  ctx.restore();
}

function drawGhost(ctx, ghost) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = MATERIALS[ghost.mat].color;
  ctx.strokeStyle = MATERIALS[ghost.mat].dark;
  ctx.lineWidth = 2;
  if (ghost.shape === 'box') {
    ctx.fillRect(ghost.x - ghost.w / 2, ghost.y - ghost.h / 2, ghost.w, ghost.h);
    ctx.strokeRect(ghost.x - ghost.w / 2, ghost.y - ghost.h / 2, ghost.w, ghost.h);
  } else if (ghost.shape === 'plank') {
    ctx.save();
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle);
    ctx.fillRect(-ghost.len / 2, -7, ghost.len, 14);
    ctx.strokeRect(-ghost.len / 2, -7, ghost.len, 14);
    ctx.restore();
  } else if (ghost.shape === 'ball') {
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (ghost.shape === 'bomb') {
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#222';
    ctx.fill();
    ctx.strokeStyle = '#f2c14e';
    ctx.beginPath();
    ctx.moveTo(ghost.x, ghost.y - 16);
    ctx.quadraticCurveTo(ghost.x + 8, ghost.y - 26, ghost.x + 14, ghost.y - 22);
    ctx.stroke();
  }
  ctx.restore();
}
