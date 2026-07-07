const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const TAU = Math.PI * 2;
const STORAGE_KEY = "knife-hit-deluxe-save-v1";

const knives = [
  { id: "classic", name: "Classic", cost: 0, blade: "#eef3f7", handle: "#342622", accent: "#eab44f", trail: "#ffffff", speed: 1, spin: 0, shape: "dagger" },
  { id: "ember", name: "Ember", cost: 6, blade: "#ffdf9e", handle: "#38201e", accent: "#ff5b36", trail: "#ff7a32", speed: 1.05, spin: 0.45, shape: "tanto" },
  { id: "frost", name: "Frost", cost: 12, blade: "#dff9ff", handle: "#142f45", accent: "#71d7ff", trail: "#76e5ff", speed: 0.96, spin: -0.25, shape: "slim" },
  { id: "royal", name: "Royal", cost: 22, blade: "#fff7c7", handle: "#27143f", accent: "#b882ff", trail: "#ffd76d", speed: 1.12, spin: 0.75, shape: "wide" },
  { id: "void", name: "Void", cost: 36, blade: "#bec4ff", handle: "#09070d", accent: "#ff4fbf", trail: "#9b6cff", speed: 1.18, spin: 1.1, shape: "split" }
];

const save = loadSave();
const state = {
  w: 0,
  h: 0,
  dpr: 1,
  time: 0,
  last: 0,
  screen: "home",
  previousScreen: "home",
  transition: 1,
  pointer: { x: 0, y: 0, down: false },
  buttons: [],
  level: 1,
  score: 0,
  bestScore: save.bestScore,
  combo: 0,
  bestCombo: 0,
  apples: save.apples,
  selectedKnife: save.selectedKnife,
  unlocked: new Set(save.unlocked),
  target: null,
  flying: null,
  particles: [],
  fragments: [],
  slashes: [],
  texts: [],
  ripples: [],
  confetti: [],
  shake: 0,
  cameraKick: 0,
  hitStop: 0,
  throwCharge: 0,
  cooldown: 0,
  banner: 0,
  bannerText: "",
  paused: false,
  audioReady: false,
  audio: null
};

function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      apples: Number(raw.apples || 0),
      bestScore: Number(raw.bestScore || 0),
      selectedKnife: raw.selectedKnife || "classic",
      unlocked: Array.isArray(raw.unlocked) ? raw.unlocked : ["classic"]
    };
  } catch {
    return { apples: 0, bestScore: 0, selectedKnife: "classic", unlocked: ["classic"] };
  }
}

function saveGame() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    apples: state.apples,
    bestScore: state.bestScore,
    selectedKnife: state.selectedKnife,
    unlocked: [...state.unlocked]
  }));
}

function resize() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.w = window.innerWidth;
  state.h = window.innerHeight;
  canvas.width = Math.floor(state.w * state.dpr);
  canvas.height = Math.floor(state.h * state.dpr);
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  if (state.target) placeTarget();
}

function activeKnife() {
  return knives.find((knife) => knife.id === state.selectedKnife) || knives[0];
}

function targetTheme(level) {
  if (level % 5 === 0) return { name: "Boss", outer: "#292431", mid: "#59425e", inner: "#e85b54", core: "#ffd166", spikes: 14 };
  if (level % 4 === 0) return { name: "Gear", outer: "#33434c", mid: "#607d88", inner: "#9bc3cd", core: "#ffe4a3", spikes: 10 };
  if (level % 3 === 0) return { name: "Fruit", outer: "#365737", mid: "#79a948", inner: "#eac64f", core: "#fff2a0", spikes: 0 };
  return { name: "Log", outer: "#55311f", mid: "#9a5730", inner: "#c47a3d", core: "#e2a15f", spikes: 0 };
}

function startRun() {
  state.level = 1;
  state.score = 0;
  state.combo = 0;
  state.bestCombo = 0;
  state.particles.length = 0;
  state.fragments.length = 0;
  state.slashes.length = 0;
  state.texts.length = 0;
  state.ripples.length = 0;
  state.confetti.length = 0;
  state.screen = "play";
  state.paused = false;
  createTarget();
}

