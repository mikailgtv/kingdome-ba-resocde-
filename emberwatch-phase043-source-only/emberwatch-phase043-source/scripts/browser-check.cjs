// Phase 04.2 "The Infernal Siege" offline Chromium verification & screenshot capture.
const { strict: assert } = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright-core");

const url = pathToFileURL(path.resolve("dist/index.html")).href + "#test";
const out = process.env.SHOTS || "screenshots";
fs.mkdirSync(out, { recursive: true });
const errors = [];
let checks = 0;
function check(cond, label, extra = "") {
  assert.ok(cond, `FAILED: ${label} ${typeof extra === "object" ? JSON.stringify(extra) : extra}`);
  console.log("PASS", label, typeof extra === "object" ? JSON.stringify(extra) : extra);
  checks++;
}

async function launch(touch = false, width = 1280, height = 720) {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const context = await browser.newContext({
    offline: true, viewport: { width, height }, hasTouch: touch, isMobile: touch,
    deviceScaleFactor: touch ? 3 : 1,
  });
  const p = await context.newPage();
  p.on("pageerror", e => errors.push(`pageerror: ${e.message}`));
  p.on("console", m => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  p.on("request", r => { if (/^https?:/.test(r.url())) errors.push(`network: ${r.url()}`); });
  p.setDefaultTimeout(12000);
  await p.goto(url);
  await p.waitForFunction(() => !!window.emberwatch);
  const snap = name => p.screenshot({ path: path.join(out, `${name}.png`), scale: "css" });
  return { browser, p, snap };
}

async function samplePerf(p, label, ms = 3000) {
  const res = await p.evaluate(async durationMs => {
    const g = window.emberwatch;
    const times = [];
    const orig = g.draw;
    g.draw = function () { const t0 = performance.now(); orig.call(g); times.push(performance.now() - t0); };
    const start = performance.now();
    let frames = 0;
    while (performance.now() - start < durationMs) { await new Promise(requestAnimationFrame); frames++; }
    const elapsed = performance.now() - start;
    g.draw = orig;
    times.sort((a, b) => a - b);
    return {
      fps: +(frames * 1000 / elapsed).toFixed(1),
      meanDrawMs: +(times.reduce((s, x) => s + x, 0) / Math.max(1, times.length)).toFixed(2),
      p95DrawMs: +(times[Math.floor(times.length * 0.95)] || 0).toFixed(2),
    };
  }, ms);
  console.log("PERF", label, res);
  return res;
}

(async () => {
  // ── desktop pass ──
  const { browser, p, snap } = await launch(false);
  try {
    await p.waitForTimeout(400);
    const fresh = await p.evaluate(() => ({
      rifts: window.emberwatch.enemies.rifts.view().length,
      dormant: window.emberwatch.enemies.rifts.view().every(r => r.state === "dormant" && r.open < 0.2),
      ancient: window.emberwatch.enemies.rifts.view().some(r => r.size === "ancient" && r.id === "rift_abyss"),
      foes: window.emberwatch.enemies.list.length,
      pop: window.emberwatch.villagers.count(),
    }));
    check(fresh.rifts === 7 && fresh.dormant && fresh.ancient && fresh.foes === 0 && fresh.pop === 2,
      "Seven dormant rifts incl. the Ancient Abyssal, no enemies at start", fresh);

    // Audio unlock + mute
    await p.mouse.click(540, 140);
    await p.waitForFunction(() => window.emberwatch.audio.active);
    const audio = await p.evaluate(async () => {
      const { ctx, node } = window.emberwatch.audio.output;
      const a = ctx.createAnalyser(); a.fftSize = 4096; node.connect(a);
      const d = new Float32Array(4096); let sq = 0, n = 0, pk = 0;
      const end = performance.now() + 700;
      while (performance.now() < end) {
        await new Promise(r => setTimeout(r, 45));
        a.getFloatTimeDomainData(d);
        for (const v of d) { sq += v * v; n++; pk = Math.max(pk, Math.abs(v)); }
      }
      node.disconnect(a);
      return { rms: Math.sqrt(sq / n), peak: pk };
    });
    check(audio.rms > 0.0001 && audio.peak < 1, "Audio unlocked by gesture", audio);
    await p.keyboard.press("m");
    await p.waitForTimeout(700);
    const muted = await p.evaluate(async () => {
      const { ctx, node } = window.emberwatch.audio.output;
      const a = ctx.createAnalyser(); a.fftSize = 4096; node.connect(a);
      const d = new Float32Array(4096); let pk = 0;
      const end = performance.now() + 500;
      while (performance.now() < end) {
        await new Promise(r => setTimeout(r, 45));
        a.getFloatTimeDomainData(d);
        for (const v of d) pk = Math.max(pk, Math.abs(v));
      }
      node.disconnect(a);
      return { peak: pk };
    });
    check(muted.peak < 0.0002, "Mute silences all audio", muted);
    await p.keyboard.press("m");

    // Legacy save migrations via localStorage + reload
    await p.evaluate(() => localStorage.setItem("emberwatch:profile", JSON.stringify({ version: 1, settings: { zoom: 0, volume: 0.4, muted: false, follow: true } })));
    await p.reload();
    await p.waitForFunction(() => !!window.emberwatch);
    check(await p.evaluate(() => window.emberwatch.audio.volume === 0.4 && window.emberwatch.kingdom.level === 1 && window.emberwatch.enemies.rifts.view().length === 7), "Phase 02 save migrates");
    await p.evaluate(() => localStorage.setItem("emberwatch:profile", JSON.stringify({ version: 1, settings: { zoom: 0, volume: 0.55 }, kingdom: { level: 2, coins: 65, collected: ["coin:104"] } })));
    await p.reload();
    await p.waitForFunction(() => window.emberwatch?.kingdom.level === 2);
    check(await p.evaluate(() => window.emberwatch.kingdom.level === 2 && window.emberwatch.kingdom.coins === 65 && window.emberwatch.kingdom.treasures.ids.length === 1), "Phase 03 save migrates with castle + treasure");
    await p.evaluate(() => localStorage.setItem("emberwatch:profile", "{broken!!"));
    await p.reload();
    await p.waitForFunction(() => !!window.emberwatch);
    check(await p.evaluate(() => window.emberwatch.kingdom.level === 1 && window.emberwatch.villagers.count() === 2), "Corrupt save falls back safely");

    // Build a kingdom: castle, walls, towers, guard post, workshop + defenders
    // Storage caps clamp the warehouse, so supplies are topped up as construction proceeds.
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.kingdom.addCoins(900);
      const topUp = () => {
        g.resources.updateCaps(g.kingdom.level, g.buildings.storageLevelsTotal);
        g.resources.deposit("wood", 400);
        g.resources.deposit("stone", 400);
        g.resources.deposit("food", 200);
      };
      topUp();
      g.upgrade();
      topUp();
      g.buildAt("inner_w", "storage");
      g.buildAt("wall_w", "wall"); g.buildAt("wall_e", "wall");
      g.buildAt("tower_w", "archerTower"); g.buildAt("tower_e", "archerTower");
      topUp();
      g.buildAt("guard_e", "guardPost"); g.buildAt("inner_e", "workshop");
      g.buildAt("farm_w", "farm"); g.buildAt("quarry_w", "quarry");
      g.buildAt("lumber_e", "lumber");
      for (let i = 0; i < 60 * 60; i++) { g.buildings.update(1 / 60); g.villagers.update(1 / 60, 10, false, g.buildings, g.resources, []); }
      topUp();
      g.upgradeBuilding("tower_w");
      for (let i = 0; i < 60 * 30; i++) g.buildings.update(1 / 60);
      topUp();
      for (let i = 0; i < 3; i++) g.recruit("archer");
      topUp();
      for (let i = 0; i < 3; i++) g.recruit("guard");
      g.changed();
    });
    const built = await p.evaluate(() => ({
      ops: window.emberwatch.buildings.operational().length,
      archers: window.emberwatch.villagers.count("archer"),
      guards: window.emberwatch.villagers.count("guard"),
    }));
    check(built.ops === 10 && built.archers === 3 && built.guards === 3, "Ten structures, archers and guards recruited", built);

    // ── capture the four rift lifecycle stages + emerging demons ──
    const riftWest = await p.evaluate(() => window.emberwatch.enemies.rifts.byId("rift_w3").x);
    const riftEast = await p.evaluate(() => window.emberwatch.enemies.rifts.byId("rift_e2").x);
    const stage = async (name, hour, camX, prepare) => {
      await p.evaluate(([hour, camX, prepare]) => {
        const g = window.emberwatch;
        g.cycle.hour = hour;
        for (let i = 0; i < 70; i++) g.light.update(g.cycle);
        g.closePanel();
        g.camera.jumpTo(camX);
        g.knight.controller.x = camX - 40;
        g.knight.controller.facing = 1;
        if (prepare) prepare(g);
        for (let i = 0; i < 200; i++) {
          g.villagers.update(1 / 60, hour, g.enemies.active, g.buildings, g.resources, g.enemies.list);
          g.enemies.update(1 / 60, hour, g.kingdom.level, g.knight.x, false, g.buildings, g.villagers);
          g.defense.update(1 / 60, g.enemies);
          g.buildings.update(1 / 60);
        }
      }, [hour, camX, prepare]);
      await p.waitForTimeout(320);
      await snap(name);
    };
    const westX = riftWest, eastX = riftEast;
    await stage("p41-dormant-day", 12.5, westX);
    await stage("p41-awakening-sunset", 17.6, westX);
    await stage("p41-opening-twilight", 18.9, westX);
    await stage("p41-active-night", 22.5, eastX);

    // Demons emerging from the fissure (imp / raider / brute)
    const emergeShot = async (name, kind, frac, hour = 22.6, riftId = "rift_w3") => {
      await p.evaluate(([kind, frac, hour, riftId]) => {
        const g = window.emberwatch;
        g.cycle.hour = hour;
        for (let i = 0; i < 70; i++) g.light.update(g.cycle);
        const rift = g.enemies.rifts.byId(riftId);
        g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
        g.enemies.rifts.designate([riftId]);
        g.enemies.startInvasion(g.kingdom.level);
        g.enemies.spawnQueue.length = 0;
        const spec = { imp: 0.85, raider: 1.15, brute: 1.55 }[kind];
        g.enemies.list.push({
          id: 1, kind, x: rift.x, vx: 0, facing: rift.side === "west" ? 1 : -1, side: rift.side, riftId,
          hp: 999, maxHp: 999, state: "emerge", dead: false, deathAge: 0, hitFlash: 0,
          attackTimer: 1, staggerTimer: 0, animTime: 0.3,
          emergeAge: spec * frac, landingAge: 0, stepTimer: 0, growlTimer: 99,
        });
        g.enemies.rifts.erupt(rift, kind, 0);
        g.camera.jumpTo(rift.x);
        g.closePanel();
      }, [kind, frac, hour, riftId]);
      await p.waitForTimeout(300);
      await snap(name);
    };
    await emergeShot("p41-imp-emerging", "imp", 0.62);
    await emergeShot("p41-raider-emerging", "raider", 0.62);
    await emergeShot("p41-brute-emerging", "brute", 0.72);

    // Multiple rifts attacking the kingdom at night
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.cycle.hour = 23.2;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      g.enemies.rifts.designate(["rift_w1", "rift_w2", "rift_w3"]);
      g.enemies.startInvasion(g.kingdom.level);
      g.enemies.spawnQueue.length = 0;
      const gates = g.enemies.rifts.activeGates();
      gates.forEach((rift, i) => {
        for (const kind of ["imp", "raider"]) {
          g.enemies.list.push({
            id: 500 + i * 2 + (kind === "imp" ? 0 : 1), kind,
            x: rift.x + (kind === "imp" ? -14 : 20), vx: 0,
            facing: 1, side: rift.side, riftId: rift.id,
            hp: 40, maxHp: 40, state: "march", dead: false, deathAge: 0, hitFlash: 0,
            attackTimer: 1, staggerTimer: 0, animTime: i * 1.3,
            emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 99,
          });
        }
      });
      g.knight.controller.x = gates[0].x + 190;
      g.knight.controller.facing = -1;
      g.camera.jumpTo(gates[0].x + 210);
    });
    await p.waitForTimeout(320);
    await snap("p41-multiple-rifts");

    // Measure raid performance before combat clears it
    const raidPerf = await samplePerf(p, "1280x720 active night invasion + audio", 3000);
    check(raidPerf.fps >= 45, "Smooth FPS during active invasion", raidPerf);

    // Knight fighting demons (Royal Strike impact)
    await p.evaluate(() => {
      const g = window.emberwatch;
      const foe = g.enemies.list.find(e => !e.dead);
      if (foe) {
        foe.x = g.knight.x - 26; foe.facing = 1;
        g.knight.combat.cooldown = 0;
        g.knight.controller.facing = -1;
      }
      g.knight.strike("royal");
      g.knight.combat.elapsed = 0.66;
    });
    await p.waitForTimeout(60);
    await snap("p41-knight-combat");

    // Castle under siege
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.cycle.hour = 23.8;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      const wall = g.buildings.atSite("wall_e");
      g.enemies.rifts.designate(["rift_e1", "rift_e2"]);
      g.enemies.startInvasion(g.kingdom.level);
      g.enemies.spawnQueue.length = 0;
      g.enemies.list.push({
        id: 800, kind: "brute", x: g.enemies.rifts.byId("rift_e1").x - 90, vx: 0, facing: -1,
        side: "east", riftId: "rift_e1", hp: 210, maxHp: 215, state: "attack", dead: false,
        deathAge: 0, hitFlash: 0, attackTimer: 0.4, staggerTimer: 0, animTime: 0.2,
        emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 99,
      });
      g.enemies.list.push({
        id: 801, kind: "raider", x: g.enemies.rifts.byId("rift_e1").x - 30, vx: 0, facing: -1,
        side: "east", riftId: "rift_e1", hp: 70, maxHp: 84, state: "march", dead: false,
        deathAge: 0, hitFlash: 0, attackTimer: 0.9, staggerTimer: 0, animTime: 0.8,
        emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 99,
      });
      if (wall) g.buildings.damage(wall, 70);
      g.knight.controller.x = wall.x - 60;
      g.knight.controller.facing = 1;
      g.camera.jumpTo(wall.x - 20);
    });
    await p.waitForTimeout(320);
    await snap("p41-castle-siege");

    // Save mid-invasion, reload, and confirm it resumes without duplicating demons
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.cycle.hour = 22.6;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      g.enemies.rifts.designate(["rift_w1"]);
      g.enemies.day = 1; g.enemies.lastRaidDay = 0;
      g.enemies.startInvasion(g.kingdom.level);
      g.enemies.spawnQueue.length = 0;
      const rift = g.enemies.rifts.byId("rift_w1");
      for (let i = 0; i < 3; i++) {
        g.enemies.list.push({
          id: 900 + i, kind: "imp", x: rift.x + i * 24, vx: 0, facing: 1, side: "west", riftId: rift.id,
          hp: 34, maxHp: 34, state: "march", dead: false, deathAge: 0, hitFlash: 0,
          attackTimer: 1, staggerTimer: 0, animTime: i, emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 99,
        });
      }
      g.enemies.spawned = 3; g.enemies.defeated = 0; g.enemies.waveTotal = 3;
      g.changed();
    });
    const midInv = await p.evaluate(() => ({ live: window.emberwatch.enemies.list.filter(e => !e.dead).length, night: window.emberwatch.enemies.day }));
    await p.reload();
    await p.waitForFunction(() => !!window.emberwatch);
    const resumed = await p.evaluate(() => {
      const g = window.emberwatch;
      return { live: g.enemies.list.filter(e => !e.dead).length, active: g.enemies.active, night: g.enemies.day, rifts: g.enemies.rifts.view().length };
    });
    check(resumed.rifts === 7 && resumed.night === midInv.night && resumed.live === midInv.live && resumed.active,
      "Mid-invasion save resumes without duplicating demons", { before: midInv, after: resumed });

    // Let the invasion resolve, then capture dawn rift closing
    await p.evaluate(() => {
      const g = window.emberwatch;
      for (let i = 0; i < 60 * 240; i++) {
        const remaining = g.enemies.list.filter(e => !e.dead).length + g.enemies.spawnQueue.length;
        if (g.enemies.spawnQueue.length === 0 && remaining === 0) break;
        const foe = g.enemies.list.find(e => !e.dead && Math.abs(e.x - g.knight.x) < 40);
        if (foe && g.knight.combat.cooldown <= 0 && !g.knight.combat.action) {
          g.knight.controller.face(foe.x);
          g.knight.strike("attack");
        }
        g.knight.update(1 / 60, g.enemies);
        g.enemies.update(1 / 60, 22.6, g.kingdom.level, g.knight.x, false, g.buildings, g.villagers);
        g.defense.update(1 / 60, g.enemies);
        g.villagers.update(1 / 60, 22.6, g.enemies.active, g.buildings, g.resources, g.enemies.list);
      }
      g.cycle.hour = 5.6;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      const rift = g.enemies.rifts.byId("rift_e2");
      g.camera.jumpTo(rift.x);
      g.knight.controller.x = rift.x - 40;
      for (let i = 0; i < 200; i++) {
        g.villagers.update(1 / 60, 5.6, false, g.buildings, g.resources, []);
        g.enemies.update(1 / 60, 5.6, g.kingdom.level, g.knight.x, false, g.buildings, g.villagers);
      }
    });
    check(await p.evaluate(() => window.emberwatch.enemies.raidsSurvived >= 1), "Invasion resolved and recorded");
    await p.waitForTimeout(320);
    await snap("p41-closing-dawn");

    // Daytime performance
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.cycle.hour = 10.4;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      g.camera.jumpTo(1600);
    });
    const dayPerf = await samplePerf(p, "1280x720 daytime kingdom + audio", 3000);
    check(dayPerf.fps >= 45, "Smooth FPS in daytime", dayPerf);

    // 1080p performance
    await p.setViewportSize({ width: 1920, height: 1080 });
    await p.waitForTimeout(700);
    const hdPerf = await samplePerf(p, "1920x1080 daytime kingdom + audio", 3000);
    check(hdPerf.fps >= 45, "Smooth FPS at 1080p", hdPerf);

    // ══════════ Phase 04.2: The Infernal Siege ══════════

    // Rifts burn at night: opened fissure, lava glow and pooled particles
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.cycle.hour = 22.6;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      g.enemies.rifts.designate(["rift_w3"]);
      g.enemies.lastRaidDay = g.enemies.day;
      for (let i = 0; i < 240; i++) g.enemies.rifts.update(1 / 60, 22.6, true);
      g.camera.jumpTo(g.enemies.rifts.byId("rift_w3").x);
      g.closePanel();
    });
    const riftNight = await p.evaluate(() => {
      const g = window.emberwatch;
      const rift = g.enemies.rifts.view().find(r => r.id === "rift_w3");
      return {
        open: +rift.open.toFixed(2),
        intensity: +rift.intensity.toFixed(2),
        embers: g.enemies.rifts.particles.ember.length,
        smoke: g.enemies.rifts.particles.smoke.length,
        flames: g.enemies.rifts.particles.flame.length,
      };
    });
    check(riftNight.open > 0.75 && riftNight.intensity > 0.7 && riftNight.embers > 0,
      "Rift burns at night with animated lava and embers", riftNight);
    await p.waitForTimeout(320);
    await snap("p42-rift-night-detail");

    // ══════════ Phase 04.3A: Cinematic Infernal Rifts 2.0 ══════════

    // The Ancient Abyssal Rift never joins ordinary night rotations (boss-only).
    const abyssGates = await p.evaluate(() => {
      const g = window.emberwatch;
      const seen = new Set();
      for (let day = 1; day <= 14; day++) {
        g.enemies.day = day; g.enemies.lastRaidDay = day - 1;
        g.enemies.startInvasion(1);
        for (const gate of g.enemies.rifts.activeGates()) seen.add(gate.id);
        g.enemies.spawnQueue.length = 0; g.enemies.phase = "calm";
      }
      return { abyssInGates: seen.has("rift_abyss"), gateCount: seen.size };
    });
    check(!abyssGates.abyssInGates && abyssGates.gateCount === 6,
      "Ancient Abyssal Rift excluded from ordinary night rotations", abyssGates);

    // Lesser rifts snap open fast; Greater rifts grind open slowly.
    const speeds = await p.evaluate(() => {
      const g = window.emberwatch;
      g.enemies.rifts.restore();
      g.enemies.rifts.designate(["rift_w2", "rift_w3"]);
      for (let i = 0; i < 48; i++) g.enemies.rifts.update(1 / 60, 18.6, false); // 0.8 s of opening
      const view = g.enemies.rifts.view();
      return {
        lesser: +view.find(r => r.id === "rift_w2").open.toFixed(2),
        greater: +view.find(r => r.id === "rift_w3").open.toFixed(2),
      };
    });
    check(speeds.lesser > speeds.greater + 0.05, "Lesser rifts open faster than Greater rifts", speeds);

    // The eleven-stage lifecycle, exercised end to end on one fissure.
    const stagesSeen = await p.evaluate(() => {
      const g = window.emberwatch;
      const seen = [];
      g.enemies.rifts.restore();
      g.enemies.rifts.designate(["rift_w2"]);
      const record = () => {
        const st = g.enemies.rifts.view().find(r => r.id === "rift_w2").stage;
        if (!seen.length || seen[seen.length - 1] !== st) seen.push(st);
      };
      const run = (hour, steps) => {
        for (let i = 0; i < steps; i++) { g.enemies.rifts.update(1 / 60, hour, true); record(); }
      };
      run(12, 60);            // dormant
      run(17.5, 150);         // vibration → crack propagation
      run(18.6, 130);         // partial opening → lava exposure → fire eruption
      g.enemies.rifts.setSpawning(true);
      run(20, 30);            // demon emergence
      g.enemies.rifts.setSpawning(false);
      run(22, 30);            // active invasion
      run(5.0, 150);          // cooling → closing
      run(8, 600);            // recovery → dormant
      return seen;
    });
    const wantStages = ["dormant", "vibration", "crackPropagation", "partialOpening", "lavaExposure",
      "fireEruption", "demonEmergence", "activeInvasion", "cooling", "closing", "recovery"];
    check(wantStages.every(s => stagesSeen.includes(s)),
      "Eleven-stage rift lifecycle traverses every stage", stagesSeen);

    // Fire eruption stage renders fire columns; capture the spectacle.
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.cycle.hour = 19.0;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      g.enemies.rifts.restore();
      g.enemies.rifts.designate(["rift_w3"]);
      for (let i = 0; i < 240; i++) g.enemies.rifts.update(1 / 60, 19.0, false);
      g.camera.jumpTo(g.enemies.rifts.byId("rift_w3").x);
      g.closePanel();
    });
    await p.waitForTimeout(320);
    await snap("p43a-fire-eruption");

    // Force the Ancient Abyssal Rift open for its portrait (rare, boss-night spectacle).
    // The knight stands beside the foreground oak so the tree fades translucent
    // (its alpha drops near the knight) and the abyss stays fully readable.
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.cycle.hour = 22.4;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      g.enemies.rifts.designate(["rift_abyss"]);
      for (let i = 0; i < 60 * 14; i++) g.enemies.rifts.update(1 / 60, 22.4, false);
      g.camera.release();
      g.camera.jumpTo(g.enemies.rifts.byId("rift_abyss").x);
      g.knight.controller.target = null;
      g.knight.controller.x = 268;
      g.knight.controller.facing = -1;
      g.closePanel();
    });
    await p.waitForTimeout(320);
    await snap("p43a-ancient-abyss");

    // Scorched earth persists into the closing stage and heals toward dawn.
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.enemies.rifts.designate(["rift_e2"]);
      for (let i = 0; i < 60 * 10; i++) g.enemies.rifts.update(1 / 60, 22.6, false);
      g.cycle.hour = 5.2;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      for (let i = 0; i < 60 * 6; i++) g.enemies.rifts.update(1 / 60, 5.2, false);
      g.camera.jumpTo(g.enemies.rifts.byId("rift_e2").x);
      g.closePanel();
    });
    const scorchState = await p.evaluate(() => {
      const r = window.emberwatch.enemies.rifts.view().find(r => r.id === "rift_e2");
      return { scorch: +r.scorch.toFixed(2), stage: r.stage };
    });
    check(scorchState.scorch > 0.15 && (scorchState.stage === "cooling" || scorchState.stage === "closing"),
      "Scorched earth persists while the rift cools and closes", scorchState);
    await p.waitForTimeout(320);
    await snap("p43a-scorch-closing");
    // leave a clean state for the remaining checks
    await p.evaluate(() => { window.emberwatch.enemies.rifts.restore(); });

    // Night plan roster: stalkers flank from night 4, the Commander arrives from night 7
    const roster = await p.evaluate(() => {
      const g = window.emberwatch;
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      g.enemies.day = 8; g.enemies.lastRaidDay = 7;
      g.enemies.startInvasion(3);
      // keep one dormant bystander so the invasion does not resolve early
      const keep = (g.enemies.list.push({
        id: 1, kind: "imp", role: null, x: 40, vx: 0, facing: 1, side: "west", riftId: "rift_w1",
        hp: 9999, maxHp: 9999, state: "stagger", dead: false, deathAge: 0, hitFlash: 0,
        attackTimer: 9, staggerTimer: 1e9, animTime: 0, emergeAge: 99, landingAge: 1,
        roarAge: 0, aggroTimer: 0, fled: false, stepTimer: 99, growlTimer: 99,
      }), g.enemies.list[0]);
      const perStage = { awakening: [], assault: [], siege: [] };
      let stage = g.enemies.status.stage;
      for (let i = 0; i < 60 * 40; i++) {
        if (stage && perStage[stage].length === 0) perStage[stage] = g.enemies.spawnQueue.map(q => q.kind);
        g.enemies.spawnQueue.length = 0; // consume the budget without spawning demons
        g.enemies.update(1 / 60, 22.6, 3, g.knight.x, false, g.buildings, g.villagers);
        stage = g.enemies.status.stage;
        if (stage === "siege" && perStage.siege.length) break;
      }
      g.enemies.list.splice(g.enemies.list.indexOf(keep), 1);
      const all = [...perStage.awakening, ...perStage.assault, ...perStage.siege];
      return {
        gates: g.enemies.rifts.activeGates().length,
        perStage: { awakening: perStage.awakening.length, assault: perStage.assault.length, siege: perStage.siege.length },
        stalkers: all.filter(k => k === "stalker").length,
        commanders: all.filter(k => k === "commander").length,
        brutes: all.filter(k => k === "brute").length,
        total: g.enemies.status.total,
      };
    });
    check(roster.gates === 4 && roster.stalkers >= 2 && roster.commanders === 1 &&
      roster.perStage.awakening > 0 && roster.perStage.assault > 0 && roster.perStage.siege > 0,
      "Night 8 plan: four gates, stalkers flank, Commander leads", roster);

    // Cinematic Commander entrance: emerge → roar → landing, with screen shake
    const entrance = await p.evaluate(() => {
      const g = window.emberwatch;
      const cues = [];
      const orig = g.enemies.onSound;
      g.enemies.onSound = c => { cues.push(c); orig(c); };
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      const rift = g.enemies.rifts.byId("rift_w3");
      g.enemies.rifts.designate([rift.id]);
      const before = g.enemies.commanders;
      g.enemies.spawnDemon("commander", rift.id, 0);
      const states = [];
      for (let i = 0; i < 60 * 5; i++) {
        g.enemies.update(1 / 60, 22.6, 3, g.knight.x, false, g.buildings, g.villagers);
        const st = g.enemies.list[0]?.state;
        if (!states.length || states[states.length - 1] !== st) states.push(st);
        if (st === "landing") break;
      }
      g.enemies.onSound = orig;
      return { states, cues, commanders: g.enemies.commanders - before, shake: +g.enemies.rifts.shake.toFixed(2) };
    });
    check(entrance.states.includes("roar") && entrance.commanders === 1 &&
      entrance.cues.includes("commanderRoar"),
      "Commander announces itself with a ground-shaking roar", entrance);
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.camera.jumpTo(g.enemies.list.find(e => e.kind === "commander")?.x ?? g.enemies.rifts.byId("rift_w3").x);
      const c = g.enemies.list.find(e => e.kind === "commander");
      if (c && c.state === "landing") { c.state = "roar"; c.roarAge = 0.45; }
    });
    await p.waitForTimeout(300);
    await snap("p42-commander-roar");

    // Commander aura: nearby demons push harder
    const aura = await p.evaluate(() => {
      const g = window.emberwatch;
      for (const w of g.buildings.operational("wall")) g.buildings.damage(w, 99999);
      // park the defenders out of reach so both imps march freely, then restore them
      const savedX = g.villagers.list.map(v => v.x);
      g.villagers.list.forEach(v => { v.x = g.WORLD ? g.WORLD.width - 60 : 4400; });
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      const mk = (id, kind, x) => g.enemies.list.push({
        id, kind, role: null, x, vx: 0, facing: 1, side: "west", riftId: "rift_w3",
        hp: 999, maxHp: 999, state: "march", dead: false, deathAge: 0, hitFlash: 0,
        attackTimer: 9, staggerTimer: 0, animTime: 0, emergeAge: 99, landingAge: 1,
        roarAge: 0, aggroTimer: 0, fled: false, stepTimer: 99, growlTimer: 99,
      });
      mk(1, "commander", 1000);
      mk(2, "imp", 1040);
      mk(3, "imp", 1400);
      for (let i = 0; i < 60 * 6; i++) {
        g.enemies.update(1 / 60, 22.6, 3, g.knight.x, true, g.buildings, g.villagers);
      }
      const [cmd, near, far] = g.enemies.list;
      g.villagers.list.forEach((v, i) => { v.x = savedX[i]; });
      return {
        nearMoved: +(near.x - 1040).toFixed(1),
        farMoved: +(far.x - 1400).toFixed(1),
        ratio: +((near.x - 1040) / Math.max(1, far.x - 1400)).toFixed(2),
      };
    });
    check(aura.ratio > 1.08 && aura.nearMoved > aura.farMoved, "Commander aura drives nearby demons", aura);

    // Cinder Stalker slips past walls; raiders grind against them
    const flank = await p.evaluate(() => {
      const g = window.emberwatch;
      if (g.buildings.operational("wall").length === 0) g.buildings.repair("wall_w", () => true);
      const wall = g.buildings.operational("wall")[0];
      if (!wall) return { passed: false, reason: "no wall could be raised" };
      // park defenders so the stalker's pathing is driven by the wall alone
      const savedX = g.villagers.list.map(v => v.x);
      g.villagers.list.forEach(v => { v.x = 4400; });
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      const mk = (id, kind) => g.enemies.list.push({
        id, kind, role: null, x: wall.x - 70, vx: 0, facing: 1, side: "west", riftId: "rift_w3",
        hp: 999, maxHp: 999, state: "march", dead: false, deathAge: 0, hitFlash: 0,
        attackTimer: 0.8, staggerTimer: 0, animTime: 0, emergeAge: 99, landingAge: 1,
        roarAge: 0, aggroTimer: 0, fled: false, stepTimer: 99, growlTimer: 99,
      });
      mk(11, "raider"); mk(12, "stalker");
      for (let i = 0; i < 60 * 4; i++) {
        g.enemies.update(1 / 60, 22.6, 3, g.knight.x, true, g.buildings, g.villagers);
        g.buildings.update(1 / 60);
      }
      const raider = g.enemies.list.find(e => e.id === 11);
      const stalker = g.enemies.list.find(e => e.id === 12);
      g.villagers.list.forEach((v, i) => { v.x = savedX[i]; });
      return {
        wallX: wall.x,
        raiderX: raider ? +raider.x.toFixed(1) : "dead",
        raiderState: raider?.state ?? "gone",
        stalkerX: stalker ? +stalker.x.toFixed(1) : "dead",
        passed: stalker ? stalker.x > wall.x : false,
      };
    });
    check(flank.passed && (flank.raiderState === "attack" || flank.raiderX < flank.wallX),
      "Stalker bypasses the wall while raider besieges it", flank);
    await p.evaluate(() => {
      const g = window.emberwatch;
      const stalker = g.enemies.list.find(e => e.kind === "stalker");
      if (stalker) {
        g.enemies.list.length = 0;
        const rift = g.enemies.rifts.byId("rift_w3");
        g.enemies.rifts.designate([rift.id]);
        g.enemies.spawnDemon("stalker", rift.id, 1);
        const s = g.enemies.list[0];
        s.state = "march"; s.emergeAge = 99;
        g.camera.jumpTo(s.x + 30);
        g.knight.controller.x = s.x + 80;
      }
      g.closePanel();
    });
    await p.waitForTimeout(300);
    await snap("p42-stalker-emerging");

    // Demons keep their distance: separation steering prevents stacking
    const spacing = await p.evaluate(() => {
      const g = window.emberwatch;
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      const mk = (id, x) => g.enemies.list.push({
        id, kind: "imp", role: null, x, vx: 0, facing: 1, side: "west", riftId: "rift_w3",
        hp: 999, maxHp: 999, state: "march", dead: false, deathAge: 0, hitFlash: 0,
        attackTimer: 9, staggerTimer: 0, animTime: id, emergeAge: 99, landingAge: 1,
        roarAge: 0, aggroTimer: 0, fled: false, stepTimer: 99, growlTimer: 99,
      });
      mk(21, 300); mk(22, 300.5); mk(23, 301);
      for (let i = 0; i < 60 * 3; i++) g.enemies.update(1 / 60, 22.6, 3, g.knight.x, true, g.buildings, g.villagers);
      const xs = g.enemies.list.map(e => e.x).sort((a, b) => a - b);
      return { gaps: [+ (xs[1] - xs[0]).toFixed(1), +(xs[2] - xs[1]).toFixed(1)] };
    });
    check(spacing.gaps.every(gp => gp > 4), "Collision avoidance keeps demons spaced", spacing);

    // Walls breach with an alert when a brute smashes through
    const breach = await p.evaluate(() => {
      const g = window.emberwatch;
      if (g.buildings.operational("wall").length === 0) g.buildings.repair("wall_e", () => true);
      const wall = g.buildings.operational("wall")[0];
      if (!wall) return { breached: false, reason: "no wall" };
      g.enemies.list.length = 0; g.enemies.spawnQueue.length = 0;
      g.enemies.list.push({
        id: 31, kind: "brute", role: null, x: wall.x - 34, vx: 0, facing: 1, side: "west", riftId: "rift_w3",
        hp: 999, maxHp: 999, state: "march", dead: false, deathAge: 0, hitFlash: 0,
        attackTimer: 0.1, staggerTimer: 0, animTime: 0, emergeAge: 99, landingAge: 1,
        roarAge: 0, aggroTimer: 0, fled: false, stepTimer: 99, growlTimer: 99,
      });
      let breached = false;
      for (let i = 0; i < 60 * 45 && !breached; i++) {
        g.enemies.update(1 / 60, 22.6, 3, g.knight.x, true, g.buildings, g.villagers);
        g.buildings.update(1 / 60);
        if (g.enemies.popups.some(pp => pp.text === "BREACH!")) breached = true;
      }
      return { breached, wallGone: !g.buildings.operational().some(b => b.x === wall.x && b.kind === "wall") };
    });
    check(breach.breached && breach.wallGone, "Wall breach alert fires and the wall falls", breach);
    await p.waitForTimeout(300);
    await snap("p42-breach");

    // Knight combat: heavy blows cost stamina, light chains build a combo, dodge grants i-frames
    const combat = await p.evaluate(() => {
      const g = window.emberwatch;
      const k = g.knight;
      const c = k.combat;
      c.reset();
      const out = {};
      // heavy blow drains stamina
      out.heavy = k.strike("heavy");
      out.staminaAfterHeavy = Math.round(c.stamina);
      c.elapsed = 1; c.action = null;
      // three light attacks chain the combo
      for (let i = 0; i < 3; i++) {
        out.light = k.strike("attack");
        out.comboAfter = c.comboStep;
        c.elapsed = 0.63; c.action = null;
      }
      out.comboFinal = c.comboStep;
      // dodge roll: brief invulnerability + a dash
      const x0 = k.x;
      out.dodged = g.dodge();
      out.dodgeAction = c.action;
      out.invuln = +k.stats.invuln.toFixed(2);
      for (let i = 0; i < 30; i++) k.update(1 / 60, g.enemies);
      out.dashDistance = +Math.abs(k.x - x0).toFixed(1);
      return out;
    });
    check(combat.heavy && combat.staminaAfterHeavy === 75 && combat.comboFinal === 3 &&
      combat.dodged && combat.dodgeAction === "dodge" && combat.invuln >= 0.2 && combat.dashDistance > 20,
      "Heavy, combo finisher and dodge roll all work", combat);
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.cycle.hour = 17.9;
      for (let i = 0; i < 70; i++) g.light.update(g.cycle);
      g.camera.jumpTo(g.knight.x + 20);
      g.closePanel();
    });
    await p.waitForTimeout(300);
    await snap("p42-combat-combo");

    // Commander encounters persist across saves
    await p.evaluate(() => {
      const g = window.emberwatch;
      g.enemies.commanders = 2;
      g.changed();
    });
    await p.reload();
    await p.waitForFunction(() => !!window.emberwatch);
    check(await p.evaluate(() => window.emberwatch.enemies.commanders === 2),
      "Commander encounters persist in the save");
  } finally {
    await browser.close();
  }

  // ── emulated touch pass ──
  const mt = await launch(true, 390, 844);
  try {
    await mt.p.waitForTimeout(400);
    await mt.p.touchscreen.tap(300, 560);
    await mt.p.waitForTimeout(450);
    check(await mt.p.evaluate(() => window.emberwatch.knight.x > 1595), "Touch tap walks the knight");
    await mt.p.getByRole("button", { name: /^Castle level/i }).tap();
    await mt.p.getByRole("tab", { name: /people/i }).tap();
    await mt.p.waitForTimeout(200);
    await mt.snap("p41-mobile");
    await mt.p.getByRole("button", { name: /close castle/i }).tap();
    await mt.p.getByRole("button", { name: /^Sword attack/i }).tap();
    await mt.p.waitForTimeout(180);
    check(await mt.p.evaluate(() => window.emberwatch.knight.animator.clip === "attack"), "Touch sword button attacks");
  } finally {
    await mt.browser.close();
  }

  check(errors.length === 0, "Zero console/page/network errors", errors);
  console.log("ALL PHASE 04.2 BROWSER CHECKS PASSED:", checks);
})().catch(err => { console.error(err, errors); process.exit(1); });
