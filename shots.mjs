// Screenshot + interaction test for Topple Town. Serves game/ on a scratch port,
// opens each ?shot= scene from shots.json in headless Chromium, waits for the
// game's own __shotReady flag, and saves a JPEG. Then it plays the real game:
// drags out a box, fires the cannon, switches to Bridge Run and rolls the cart,
// and reports any console or page error it saw.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 8123;
const base = `http://localhost:${PORT}`;
const shots = JSON.parse(readFileSync('shots.json', 'utf8'));

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { stdio: 'pipe' });
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('server did not start')), 10000);
  server.stdout.on('data', () => { clearTimeout(timer); resolve(); });
  server.on('error', reject);
});

const errors = [];
const browser = await chromium.launch();
try {
  for (const s of shots) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`${s.name}: ${m.text()}`);
    });
    page.on('pageerror', (e) => errors.push(`${s.name}: ${e.message}`));
    await page.goto(`${base}/${s.query}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 15000 });
    const screen = await page.evaluate(() => window.__shotScreen);
    await page.screenshot({ path: `screenshots/${s.name}`, type: 'jpeg', quality: 82 });
    console.log('shot', s.name, '-> screen:', screen);
    await page.close();
  }

  // Interaction test: the real game starts, places, fires and switches challenges.
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`play: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`play: ${e.message}`));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  console.log('status on load:', (await page.textContent('#status'))?.trim());
  // Switch to the Box tool and drag out a box on the canvas.
  await page.click('[data-tool="box"]');
  const box = await page.locator('#game').boundingBox();
  await page.mouse.move(box.x + 300, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 380, box.y + 380, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  // Fire the cannon twice with the Cannon tool.
  await page.click('[data-tool="cannon"]');
  await page.mouse.move(box.x + 700, box.y + 300);
  await page.mouse.click(box.x + 700, box.y + 300);
  await page.waitForTimeout(800);
  await page.mouse.click(box.x + 700, box.y + 260);
  await page.waitForTimeout(800);
  console.log('ammo after 2 shots:', (await page.textContent('#ammo'))?.trim());
  console.log('score after firing:', (await page.textContent('#score'))?.trim());
  // Bridge Run: place a plank, roll the cart.
  await page.click('[data-challenge="bridge"]');
  await page.waitForTimeout(400);
  await page.click('[data-tool="plank"]');
  await page.mouse.move(box.x + 560, box.y + 560);
  await page.mouse.down();
  await page.mouse.move(box.x + 700, box.y + 560, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await page.click('#btn-roll');
  await page.waitForTimeout(2500);
  console.log('goal on bridge:', (await page.textContent('#goal'))?.trim());
  // Pause and resume.
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(300);
  console.log('status after P:', (await page.textContent('#status'))?.trim());
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(300);
  console.log('status after resume:', (await page.textContent('#status'))?.trim());
  await page.close();
} finally {
  await browser.close();
  server.kill();
}
console.log('console/page errors:', errors.length ? errors : 'none');
if (errors.length > 0) process.exitCode = 1;