function createTarget() {
  const theme = targetTheme(state.level);
  const preKnives = Math.min(7, Math.floor(state.level / 2) + (state.level % 5 === 0 ? 2 : 0));
  const apples = Math.min(4, 1 + Math.floor(state.level / 3));
  const goal = Math.min(12, 4 + Math.floor(state.level * 0.75) + (state.level % 5 === 0 ? 2 : 0));
  const items = [];

  for (let i = 0; i < preKnives; i += 1) {
    items.push({ type: "knife", angle: freeAngle(items, 0.42), knife: knives[i % knives.length].id });
  }
  for (let i = 0; i < apples; i += 1) {
    items.push({ type: "apple", angle: freeAngle(items, 0.34), hit: false });
  }

  state.target = {
    theme,
    angle: Math.random() * TAU,
    radius: 100,
    x: 0,
    y: 0,
    goal,
    left: goal,
    speed: (state.level % 2 ? 1 : -1) * (0.95 + state.level * 0.055),
    wobble: 0,
    pulse: 0,
    items,
    phaseTimer: 0
  };
  placeTarget();
  state.flying = null;
  state.banner = 1.4;
  state.bannerText = state.level % 5 === 0 ? "Boss Stage" : `Stage ${state.level}`;
}

function placeTarget() {
  const t = state.target;
  t.x = state.w / 2;
  t.y = Math.max(176, state.h * 0.3);
  t.radius = Math.max(74, Math.min(126, state.w * 0.16, state.h * 0.145));
}

function freeAngle(items, minGap) {
  for (let i = 0; i < 260; i += 1) {
    const angle = Math.random() * TAU;
    if (items.every((item) => angleGap(angle, item.angle) > minGap)) return angle;
  }
  return Math.random() * TAU;
}

function angleGap(a, b) {
  return Math.abs(((a - b + Math.PI) % TAU) - Math.PI);
}

function setScreen(screen) {
  state.previousScreen = state.screen;
  state.screen = screen;
  state.transition = 0;
}

function unlockAudio() {
  if (state.audioReady) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  state.audio = new AudioContext();
  state.audioReady = true;
}

function tone(freq, dur, type = "sine", vol = 0.06) {
  if (!state.audioReady || !state.audio) return;
  const osc = state.audio.createOscillator();
  const gain = state.audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(vol, state.audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, state.audio.currentTime + dur);
  osc.connect(gain);
  gain.connect(state.audio.destination);
  osc.start();
  osc.stop(state.audio.currentTime + dur);
}

function throwKnife() {
  if (state.screen !== "play" || state.paused || state.flying || state.cooldown > 0 || state.target.left <= 0) return;
  unlockAudio();
  const k = activeKnife();
  const startY = state.h - Math.max(112, state.h * 0.15);
  state.flying = {
    x: state.w / 2,
    y: startY,
    startY,
    age: 0,
    scale: 1,
    rot: 0,
    trail: [],
    speed: Math.max(1120, state.h * 1.72) * k.speed
  };
  state.throwCharge = 1;
  state.cameraKick = 0.55;
  state.cooldown = 0.09;
  tone(180, 0.04, "triangle", 0.04);
}

function resolveHit() {
  const t = state.target;
  const impactX = state.flying ? state.flying.x : state.w / 2;
  const dx = Math.max(-t.radius + 8, Math.min(t.radius - 8, impactX - t.x));
  const dy = Math.sqrt(Math.max(0, t.radius * t.radius - dx * dx));
  const visualAngle = Math.atan2(dy, dx);
  const impactAngle = norm(visualAngle - t.angle);
  const hitKnife = t.items.some((item) => item.type === "knife" && angleGap(impactAngle, item.angle) < 0.23);

  if (hitKnife) {
    state.flying = null;
    state.combo = 0;
    state.shake = 14;
    state.cameraKick = 1.2;
    state.hitStop = 0.13;
    state.screen = "gameover";
    state.bannerText = "Knife Broken";
    burst(state.w / 2, t.y + t.radius, "#ff5448", 44, 1.35);
    addText("CRASH", state.w / 2, t.y + t.radius + 30, "#ff655c");
    tone(86, 0.28, "sawtooth", 0.08);
    return;
  }

  t.items.push({ type: "knife", angle: impactAngle, knife: state.selectedKnife, embed: 1, wobble: 1 });
  t.left -= 1;
  t.pulse = 1;
  state.flying = null;
  state.combo += 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  const points = 10 + state.level + Math.min(8, state.combo) * 2;
  addScore(points);
  state.shake = 5;
  state.cameraKick = 0.9;
  state.hitStop = 0.045;
  const impactY = t.y + Math.sin(visualAngle) * t.radius;
  burst(impactX, impactY, "#e2a15f", 28, 1);
  state.ripples.push({ x: t.x, y: t.y, r: t.radius, age: 0, color: activeKnife().trail });
  state.slashes.push({
    x: impactX,
    y: impactY,
    angle: -Math.PI / 2 + (Math.random() - 0.5) * 0.35,
    length: 95 + state.combo * 5,
    age: 0,
    life: 0.18,
    color: activeKnife().trail
  });
  if (state.combo > 1) addText(`x${state.combo}`, t.x, t.y - t.radius - 18, activeKnife().trail);
  tone(390 + state.combo * 18, 0.075, "square", 0.04);

  for (const item of t.items) {
    if (item.type === "apple" && !item.hit && angleGap(impactAngle, item.angle) < 0.18) {
      item.hit = true;
      state.apples += 1;
      addScore(60);
      saveGame();
      addText("+1 apple", t.x + Math.cos(item.angle + t.angle) * t.radius, t.y + Math.sin(item.angle + t.angle) * t.radius, "#ffd45a");
      burst(t.x, t.y - t.radius * 0.45, "#ff473b", 26, 1.15);
      tone(760, 0.11, "triangle", 0.055);
    }
  }

  if (t.left <= 0) {
    state.screen = "clear";
    state.cameraKick = 1.4;
    addScore(110 + state.level * 18);
    explodeTarget(t);
    if (state.level % 5 === 0) {
      const bonus = 3 + Math.floor(state.level / 5);
      state.apples += bonus;
      saveGame();
      addText(`Boss bonus +${bonus}`, t.x, t.y - t.radius - 20, "#ffd45a");
    }
    for (let i = 0; i < 80; i += 1) confetti(t.x, t.y);
    burst(t.x, t.y, "#ffd45a", 80, 1.45);
    tone(640, 0.1, "triangle", 0.06);
    setTimeout(() => tone(850, 0.14, "triangle", 0.05), 90);
  }
}

