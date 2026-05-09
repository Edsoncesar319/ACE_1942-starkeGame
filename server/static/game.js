/**
 * Sky Ace 1942 — client game + screens + API (+ bosses, sfx, HUD polish)
 */
(function () {
  "use strict";

  const START_LIVES = 3;
  const BOMB_COOLDOWN_MS = 14000;
  const FIRE_RATE_MS = 135;

  const ALLIED_AIRCRAFT = [
    {
      id: "f4f",
      name: "F4F WILDCAT",
      nation: "USN",
      desc: "Caça naval robusto — azul-acinzentado com roundel US.",
      palette: {
        wingA: "#3d4f62",
        wingB: "#556a82",
        wingC: "#2d3848",
        fusA: "#586d86",
        fusB: "#344558",
        fusC: "#1e2836",
        tip: "#e8b830",
      },
    },
    {
      id: "p40",
      name: "P-40 WARHAWK",
      nation: "USA",
      desc: "Caça terrestre — camo verde/areia e nariz claro.",
      palette: {
        wingA: "#5f6f55",
        wingB: "#3f4b3a",
        wingC: "#243026",
        fusA: "#c7b090",
        fusB: "#7c6a52",
        fusC: "#2a241c",
        tip: "#dfe8a6",
      },
    },
    {
      id: "spit",
      name: "SPITFIRE Mk.V",
      nation: "RAF",
      desc: "Ícone britânico — cinza-azulado com detalhe vermelho.",
      palette: {
        wingA: "#4a5f78",
        wingB: "#3d4f64",
        wingC: "#1e2836",
        fusA: "#7a8fa6",
        fusB: "#3d4f64",
        fusC: "#1a2433",
        tip: "#b01018",
      },
    },
  ];

  function getEquippedAlliedId() {
    const id = localStorage.getItem("sa1942_allied") || "f4f";
    return ALLIED_AIRCRAFT.some((a) => a.id === id) ? id : "f4f";
  }

  function getAlliedById(id) {
    return ALLIED_AIRCRAFT.find((a) => a.id === id) || ALLIED_AIRCRAFT[0];
  }

  /**
   * Campanha multi-etapa: em cada etapa é preciso cumprir a quota de caças inimigos;
   * algumas etapas exigem derrotar um chefão após a quota. Ao concluir a última etapa, vitória.
   * bossIndex: null = sem chefão nesta fase (só inimigos comuns + dificuldade).
   */
  const STAGE_COUNT = 20;

  function stageName(i1) {
    const n = String(i1).padStart(2, "0");
    const names = [
      "PATRULHA",
      "CONVOI",
      "RECIFE",
      "ALVORADA",
      "CANAL",
      "TEMPESTADE",
      "OUTPOST",
      "TRINCHEIRA",
      "HORIZONTE",
      "BLOQUEIO",
    ];
    return `ETAPA ${n} — ${names[(i1 - 1) % names.length]}`;
  }

  function buildCampaignStages() {
    /** @type {{name:string, gruntQuota:number, bossIndex:number|null}[]} */
    const stages = [];
    let bossIx = 0;
    for (let i = 0; i < STAGE_COUNT; i++) {
      const i1 = i + 1;
      const hasBoss = i1 % 4 === 0; // chefão a cada 4 etapas: 4, 8, 12, 16, 20
      const quota = Math.min(28, 8 + i + Math.floor(i / 3)); // cresce gradualmente
      stages.push({
        name: stageName(i1),
        gruntQuota: quota,
        bossIndex: hasBoss ? bossIx++ : null,
      });
    }
    return stages;
  }

  const CAMPAIGN_STAGES = buildCampaignStages();
  const BOSS_COUNT = CAMPAIGN_STAGES.reduce(
    (acc, st) => acc + (st.bossIndex === null || st.bossIndex === undefined ? 0 : 1),
    0
  );

  /** Escudo: cargas que absorvem um acerto cada; regeneração escalonada. */
  const SHIELD_MAX_CHARGES = 3;
  const SHIELD_REGEN_MS = 5600;

  /** Bombas MEGA (tecla B): destroem todos os hostis visíveis; estoque por missão. */
  const START_SUPER_BOMBS = 2;

  /** Reforço aliado (tecla V): wingmen entram e atiram por 5s; cargas por missão. */
  const START_WINGMAN_CALLS = 5;
  const WINGMAN_DURATION_MS = 5000;

  /**
   * Armas em tempo real: evoluem conforme abates (killsReq).
   * pierce = projéteis atravessam 1 alvo extra (nível AP).
   */
  const WEAPON_TIERS = [
    { killsReq: 0, name: ".50 CAL", count: 1, spreadRad: 0, rateMul: 1, pierce: 0, bulletW: 4, bulletH: 14 },
    { killsReq: 5, name: "GEMINADA", count: 2, spreadRad: 0, rateMul: 0.88, pierce: 0, bulletW: 4, bulletH: 14 },
    { killsReq: 10, name: "TRÍADE", count: 3, spreadRad: 0.22, rateMul: 0.78, pierce: 0, bulletW: 4, bulletH: 14 },
    { killsReq: 16, name: "RAJADA ×4", count: 4, spreadRad: 0.32, rateMul: 0.68, pierce: 0, bulletW: 4, bulletH: 13 },
    { killsReq: 22, name: "AP 20mm", count: 5, spreadRad: 0.28, rateMul: 0.52, pierce: 1, bulletW: 5, bulletH: 17 },
  ];

  const AREA_NAMES = [
    "ÁREA 01 — MIDWAY RIDGE",
    "ÁREA 02 — CORAL RUN",
    "ÁREA 03 — TYPHOON FRONT",
  ];

  const $ = (id) => document.getElementById(id);

  const screens = {
    menu: $("screen-menu"),
    game: $("screen-game"),
    result: $("screen-result"),
  };

  const canvas = $("game");
  const ctx = canvas.getContext("2d");

  let hiScoreLocal = Number(localStorage.getItem("sa1942_hiscore") || "0");
  let sfxEnabled = localStorage.getItem("sa1942_mute") !== "1";
  /** @type {AudioContext | null} */
  let audioCtx = null;
  let oceanScroll = 0;
  /** Clarão da MEGA bomba (0–1, decai no `update`) */
  let megaFlash = 0;

  /** @type {{running:boolean,paused:boolean,won:boolean,gameOver:boolean,lives:number,score:number,kills:number,shotsFired:number,shotsHit:number,startMs:number,endMs:number,bombReadyAt:number,spawnAcc:number,bossCleared:boolean[]}} */
  let G = initState();

  function initState() {
    return {
      running: false,
      paused: false,
      won: false,
      gameOver: false,
      lives: START_LIVES,
      score: 0,
      kills: 0,
      shotsFired: 0,
      shotsHit: 0,
      startMs: 0,
      endMs: 0,
      bombReadyAt: 0,
      spawnAcc: 0,
      stageIndex: 0,
      killsInStage: 0,
      stageBossSpawned: false,
      stageBossDefeated: false,
      stageBannerUntil: 0,
      stageBannerText: "",
      bossCleared: Array.from({ length: BOSS_COUNT }, () => false),
      shieldMaxCharges: SHIELD_MAX_CHARGES,
      shieldCharges: SHIELD_MAX_CHARGES,
      shieldNextChargeAt: 0,
      superBombs: START_SUPER_BOMBS,
      wingmanCalls: START_WINGMAN_CALLS,
      wingmanUntil: 0,
      alliedId: getEquippedAlliedId(),
    };
  }

  let player = { x: 240, y: 560, w: 44, h: 52, invuln: 0 };
  let bullets = [];
  let enemies = [];
  let enemyBullets = [];
  let particles = [];
  let stars = [];
  let wingmen = [];
  /** Elementos de fundo (céu 1942) */
  let bgClouds = [];
  let bgFlak = [];
  let bgFormations = [];

  const keys = Object.create(null);

  function audioEnsure() {
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
  }

  function sfxShoot() {
    if (!sfxEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(880, t);
    o.frequency.exponentialRampToValueAtTime(220, t + 0.06);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.08);
  }

  function sfxExplode(big) {
    if (!sfxEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(big ? 120 : 200, t);
    o.frequency.exponentialRampToValueAtTime(40, t + (big ? 0.35 : 0.18));
    g.gain.setValueAtTime(big ? 0.09 : 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 0.4 : 0.22));
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.45);
  }

  function sfxHit() {
    if (!sfxEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(140, t);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.14);
  }

  function sfxBomb() {
    if (!sfxEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(90, t);
    o.frequency.linearRampToValueAtTime(35, t + 0.5);
    g.gain.setValueAtTime(0.1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.58);
  }

  /** Detonação de superfície — MEGA bomba */
  function sfxMegaBomb() {
    if (!sfxEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(45, t);
    o.frequency.exponentialRampToValueAtTime(12, t + 0.65);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.9);
  }

  function sfxShieldAbsorb() {
    if (!sfxEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(220, t + 0.12);
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.16);
  }

  function sfxShieldRecharge() {
    if (!sfxEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(330, t);
    g.gain.setValueAtTime(0.035, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.1);
  }

  function getWeaponTier() {
    let t = WEAPON_TIERS[0];
    for (let i = WEAPON_TIERS.length - 1; i >= 0; i--) {
      if (G.kills >= WEAPON_TIERS[i].killsReq) {
        t = WEAPON_TIERS[i];
        break;
      }
    }
    return t;
  }

  function updateSoundLabel() {
    const el = $("sound-toggle");
    if (!el) return;
    el.textContent = sfxEnabled ? "Som: ligado (tecla M)" : "Som: desligado (tecla M)";
  }

  function toggleSfx() {
    sfxEnabled = !sfxEnabled;
    localStorage.setItem("sa1942_mute", sfxEnabled ? "0" : "1");
    updateSoundLabel();
    audioEnsure();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  }

  function showScreen(name) {
    Object.values(screens).forEach((el) => el.classList.remove("active"));
    screens[name].classList.add("active");
  }

  function resizeCanvas() {
    const wrap = $("game-canvas-wrap");
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    canvas.style.width = rect.width + "px";
    canvas.style.height = rect.height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rnd(a, b) {
    return a + Math.random() * (b - a);
  }

  function initStars() {
    stars = [];
    const w = canvas.clientWidth || 480;
    const h = canvas.clientHeight || 640;
    for (let i = 0; i < 70; i++) {
      stars.push({ x: rnd(0, w), y: rnd(0, h), s: rnd(0.5, 2), sp: rnd(20, 85) });
    }
  }

  function initWarSkyBackground() {
    const w = canvas.clientWidth || 480;
    const h = canvas.clientHeight || 640;
    bgClouds = [];
    bgFlak = [];
    bgFormations = [];
    const bands = 12;
    for (let i = 0; i < bands; i++) {
      bgClouds.push({
        x: rnd(-w * 0.2, w * 1.2),
        y: rnd(-h * 0.2, h * 1.1),
        r: rnd(36, 140),
        a: rnd(0.06, 0.16),
        sp: rnd(4, 16),
        stretch: rnd(1.2, 2.6),
        shade: rnd(0.55, 0.95),
      });
    }
    const nForm = 3;
    for (let i = 0; i < nForm; i++) {
      bgFormations.push({
        x: rnd(0, w),
        y: rnd(-h, h * 0.3),
        sp: rnd(14, 32),
        scale: rnd(0.55, 0.95),
        n: Math.floor(rnd(4, 9)),
        phase: rnd(0, Math.PI * 2),
      });
    }
  }

  function resetGame() {
    G = initState();
    G.running = true;
    G.paused = false;
    G.gameOver = false;
    G.won = false;
    G.lives = START_LIVES;
    G.score = 0;
    G.kills = 0;
    G.shotsFired = 0;
    G.shotsHit = 0;
    G.startMs = performance.now();
    G.endMs = 0;
    G.bombReadyAt = performance.now();
    G.spawnAcc = 0;
    G.stageIndex = 0;
    G.killsInStage = 0;
    G.stageBossSpawned = false;
    G.stageBossDefeated = false;
    const t0 = performance.now();
    G.stageBannerText = CAMPAIGN_STAGES[0]?.name || "";
    G.stageBannerUntil = t0 + 2800;
    G.bossCleared = Array.from({ length: BOSS_COUNT }, () => false);
    G.shieldMaxCharges = SHIELD_MAX_CHARGES;
    G.shieldCharges = SHIELD_MAX_CHARGES;
    G.shieldNextChargeAt = 0;
    G.superBombs = START_SUPER_BOMBS;
    G.wingmanCalls = START_WINGMAN_CALLS;
    G.wingmanUntil = 0;
    player = {
      x: (canvas.clientWidth || 480) / 2 - 22,
      y: (canvas.clientHeight || 640) - 90,
      w: 44,
      h: 52,
      invuln: 0,
    };
    bullets = [];
    enemies = [];
    enemyBullets = [];
    particles = [];
    wingmen = [];
    oceanScroll = 0;
    megaFlash = 0;
    initStars();
    initWarSkyBackground();
    audioEnsure();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    updateHud();
  }

  function callWingmen() {
    const now = performance.now();
    if (!G.running || G.paused || G.gameOver) return;
    if ((G.wingmanCalls || 0) <= 0) return;
    // não empilha (se já ativo, só renova tempo sem gastar carga extra)
    const wasActive = now < (G.wingmanUntil || 0);
    if (!wasActive) G.wingmanCalls--;
    G.wingmanUntil = now + WINGMAN_DURATION_MS;
    if (!wasActive) {
      // cria 2 wingmen em formação
      wingmen = [
        { side: -1, x: player.x - 70, y: (canvas.clientHeight || 640) + 60, nextShot: now + 180 },
        { side: 1, x: player.x + 70, y: (canvas.clientHeight || 640) + 80, nextShot: now + 260 },
      ];
    }
    updateHud();
  }

  function hasBoss() {
    return enemies.some((e) => e.boss);
  }

  function trySpawnStageBoss(now) {
    if (hasBoss()) return;
    const st = currentStage();
    if (!st || st.bossIndex === null || st.bossIndex === undefined) return;
    if (G.stageBossSpawned) return;
    if (G.killsInStage < st.gruntQuota) return;
    spawnBoss(now, st.bossIndex);
    G.stageBossSpawned = true;
    sfxExplode(true);
  }

  function currentStage() {
    return CAMPAIGN_STAGES[Math.min(G.stageIndex, CAMPAIGN_STAGES.length - 1)];
  }

  function spawnBoss(now, bossIndex) {
    const W = canvas.clientWidth || 480;
    const maxHp = Math.min(220, 28 + bossIndex * 18);
    const vx0 = Math.min(140, 64 + bossIndex * 9);
    enemies.push({
      boss: true,
      bossIndex,
      x: W / 2 - 52,
      y: -90,
      w: 104,
      h: 64,
      vx: vx0,
      vy: 42 + bossIndex * 4,
      hp: maxHp,
      maxHp,
      model: "he111",
      seed: Math.random(),
      nextShot: now + 320,
    });
  }

  function spawnEnemy(now) {
    if (hasBoss()) return;
    const W = canvas.clientWidth || 480;
    const tier = Math.min(
      12,
      G.stageIndex * 2 + Math.min(6, Math.floor(G.killsInStage / 3) + Math.floor(G.kills / 30))
    );
    const hp = 1 + (tier % 3);
    const ex = rnd(40, W - 40);
    const model = Math.random() < 0.55 ? "bf109" : "fw190";
    enemies.push({
      boss: false,
      bossIndex: -1,
      x: ex,
      y: -40,
      w: 42,
      h: 30,
      vx: rnd(-35, 35),
      vy: rnd(55, 95 + tier * 8),
      hp,
      maxHp: hp,
      model,
      seed: Math.random(),
      nextShot: now + rnd(400, 1800),
    });
  }

  function explode(x, y, color, n = 10) {
    for (let i = 0; i < n; i++) {
      particles.push({
        x,
        y,
        vx: rnd(-120, 120),
        vy: rnd(-120, 120),
        life: rnd(0.15, 0.45),
        age: 0,
        color,
      });
    }
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  let fireCooldown = 0;

  function tryFire(now) {
    const wt = getWeaponTier();
    const cd = FIRE_RATE_MS * wt.rateMul;
    if (fireCooldown > 0) return;
    fireCooldown = cd;
    sfxShoot();
    const baseSpeed = 455;
    const cx = player.x + player.w / 2;
    const cy = player.y - 10;
    const n = wt.count;
    const spread = wt.spreadRad;
    for (let i = 0; i < n; i++) {
      let ang = 0;
      if (n > 1) ang = -spread + (2 * spread * i) / (n - 1);
      G.shotsFired++;
      bullets.push({
        x: cx,
        y: cy,
        w: wt.bulletW,
        h: wt.bulletH,
        vy: -Math.cos(ang) * baseSpeed,
        vx: Math.sin(ang) * baseSpeed,
        pierce: wt.pierce || 0,
      });
    }
  }

  function bomb() {
    const now = performance.now();
    if (now < G.bombReadyAt || !G.running || G.paused) return;
    G.bombReadyAt = now + BOMB_COOLDOWN_MS;
    sfxBomb();
    enemyBullets.length = 0;
    for (const e of enemies) {
      const dmg = e.boss ? 10 : 3;
      e.hp -= dmg;
      explode(e.x + e.w / 2, e.y + e.h / 2, "#ffb779", e.boss ? 14 : 6);
      if (e.hp <= 0) {
        registerEnemyDestroyed(e);
      }
    }
    enemies = enemies.filter((e) => e.hp > 0);
    explode(player.x + player.w / 2, player.y + player.h / 2, "#fe8f00", 22);
    checkCampaignProgress();
    updateHud();
  }

  /** Super bomba (B): consome 1 do estoque; elimina todos os inimigos e projéteis hostis na tela. */
  function superBomb() {
    if (!G.running || G.paused || G.gameOver) return;
    if ((G.superBombs || 0) <= 0) return;
    G.superBombs--;
    sfxMegaBomb();
    megaFlash = 1;
    enemyBullets.length = 0;
    const snapshot = enemies.slice();
    for (const e of snapshot) {
      explode(e.x + e.w / 2, e.y + e.h / 2, "#fff0d8", e.boss ? 48 : 28);
      registerEnemyDestroyed(e);
    }
    enemies = [];
    explode(player.x + player.w / 2, player.y + player.h / 2, "#fffaf0", 60);
    player.invuln = 0.9;
    checkCampaignProgress();
    updateHud();
  }

  function registerEnemyDestroyed(e) {
    if (e.boss) {
      if (e.bossIndex >= 0 && e.bossIndex < (G.bossCleared?.length || 0)) {
        G.bossCleared[e.bossIndex] = true;
      }
      G.score += 3200 + e.maxHp * 40;
      explode(e.x + e.w / 2, e.y + e.h / 2, "#dfe8a6", 40);
      sfxExplode(true);
      G.stageBossDefeated = true;
      checkCampaignProgress();
      return;
    }
    G.kills++;
    G.killsInStage++;
    G.score += 80 + e.maxHp * 50;
    explode(e.x + e.w / 2, e.y + e.h / 2, "#ffb779", 18);
    sfxExplode(false);
    trySpawnStageBoss(performance.now());
    checkCampaignProgress();
  }

  function damageLife() {
    if (player.invuln > 0 || !G.running || G.gameOver) return;
    G.lives--;
    player.invuln = 2.0;
    sfxHit();
    explode(player.x + player.w / 2, player.y + player.h / 2, "#ffb4ab", 18);
    updateHud();
    if (G.lives <= 0) endGame(false);
  }

  /** Dano ao jogador: primeiro consome cargas de escudo, depois vidas. */
  function tryDamagePlayer() {
    if (player.invuln > 0 || !G.running || G.gameOver) return;
    if (G.shieldCharges > 0) {
      G.shieldCharges--;
      const t = performance.now();
      G.shieldNextChargeAt = t + SHIELD_REGEN_MS;
      sfxShieldAbsorb();
      explode(player.x + player.w / 2, player.y + player.h / 2, "#60d8ff", 14);
      player.invuln = 0.32;
      updateHud();
      return;
    }
    damageLife();
  }

  function checkCampaignProgress() {
    if (!G.running || G.gameOver) return;
    const st = currentStage();
    if (!st) {
      endGame(true);
      return;
    }
    if (G.killsInStage < st.gruntQuota) return;
    const needsBoss = st.bossIndex !== null && st.bossIndex !== undefined;
    if (needsBoss && !G.stageBossDefeated) return;
    advanceCampaignStage();
  }

  function advanceCampaignStage() {
    G.stageIndex++;
    if (G.stageIndex >= CAMPAIGN_STAGES.length) {
      endGame(true);
      return;
    }
    sfxShieldRecharge();
    G.killsInStage = 0;
    G.stageBossSpawned = false;
    G.stageBossDefeated = false;
    enemies.length = 0;
    enemyBullets.length = 0;
    G.score += 500;
    if (G.shieldCharges < G.shieldMaxCharges) G.shieldCharges++;
    else G.superBombs = Math.min(4, (G.superBombs || 0) + 1);
    G.stageBannerText = CAMPAIGN_STAGES[G.stageIndex].name;
    G.stageBannerUntil = performance.now() + 2800;
    player.invuln = 0.55;
    updateHud();
  }

  function endGame(won) {
    if (G.gameOver) return;
    G.running = false;
    G.gameOver = true;
    G.won = won;
    G.endMs = performance.now();
    setTimeout(() => openResult(won), won ? 600 : 900);
  }

  function openResult(won) {
    showScreen("result");
    $("result-title").textContent = won ? "MISSÃO CUMPRIDA" : "MISSÃO FALHOU";
    $("result-sub").textContent = won ? "Retorno à base autorizado." : "STATUS: DOWN";
    const rs = $("result-big-score");
    rs.textContent = String(G.score);
    rs.classList.toggle("fail", !won);
    const sec = ((G.endMs || performance.now()) - G.startMs) / 1000;
    const acc = G.shotsFired > 0 ? Math.round((100 * G.shotsHit) / G.shotsFired) : 0;
    $("result-stats").textContent =
      `Etapas: ${CAMPAIGN_STAGES.length} · Abates: ${G.kills} · Chefões: ${G.bossCleared.filter(Boolean).length}/${BOSS_COUNT} · Precisão: ${acc}% · Tempo: ${fmtTime(sec)}`;
    $("result-toast").textContent = "";
    $("pilot-name").value = localStorage.getItem("sa1942_name") || "ACE";
  }

  function fmtTime(s) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }

  function refreshArmor() {
    const el = $("hud-armor");
    if (!el) return;
    el.innerHTML = "";
    const maxSeg = 6;
    const filled = Math.max(0, Math.ceil((G.lives / START_LIVES) * maxSeg));
    for (let i = 0; i < maxSeg; i++) {
      const s = document.createElement("i");
      if (i >= filled) s.classList.add("dim");
      el.appendChild(s);
    }
  }

  function updateHud() {
    $("hud-lives").textContent = String(Math.max(0, G.lives));
    $("hud-score").textContent = String(G.score);
    const st = currentStage();
    $("hud-kills").textContent = String(G.killsInStage ?? 0);
    $("hud-target").textContent = st ? String(st.gruntQuota) : "—";
    const hst = $("hud-stage");
    if (hst) hst.textContent = `${G.stageIndex + 1}/${CAMPAIGN_STAGES.length}`;
    $("hud-hiscore").textContent = String(Math.max(hiScoreLocal, G.score));
    const now = performance.now();
    const bombTxt =
      now >= G.bombReadyAt ? "PRONTO" : `${Math.ceil((G.bombReadyAt - now) / 1000)}s`;
    $("hud-bomb").textContent = bombTxt;
    const hs = $("hud-shield");
    if (hs) {
      const max = G.shieldMaxCharges || SHIELD_MAX_CHARGES;
      const sc = Math.max(0, G.shieldCharges || 0);
      hs.textContent = "●".repeat(sc) + "○".repeat(max - sc);
    }
    const hw = $("hud-weapon");
    if (hw) hw.textContent = getWeaponTier().name;
    const hsup = $("hud-super");
    if (hsup) {
      const n = G.superBombs ?? 0;
      hsup.textContent = n > 0 ? `×${n}` : "—";
    }
    const hwg = $("hud-wingmen");
    if (hwg) {
      const n = G.wingmanCalls ?? 0;
      const active = performance.now() < (G.wingmanUntil || 0);
      hwg.textContent = n > 0 ? `×${n}${active ? " ATIVO" : ""}` : active ? "ATIVO" : "—";
    }
    const gal = $("game-area-label");
    if (gal) gal.textContent = st ? st.name : AREA_NAMES[0];
    const bh = $("boss-hud");
    if (bh) bh.style.display = hasBoss() ? "block" : "none";
    refreshArmor();
  }

  function pushEnemyBullet(x, y, vy, vx = 0) {
    enemyBullets.push({ x, y, w: 8, h: 8, vy, vx });
  }

  function update(dt, now) {
    oceanScroll = (oceanScroll + dt * 55) % 32;
    if (megaFlash > 0) megaFlash = Math.max(0, megaFlash - dt * 2.6);

    trySpawnStageBoss(now);

    if (!G.running || G.paused) return;

    const W = canvas.clientWidth || 480;
    const H = canvas.clientHeight || 640;

    // Wingmen (reforço aliado) — acompanham o jogador e atiram para cima
    const wingActive = now < (G.wingmanUntil || 0);
    if (!wingActive) {
      wingmen = [];
    } else {
      for (const wm of wingmen) {
        const tx = player.x + player.w / 2 + wm.side * 70;
        const ty = player.y + 18;
        wm.x += (tx - wm.x) * Math.min(1, dt * 6.5);
        wm.y += (ty - wm.y) * Math.min(1, dt * 5.8);
        // dispara em cadência mais lenta que o jogador
        if (now >= wm.nextShot) {
          const bx = wm.x;
          const by = wm.y - 10;
          bullets.push({ x: bx, y: by, w: 4, h: 12, vy: -420, vx: 0, pierce: 0, fromWingman: true });
          wm.nextShot = now + rnd(190, 260);
        }
      }
    }

    // Fundo: nuvens e formações distantes se movem para baixo
    for (const c of bgClouds) {
      c.y += c.sp * dt;
      c.x += Math.sin((now / 1200) + c.y * 0.002) * dt * 6;
      if (c.y - c.r > H + 80) {
        c.y = -c.r - rnd(20, 140);
        c.x = rnd(-W * 0.2, W * 1.2);
      }
    }
    for (const f of bgFormations) {
      f.y += f.sp * dt;
      f.x += Math.sin((now / 1400) + f.phase) * dt * 14;
      if (f.y > H + 120) {
        f.y = rnd(-H * 1.2, -120);
        f.x = rnd(0, W);
        f.n = Math.floor(rnd(4, 10));
        f.scale = rnd(0.5, 0.95);
        f.sp = rnd(14, 34);
        f.phase = rnd(0, Math.PI * 2);
      }
    }
    // Flak (antiaérea) — mais frequente nas etapas finais
    const flakRate = 0.05 + Math.min(0.22, (G.stageIndex || 0) * 0.012);
    if (Math.random() < flakRate * dt) {
      bgFlak.push({
        x: rnd(W * 0.08, W * 0.92),
        y: rnd(H * 0.06, H * 0.55),
        r: rnd(10, 22),
        age: 0,
        life: rnd(1.2, 2.2),
      });
    }
    for (const fb of bgFlak) {
      fb.age += dt;
      fb.r += dt * 22;
    }
    bgFlak = bgFlak.filter((f) => f.age < f.life);

    if (player.invuln > 0) player.invuln -= dt;

    const speed = 268;
    let ix = 0,
      iy = 0;
    if (keys["ArrowLeft"] || keys["a"] || keys["A"]) ix -= 1;
    if (keys["ArrowRight"] || keys["d"] || keys["D"]) ix += 1;
    if (keys["ArrowUp"] || keys["w"] || keys["W"]) iy -= 1;
    if (keys["ArrowDown"] || keys["s"] || keys["S"]) iy += 1;
    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy) || 1;
      player.x += (ix / len) * speed * dt;
      player.y += (iy / len) * speed * dt;
    }
    player.x = Math.max(24, Math.min(W - 24 - player.w, player.x));
    player.y = Math.max(H * 0.35, Math.min(H - player.h - 16, player.y));

    if (keys[" "] || keys["Spacebar"]) tryFire(now);
    fireCooldown = Math.max(0, fireCooldown - dt * 1000);

    let spawnPerSec = 0.52 + Math.min(2.15, G.kills * 0.048);
    if (hasBoss()) spawnPerSec *= 0.22;
    G.spawnAcc += dt * spawnPerSec;
    while (G.spawnAcc >= 1) {
      spawnEnemy(now);
      G.spawnAcc -= 1;
    }

    const tierShootBonus = Math.min(800, G.kills * 12);

    if (G.shieldCharges < G.shieldMaxCharges && G.shieldNextChargeAt > 0 && now >= G.shieldNextChargeAt) {
      G.shieldCharges++;
      sfxShieldRecharge();
      G.shieldNextChargeAt =
        G.shieldCharges < G.shieldMaxCharges ? now + SHIELD_REGEN_MS : 0;
      updateHud();
    }

    for (const b of bullets) {
      b.y += b.vy * dt;
      b.x += (b.vx || 0) * dt;
    }
    bullets = bullets.filter((b) => b.y > -30 && b.x > -40 && b.x < W + 40);

    for (const e of enemies) {
      if (e.boss) {
        e.x += e.vx * dt;
        const pad = 20;
        if (e.x < pad || e.x > W - e.w - pad) e.vx *= -1;
        // Chefão entra pelo topo e avança para baixo até uma faixa de combate
        const desiredY = Math.min(H * 0.28, 78 + e.bossIndex * 10);
        if (e.y < desiredY) {
          e.y += e.vy * dt;
        } else {
          e.y = desiredY + Math.sin(now / (360 + e.bossIndex * 100)) * 22;
        }
        if (now >= e.nextShot) {
          const baseX = e.x + e.w / 2 - 4;
          const baseY = e.y + e.h - 4;
          pushEnemyBullet(baseX - 18, baseY, rnd(160, 210), rnd(-25, 25));
          pushEnemyBullet(baseX, baseY, rnd(175, 235), rnd(-18, 18));
          pushEnemyBullet(baseX + 18, baseY, rnd(160, 210), rnd(-25, 25));
          e.nextShot = now + rnd(320, 520) - Math.min(160, tierShootBonus * 0.25);
        }
      } else {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.x < 20 || e.x > W - e.w - 20) e.vx *= -1;
        if (now >= e.nextShot) {
          pushEnemyBullet(e.x + e.w / 2 - 4, e.y + e.h, rnd(140, 220), 0);
          e.nextShot = now + rnd(500, 2200) - tierShootBonus;
        }
      }
    }

    enemies = enemies.filter((e) => {
      if (e.boss) return e.hp > 0;
      if (e.y > H + 60) return false;
      return true;
    });

    for (const eb of enemyBullets) {
      eb.y += eb.vy * dt;
      eb.x += (eb.vx || 0) * dt;
    }
    enemyBullets = enemyBullets.filter((b) => b.y < H + 40 && b.x > -20 && b.x < W + 20);

    const pb = { x: player.x + 6, y: player.y + 10, w: player.w - 12, h: player.h - 14 };

    for (const eb of enemyBullets) {
      if (player.invuln <= 0 && rectsOverlap(pb, eb)) {
        eb.y = H + 99;
        tryDamagePlayer();
      }
    }

    for (const e of enemies) {
      if (player.invuln <= 0 && rectsOverlap(pb, e)) {
        tryDamagePlayer();
        if (!e.boss && e.hp > 0) {
          registerEnemyDestroyed(e);
          e.hp = 0;
        }
      }
    }
    enemies = enemies.filter((e) => e.hp > 0);

    outer: for (const b of bullets) {
      const bb = { x: b.x - b.w / 2, y: b.y, w: b.w, h: b.h };
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        if (rectsOverlap(bb, e)) {
          e.hp--;
          G.shotsHit++;
          explode(e.x + e.w / 2, e.y + e.h / 2, "#dfe8a6", e.boss ? 10 : 5);
          if (e.hp <= 0) {
            registerEnemyDestroyed(e);
            checkCampaignProgress();
          }
          const pr = b.pierce || 0;
          if (pr > 0) {
            b.pierce = pr - 1;
            b.y -= 22;
          } else {
            b.y = -99;
          }
          continue outer;
        }
      }
    }

    enemies = enemies.filter((e) => e.hp > 0);

    for (const p of particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 40 * dt;
    }
    particles = particles.filter((p) => p.age < p.life);

    for (const s of stars) {
      s.y += s.sp * dt;
      if (s.y > H) {
        s.y = 0;
        s.x = rnd(0, W);
      }
    }

    if (G.score > hiScoreLocal) {
      hiScoreLocal = G.score;
      localStorage.setItem("sa1942_hiscore", String(hiScoreLocal));
    }
    updateHud();
  }

  function drawOceanGrid(W, H) {
    ctx.save();
    ctx.strokeStyle = "rgba(30,52,93,0.45)";
    ctx.lineWidth = 1;
    const step = 36;
    const off = oceanScroll;
    for (let x = -step; x < W + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + (off % step), 0);
      ctx.lineTo(x + (off % step), H);
      ctx.stroke();
    }
    for (let y = -step; y < H + step; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + (off % step));
      ctx.lineTo(W, y + (off % step));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWarSkyBackground(W, H, now) {
    // Dia → crepúsculo/noite conforme a campanha avança
    const t = Math.min(1, Math.max(0, (G.stageIndex || 0) / (STAGE_COUNT - 1)));
    const night = Math.max(0, (t - 0.55) / 0.45);

    // Céu base (gradiente)
    const top = { r: 190, g: 216, b: 245 };
    const mid = { r: 122, g: 154, b: 205 };
    const bot = { r: 18, g: 38, b: 78 };
    const nTop = { r: 16, g: 22, b: 44 };
    const nMid = { r: 10, g: 18, b: 40 };
    const nBot = { r: 2, g: 10, b: 28 };
    const lerp = (a, b, k) => a + (b - a) * k;
    const mix = (c1, c2, k) => ({
      r: Math.round(lerp(c1.r, c2.r, k)),
      g: Math.round(lerp(c1.g, c2.g, k)),
      b: Math.round(lerp(c1.b, c2.b, k)),
    });
    const cTop = mix(top, nTop, night);
    const cMid = mix(mid, nMid, night);
    const cBot = mix(bot, nBot, night);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `rgb(${cTop.r},${cTop.g},${cTop.b})`);
    sky.addColorStop(0.45, `rgb(${cMid.r},${cMid.g},${cMid.b})`);
    sky.addColorStop(1, `rgb(${cBot.r},${cBot.g},${cBot.b})`);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Estrelas (mais visíveis na noite)
    if (night > 0.02) {
      for (const s of stars) {
        ctx.fillStyle = `rgba(216,226,255,${(0.06 + s.s * 0.06) * night})`;
        ctx.fillRect(s.x, s.y, s.s, s.s * 3);
      }
    }

    // Holofotes (noite): cones suaves que varrem o céu
    if (night > 0.12) {
      const beams = 2 + (night > 0.6 ? 1 : 0);
      for (let i = 0; i < beams; i++) {
        const bx = (W * (0.2 + 0.35 * i)) + Math.sin(now / (1300 + i * 220)) * W * 0.18;
        const by = H * 0.88;
        const ang = -Math.PI / 2 + Math.sin(now / (1600 + i * 260)) * 0.28;
        const len = H * 0.95;
        const spread = 0.22 + i * 0.04;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang);
        const g = ctx.createLinearGradient(0, 0, 0, -len);
        g.addColorStop(0, `rgba(240,250,255,${0.0})`);
        g.addColorStop(0.25, `rgba(240,250,255,${0.05 * night})`);
        g.addColorStop(1, `rgba(240,250,255,${0.0})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-W * spread, -len);
        ctx.lineTo(W * spread, -len);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Nuvens (camadas)
    ctx.save();
    for (const c of bgClouds) {
      const a = c.a * (1 - night * 0.55);
      const rr = c.r;
      const x = c.x;
      const y = c.y;
      const g = ctx.createRadialGradient(x - rr * 0.25, y - rr * 0.12, 0, x, y, rr);
      const shade = c.shade;
      g.addColorStop(0, `rgba(255,255,255,${a * shade})`);
      g.addColorStop(0.55, `rgba(255,255,255,${a * 0.35})`);
      g.addColorStop(1, `rgba(255,255,255,0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rr * c.stretch, rr, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Haze/fumaça distante no horizonte
    ctx.save();
    const haze = ctx.createLinearGradient(0, H * 0.45, 0, H);
    haze.addColorStop(0, `rgba(0,0,0,0)`);
    haze.addColorStop(1, `rgba(10,10,12,${0.22 + 0.22 * night})`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // Flak: explosões antiaéreas (nuvens negras)
    for (const f of bgFlak) {
      const t2 = f.age / f.life;
      const a2 = (1 - t2) * (0.55 + 0.25 * night);
      const rg = ctx.createRadialGradient(f.x - f.r * 0.2, f.y - f.r * 0.2, 0, f.x, f.y, f.r * 1.35);
      rg.addColorStop(0, `rgba(20,20,22,${a2})`);
      rg.addColorStop(0.5, `rgba(10,10,12,${a2 * 0.55})`);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 1.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Formações distantes (silhuetas) — esquadrilhas protegendo bombardeiros
    ctx.save();
    ctx.globalAlpha = 0.18 + 0.12 * night;
    ctx.fillStyle = "rgba(0,0,0,0.85)";
    for (const f of bgFormations) {
      const sp = Math.sin(now / 900 + f.phase) * 0.6;
      for (let i = 0; i < f.n; i++) {
        const ox = (i - (f.n - 1) / 2) * 18 * f.scale + sp * 6;
        const oy = (i % 2) * 8 * f.scale;
        const px = f.x + ox;
        const py = f.y + oy;
        // mini-silhueta (avião visto de cima)
        const sw = 10 * f.scale;
        const sh = 14 * f.scale;
        ctx.beginPath();
        ctx.moveTo(px, py - sh * 0.55);
        ctx.lineTo(px + sw * 0.3, py - sh * 0.15);
        ctx.lineTo(px + sw, py);
        ctx.lineTo(px + sw * 0.25, py + sh * 0.08);
        ctx.lineTo(px + sw * 0.15, py + sh * 0.55);
        ctx.lineTo(px - sw * 0.15, py + sh * 0.55);
        ctx.lineTo(px - sw * 0.25, py + sh * 0.08);
        ctx.lineTo(px - sw, py);
        ctx.lineTo(px - sw * 0.3, py - sh * 0.15);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Retângulo com cantos arredondados (fallback se roundRect não existir) */
  function pathRoundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /** Projetada no solo — sensação de altitude */
  function drawGroundShadow(ctx, cx, cy, rx, ry, alpha = 0.28) {
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(0.55, `rgba(0,0,0,${alpha * 0.45})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Estrela 5 pontas (insígnia USN) */
  function pathFivePointStar(ctx, cx, cy, outerR, innerR) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI * 2 * i) / 10 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /** Roundel US Navy ~1942: círculo azul + estrela branca */
  function drawUSNStarRoundel(ctx, cx, cy, R) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, 0, cx, cy, R);
    g.addColorStop(0, "#5a6f9a");
    g.addColorStop(0.7, "#2a3d6a");
    g.addColorStop(1, "#1a2848");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#f4f6fb";
    pathFivePointStar(ctx, cx, cy, R * 0.58, R * 0.24);
    ctx.fill();
    ctx.restore();
  }

  /** Hinomaru (sol nascente) — aviação imperial japonesa */
  function drawIJNHinomaru(ctx, cx, cy, R) {
    ctx.save();
    const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.1, cx, cy, R);
    g.addColorStop(0, "#f06050");
    g.addColorStop(0.75, "#b01018");
    g.addColorStop(1, "#600810");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 0.75;
    ctx.stroke();
    ctx.restore();
  }

  /** Cruz Balkenkreuz simplificada (sem símbolos proibidos) */
  function drawBalkenkreuz(ctx, cx, cy, s, alpha = 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = alpha;
    const w = s;
    const t = Math.max(1, s * 0.22);
    // base branca
    ctx.fillStyle = "rgba(245,248,255,0.9)";
    ctx.fillRect(-w / 2, -t / 2, w, t);
    ctx.fillRect(-t / 2, -w / 2, t, w);
    // miolo preto
    ctx.fillStyle = "rgba(0,0,0,0.9)";
    const t2 = Math.max(1, t * 0.55);
    ctx.fillRect(-w / 2, -t2 / 2, w, t2);
    ctx.fillRect(-t2 / 2, -w / 2, t2, w);
    ctx.restore();
  }

  function drawLuftwaffeCamo(ctx, x, y, w, h, seed, strength = 0.35) {
    // manchas suaves (determinísticas) por "seed"
    const s = Math.floor((seed || 0) * 1e6) || 1;
    const rnd1 = (k) => {
      // LCG simples
      let v = (s ^ (k * 1103515245)) >>> 0;
      v = (v * 1664525 + 1013904223) >>> 0;
      return (v & 0xffff) / 0xffff;
    };
    ctx.save();
    ctx.globalAlpha = strength;
    for (let i = 0; i < 7; i++) {
      const rx = x + rnd1(i + 1) * w;
      const ry = y + rnd1(i + 9) * h;
      const rr = (0.08 + rnd1(i + 17) * 0.16) * Math.min(w, h);
      const g = ctx.createRadialGradient(rx - rr * 0.25, ry - rr * 0.25, 0, rx, ry, rr);
      g.addColorStop(0, "rgba(0,0,0,0.55)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Disco de hélice visto de frente / trás */
  function drawPropellerDisc(ctx, cx, cy, radius, phase) {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.08 * Math.sin(phase);
    const g = ctx.createRadialGradient(cx - radius * 0.2, cy - radius * 0.2, 0, cx, cy, radius);
    g.addColorStop(0, "rgba(200,210,220,0.5)");
    g.addColorStop(0.6, "rgba(120,130,145,0.25)");
    g.addColorStop(1, "rgba(80,90,100,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius, radius * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const a = phase + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Inimigo — inspirado em caça leve IJN (asas longas, hinomaru), vista superior */
  function drawEnemyFighter3d(ctx, e) {
    const { x, y, w, h } = e;
    const mx = x + w / 2;
    const bodyH = h - 10;
    const phase = performance.now() / 38;
    drawGroundShadow(ctx, mx, y + bodyH + 4, w * 0.5, 10, 0.32);

    ctx.save();
    // Caças Luftwaffe (referência: Bf 109 / Fw 190) — camuflagem cinza com acento vermelho
    const wingG = ctx.createLinearGradient(x, y + bodyH * 0.35, x, y + bodyH * 0.9);
    wingG.addColorStop(0, "#cfd6df");
    wingG.addColorStop(0.45, "#88929e");
    wingG.addColorStop(1, "#2a2f36");
    ctx.fillStyle = wingG;

    const model = e.model || "bf109";
    ctx.beginPath();
    if (model === "fw190") {
      // asa mais larga/curta
      ctx.moveTo(x + w * 0.06, y + bodyH * 0.42);
      ctx.lineTo(x + w * 0.94, y + bodyH * 0.42);
      ctx.lineTo(x + w * 0.88, y + bodyH * 0.90);
      ctx.lineTo(x + w * 0.12, y + bodyH * 0.90);
    } else {
      // Bf 109 mais estreito/alongado
      ctx.moveTo(x + w * 0.03, y + bodyH * 0.40);
      ctx.lineTo(x + w * 0.97, y + bodyH * 0.40);
      ctx.lineTo(x + w * 0.93, y + bodyH * 0.88);
      ctx.lineTo(x + w * 0.07, y + bodyH * 0.88);
    }
    ctx.closePath();
    ctx.fill();
    drawLuftwaffeCamo(ctx, x, y + bodyH * 0.38, w, bodyH * 0.58, e.seed, 0.28);
    ctx.strokeStyle = "rgba(230,235,255,0.18)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Cruz nas asas (sem símbolos proibidos)
    drawBalkenkreuz(ctx, x + w * 0.26, y + bodyH * 0.62, w * 0.14, 0.9);
    drawBalkenkreuz(ctx, x + w * 0.74, y + bodyH * 0.62, w * 0.14, 0.9);

    // Fuselagem estreita — tanque de combustível sob nariz (tom mais claro)
    const fx = x + w * 0.32;
    const fw = w * 0.36;
    const fusG = ctx.createLinearGradient(mx, y, mx + 2, y + bodyH);
    fusG.addColorStop(0, "#eef2f7");
    fusG.addColorStop(0.35, "#9aa3ad");
    fusG.addColorStop(0.75, "#3a414a");
    fusG.addColorStop(1, "#15181e");
    ctx.fillStyle = fusG;
    ctx.beginPath();
    ctx.moveTo(mx, y + 3);
    ctx.quadraticCurveTo(fx + fw, y + bodyH * 0.52, mx, y + bodyH * 0.92);
    ctx.quadraticCurveTo(fx, y + bodyH * 0.52, mx, y + 3);
    ctx.fill();
    drawLuftwaffeCamo(ctx, x + w * 0.30, y + bodyH * 0.18, w * 0.40, bodyH * 0.72, (e.seed || 0) * 1.3, 0.22);

    // Cruz na fuselagem (estilo das fotos)
    drawBalkenkreuz(ctx, mx, y + bodyH * 0.62, w * 0.18, 0.95);

    // Capô motor + hélice (nariz)
    // bico vermelho (bem visível / "inimigo")
    ctx.fillStyle = "#b01018";
    ctx.beginPath();
    ctx.ellipse(mx, y + bodyH * 0.18, w * 0.12, bodyH * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    drawPropellerDisc(ctx, mx, y + bodyH * 0.16, w * 0.13, phase);

    // Cockpit bolha
    const cg = ctx.createRadialGradient(mx - 2, y + bodyH * 0.32, 0, mx, y + bodyH * 0.34, w * 0.14);
    cg.addColorStop(0, "rgba(220,235,255,0.9)");
    cg.addColorStop(0.55, "rgba(120,150,170,0.35)");
    cg.addColorStop(1, "rgba(10,14,18,0.95)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(mx, y + bodyH * 0.34, w * 0.1, bodyH * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deriva / cauda alta (silhueta Zero)
    ctx.fillStyle = "#1a1e25";
    ctx.beginPath();
    ctx.moveTo(mx - 5, y + bodyH * 0.86);
    ctx.lineTo(mx, y + h - 1);
    ctx.lineTo(mx + 5, y + bodyH * 0.86);
    ctx.closePath();
    ctx.fill();

    if (e.maxHp > 1) {
      const hpw = w * (e.hp / e.maxHp);
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(x, y - 7, w, 5);
      const hpg = ctx.createLinearGradient(x, 0, x + hpw, 0);
      hpg.addColorStop(0, "#ffb4ab");
      hpg.addColorStop(1, "#b01018");
      ctx.fillStyle = hpg;
      ctx.fillRect(x, y - 7, hpw, 4);
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      ctx.strokeRect(x, y - 7, w, 4);
    }
    ctx.restore();
  }

  /** Boss — bombardeiro bimotor (estética G4M / pesado IJN), vista superior */
  function drawBossAircraft3d(ctx, e) {
    const { x, y, w, h } = e;
    const mx = x + w / 2;
    const phase = performance.now() / 55;
    drawGroundShadow(ctx, mx, y + h + 6, w * 0.58, 15, 0.42);

    ctx.save();
    // He 111 (referência): bombardeiro bimotor, escuro/grafite com cruzes
    const wingG = ctx.createLinearGradient(x - 10, y, x + w + 10, y + h);
    wingG.addColorStop(0, "#2c3038");
    wingG.addColorStop(0.35, "#151820");
    wingG.addColorStop(0.7, "#0b0c12");
    wingG.addColorStop(1, "#05060a");
    ctx.fillStyle = wingG;
    ctx.beginPath();
    ctx.moveTo(x - 6, y + h * 0.36);
    ctx.lineTo(x + w + 6, y + h * 0.36);
    ctx.lineTo(x + w + 2, y + h * 0.94);
    ctx.lineTo(x - 2, y + h * 0.94);
    ctx.closePath();
    ctx.fill();
    drawLuftwaffeCamo(ctx, x - 4, y + h * 0.38, w + 8, h * 0.6, e.seed, 0.25);

    // Cruz nas asas
    drawBalkenkreuz(ctx, x + w * 0.22, y + h * 0.62, w * 0.16, 0.95);
    drawBalkenkreuz(ctx, x + w * 0.78, y + h * 0.62, w * 0.16, 0.95);

    // Fuselagem central lisa (bombas / ventre)
    const fusG = ctx.createLinearGradient(mx - 3, y + 2, mx + 3, y + h * 0.75);
    fusG.addColorStop(0, "#4b4f58");
    fusG.addColorStop(0.45, "#1b1e25");
    fusG.addColorStop(1, "#05060a");
    ctx.fillStyle = fusG;
    pathRoundRect(ctx, x + w * 0.2, y + 8, w * 0.6, h * 0.68, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(230,235,255,0.10)";
    ctx.lineWidth = 1;
    pathRoundRect(ctx, x + w * 0.2, y + 8, w * 0.6, h * 0.68, 5);
    ctx.stroke();
    drawLuftwaffeCamo(ctx, x + w * 0.18, y + 10, w * 0.64, h * 0.62, (e.seed || 0) * 1.7, 0.2);

    // Cruz na fuselagem (lateral)
    drawBalkenkreuz(ctx, mx, y + h * 0.55, w * 0.18, 0.95);

    // Motores sob asa + hélices
    for (const ox of [-w * 0.24, w * 0.24]) {
      const cx = mx + ox;
      const cy = y + h * 0.52;
      const mg = ctx.createLinearGradient(cx - 12, cy, cx + 12, cy + 20);
      mg.addColorStop(0, "#4b4e57");
      mg.addColorStop(0.55, "#1a1c22");
      mg.addColorStop(1, "#05060a");
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, 14, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,183,121,0.45)";
      ctx.beginPath();
      ctx.arc(cx, cy + 24, 5, 0, Math.PI * 2);
      ctx.fill();
      drawPropellerDisc(ctx, cx, cy + 2, 13, phase + ox * 0.01);
    }

    // Nariz/canopy (vidro escuro)
    const cg = ctx.createRadialGradient(mx - 4, y + h * 0.22, 1, mx, y + h * 0.26, w * 0.22);
    cg.addColorStop(0, "rgba(240,250,255,0.85)");
    cg.addColorStop(0.6, "rgba(120,135,165,0.28)");
    cg.addColorStop(1, "rgba(4,6,10,1)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(mx - w * 0.06, y + h * 0.27, w * 0.12, h * 0.1, -0.1, 0, Math.PI * 2);
    ctx.fill();

    const hpw = w * (e.hp / e.maxHp);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(x, y - 16, w, 7);
    const hpg = ctx.createLinearGradient(x, 0, x + hpw, 0);
    hpg.addColorStop(0, "#ffb4ab");
    hpg.addColorStop(1, "#93000a");
    ctx.fillStyle = hpg;
    ctx.fillRect(x + 1, y - 15, Math.max(0, hpw - 2), 5);
    ctx.strokeStyle = "rgba(235,240,255,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y - 16, w, 7);

    ctx.restore();
  }

  /** Jogador — caça US Navy 1942 (F4F/F6F): azul-acinzentado, pontas amarelas, roundel */
  function drawPlayerAircraft3d(ctx) {
    const hx = player.x + player.w / 2;
    const hy = player.y + player.h / 2;
    const phase = performance.now() / 35;
    ctx.save();
    ctx.translate(hx, hy);
    if (player.invuln > 0 && Math.floor(performance.now() / 80) % 2 === 0) ctx.globalAlpha = 0.45;

    const w = player.w;
    const h = player.h;
    const allied = getAlliedById(G.alliedId || getEquippedAlliedId());
    const pal = allied.palette;

    ctx.save();
    ctx.translate(0, h * 0.38);
    const sh = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.62);
    sh.addColorStop(0, "rgba(0,0,0,0.38)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.62, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Asas (paleta por aeronave)
    const wingTop = ctx.createLinearGradient(-w, -4, w, 12);
    wingTop.addColorStop(0, pal.wingA);
    wingTop.addColorStop(0.55, pal.wingB);
    wingTop.addColorStop(1, pal.wingC);
    ctx.fillStyle = wingTop;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 2, 2);
    ctx.lineTo(-6, -4);
    ctx.lineTo(-6, 11);
    ctx.lineTo(-w / 2 - 4, 12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w / 2 + 2, 2);
    ctx.lineTo(6, -4);
    ctx.lineTo(6, 11);
    ctx.lineTo(w / 2 + 4, 12);
    ctx.closePath();
    ctx.fill();

    // Pontas / detalhe de identificação
    const tipY = 7;
    ctx.fillStyle = pal.tip;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 2, tipY - 4);
    ctx.lineTo(-w / 2 - 10, tipY);
    ctx.lineTo(-w / 2 - 4, tipY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w / 2 + 2, tipY - 4);
    ctx.lineTo(w / 2 + 10, tipY);
    ctx.lineTo(w / 2 + 4, tipY + 4);
    ctx.closePath();
    ctx.fill();

    // Insígnia simples
    if ((G.alliedId || "") === "spit") {
      // RAF: círculo azul + miolo claro
      ctx.save();
      ctx.fillStyle = "#2a3d6a";
      ctx.beginPath();
      ctx.arc(-w * 0.38, 5, 6.5, 0, Math.PI * 2);
      ctx.arc(w * 0.38, 5, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.arc(-w * 0.38, 5, 2.2, 0, Math.PI * 2);
      ctx.arc(w * 0.38, 5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      drawUSNStarRoundel(ctx, -w * 0.38, 5, 6.5);
      drawUSNStarRoundel(ctx, w * 0.38, 5, 6.5);
    }

    // Fuselagem
    const fusG = ctx.createLinearGradient(-10, -h / 2, 10, h / 2);
    fusG.addColorStop(0, pal.fusA);
    fusG.addColorStop(0.55, pal.fusB);
    fusG.addColorStop(1, pal.fusC);
    ctx.fillStyle = fusG;
    pathRoundRect(ctx, -9.5, -h / 2 + 6, 19, h - 18, 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(200,215,235,0.22)";
    ctx.lineWidth = 1;
    pathRoundRect(ctx, -9.5, -h / 2 + 6, 19, h - 18, 4);
    ctx.stroke();

    // Estrela solta na fuselagem (marca traseira)
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    pathFivePointStar(ctx, 0, h / 2 - 22, 4.5, 1.8);
    ctx.fill();

    // Hélice no nariz (frente do avião = topo do sprite)
    drawPropellerDisc(ctx, 0, -h / 2 + 14, 11, phase);

    // Cockpit
    const cg = ctx.createRadialGradient(-2, -h / 2 + 22, 1, 0, -h / 2 + 24, 12);
    cg.addColorStop(0, "rgba(255,255,255,0.95)");
    cg.addColorStop(0.45, "rgba(150,175,205,0.45)");
    cg.addColorStop(1, "rgba(28,40,58,0.98)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(0, -h / 2 + 24, 7, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lanterna traseira vermelha (opcional detalhe)
    ctx.fillStyle = "rgba(200,60,50,0.85)";
    ctx.beginPath();
    ctx.arc(0, h / 2 - 4, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Estabilizador horizontal
    ctx.fillStyle = "#3d4d5c";
    ctx.beginPath();
    ctx.moveTo(-14, h / 2 - 14);
    ctx.lineTo(0, h / 2 - 5);
    ctx.lineTo(14, h / 2 - 14);
    ctx.lineTo(0, h / 2 - 2);
    ctx.closePath();
    ctx.fill();

    // Escudo de energia (camadas conforme cargas)
    if (G.running && (G.shieldCharges || 0) > 0) {
      const maxC = G.shieldMaxCharges || SHIELD_MAX_CHARGES;
      const pulse = 0.78 + 0.18 * Math.sin(performance.now() / 190);
      for (let i = 0; i < G.shieldCharges; i++) {
        ctx.strokeStyle = `rgba(90,230,255,${0.18 + i * 0.1})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(0, 0, w * 0.48 + i * 7, h * 0.46 + i * 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = pulse * 0.4 * (G.shieldCharges / maxC);
      ctx.strokeStyle = "rgba(160,248,255,0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.76, h * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = "rgba(195,204,140,0.2)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(-w / 2 - 7, -h / 2 - 7, w + 14, h + 12);
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawAlliedWingman(ctx, wm) {
    const allied = getAlliedById(G.alliedId || getEquippedAlliedId());
    const pal = allied.palette;
    const s = 0.72;
    const w = player.w * s;
    const h = player.h * s;
    const hx = wm.x;
    const hy = wm.y;
    const phase = performance.now() / 38 + (wm.side < 0 ? 0.7 : 1.2);
    ctx.save();
    ctx.translate(hx, hy);
    // leve brilho para diferenciar do jogador
    ctx.shadowColor = "rgba(216,226,255,0.28)";
    ctx.shadowBlur = 10;

    // sombra no fundo (céu)
    ctx.save();
    ctx.translate(0, h * 0.38);
    const sh = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.62);
    sh.addColorStop(0, "rgba(0,0,0,0.28)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.62, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // asas
    const wingTop = ctx.createLinearGradient(-w, -4, w, 12);
    wingTop.addColorStop(0, pal.wingA);
    wingTop.addColorStop(0.55, pal.wingB);
    wingTop.addColorStop(1, pal.wingC);
    ctx.fillStyle = wingTop;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 1, 2);
    ctx.lineTo(-4, -3);
    ctx.lineTo(-4, 9);
    ctx.lineTo(-w / 2 - 3, 10);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w / 2 + 1, 2);
    ctx.lineTo(4, -3);
    ctx.lineTo(4, 9);
    ctx.lineTo(w / 2 + 3, 10);
    ctx.closePath();
    ctx.fill();

    // fuselagem
    const fusG = ctx.createLinearGradient(-8, -h / 2, 8, h / 2);
    fusG.addColorStop(0, pal.fusA);
    fusG.addColorStop(0.55, pal.fusB);
    fusG.addColorStop(1, pal.fusC);
    ctx.fillStyle = fusG;
    pathRoundRect(ctx, -7.2, -h / 2 + 6, 14.4, h - 16, 3);
    ctx.fill();
    ctx.strokeStyle = "rgba(200,215,235,0.18)";
    ctx.lineWidth = 1;
    pathRoundRect(ctx, -7.2, -h / 2 + 6, 14.4, h - 16, 3);
    ctx.stroke();

    // ponta / detalhe
    ctx.fillStyle = pal.tip;
    ctx.beginPath();
    ctx.arc(0, -h / 2 + 14, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // hélice
    drawPropellerDisc(ctx, 0, -h / 2 + 14, 9, phase);

    // canopy
    const cg = ctx.createRadialGradient(-2, -h / 2 + 22, 1, 0, -h / 2 + 24, 10);
    cg.addColorStop(0, "rgba(255,255,255,0.9)");
    cg.addColorStop(0.5, "rgba(150,175,205,0.35)");
    cg.addColorStop(1, "rgba(28,40,58,0.98)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(0, -h / 2 + 24, 6, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawTracers3d(ctx, b) {
    const cx = b.x;
    const cy = b.y + b.h * 0.5;
    const ap = (b.pierce || 0) > 0;
    const hw = b.w > 0 ? b.w : 4;
    const hh = b.h > 0 ? b.h : 14;
    ctx.save();
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, ap ? 8 : 5);
    if (ap) {
      core.addColorStop(0, "#fffef8");
      core.addColorStop(0.3, "#ffd060");
      core.addColorStop(0.65, "#ff9030");
      core.addColorStop(1, "rgba(255,100,20,0)");
    } else {
      core.addColorStop(0, "#ffffff");
      core.addColorStop(0.35, "#ffe4c4");
      core.addColorStop(0.7, "#ffb779");
      core.addColorStop(1, "rgba(255,120,40,0)");
    }
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.ellipse(cx, cy, hw * 0.45, hh * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const tg = ctx.createLinearGradient(cx, cy + hh * 0.4, cx, cy - hh);
    tg.addColorStop(0, "rgba(255,200,100,0)");
    tg.addColorStop(0.5, ap ? "rgba(255,200,80,0.6)" : "rgba(255,160,80,0.55)");
    tg.addColorStop(1, ap ? "rgba(255,240,200,0.45)" : "rgba(255,220,180,0.35)");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy);
    ctx.lineTo(cx + 2, cy);
    ctx.lineTo(cx + 6, cy - hh * 1.2);
    ctx.lineTo(cx - 6, cy - hh * 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = ap ? "#ffaa44" : "#ffb779";
    ctx.shadowBlur = ap ? 16 : 12;
    ctx.fillStyle = ap ? "rgba(255,220,160,0.95)" : "rgba(255,230,200,0.9)";
    ctx.fillRect(cx - hw * 0.35, cy - hh, hw * 0.7, hh);
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  /** Projétil IJN — ogivas 20 mm (bico incandescente, corpo latão escurecido) */
  function drawEnemyOrb3d(ctx, eb) {
    const cx = eb.x + eb.w / 2;
    const cy = eb.y + eb.h / 2;
    const r = eb.w / 2 + 0.5;
    ctx.save();
    const g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.08, cx + r * 0.15, cy + r * 0.2, r);
    g.addColorStop(0, "#fff8e0");
    g.addColorStop(0.22, "#ff9a40");
    g.addColorStop(0.45, "#c87820");
    g.addColorStop(0.72, "#4a3a28");
    g.addColorStop(1, "#1a1410");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(90,75,55,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawExplosionParticle3d(ctx, p, t) {
    const s = 4 + 6 * (1 - t);
    const cx = p.x + s * 0.5;
    const cy = p.y + s * 0.5;
    const g = ctx.createRadialGradient(cx - s * 0.2, cy - s * 0.2, 0, cx, cy, s * 0.65);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.4, p.color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw() {
    const W = canvas.clientWidth || 480;
    const H = canvas.clientHeight || 640;
    drawWarSkyBackground(W, H, performance.now());

    for (const e of enemies) {
      if (e.boss) drawBossAircraft3d(ctx, e);
      else drawEnemyFighter3d(ctx, e);
    }

    for (const b of bullets) {
      drawTracers3d(ctx, b);
    }

    for (const eb of enemyBullets) {
      drawEnemyOrb3d(ctx, eb);
    }

    // Wingmen por baixo das explosões, acima do fundo
    for (const wm of wingmen) {
      drawAlliedWingman(ctx, wm);
    }

    drawPlayerAircraft3d(ctx);

    for (const p of particles) {
      const t = p.age / p.life;
      ctx.globalAlpha = 1 - t;
      drawExplosionParticle3d(ctx, p, t);
      ctx.globalAlpha = 1;
    }

    const tNow = performance.now();
    if (G.stageBannerText && tNow < G.stageBannerUntil) {
      const fade = Math.min(1, (G.stageBannerUntil - tNow) / 800);
      const alpha = Math.min(1, fade * 1.2);
      ctx.save();
      ctx.fillStyle = `rgba(4,18,52,${0.78 * alpha})`;
      const barY = H * 0.36;
      ctx.fillRect(0, barY - 28, W, 76);
      ctx.strokeStyle = `rgba(255,200,100,${0.45 * alpha})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, barY - 27.5, W - 1, 75);
      ctx.fillStyle = `rgba(255,240,214,${alpha})`;
      ctx.font = '700 16px "Space Mono", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(G.stageBannerText, W / 2, barY + 6);
      ctx.font = '11px "Space Mono", monospace';
      ctx.fillStyle = `rgba(180,210,255,${0.95 * alpha})`;
      ctx.fillText(
        `Etapa ${G.stageIndex + 1}/${CAMPAIGN_STAGES.length}`,
        W / 2,
        barY + 34
      );
      ctx.restore();
    }

    if (megaFlash > 0) {
      const Wc = W;
      const Hc = H;
      const a = megaFlash * 0.48;
      const rg = ctx.createRadialGradient(Wc / 2, Hc * 0.38, 0, Wc / 2, Hc * 0.52, Hc * 0.85);
      rg.addColorStop(0, `rgba(255,255,255,${a * 0.95})`);
      rg.addColorStop(0.35, `rgba(255,210,140,${a * 0.5})`);
      rg.addColorStop(0.7, `rgba(255,120,40,${a * 0.22})`);
      rg.addColorStop(1, "rgba(80,20,0,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, Wc, Hc);
    }

    if (G.paused) {
      ctx.fillStyle = "rgba(0,18,50,0.65)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#d8e2ff";
      ctx.font = '700 22px "Space Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText("PAUSA — P para continuar", W / 2, H / 2);
    }
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt, now);
    draw();
    requestAnimationFrame(loop);
  }

  async function fetchLeaderboard(targetUl, toastEl) {
    try {
      const r = await fetch("/api/scores?limit=15");
      if (!r.ok) throw new Error(String(r.status));
      const data = await r.json();
      targetUl.innerHTML = "";
      data.forEach((row, i) => {
        const li = document.createElement("li");
        li.innerHTML = `<span>${i + 1}. ${escapeHtml(row.player_name)}</span><span>${row.score}</span>`;
        targetUl.appendChild(li);
      });
      if (toastEl) toastEl.textContent = "";
    } catch (e) {
      if (toastEl) toastEl.textContent = "Servidor offline — inicie o Python (uvicorn).";
      targetUl.innerHTML = "";
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ===== Hangar UI =====
  let hangarSelectedId = getEquippedAlliedId();

  function renderHangar() {
    const list = $("hangar-list");
    if (!list) return;
    list.innerHTML = "";
    const equipped = getEquippedAlliedId();
    for (const a of ALLIED_AIRCRAFT) {
      const card = document.createElement("div");
      card.className = "hangar-card" + (hangarSelectedId === a.id ? " active" : "");
      card.setAttribute("role", "button");
      card.tabIndex = 0;
      card.dataset.id = a.id;
      const right = equipped === a.id ? `<span class="hangar-pill">EQUIPADA</span>` : `<span class="hangar-pill">${escapeHtml(a.nation)}</span>`;
      card.innerHTML = `<div><h3>${escapeHtml(a.name)}</h3><p>${escapeHtml(a.desc)}</p></div>${right}`;
      const pick = () => {
        hangarSelectedId = a.id;
        renderHangar();
      };
      card.addEventListener("click", pick);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          pick();
        }
      });
      list.appendChild(card);
    }
    const toast = $("hangar-toast");
    if (toast) toast.textContent = equipped === hangarSelectedId ? "Aeronave equipada." : "Selecione e clique em EQUIPAR.";
  }

  function openHangar() {
    hangarSelectedId = getEquippedAlliedId();
    showScreen("hangar");
    renderHangar();
  }

  function applyHangarSelection() {
    localStorage.setItem("sa1942_allied", hangarSelectedId);
    if (G && !G.gameOver) G.alliedId = hangarSelectedId;
    renderHangar();
  }

  function bindNavFooters() {
    const els = document.querySelectorAll("[data-nav]");
    els.forEach((el) => {
      el.style.cursor = "pointer";
      el.addEventListener("click", () => {
        const dest = el.getAttribute("data-nav");
        if (dest === "hangar") openHangar();
        else if (dest === "menu") showScreen("menu");
        else if (dest === "scores") showScreen("result");
      });
    });
  }

  const nStages = CAMPAIGN_STAGES.length;
  const q0 = CAMPAIGN_STAGES[0]?.gruntQuota ?? 0;
  $("quota-display").textContent = String(nStages);
  const hq = $("help-quota");
  if (hq) hq.textContent = String(nStages);
  $("hud-target").textContent = String(q0);
  $("hud-hiscore").textContent = String(hiScoreLocal);
  const hw0 = $("hud-weapon");
  if (hw0) hw0.textContent = WEAPON_TIERS[0].name;
  const hs0 = $("hud-super");
  if (hs0) hs0.textContent = `×${START_SUPER_BOMBS}`;
  const hwg0 = $("hud-wingmen");
  if (hwg0) hwg0.textContent = `×${START_WINGMAN_CALLS}`;
  updateSoundLabel();

  $("sound-toggle")?.addEventListener("click", () => toggleSfx());

  $("btn-start").addEventListener("click", () => {
    audioEnsure();
    showScreen("game");
    resizeCanvas();
    resetGame();
  });

  $("btn-leaderboard").addEventListener("click", async () => {
    const ul = $("leader-menu");
    const ht = $("help-text");
    const hidden = ul.hidden;
    ht.hidden = true;
    ul.hidden = !hidden;
    if (!ul.hidden) await fetchLeaderboard(ul, $("menu-toast"));
  });

  $("btn-help").addEventListener("click", () => {
    $("help-text").hidden = !$("help-text").hidden;
  });

  $("btn-retry").addEventListener("click", () => {
    audioEnsure();
    showScreen("game");
    resizeCanvas();
    resetGame();
  });

  $("btn-menu").addEventListener("click", () => {
    showScreen("menu");
    fetchLeaderboard($("leader-menu"), $("menu-toast")).catch(() => {});
  });

  $("btn-hangar-back")?.addEventListener("click", () => showScreen("menu"));
  $("btn-hangar-apply")?.addEventListener("click", () => applyHangarSelection());

  bindNavFooters();

  $("btn-submit-score").addEventListener("click", async () => {
    const name = $("pilot-name").value.trim() || "ACE";
    localStorage.setItem("sa1942_name", name);
    const sec = (G.endMs - G.startMs) / 1000;
    const body = {
      player_name: name,
      score: G.score,
      kills: G.kills,
      shots_fired: G.shotsFired,
      shots_hit: Math.min(G.shotsHit, G.shotsFired),
      flight_seconds: sec,
      mission_won: G.won,
    };
    $("result-toast").textContent = "Enviando…";
    try {
      const r = await fetch("/api/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const txt = await r.text();
      if (!r.ok) throw new Error(txt || String(r.status));
      $("result-toast").textContent = "Placar registrado no servidor.";
    } catch (e) {
      $("result-toast").textContent = "Falha ao enviar — verifique se o backend está rodando.";
    }
  });

  window.addEventListener("keydown", (e) => {
    keys[e.key] = true;
    if (e.key === "p" || e.key === "P") {
      if (screens.game.classList.contains("active") && G.running && !G.gameOver) {
        G.paused = !G.paused;
        e.preventDefault();
      }
    }
    if (e.key === "m" || e.key === "M") {
      toggleSfx();
      e.preventDefault();
    }
    if (e.key === "x" || e.key === "X") {
      bomb();
      e.preventDefault();
    }
    if ((e.key === "b" || e.key === "B") && !e.repeat) {
      superBomb();
      e.preventDefault();
    }
    if ((e.key === "v" || e.key === "V") && !e.repeat) {
      callWingmen();
      e.preventDefault();
    }
    if (e.key === "Escape") {
      if (screens.game.classList.contains("active") && G.running) {
        G.paused = true;
        G.running = false;
        G.gameOver = true;
        G.won = false;
        G.endMs = performance.now();
        openResult(false);
        $("result-sub").textContent = "Abortado pelo piloto.";
        e.preventDefault();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.key] = false;
  });

  window.addEventListener("resize", () => {
    if (screens.game.classList.contains("active")) resizeCanvas();
  });

  requestAnimationFrame(loop);
})();