function addScore(points) {
  state.score += points;
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    saveGame();
  }
}

function explodeTarget(t) {
  t.shattered = true;
  const rings = [
    { radius: t.radius, color: t.theme.outer },
    { radius: t.radius * 0.82, color: t.theme.mid },
    { radius: t.radius * 0.58, color: t.theme.inner },
    { radius: t.radius * 0.28, color: t.theme.core }
  ];

  for (const ring of rings) {
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * TAU + Math.random() * 0.12;
      const dist = ring.radius * (0.35 + Math.random() * 0.65);
      const speed = 160 + Math.random() * 360;
      state.fragments.push({
        x: t.x + Math.cos(a) * dist * 0.35,
        y: t.y + Math.sin(a) * dist * 0.35,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 70,
        w: 12 + Math.random() * 28,
        h: 7 + Math.random() * 18,
        color: ring.color,
        rot: Math.random() * TAU,
        spin: -9 + Math.random() * 18,
        age: 0,
        life: 0.95 + Math.random() * 0.55
      });
    }
  }

  for (let i = 0; i < 9; i += 1) {
    state.slashes.push({
      x: t.x + (Math.random() - 0.5) * t.radius * 1.8,
      y: t.y + (Math.random() - 0.5) * t.radius * 1.8,
      angle: Math.random() * TAU,
      length: 60 + Math.random() * 120,
      age: 0,
      life: 0.22 + Math.random() * 0.18,
      color: activeKnife().trail
    });
  }
}

function norm(a) {
  return ((a % TAU) + TAU) % TAU;
}

function update(dt) {
  state.time += dt;
  state.transition = Math.min(1, state.transition + dt * 4);
  const frozen = state.hitStop > 0;
  state.hitStop = Math.max(0, state.hitStop - dt);
  const gameDt = frozen ? dt * 0.08 : dt;
  state.cooldown = Math.max(0, state.cooldown - dt);
  state.shake = Math.max(0, state.shake - dt * 18);
  state.cameraKick = Math.max(0, state.cameraKick - dt * 4.8);
  state.throwCharge = Math.max(0, state.throwCharge - dt * 7);
  state.banner = Math.max(0, state.banner - dt);

  if (state.screen === "play" && state.target && !state.paused) {
    const t = state.target;
    t.phaseTimer += gameDt;
    const boss = state.level % 5 === 0;
    const cadence = boss ? 1.35 : Math.max(2.1, 4 - state.level * 0.09);
    if (Math.floor(t.phaseTimer / cadence) !== Math.floor((t.phaseTimer - dt) / cadence)) {
      t.speed *= -1;
      t.wobble = boss ? 1 : 0.55;
      t.pulse = Math.max(t.pulse, 0.32);
    }
    const wobbleSpeed = Math.sin(state.time * (boss ? 6 : 3.5)) * t.wobble * 1.2;
    t.angle += (t.speed + wobbleSpeed) * gameDt;
    t.wobble = Math.max(0, t.wobble - gameDt * 0.65);
    t.pulse = Math.max(0, t.pulse - gameDt * 4);
    for (const item of t.items) {
      if (item.type === "knife") {
        item.embed = Math.max(0, (item.embed || 0) - gameDt * 5.5);
        item.wobble = Math.max(0, (item.wobble || 0) - gameDt * 7.5);
      }
    }

    if (state.flying) {
      const f = state.flying;
      f.age += gameDt;
      f.y -= f.speed * gameDt;
      f.x = state.w / 2;
      f.scale = 1 + Math.sin(Math.min(1, f.age * 8) * Math.PI) * 0.12;
      f.rot = 0;
      f.trail.push({ x: f.x, y: f.y + 28, age: 0, size: 18 + Math.random() * 12 });
      f.trail = f.trail.filter((p) => {
        p.age += gameDt;
        return p.age < 0.28;
      });
      if (f.y <= t.y + t.radius + 34) resolveHit();
    }
  }

  updateFx(dt);
}

function updateFx(dt) {
  state.fragments = state.fragments.filter((f) => {
    f.age += dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vy += 520 * dt;
    f.vx *= 0.992;
    f.rot += f.spin * dt;
    return f.age < f.life;
  });
  state.slashes = state.slashes.filter((s) => {
    s.age += dt;
    return s.age < s.life;
  });
  state.particles = state.particles.filter((p) => {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.rot += p.spin * dt;
    return p.age < p.life;
  });
  state.texts = state.texts.filter((text) => {
    text.age += dt;
    text.y -= 38 * dt;
    return text.age < 0.9;
  });
  state.ripples = state.ripples.filter((r) => {
    r.age += dt;
    r.r += 180 * dt;
    return r.age < 0.42;
  });
  state.confetti = state.confetti.filter((c) => {
    c.age += dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 360 * dt;
    c.rot += c.spin * dt;
    return c.age < 1.4;
  });
}

function burst(x, y, color, count, power) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * TAU;
    const s = (80 + Math.random() * 260) * power;
    state.particles.push({
      x, y, color,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      size: 3 + Math.random() * 7,
      rot: Math.random() * TAU,
      spin: -8 + Math.random() * 16,
      gravity: 520,
      age: 0,
      life: 0.35 + Math.random() * 0.45
    });
  }
}

function confetti(x, y) {
  state.confetti.push({
    x, y,
    vx: -240 + Math.random() * 480,
    vy: -440 - Math.random() * 280,
    color: ["#ffd45a", "#ff6859", "#68e3ff", "#9be15d", "#b882ff"][Math.floor(Math.random() * 5)],
    rot: Math.random() * TAU,
    spin: -10 + Math.random() * 20,
    age: 0
  });
}

function addText(value, x, y, color) {
  state.texts.push({ value, x, y, color, age: 0 });
}

function draw() {
  ctx.clearRect(0, 0, state.w, state.h);
  const sx = (Math.random() - 0.5) * state.shake;
  const sy = (Math.random() - 0.5) * state.shake;
  ctx.save();
  ctx.translate(sx, sy);
  drawBackground();
  state.buttons.length = 0;

  if (state.screen === "home") drawHome();
  if (state.screen === "armory") drawArmory();
  if (state.screen === "credits") drawCredits();
  if (["play", "clear", "gameover"].includes(state.screen)) {
    const zoom = 1 + state.cameraKick * 0.035;
    ctx.save();
    ctx.translate(state.w / 2, state.h * 0.42);
    ctx.scale(zoom, zoom);
    ctx.translate(-state.w / 2, -state.h * 0.42);
    drawGame();
    ctx.restore();
  }

  drawTransition();
  ctx.restore();
}

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, state.h);
  g.addColorStop(0, "#191a20");
  g.addColorStop(0.52, "#111218");
  g.addColorStop(1, "#081713");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, state.w, state.h);

  for (let i = 0; i < 76; i += 1) {
    const x = (i * 137 + Math.sin(state.time * 0.6 + i) * 24) % state.w;
    const y = (i * 71 + state.time * (8 + (i % 5))) % state.h;
    ctx.fillStyle = `rgba(255,255,255,${0.025 + (i % 3) * 0.012})`;
    ctx.fillRect(x, y, 2, 2);
  }

  for (let i = 0; i < 16; i += 1) {
    const x = (i * 173 + state.time * (38 + i * 3)) % (state.w + 180) - 90;
    const y = (i * 91 + Math.sin(state.time + i) * 24) % state.h;
    ctx.strokeStyle = `rgba(255,255,255,${0.018 + (i % 4) * 0.01})`;
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 54, y - 16);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(255, 104, 89, 0.09)";
  ctx.beginPath();
  ctx.arc(state.w * 0.78, state.h * 0.12, Math.min(240, state.w * 0.35), 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(104, 227, 255, 0.055)";
  ctx.beginPath();
  ctx.arc(state.w * 0.18, state.h * 0.86, Math.min(260, state.w * 0.38), 0, TAU);
  ctx.fill();
}

function drawHome() {
  const cx = state.w / 2;
  const cy = Math.max(154, state.h * 0.26);
  ctx.save();
  ctx.translate(0, Math.sin(state.time * 1.8) * 4);
  drawShowcaseTarget(cx, cy);
  ctx.restore();

  drawTitle("KNIFE", "HIT DELUXE", cy + 138);
  drawButton("Play", cx, cy + 224, 230, 54, () => startRun(), "primary");
  drawButton("Knives", cx, cy + 290, 230, 50, () => setScreen("armory"));
  drawButton("Credits", cx, cy + 352, 230, 50, () => setScreen("credits"));

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd45a";
  ctx.font = "800 15px Inter, system-ui, sans-serif";
  ctx.fillText(`Best ${state.bestScore}   Apples ${state.apples}`, cx, Math.min(state.h - 52, cy + 414));
  ctx.fillStyle = "#b9b2a8";
  ctx.font = "600 15px Inter, system-ui, sans-serif";
  ctx.fillText("Click, tap, Space, or Enter to throw", cx, Math.min(state.h - 28, cy + 440));
}

function drawTitle(a, b, y) {
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff6ea";
  ctx.font = "900 48px Inter, system-ui, sans-serif";
  ctx.fillText(a, state.w / 2, y);
  ctx.fillStyle = "#ffd45a";
  ctx.font = "900 28px Inter, system-ui, sans-serif";
  ctx.fillText(b, state.w / 2, y + 36);
}

function drawShowcaseTarget(x, y) {
  ctx.save();
  ctx.translate(x, y);
  const beat = (Math.sin(state.time * 2.4) + 1) / 2;
  ctx.scale(1 + beat * 0.025, 1 + beat * 0.025);
  ctx.rotate(state.time * 0.95);
  ctx.shadowColor = "rgba(255, 212, 90, 0.28)";
  ctx.shadowBlur = 28;
  ctx.fillStyle = "#55311f";
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#9a5730";
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#c47a3d";
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 4; i += 1) {
    drawStuckKnife((i / 4) * TAU + 0.22, 74, knives[i].id);
  }
  ctx.restore();
}

function drawArmory() {
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff6ea";
  ctx.font = "900 34px Inter, system-ui, sans-serif";
  ctx.fillText("Knife Armory", state.w / 2, 70);
  ctx.fillStyle = "#ffd45a";
  ctx.font = "800 18px Inter, system-ui, sans-serif";
  ctx.fillText(`Apples: ${state.apples}`, state.w / 2, 100);

  const cols = state.w < 720 ? 2 : 5;
  const cardW = Math.min(150, (state.w - 44) / cols - 10);
  const startX = state.w / 2 - ((cols - 1) * (cardW + 12)) / 2;
  knives.forEach((knife, i) => {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = startX + col * (cardW + 12);
    const y = 150 + row * 178;
    drawKnifeCard(knife, x, y, cardW, 150);
  });

  drawButton("Back", state.w / 2, state.h - 58, 180, 48, () => setScreen("home"));
}

function drawKnifeCard(knife, x, y, w, h) {
  const unlocked = state.unlocked.has(knife.id);
  const selected = state.selectedKnife === knife.id;
  ctx.save();
  ctx.translate(x, y);
  roundRect(-w / 2, 0, w, h, 8);
  ctx.fillStyle = selected ? "rgba(255,212,90,0.18)" : "rgba(255,255,255,0.075)";
  ctx.fill();
  ctx.strokeStyle = selected ? "#ffd45a" : "rgba(255,255,255,0.14)";
  ctx.lineWidth = selected ? 3 : 1;
  ctx.stroke();

  drawKnife(0, 58, 0.82, -Math.PI / 2 + Math.sin(state.time * 2 + x) * 0.08, knife.id);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff6ea";
  ctx.font = "800 16px Inter, system-ui, sans-serif";
  ctx.fillText(knife.name, 0, 112);
  ctx.fillStyle = unlocked ? "#9be15d" : "#ffd45a";
  ctx.font = "700 13px Inter, system-ui, sans-serif";
  ctx.fillText(unlocked ? (selected ? "Equipped" : "Select") : `${knife.cost} apples`, 0, 134);
  ctx.restore();

  state.buttons.push({
    x: x - w / 2,
    y,
    w,
    h,
    action: () => {
      unlockAudio();
      if (unlocked) {
        state.selectedKnife = knife.id;
        saveGame();
        tone(520, 0.08, "triangle", 0.05);
      } else if (state.apples >= knife.cost) {
        state.apples -= knife.cost;
        state.unlocked.add(knife.id);
        state.selectedKnife = knife.id;
        saveGame();
        tone(720, 0.14, "triangle", 0.06);
        for (let i = 0; i < 40; i += 1) confetti(x, y + 74);
      } else {
        tone(110, 0.12, "sawtooth", 0.04);
        addText("Need more apples", state.w / 2, 126, "#ff6859");
      }
    }
  });
}

function drawCredits() {
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff6ea";
  ctx.font = "900 36px Inter, system-ui, sans-serif";
  ctx.fillText("Credits", state.w / 2, 96);
  ctx.fillStyle = "#c8c0b5";
  ctx.font = "600 17px Inter, system-ui, sans-serif";
  const lines = [
    "Design and code: Codex",
    "Game style: precision arcade knife throwing",
    "Inspired by genre staples: unlockable knives, apples, boss stages",
    "All artwork is canvas-rendered and original"
  ];
  lines.forEach((line, i) => ctx.fillText(line, state.w / 2, 166 + i * 34));
  drawButton("Back", state.w / 2, state.h - 66, 180, 48, () => setScreen("home"));
}

function drawGame() {
  if (state.target && !state.target.shattered) drawTarget();
  drawFlying();
  drawFx();
  drawHud();

  if (state.screen === "clear") {
    drawPanel("Stage Clear", state.level % 5 === 0 ? "Boss defeated. Bonus apples earned." : "Click for the next stage", () => {
      state.level += 1;
      state.screen = "play";
      createTarget();
    });
  }
  if (state.screen === "gameover") {
    drawPanel("Game Over", `Score ${state.score}  Best combo ${state.bestCombo}`, () => startRun(), "Restart");
  }
}

function drawTarget() {
  const t = state.target;
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.angle);
  const r = t.radius + t.pulse * 12;
  const squash = 1 + t.pulse * 0.08;
  ctx.scale(squash, 1 / squash);
  ctx.shadowColor = state.level % 5 === 0 ? "rgba(255, 104, 89, 0.35)" : "rgba(255, 212, 90, 0.18)";
  ctx.shadowBlur = 22 + t.pulse * 24;

  if (t.theme.spikes) {
    ctx.fillStyle = "#241f2b";
    ctx.beginPath();
    for (let i = 0; i < t.theme.spikes * 2; i += 1) {
      const a = (i / (t.theme.spikes * 2)) * TAU;
      const rr = i % 2 ? r + 8 : r + 25;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }

  [ [r, t.theme.outer], [r * 0.82, t.theme.mid], [r * 0.58, t.theme.inner], [r * 0.28, t.theme.core] ].forEach(([rr, color]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, TAU);
    ctx.fill();
  });

  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
    ctx.lineTo(Math.cos(a) * (r - 8), Math.sin(a) * (r - 8));
    ctx.stroke();
  }

  for (const item of t.items) {
    if (item.type === "knife") drawStuckKnife(item.angle, r, item.knife || "classic", item.embed || 0, item.wobble || 0);
    if (item.type === "apple" && !item.hit) drawApple(item.angle, r);
  }
  ctx.restore();
}

function drawStuckKnife(angle, radius, id, embed = 0, wobble = 0) {
  const settle = easeOutCubic(1 - embed);
  const overshoot = Math.sin(settle * Math.PI) * 5;
  const radial = radius + 22 - settle * 14 - overshoot;
  const wobbleAngle = Math.sin(state.time * 42) * wobble * 0.08;
  ctx.save();
  ctx.translate(Math.cos(angle) * radial, Math.sin(angle) * radial);
  ctx.rotate(angle - Math.PI / 2 + wobbleAngle);
  drawKnife(0, 0, 0.9 + embed * 0.08, 0, id);
  ctx.restore();
}

function drawApple(angle, radius) {
  ctx.save();
  ctx.rotate(angle);
  ctx.translate(radius - 9, 0);
  ctx.fillStyle = "#ff473b";
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#7fd65a";
  ctx.beginPath();
  ctx.ellipse(8, -13, 7, 4, -0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFlying() {
  const k = activeKnife();
  const baseY = state.h - Math.max(112, state.h * 0.15);
  if (state.flying) {
    for (const p of state.flying.trail) {
      const fade = 1 - p.age / 0.28;
      ctx.globalAlpha = fade * 0.72;
      ctx.fillStyle = k.trail;
      ctx.shadowColor = k.trail;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * fade * 0.38, p.size * fade, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = k.trail;
    ctx.shadowBlur = 26;
    drawKnife(state.flying.x, state.flying.y, 1.08 * state.flying.scale, state.flying.rot, k.id);
    ctx.shadowBlur = 0;
  } else if (state.screen === "play") {
    const charge = easeOutBack(state.throwCharge);
    const y = baseY + Math.sin(state.time * 5) * 4 + charge * 22;
    ctx.shadowColor = k.trail;
    ctx.shadowBlur = 12 + charge * 20;
    drawKnife(state.w / 2, y, 1.08 + charge * 0.18, Math.sin(state.time * 2) * 0.05 - charge * 0.16, k.id);
    ctx.shadowBlur = 0;
  }

  const left = state.target?.left || 0;
  const startX = state.w / 2 - (left - 1) * 9;
  for (let i = 0; i < left; i += 1) drawKnifeIcon(startX + i * 18, state.h - 38, k.id);
}

function drawKnife(x, y, scale, rot, id) {
  const k = knives.find((knife) => knife.id === id) || knives[0];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  roundRect(-5, 14, 10, 40, 5);
  ctx.fill();
  ctx.fillStyle = k.handle;
  roundRect(-6, 12, 12, 39, 5);
  ctx.fill();
  ctx.fillStyle = k.accent;
  ctx.fillRect(-7, 22, 14, 4);
  ctx.fillRect(-7, 36, 14, 4);
  ctx.fillStyle = k.blade;
  ctx.beginPath();
  if (k.shape === "wide") {
    ctx.moveTo(0, -58); ctx.lineTo(16, 14); ctx.lineTo(-16, 14);
  } else if (k.shape === "slim") {
    ctx.moveTo(0, -62); ctx.lineTo(8, 14); ctx.lineTo(-8, 14);
  } else if (k.shape === "tanto") {
    ctx.moveTo(7, -58); ctx.lineTo(13, 14); ctx.lineTo(-11, 14); ctx.lineTo(-2, -42);
  } else if (k.shape === "split") {
    ctx.moveTo(-4, -58); ctx.lineTo(14, 14); ctx.lineTo(1, 8); ctx.lineTo(-14, 14);
  } else {
    ctx.moveTo(0, -56); ctx.lineTo(12, 14); ctx.lineTo(-12, 14);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.beginPath();
  ctx.moveTo(1, -48);
  ctx.lineTo(12, 14);
  ctx.lineTo(1, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawKnifeIcon(x, y, id) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.34, 0.34);
  drawKnife(0, 0, 1, 0, id);
  ctx.restore();
}

function drawFx() {
  for (const f of state.fragments) {
    const fade = 1 - f.age / f.life;
    ctx.globalAlpha = fade;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rot);
    ctx.fillStyle = f.color;
    ctx.shadowColor = f.color;
    ctx.shadowBlur = 10 * fade;
    roundRect(-f.w / 2, -f.h / 2, f.w, f.h, 3);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  for (const s of state.slashes) {
    const fade = 1 - s.age / s.life;
    const head = easeOutCubic(s.age / s.life);
    ctx.globalAlpha = fade;
    ctx.strokeStyle = s.color;
    ctx.shadowColor = s.color;
    ctx.shadowBlur = 22;
    ctx.lineWidth = 5 * fade;
    ctx.beginPath();
    const x1 = s.x - Math.cos(s.angle) * s.length * 0.5;
    const y1 = s.y - Math.sin(s.angle) * s.length * 0.5;
    const x2 = x1 + Math.cos(s.angle) * s.length * head;
    const y2 = y1 + Math.sin(s.angle) * s.length * head;
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;

  for (const r of state.ripples) {
    ctx.globalAlpha = 1 - r.age / 0.42;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (const p of state.particles) {
    const a = 1 - p.age / p.life;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.55);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }

  for (const text of state.texts) {
    ctx.globalAlpha = 1 - text.age / 0.9;
    ctx.textAlign = "center";
    ctx.fillStyle = text.color;
    ctx.font = "900 22px Inter, system-ui, sans-serif";
    ctx.fillText(text.value, text.x, text.y);
  }
  ctx.globalAlpha = 1;
}

function drawHud() {
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff6ea";
  ctx.font = "900 26px Inter, system-ui, sans-serif";
  ctx.fillText(`Stage ${state.level}`, 28, 46);
  ctx.fillStyle = "#b9b2a8";
  ctx.font = "700 15px Inter, system-ui, sans-serif";
  ctx.fillText(`Score ${state.score}`, 30, 74);
  ctx.fillText(`Best ${state.bestScore}`, 30, 98);
  ctx.fillText(`Combo x${state.combo}`, 30, 122);

  ctx.textAlign = "right";
  ctx.fillStyle = "#ffd45a";
  ctx.font = "900 22px Inter, system-ui, sans-serif";
  ctx.fillText(`${state.apples} apples`, state.w - 28, 46);
  ctx.fillStyle = "#b9b2a8";
  ctx.font = "700 15px Inter, system-ui, sans-serif";
  ctx.fillText(activeKnife().name, state.w - 30, 74);

  if (state.banner > 0) {
    ctx.globalAlpha = Math.min(1, state.banner);
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff6ea";
    ctx.font = "900 32px Inter, system-ui, sans-serif";
    ctx.fillText(state.bannerText, state.w / 2, 124);
    ctx.globalAlpha = 1;
  }
}

function drawPanel(title, subtitle, action, buttonText = "Continue") {
  const cx = state.w / 2;
  const cy = state.h * 0.57;
  ctx.fillStyle = "rgba(8, 9, 13, 0.72)";
  roundRect(cx - 170, cy - 92, 340, 178, 8);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff6ea";
  ctx.font = "900 34px Inter, system-ui, sans-serif";
  ctx.fillText(title, cx, cy - 36);
  ctx.fillStyle = "#c8c0b5";
  ctx.font = "700 15px Inter, system-ui, sans-serif";
  ctx.fillText(subtitle, cx, cy - 6);
  drawButton(buttonText, cx, cy + 48, 190, 48, action, "primary");
  drawButton("Menu", cx, cy + 110, 150, 42, () => setScreen("home"));
}

function drawButton(label, cx, cy, w, h, action, kind = "normal") {
  const x = cx - w / 2;
  const y = cy - h / 2;
  const hot = state.pointer.x >= x && state.pointer.x <= x + w && state.pointer.y >= y && state.pointer.y <= y + h;
  const lift = hot ? -3 : 0;
  const scale = hot ? 1.025 : 1;
  ctx.save();
  ctx.translate(cx, cy + lift);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);
  roundRect(x, y, w, h, 8);
  ctx.fillStyle = kind === "primary" ? (hot ? "#ffcf62" : "#ffd45a") : (hot ? "rgba(255,255,255,0.17)" : "rgba(255,255,255,0.1)");
  ctx.shadowColor = kind === "primary" ? "rgba(255, 212, 90, 0.36)" : "rgba(255,255,255,0.12)";
  ctx.shadowBlur = hot ? 20 : 8;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = kind === "primary" ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.16)";
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = kind === "primary" ? "#19140f" : "#fff6ea";
  ctx.font = "900 18px Inter, system-ui, sans-serif";
  ctx.fillText(label, cx, cy + 6);
  ctx.restore();
  state.buttons.push({ x, y, w, h, action });
}

function drawTransition() {
  if (state.transition >= 1) return;
  ctx.globalAlpha = 1 - state.transition;
  ctx.fillStyle = "#050508";
  ctx.fillRect(0, 0, state.w, state.h);
  ctx.globalAlpha = 1;
}

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function handlePointer(x, y) {
  state.pointer.x = x;
  state.pointer.y = y;
  const button = state.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (button) {
    unlockAudio();
    button.action();
    tone(460, 0.05, "triangle", 0.035);
    return;
  }
  if (state.screen === "play") throwKnife();
  if (state.screen === "clear") {
    state.level += 1;
    state.screen = "play";
    createTarget();
  }
  if (state.screen === "gameover") startRun();
}

canvas.addEventListener("pointermove", (event) => {
  state.pointer.x = event.clientX;
  state.pointer.y = event.clientY;
});

canvas.addEventListener("pointerdown", (event) => {
  state.pointer.down = true;
  handlePointer(event.clientX, event.clientY);
});

window.addEventListener("pointerup", () => {
  state.pointer.down = false;
});

window.addEventListener("keydown", (event) => {
  if (event.code === "Space" || event.code === "Enter") {
    event.preventDefault();
    if (state.screen === "home") startRun();
    else if (state.screen === "play") throwKnife();
    else if (state.screen === "clear") {
      state.level += 1;
      state.screen = "play";
      createTarget();
    } else if (state.screen === "gameover") startRun();
  }
  if (event.code === "Escape") {
    if (state.screen === "play") setScreen("home");
    else if (state.screen !== "home") setScreen("home");
  }
});

function loop(ts) {
  const now = ts / 1000;
  const dt = Math.min(0.033, now - (state.last || now));
  state.last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

resize();
window.addEventListener("resize", resize);
requestAnimationFrame(loop);
