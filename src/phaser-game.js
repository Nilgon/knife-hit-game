const SAVE_KEY = "knife-hit-phaser-save-v1";
const TAU = Math.PI * 2;
let CURRENT_VIEWPORT = viewportSize();
let SCREEN_RATIO = CURRENT_VIEWPORT.width / Math.max(CURRENT_VIEWPORT.height, 1);
let IS_LANDSCAPE = SCREEN_RATIO > 1.05;
let GAME_HEIGHT = IS_LANDSCAPE ? Math.max(420, CURRENT_VIEWPORT.height) : 844;
let GAME_WIDTH = IS_LANDSCAPE ? Math.max(640, CURRENT_VIEWPORT.width) : 390;
const BACKGROUNDS = ["fruitBgOrange", "fruitBgWatermelon", "fruitBgKiwi"];
const USE_FRUIT_TARGETS = false;
const MAX_MISSES = 3;
let TARGET_CENTER_Y = IS_LANDSCAPE ? Math.round(GAME_HEIGHT * 0.42) : 416;
let TARGET_RADIUS = IS_LANDSCAPE ? Math.round(Math.min(Math.max(Math.min(GAME_WIDTH, GAME_HEIGHT) * 0.18, 92), 118)) : 96;
let READY_KNIFE_Y = IS_LANDSCAPE ? GAME_HEIGHT - 94 : GAME_HEIGHT - 118;
let READY_KNIFE_SCALE = IS_LANDSCAPE ? 0.92 : 1.08;

function updateResponsiveMetrics() {
  CURRENT_VIEWPORT = viewportSize();
  SCREEN_RATIO = CURRENT_VIEWPORT.width / Math.max(CURRENT_VIEWPORT.height, 1);
  IS_LANDSCAPE = SCREEN_RATIO > 1.05;
  GAME_HEIGHT = IS_LANDSCAPE ? Math.max(420, CURRENT_VIEWPORT.height) : 844;
  GAME_WIDTH = IS_LANDSCAPE ? Math.max(640, CURRENT_VIEWPORT.width) : 390;
  TARGET_CENTER_Y = IS_LANDSCAPE ? Math.round(GAME_HEIGHT * 0.42) : 416;
  TARGET_RADIUS = IS_LANDSCAPE ? Math.round(Math.min(Math.max(Math.min(GAME_WIDTH, GAME_HEIGHT) * 0.18, 92), 118)) : 96;
  READY_KNIFE_Y = IS_LANDSCAPE ? GAME_HEIGHT - 94 : GAME_HEIGHT - 118;
  READY_KNIFE_SCALE = IS_LANDSCAPE ? 0.92 : 1.08;
}

function viewportSize() {
  const visual = window.visualViewport;
  return {
    width: Math.round(visual?.width || window.innerWidth),
    height: Math.round(visual?.height || window.innerHeight)
  };
}

const KNIVES = [
  { id: "classic", name: "Ruby", cost: 0, asset: "knifeRuby", tint: 0xffffff, trail: 0xffd45a, width: 42, height: 122 },
  { id: "azure", name: "Azure", cost: 8, asset: "knifeAzure", tint: 0xffffff, trail: 0x76e5ff, width: 48, height: 122 },
  { id: "gold", name: "Gold", cost: 18, asset: "knifeGold", tint: 0xffffff, trail: 0xffc247, width: 48, height: 122 },
  { id: "moon", name: "Moon", cost: 32, asset: "knifeMoon", tint: 0xffffff, trail: 0xb8fff4, width: 48, height: 122 },
  { id: "lime", name: "Lime", cost: 48, asset: "knifeLime", tint: 0xffffff, trail: 0x9cff4e, width: 48, height: 122 },
  { id: "rose", name: "Rose", cost: 65, asset: "knifeRose", tint: 0xffffff, trail: 0xff8bbd, width: 48, height: 122 }
];

const save = loadSave();
const gameState = {
  apples: save.apples,
  best: save.best,
  selectedKnife: save.selectedKnife,
  unlocked: new Set(save.unlocked)
};

function loadSave() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    return {
      apples: Number(data.apples || 0),
      best: Number(data.best || 0),
      selectedKnife: data.selectedKnife || "classic",
      unlocked: Array.isArray(data.unlocked) ? data.unlocked : ["classic"]
    };
  } catch {
    return { apples: 0, best: 0, selectedKnife: "classic", unlocked: ["classic"] };
  }
}

function saveGame() {
  localStorage.setItem(SAVE_KEY, JSON.stringify({
    apples: gameState.apples,
    best: gameState.best,
    selectedKnife: gameState.selectedKnife,
    unlocked: [...gameState.unlocked]
  }));
}

function knifeDef(id = gameState.selectedKnife) {
  return KNIVES.find((knife) => knife.id === id) || KNIVES[0];
}

function angleGap(a, b) {
  return Math.abs(((a - b + Math.PI) % TAU) - Math.PI);
}

function norm(angle) {
  return ((angle % TAU) + TAU) % TAU;
}

function rotationProfile(level) {
  const base = Math.min(0.026, 0.0105 + level * 0.00115);
  const direction = level % 2 ? 1 : -1;
  return {
    base,
    direction,
    wave: level >= 3 ? Math.min(0.008, 0.0015 + level * 0.00055) : 0,
    waveRate: 0.0018 + level * 0.00018,
    reverseEvery: level >= 5 ? Math.max(1600, 4200 - level * 180) : 0,
    reverseBlend: 0.02 + Math.min(level, 10) * 0.002
  };
}

function playSfx(scene, key, volume = 0.35, rate = 1) {
  if (!scene.sound || !scene.cache.audio.exists(key)) return;
  scene.sound.play(key, { volume, rate });
}

function playTapEffect(scene, x, y, color = 0xffd45a) {
  const ring = scene.add.circle(x, y, 8, color, 0)
    .setDepth(2000)
    .setStrokeStyle(3, color, 0.88);
  const glow = scene.add.circle(x, y, 18, color, 0.16)
    .setDepth(1999);
  scene.tweens.add({
    targets: ring,
    scale: 4.2,
    alpha: 0,
    duration: 240,
    ease: "Quad.easeOut",
    onComplete: () => ring.destroy()
  });
  scene.tweens.add({
    targets: glow,
    scale: 1.8,
    alpha: 0,
    duration: 220,
    ease: "Sine.easeOut",
    onComplete: () => glow.destroy()
  });
}

function runButtonAction(scene, x, y, action, color = 0xffd45a) {
  playTapEffect(scene, x, y, color);
  scene.cameras.main.zoomTo(1.012, 75, "Sine.easeOut", true, (_camera, progress) => {
    if (progress === 1) scene.cameras.main.zoomTo(1, 105);
  });
  scene.time.delayedCall(105, action);
}

function makeButton(scene, x, y, label, action, primary = false) {
  const width = IS_LANDSCAPE ? 190 : 230;
  const height = IS_LANDSCAPE ? 42 : 56;
  const c = scene.add.container(x, y);
  c.setSize(width, height);
  c.setInteractive({ useHandCursor: true });
  const shadow = scene.add.graphics();
  shadow.fillStyle(0x000000, 0.34);
  shadow.fillRoundedRect(-width / 2 + 4, -height / 2 + 7, width, height, 15);

  const glow = scene.add.graphics();
  glow.fillStyle(primary ? 0xffb43d : 0x163944, primary ? 0.36 : 0.28);
  glow.fillRoundedRect(-width / 2 - 5, -height / 2 - 4, width + 10, height + 10, 18);

  const face = scene.add.graphics();
  face.fillStyle(primary ? 0xffd45a : 0x0e252d, 1);
  face.fillRoundedRect(-width / 2, -height / 2, width, height, 15);
  face.fillStyle(primary ? 0xfff1a7 : 0x1e4650, 0.9);
  face.fillRoundedRect(-width / 2 + 4, -height / 2 + 4, width - 8, Math.floor(height * 0.38), 12);
  face.lineStyle(2, primary ? 0xfff6c4 : 0x5c8890, primary ? 0.95 : 0.62);
  face.strokeRoundedRect(-width / 2, -height / 2, width, height, 15);

  const hit = scene.add.rectangle(0, 0, width, height, 0xffffff, 0.001)
    .setInteractive({ useHandCursor: true });
  const text = scene.add.text(0, 1, label, {
    fontFamily: "Arial",
    fontSize: IS_LANDSCAPE ? "17px" : "20px",
    fontStyle: "900",
    color: primary ? "#19140f" : "#fff6ea"
  }).setOrigin(0.5);
  c.add([glow, shadow, face, text, hit]);
  let lastPress = -999;
  const press = () => {
    const now = scene.time ? scene.time.now : Date.now();
    if (now - lastPress < 160 || !c.active) return;
    lastPress = now;
    playSfx(scene, "uiClick", 0.22, 1.08);
    scene.tweens.add({ targets: c, scaleX: 0.94, scaleY: 0.94, duration: 60, yoyo: true, ease: "Quad.easeOut" });
    runButtonAction(scene, x, y, action, primary ? 0xffd45a : 0x76e5ff);
  };
  c.on("pointerover", () => {
    scene.tweens.add({ targets: c, y: y - 3, scaleX: 1.035, scaleY: 1.035, duration: 120, ease: "Quad.easeOut" });
  });
  c.on("pointerout", () => {
    scene.tweens.add({ targets: c, y, scaleX: 1, scaleY: 1, duration: 120, ease: "Quad.easeOut" });
  });
  c.on("pointerdown", press);
  hit.on("pointerdown", press);
  return { box: c, text };
}

function makeUiPill(scene, x, y, width, height, fill = 0x071820, alpha = 0.68) {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.24);
  g.fillRoundedRect(x - width / 2 + 3, y - height / 2 + 4, width, height, 10);
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(x - width / 2, y - height / 2, width, height, 10);
  g.lineStyle(1, 0xffffff, 0.16);
  g.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
  return g;
}

function makeHomeButton(scene, x, y, action) {
  const size = 44;
  const c = scene.add.container(x, y).setDepth(30);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.3);
  g.fillRoundedRect(-size / 2 + 3, -size / 2 + 4, size, size, 12);
  g.fillStyle(0x0e252d, 0.9);
  g.fillRoundedRect(-size / 2, -size / 2, size, size, 12);
  g.fillStyle(0x244b54, 0.82);
  g.fillRoundedRect(-size / 2 + 4, -size / 2 + 4, size - 8, 15, 8);
  g.lineStyle(2, 0x6c8d91, 0.75);
  g.strokeRoundedRect(-size / 2, -size / 2, size, size, 12);
  g.lineStyle(4, 0xfff6c4, 1);
  g.beginPath();
  g.moveTo(-11, -1);
  g.lineTo(0, -12);
  g.lineTo(11, -1);
  g.strokePath();
  g.lineStyle(0);
  g.fillStyle(0xffd45a, 1);
  g.fillRoundedRect(-9, -1, 18, 15, 3);
  g.fillStyle(0x0e252d, 1);
  g.fillRect(-3, 5, 6, 9);
  const hit = scene.add.zone(0, 0, size, size).setInteractive({ useHandCursor: true });
  c.add([g, hit]);
  hit.on("pointerover", () => scene.tweens.add({ targets: c, scale: 1.08, duration: 100, ease: "Quad.easeOut" }));
  hit.on("pointerout", () => scene.tweens.add({ targets: c, scale: 1, duration: 100, ease: "Quad.easeOut" }));
  hit.on("pointerdown", (_pointer, _x, _y, event) => {
    if (event) event.stopPropagation();
    playSfx(scene, "uiClick", 0.22, 1.08);
    scene.tweens.add({ targets: c, scale: 0.9, duration: 55, yoyo: true, ease: "Quad.easeOut" });
    runButtonAction(scene, x, y, action, 0xffd45a);
  });
  return c;
}

function createKeyedTexture(scene, key, sourceKey, sx, sy, sw, sh) {
  if (scene.textures.exists(key)) return;
  const source = scene.textures.get(sourceKey).getSourceImage();
  const canvasTexture = scene.textures.createCanvas(key, sw, sh);
  const canvas = canvasTexture.getSourceImage();
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.clearRect(0, 0, sw, sh);
  context.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  const image = context.getImageData(0, 0, sw, sh);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (g > 150 && r < 120 && b < 140) {
      data[i + 3] = 0;
    }
  }
  context.putImageData(image, 0, 0);
  canvasTexture.refresh();
}

function makeKnife(scene, x, y, def, scale = 1) {
  const c = scene.add.container(x, y).setScale(scale);
  const key = def.asset;
  const width = def.width || 46;
  const height = def.height || 118;
  const shadow = scene.add.image(4, 5, key)
    .setOrigin(0.5)
    .setDisplaySize(width, height)
    .setTint(0x000000)
    .setAlpha(0.32);
  const sprite = scene.add.image(0, 0, key)
    .setOrigin(0.5)
    .setDisplaySize(width, height)
    .setTint(def.tint);
  c.add([shadow, sprite]);
  return c;
}

function backgroundKeyForStage(stage = 1) {
  return BACKGROUNDS[(Math.max(1, stage) - 1) % BACKGROUNDS.length];
}

function fruitThemeForStage(stage = 1) {
  const key = backgroundKeyForStage(stage);
  if (key === "fruitBgWatermelon") return "watermelon";
  if (key === "fruitBgKiwi") return "kiwi";
  return "orange";
}

function createBackgroundImage(scene, stage = 1) {
  const key = scene.textures.exists(backgroundKeyForStage(stage)) ? backgroundKeyForStage(stage) : "fruitBgOrange";
  const bg = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDepth(-20);
  const scale = Math.max(GAME_WIDTH / bg.width, GAME_HEIGHT / bg.height);
  bg.setScale(scale);
  return bg;
}

function drawBackground(scene, stage = 1) {
  const bg = createBackgroundImage(scene, stage);
  scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.12)
    .setDepth(-19);
  return bg;
}

function drawStaticBackground(scene, key) {
  const bg = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDepth(-20);
  const scale = Math.max(GAME_WIDTH / bg.width, GAME_HEIGHT / bg.height);
  bg.setScale(scale);
  scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.1)
    .setDepth(-19);
  return bg;
}

function makeJuicyTarget(scene, radius, boss = false) {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();

  g.fillStyle(0x000000, 0.22);
  g.fillCircle(5, 7, radius + 9);

  const rim = boss ? 0xf25b3d : 0xe99342;
  const outer = boss ? 0xffa74e : 0xffc760;
  const inner = boss ? 0xffda75 : 0xffe384;
  g.fillStyle(rim, 1);
  g.fillCircle(0, 0, radius + 7);
  g.fillStyle(outer, 1);
  g.fillCircle(0, 0, radius);
  g.fillStyle(inner, 1);
  g.fillCircle(0, 0, radius * 0.82);

  [0.22, 0.42, 0.62, 0.78].forEach((scale, i) => {
    const color = i % 2 ? 0xf5b84e : 0xffd968;
    g.lineStyle(8, color, 1);
    g.strokeCircle(0, 0, radius * scale);
  });

  g.lineStyle(5, 0xf0a843, 0.9);
  g.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const r = radius * (0.2 + i * 0.13);
    const start = i * 0.8;
    g.arc(0, 0, r, start, start + Math.PI * 1.35);
  }
  g.strokePath();

  g.lineStyle(3, 0xfff0a2, 0.65);
  g.strokeCircle(-radius * 0.08, -radius * 0.1, radius * 0.54);

  c.add(g);
  return c;
}

function fruitTargetAssetForTheme(theme) {
  if (theme === "watermelon") return "targetWatermelon";
  if (theme === "kiwi") return "targetKiwi";
  return "targetOrange";
}

function makeStageTarget(scene, radius, boss = false, theme = "orange") {
  const assetKey = fruitTargetAssetForTheme(theme);
  if (!USE_FRUIT_TARGETS || !scene.textures.exists(assetKey)) {
    return makeJuicyTarget(scene, radius, boss);
  }

  const c = scene.add.container(0, 0);
  const shadow = scene.add.graphics();
  shadow.fillStyle(0x000000, 0.24);
  shadow.fillCircle(6, 8, radius + 10);
  const glowColor = theme === "kiwi" ? 0xd7f34a : theme === "watermelon" ? 0xff4f52 : 0xffc34b;
  shadow.lineStyle(5, glowColor, boss ? 0.8 : 0.48);
  shadow.strokeCircle(0, 0, radius + 3);
  c.add(shadow);

  const target = scene.add.image(0, 0, assetKey);
  const size = radius * 2.08;
  target.setDisplaySize(size, size);
  c.add(target);
  return c;
}

function makeApple(scene, x, y, scale = 1) {
  if (scene.textures.exists("appleSprite")) {
    return scene.add.image(x, y, "appleSprite").setDisplaySize(32 * scale, 34 * scale);
  }
  const c = scene.add.container(x, y).setScale(scale);
  const g = scene.add.graphics();
  g.fillStyle(0xd8302c, 1);
  g.fillCircle(0, 0, 15);
  g.fillStyle(0xff5b4f, 1);
  g.fillCircle(-5, -5, 8);
  g.fillStyle(0x4fc75d, 1);
  g.fillEllipse(13, -11, 18, 9);
  g.lineStyle(2, 0x2b7335, 1);
  g.lineBetween(6, -9, 16, -13);
  c.add(g);
  return c;
}

function makeSmallKnife(scene, x, y, scale = 1) {
  const c = scene.add.container(x, y).setScale(scale);
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, 1);
  g.beginPath();
  g.moveTo(0, -35);
  g.lineTo(9, 6);
  g.lineTo(-9, 6);
  g.closePath();
  g.fillPath();
  g.fillStyle(0xbfc9d4, 1);
  g.beginPath();
  g.moveTo(1, -30);
  g.lineTo(9, 6);
  g.lineTo(1, 6);
  g.closePath();
  g.fillPath();
  g.fillStyle(0x22292c, 1);
  g.fillRoundedRect(-4, 7, 8, 26, 3);
  for (let i = 0; i < 3; i += 1) {
    g.fillStyle(0xff794b, 1);
    g.fillRect(-6, 10 + i * 7, 12, 3);
  }
  c.add(g);
  return c;
}

class MenuScene extends Phaser.Scene {
  constructor() {
    super("menu");
  }

  preload() {
    this.load.image("homeFruitBg", "assets/home-fruit-background.png");
    this.load.image("fruitBgOrange", "assets/fruit-background.png");
    this.load.image("fruitBgWatermelon", "assets/fruit-background-watermelon.png");
    this.load.image("fruitBgKiwi", "assets/fruit-background-kiwi.png");
    this.load.image("targetOrange", "assets/target-orange.png");
    this.load.image("targetWatermelon", "assets/target-watermelon.png");
    this.load.image("targetKiwi", "assets/target-kiwi.png");
    this.load.image("knifeMain", "assets/knife-main.png");
    this.load.image("knifeRuby", "assets/knife-ruby.png");
    this.load.image("knifeAzure", "assets/knife-azure.png");
    this.load.image("knifeGold", "assets/knife-gold.png");
    this.load.image("knifeMoon", "assets/knife-moon.png");
    this.load.image("knifeLime", "assets/knife-lime.png");
    this.load.image("knifeRose", "assets/knife-rose.png");
    this.load.image("spriteSource", "assets/sprite-source.png");
    this.load.audio("uiClick", "assets/sounds/ui-click.ogg");
    this.load.audio("throwKnife", "assets/sounds/throw-soft.ogg");
    this.load.audio("hitWood", "assets/sounds/hit-wood.ogg");
    this.load.audio("appleSfx", "assets/sounds/apple.ogg");
    this.load.audio("failSfx", "assets/sounds/fail.ogg");
    this.load.audio("failThud", "assets/sounds/fail-thud.ogg");
    this.load.audio("stageClearSfx", "assets/sounds/stage-clear.ogg");
  }

  create() {
    createKeyedTexture(this, "appleSprite", "spriteSource", 130, 210, 520, 570);
    drawStaticBackground(this, "homeFruitBg");
    const cx = GAME_WIDTH / 2;
    const cy = IS_LANDSCAPE ? 98 : 205;
    const target = this.add.container(cx, cy);
    const menuStuckLayer = this.add.container(0, 0);
    target.add(menuStuckLayer);
    target.add(makeStageTarget(this, IS_LANDSCAPE ? 58 : 76, false, "orange"));
    for (let i = 0; i < 4; i += 1) {
      const angle = i / 4 * TAU + 0.22;
      const radial = IS_LANDSCAPE ? 53 : 69;
      const knife = makeKnife(this, Math.cos(angle) * radial, Math.sin(angle) * radial, knifeDef(), IS_LANDSCAPE ? 0.58 : 0.78);
      knife.rotation = angle - Math.PI / 2;
      menuStuckLayer.add(knife);
    }
    this.tweens.add({ targets: target, rotation: TAU, duration: 7200, repeat: -1, ease: "Linear" });
    this.tweens.add({ targets: target, scale: 1.06, yoyo: true, repeat: -1, duration: 950, ease: "Sine.easeInOut" });

    this.add.text(cx, cy + (IS_LANDSCAPE ? 70 : 125), "KNIFE", { fontFamily: "Arial", fontSize: IS_LANDSCAPE ? "34px" : "52px", fontStyle: "900", color: "#fff6ea" }).setOrigin(0.5);
    this.add.text(cx, cy + (IS_LANDSCAPE ? 99 : 168), "HIT PHASER", { fontFamily: "Arial", fontSize: IS_LANDSCAPE ? "18px" : "28px", fontStyle: "900", color: "#ffd45a" }).setOrigin(0.5);
    makeButton(this, cx, cy + (IS_LANDSCAPE ? 142 : 232), "Play", () => this.scene.start("game"), true);
    makeButton(this, cx, cy + (IS_LANDSCAPE ? 192 : 300), "Knives", () => this.scene.start("armory"));
    this.add.text(cx, GAME_HEIGHT - (IS_LANDSCAPE ? 18 : 92), `Best ${gameState.best}   Fruit ${gameState.apples}`, {
      fontFamily: "Arial", fontSize: IS_LANDSCAPE ? "13px" : "16px", fontStyle: "800", color: "#ffd45a"
    }).setOrigin(0.5);
  }
}

class ArmoryScene extends Phaser.Scene {
  constructor() {
    super("armory");
  }

  create() {
    drawStaticBackground(this, "homeFruitBg");
    const cx = GAME_WIDTH / 2;
    this.cards = [];
    this.add.text(cx, 50, "Knife Armory", {
      fontFamily: "Arial",
      fontSize: IS_LANDSCAPE ? "28px" : "32px",
      fontStyle: "900",
      color: "#fff6ea"
    }).setOrigin(0.5);
    makeUiPill(this, cx, IS_LANDSCAPE ? 82 : 88, 150, 38, 0x2d1b10, 0.7);
    this.appleText = this.add.text(cx, IS_LANDSCAPE ? 82 : 88, `Fruit: ${gameState.apples}`, {
      fontFamily: "Arial",
      fontSize: "17px",
      fontStyle: "900",
      color: "#ffd45a"
    }).setOrigin(0.5);

    const cols = IS_LANDSCAPE ? 3 : 2;
    const cardW = IS_LANDSCAPE ? 150 : 154;
    const cardH = IS_LANDSCAPE ? 116 : 132;
    const startX = cx - ((cols - 1) * (cardW + 16)) / 2;
    KNIVES.forEach((knife, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const x = startX + col * (cardW + 16);
      const y = (IS_LANDSCAPE ? 158 : 176) + row * (IS_LANDSCAPE ? 124 : 146);
      const card = this.add.graphics();
      const hit = this.add.zone(x, y, cardW, cardH).setInteractive({ useHandCursor: true });
      const preview = makeKnife(this, x, y - (IS_LANDSCAPE ? 18 : 22), knife, IS_LANDSCAPE ? 0.54 : 0.64);
      preview.rotation = -Math.PI / 2;
      this.tweens.add({ targets: preview, y: y - (IS_LANDSCAPE ? 22 : 27), yoyo: true, repeat: -1, duration: 760 + i * 80, ease: "Sine.easeInOut" });
      const nameText = this.add.text(x, y + (IS_LANDSCAPE ? 29 : 34), knife.name, {
        fontFamily: "Arial",
        fontSize: "16px",
        fontStyle: "900",
        color: "#fff6ea"
      }).setOrigin(0.5);
      const statusText = this.add.text(x, y + (IS_LANDSCAPE ? 50 : 56), "", {
        fontFamily: "Arial",
        fontSize: "14px",
        fontStyle: "900",
        color: "#ffd45a"
      }).setOrigin(0.5);
      this.cards.push({ knife, card, hit, preview, nameText, statusText, x, y, cardW, cardH });
      hit.on("pointerdown", () => {
        playSfx(this, "uiClick", 0.22, 1.08);
        playTapEffect(this, x, y, gameState.unlocked.has(knife.id) ? knife.trail : 0xffd45a);
        if (gameState.unlocked.has(knife.id)) {
          gameState.selectedKnife = knife.id;
          saveGame();
        } else if (gameState.apples >= knife.cost) {
          gameState.apples -= knife.cost;
          gameState.unlocked.add(knife.id);
          gameState.selectedKnife = knife.id;
          saveGame();
          this.tweens.add({ targets: preview, scale: 0.9, duration: 90, yoyo: true, ease: "Back.easeOut" });
        }
        this.refreshCards();
      });
    });
    this.refreshCards();
    makeButton(this, cx, GAME_HEIGHT - (IS_LANDSCAPE ? 34 : 58), "Back", () => this.scene.start("menu"));
  }

  refreshCards() {
    this.appleText.setText(`Fruit: ${gameState.apples}`);
    this.cards.forEach(({ knife, card, statusText, x, y, cardW, cardH }) => {
      const unlocked = gameState.unlocked.has(knife.id);
      const selected = gameState.selectedKnife === knife.id;
      card.clear();
      card.fillStyle(0x000000, 0.3);
      card.fillRoundedRect(x - cardW / 2 + 4, y - cardH / 2 + 6, cardW, cardH, 16);
      card.fillStyle(selected ? 0x5a3a16 : 0x0d242c, 0.92);
      card.fillRoundedRect(x - cardW / 2, y - cardH / 2, cardW, cardH, 16);
      card.fillStyle(selected ? 0xffd45a : 0x1d4850, selected ? 0.22 : 0.28);
      card.fillRoundedRect(x - cardW / 2 + 6, y - cardH / 2 + 6, cardW - 12, 48, 12);
      if (!unlocked) {
        card.fillStyle(0x000000, 0.22);
        card.fillRoundedRect(x - cardW / 2, y - cardH / 2, cardW, cardH, 16);
      }
      card.lineStyle(selected ? 3 : 1, selected ? 0xffd45a : 0x6c8d91, selected ? 1 : 0.66);
      card.strokeRoundedRect(x - cardW / 2, y - cardH / 2, cardW, cardH, 16);
      statusText.setText(unlocked ? (selected ? "Equipped" : "Select") : `${knife.cost} fruit`);
      statusText.setColor(unlocked ? "#9be15d" : "#ffd45a");
    });
  }
}

class CreditsScene extends Phaser.Scene {
  constructor() {
    super("credits");
  }

  create() {
    drawBackground(this);
    const cx = GAME_WIDTH / 2;
    this.add.text(cx, 95, "Credits", { fontFamily: "Arial", fontSize: "38px", fontStyle: "900", color: "#fff6ea" }).setOrigin(0.5);
    [
      "Phaser migration and game code: Codex",
      "Browser game framework: Phaser 3",
      "Knife assets: Kutejnikov Daggers, CC0",
      "Audio: Kenney sound packs, CC0",
      "Design: precision arcade knife throwing"
    ].forEach((line, i) => {
      this.add.text(cx, 165 + i * 36, line, { fontFamily: "Arial", fontSize: "18px", color: "#c8c0b5" }).setOrigin(0.5);
    });
    makeButton(this, cx, GAME_HEIGHT - 66, "Back", () => this.scene.start("menu"));
  }
}

class GameScene extends Phaser.Scene {
  constructor() {
    super("game");
  }

  create() {
    this.level = 1;
    this.bg = drawBackground(this, this.level);
    this.clearUi = null;
    this.trailDots = [];
    this.score = 0;
    this.combo = 0;
    this.misses = 0;
    this.canThrow = true;
    this.flying = null;
    this.knives = [];
    this.apples = [];
    this.makeHud();
    this.createTarget();
    this.input.on("pointerdown", (_pointer, currentlyOver = []) => {
      if (currentlyOver.length) return;
      this.throwKnife();
    });
    this.input.keyboard.on("keydown-SPACE", () => this.throwKnife());
    this.input.keyboard.on("keydown-ESC", () => this.scene.start("menu"));
  }

  setStageBackground(stage) {
    const previous = this.bg;
    this.bg = createBackgroundImage(this, stage).setAlpha(0);
    this.tweens.add({
      targets: this.bg,
      alpha: 1,
      duration: 420,
      ease: "Sine.easeOut"
    });
    if (previous) {
      this.tweens.add({
        targets: previous,
        alpha: 0,
        duration: 420,
        ease: "Sine.easeOut",
        onComplete: () => previous.destroy()
      });
    }
  }

  makeHud() {
    this.scoreText = this.add.text(12, 14, "0", { fontFamily: "Arial", fontSize: "18px", fontStyle: "900", color: "#ffb743" });
    this.stageText = this.add.text(GAME_WIDTH / 2, 30, "Stage 1", { fontFamily: "Arial", fontSize: "16px", fontStyle: "900", color: "#ffd45a" }).setOrigin(0.5);
    this.comboText = this.add.text(GAME_WIDTH / 2, 12, "x0", { fontFamily: "Arial", fontSize: "15px", fontStyle: "900", color: "#ffffff" }).setOrigin(0.5);
    this.appleText = this.add.text(GAME_WIDTH - 12, 14, `${gameState.apples} 🍎`, {
      fontFamily: "Arial", fontSize: "17px", fontStyle: "900", color: "#ffd45a"
    }).setOrigin(1, 0);
  }

  updateHud() {
    this.stageText.setText(`Stage ${this.level}`);
    this.scoreText.setText(`${this.score}`);
    this.comboText.setText(`x${this.combo}`);
    this.appleText.setText(`${gameState.apples} 🍎`);
  }

  makeHud() {
    makeUiPill(this, 58, 34, 96, 44);
    makeUiPill(this, GAME_WIDTH / 2, 34, 126, 48, 0x2d1b10, 0.72);
    makeUiPill(this, GAME_WIDTH - 62, 34, 104, 44);
    makeUiPill(this, GAME_WIDTH / 2, 76, 104, 28, 0x2d1010, 0.62);

    this.scoreText = this.add.text(58, 29, "0", {
      fontFamily: "Arial",
      fontSize: "22px",
      fontStyle: "900",
      color: "#ffd45a"
    }).setOrigin(0.5);
    this.add.text(58, 48, "SCORE", {
      fontFamily: "Arial",
      fontSize: "10px",
      fontStyle: "900",
      color: "#d8c7af"
    }).setOrigin(0.5);

    this.stageText = this.add.text(GAME_WIDTH / 2, 27, "Stage 1", {
      fontFamily: "Arial",
      fontSize: "18px",
      fontStyle: "900",
      color: "#fff6ea"
    }).setOrigin(0.5);
    this.comboText = this.add.text(GAME_WIDTH / 2, 49, "Combo x0", {
      fontFamily: "Arial",
      fontSize: "12px",
      fontStyle: "900",
      color: "#ffd45a"
    }).setOrigin(0.5);
    this.missText = this.add.text(GAME_WIDTH / 2, 76, `Miss ${this.misses}/${MAX_MISSES}`, {
      fontFamily: "Arial",
      fontSize: "12px",
      fontStyle: "900",
      color: "#ffb2a0"
    }).setOrigin(0.5);

    this.appleText = this.add.text(GAME_WIDTH - 62, 33, `${gameState.apples}`, {
      fontFamily: "Arial",
      fontSize: "23px",
      fontStyle: "900",
      color: "#ffd45a"
    }).setOrigin(0.5);
    makeApple(this, GAME_WIDTH - 25, 32, 0.58);
    makeHomeButton(this, 36, GAME_HEIGHT - 42, () => this.scene.start("menu"));
  }

  updateHud() {
    this.stageText.setText(`Stage ${this.level}`);
    this.scoreText.setText(`${this.score}`);
    this.comboText.setText(`Combo x${this.combo}`);
    this.appleText.setText(`${gameState.apples}`);
    this.missText.setText(`Miss ${Math.min(this.misses, MAX_MISSES)}/${MAX_MISSES}`);
  }

  createTarget() {
    this.canThrow = true;
    this.roundEnded = false;
    this.targetRadius = TARGET_RADIUS;
    this.targetX = GAME_WIDTH / 2;
    this.targetY = TARGET_CENTER_Y;
    this.target = this.add.container(this.targetX, this.targetY);
    this.stuckLayer = this.add.container(0, 0);
    this.appleLayer = this.add.container(0, 0);
    this.targetItems = [];
    this.rotationProfile = rotationProfile(this.level);
    this.targetDirection = this.rotationProfile.direction;
    this.targetSpeed = this.rotationProfile.base * this.targetDirection;
    this.nextReverseAt = this.rotationProfile.reverseEvery ? this.time.now + this.rotationProfile.reverseEvery : 0;
    this.reversingUntil = 0;
    this.pendingDirection = this.targetDirection;
    this.knivesLeft = Math.min(12, 4 + Math.floor(this.level * 0.72));

    this.target.add(this.stuckLayer);
    this.target.add(makeStageTarget(this, this.targetRadius, this.level % 5 === 0, fruitThemeForStage(this.level)));
    this.target.add(this.appleLayer);
    this.tweens.add({
      targets: this.target,
      scale: 1.018,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut"
    });

    const preKnives = Math.min(6, Math.floor(this.level / 2));
    for (let i = 0; i < preKnives; i += 1) this.addStuckKnife(this.freeAngle(0.42), KNIVES[i % KNIVES.length].id, false);
    const appleCount = Math.min(3, 1 + Math.floor(this.level / 3));
    for (let i = 0; i < appleCount; i += 1) this.addApple(this.freeAngle(0.34));
    this.readyKnife = makeKnife(this, GAME_WIDTH / 2, READY_KNIFE_Y, knifeDef(), READY_KNIFE_SCALE);
    this.tweens.add({ targets: this.readyKnife, y: this.readyKnife.y - 8, yoyo: true, repeat: -1, duration: 520, ease: "Sine.easeInOut" });
    this.drawKnifeCounter();
    this.updateHud();
  }

  drawKnifeCounter() {
    if (this.counter) this.counter.destroy(true);
    this.counter = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT - 44);
    const bg = this.add.graphics();
    bg.fillStyle(0x061219, 0.62);
    bg.fillRoundedRect(-66, -24, 132, 42, 10);
    bg.lineStyle(1, 0xffffff, 0.14);
    bg.strokeRoundedRect(-66, -24, 132, 42, 10);
    this.counter.add(bg);
    for (let i = 0; i < this.knivesLeft; i += 1) {
      const icon = makeKnife(this, (i - (this.knivesLeft - 1) / 2) * 18, 0, knifeDef(), 0.32);
      this.counter.add(icon);
    }
  }

  freeAngle(minGap) {
    for (let i = 0; i < 200; i += 1) {
      const angle = Math.random() * TAU;
      if (this.targetItems.every((item) => angleGap(angle, item.angle) > minGap)) return angle;
    }
    return Math.random() * TAU;
  }

  addApple(angle) {
    const appleRadius = this.targetRadius + 3;
    const apple = makeApple(this, Math.cos(angle) * appleRadius, Math.sin(angle) * appleRadius, 0.88);
    apple.rotation = -angle;
    this.appleLayer.add(apple);
    this.targetItems.push({ type: "apple", angle, body: apple, hit: false });
  }

  addStuckKnife(angle, knifeId, animate = true) {
    const radial = this.targetRadius - 7;
    const knife = makeKnife(this, Math.cos(angle) * radial, Math.sin(angle) * radial, knifeDef(knifeId), 0.88);
    knife.rotation = angle - Math.PI / 2;
    this.stuckLayer.add(knife);
    this.targetItems.push({ type: "knife", angle, body: knife });
    if (animate) {
      knife.x = Math.cos(angle) * (this.targetRadius + 24);
      knife.y = Math.sin(angle) * (this.targetRadius + 24);
      knife.scale = 1.05;
      this.tweens.add({
        targets: knife,
        x: Math.cos(angle) * radial,
        y: Math.sin(angle) * radial,
        scale: 0.88,
        duration: 120,
        ease: "Back.easeOut"
      });
      this.tweens.add({ targets: knife, rotation: knife.rotation + 0.04, yoyo: true, duration: 65, repeat: 1, ease: "Sine.easeInOut" });
    }
  }

  throwKnife() {
    if (!this.canThrow || this.flying || this.knivesLeft <= 0) return;
    this.canThrow = false;
    playSfx(this, "throwKnife", 0.22, 1.25 + Math.random() * 0.08);
    if (this.readyKnife) this.readyKnife.destroy();
    const def = knifeDef();
    this.flying = makeKnife(this, GAME_WIDTH / 2, READY_KNIFE_Y, def, READY_KNIFE_SCALE);
    this.flying.setScale(0.9);
    this.tweens.add({ targets: this.flying, scale: 1.16, duration: 70, yoyo: true, ease: "Back.easeOut" });
    this.tweens.add({
      targets: this.flying,
      y: this.targetY + this.targetRadius + 46,
      duration: 128,
      ease: "Cubic.easeIn",
      onUpdate: () => this.addTrailDot(this.flying.x, this.flying.y + 26, def.trail),
      onComplete: () => this.resolveHit()
    });
  }

  addTrailDot(x, y, color) {
    const dot = this.add.ellipse(x, y, 12, 24, color, 0.42);
    this.trailDots.push(dot);
    this.tweens.add({
      targets: dot,
      alpha: 0,
      scaleX: 0.2,
      scaleY: 0.05,
      duration: 210,
      ease: "Quad.easeOut",
      onComplete: () => {
        Phaser.Utils.Array.Remove(this.trailDots, dot);
        dot.destroy();
      }
    });
  }

  resolveHit() {
    const visualAngle = Math.PI / 2;
    const localAngle = norm(visualAngle - this.target.rotation);
    const collision = this.targetItems.some((item) => item.type === "knife" && angleGap(localAngle, item.angle) < 0.23);

    if (collision) {
      this.registerMiss();
      return;
    }

    this.embedFlyingKnife(localAngle);
    playSfx(this, "hitWood", 0.34, 0.92 + Math.random() * 0.12);
    this.knivesLeft -= 1;
    this.combo += 1;
    this.score += 10 + this.level + this.combo * 2;
    if (this.score > gameState.best) {
      gameState.best = this.score;
      saveGame();
    }
    this.cameras.main.shake(55, 0.0035);
    this.tweens.add({ targets: this.target, scaleX: 1.08, scaleY: 0.94, yoyo: true, duration: 85, ease: "Back.easeOut" });
    this.checkApple(localAngle);
    this.drawKnifeCounter();
    this.updateHud();
    this.pulseHud();

    if (this.knivesLeft <= 0) this.clearStage();
    else {
      this.time.delayedCall(115, () => {
        this.readyKnife = makeKnife(this, GAME_WIDTH / 2, READY_KNIFE_Y, knifeDef(), READY_KNIFE_SCALE);
        this.canThrow = true;
      });
    }
  }

  registerMiss() {
    this.misses += 1;
    this.combo = 0;
    playSfx(this, "failThud", 0.28, 0.9);
    this.updateHud();
    this.tweens.add({ targets: this.missText, scale: 1.28, duration: 90, yoyo: true, ease: "Back.easeOut" });

    if (this.misses > MAX_MISSES) {
      this.gameOver();
      return;
    }

    if (this.flying) {
      this.tweens.add({
        targets: this.flying,
        x: this.flying.x + Phaser.Math.Between(-50, 50),
        y: this.flying.y + 80,
        rotation: this.flying.rotation + Phaser.Math.FloatBetween(-1.2, 1.2),
        alpha: 0,
        duration: 220,
        ease: "Quad.easeIn",
        onComplete: () => {
          if (this.flying) {
            this.flying.destroy();
            this.flying = null;
          }
        }
      });
    }
    this.cameras.main.shake(95, 0.006);
    this.time.delayedCall(260, () => {
      if (this.roundEnded) return;
      this.readyKnife = makeKnife(this, GAME_WIDTH / 2, READY_KNIFE_Y, knifeDef(), READY_KNIFE_SCALE);
      this.canThrow = true;
    });
  }

  gameOver() {
    this.roundEnded = true;
    this.canThrow = false;
    playSfx(this, "failSfx", 0.38, 0.95);
    if (this.flying) {
      this.flying.destroy();
      this.flying = null;
    }
    this.cameras.main.shake(160, 0.012);
    this.add.text(GAME_WIDTH / 2, GAME_HEIGHT * 0.58, "Game Over", {
      fontFamily: "Arial", fontSize: "44px", fontStyle: "900", color: "#fff6ea"
    }).setOrigin(0.5);
    makeButton(this, GAME_WIDTH / 2, GAME_HEIGHT * 0.66, "Restart", () => this.scene.restart(), true);
    makeButton(this, GAME_WIDTH / 2, GAME_HEIGHT * 0.75, "Menu", () => this.scene.start("menu"));
  }

  embedFlyingKnife(localAngle) {
    const finalRadial = this.targetRadius - 7;
    const contactRadial = this.targetRadius + 46;
    if (this.flying) {
      this.flying.destroy();
      this.flying = null;
    }

    const knife = makeKnife(
      this,
      Math.cos(localAngle) * contactRadial,
      Math.sin(localAngle) * contactRadial,
      knifeDef(),
      1.08
    );
    knife.rotation = localAngle - Math.PI / 2;
    this.stuckLayer.add(knife);
    this.targetItems.push({ type: "knife", angle: localAngle, body: knife });

    const sparkColor = knifeDef().trail;
    for (let i = 0; i < 18; i += 1) {
      const drop = this.add.circle(
        this.targetX + Math.cos(localAngle + this.target.rotation) * this.targetRadius,
        this.targetY + Math.sin(localAngle + this.target.rotation) * this.targetRadius,
        2 + Math.random() * 5,
        sparkColor,
        0.7
      );
      this.tweens.add({
        targets: drop,
        x: drop.x + (Math.random() - 0.5) * 70,
        y: drop.y + (Math.random() - 0.5) * 60,
        alpha: 0,
        scale: 0.2,
        duration: 320,
        ease: "Quad.easeOut",
        onComplete: () => drop.destroy()
      });
    }
    const ring = this.add.circle(
      this.targetX + Math.cos(localAngle + this.target.rotation) * this.targetRadius,
      this.targetY + Math.sin(localAngle + this.target.rotation) * this.targetRadius,
      10,
      sparkColor,
      0
    ).setStrokeStyle(3, sparkColor, 0.8);
    this.tweens.add({
      targets: ring,
      scale: 2.3,
      alpha: 0,
      duration: 260,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy()
    });

    this.tweens.add({
      targets: knife,
      x: Math.cos(localAngle) * finalRadial,
      y: Math.sin(localAngle) * finalRadial,
      scale: 0.91,
      duration: 165,
      ease: "Back.easeOut",
      onComplete: () => {
        this.tweens.add({
          targets: knife,
          x: Math.cos(localAngle) * (finalRadial + 4),
          y: Math.sin(localAngle) * (finalRadial + 4),
          scale: 0.88,
          duration: 80,
          yoyo: true,
          ease: "Sine.easeInOut"
        });
      }
    });
    this.tweens.add({
      targets: knife,
      rotation: knife.rotation + 0.028,
      yoyo: true,
      repeat: 2,
      duration: 65,
      ease: "Sine.easeInOut"
    });
  }

  pulseHud() {
    this.tweens.add({ targets: this.scoreText, scale: 1.18, duration: 70, yoyo: true, ease: "Back.easeOut" });
    if (this.combo > 1) {
      this.tweens.add({ targets: this.comboText, scale: 1.2, duration: 75, yoyo: true, ease: "Back.easeOut" });
    }
  }

  checkApple(localAngle) {
    this.targetItems.forEach((item) => {
      if (item.type === "apple" && !item.hit && angleGap(localAngle, item.angle) < 0.18) {
        item.hit = true;
        playSfx(this, "appleSfx", 0.28, 1.05);
        const world = this.target.getWorldTransformMatrix().transformPoint(item.body.x, item.body.y);
        const pickup = makeApple(this, world.x, world.y, 0.76);
        this.tweens.add({
          targets: item.body,
          scale: 0.15,
          alpha: 0,
          duration: 110,
          ease: "Quad.easeOut",
          onComplete: () => item.body.destroy()
        });
        gameState.apples += 1;
        this.score += 60;
        saveGame();
        this.tweens.add({
          targets: pickup,
          x: GAME_WIDTH - 25,
          y: 32,
          scale: 0.32,
          alpha: 0.92,
          duration: 360,
          ease: "Cubic.easeInOut",
          onComplete: () => pickup.destroy()
        });
        this.tweens.add({ targets: this.appleText, scale: 1.18, duration: 90, yoyo: true, ease: "Back.easeOut" });
      }
    });
  }

  clearStage() {
    this.canThrow = false;
    this.roundEnded = true;
    playSfx(this, "stageClearSfx", 0.34, 1);
    this.cameras.main.zoomTo(1.035, 90, "Sine.easeOut", true, (_camera, progress) => {
      if (progress === 1) this.cameras.main.zoomTo(1, 160);
    });
    for (let i = 0; i < 70; i += 1) {
      const color = [0xc47a3d, 0xffb43d, 0xff8b1f, 0xffd45a][Math.floor(Math.random() * 4)];
      const chip = this.add.rectangle(this.targetX, this.targetY, 10 + Math.random() * 24, 5 + Math.random() * 15, color);
      this.tweens.add({
        targets: chip,
        x: this.targetX + (Math.random() - 0.5) * 520,
        y: this.targetY + (Math.random() - 0.5) * 360,
        rotation: Math.random() * TAU,
        alpha: 0,
        duration: 600 + Math.random() * 280,
        ease: "Cubic.easeOut",
        onComplete: () => chip.destroy()
      });
    }
    this.target.destroy();
    if (this.readyKnife) this.readyKnife.destroy();
    if (this.counter) this.counter.destroy(true);
    this.time.delayedCall(550, () => {
      this.clearUi = this.add.container(0, 0);
      const msg = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT * 0.55, "Stage Clear", {
        fontFamily: "Arial", fontSize: "42px", fontStyle: "900", color: "#fff6ea"
      }).setOrigin(0.5);
      const button = makeButton(this, GAME_WIDTH / 2, GAME_HEIGHT * 0.66, "Continue", () => {
        if (this.clearUi) {
          this.clearUi.destroy(true);
          this.clearUi = null;
        }
        this.level += 1;
        this.setStageBackground(this.level);
        this.createTarget();
      }, true);
      this.clearUi.add([msg, button.box]);
    });
  }

  update() {
    if (!this.target || this.roundEnded) return;
    const profile = this.rotationProfile || rotationProfile(this.level);
    if (profile.reverseEvery && this.time.now >= this.nextReverseAt) {
      this.pendingDirection = this.targetDirection * -1;
      this.reversingUntil = this.time.now + 260;
      this.nextReverseAt = this.time.now + profile.reverseEvery + Phaser.Math.Between(-450, 450);
    }
    if (this.reversingUntil && this.time.now >= this.reversingUntil) {
      this.targetDirection = this.pendingDirection;
      this.reversingUntil = 0;
    }
    const wave = profile.wave ? Math.sin(this.time.now * profile.waveRate) * profile.wave : 0;
    const desiredSpeed = this.reversingUntil ? 0 : (profile.base + wave) * this.targetDirection;
    this.targetSpeed += (desiredSpeed - this.targetSpeed) * profile.reverseBlend;
    this.target.rotation += this.targetSpeed;
  }
}

if (!window.Phaser) {
  document.getElementById("game").innerHTML = "<p style='color:white;text-align:center;margin-top:40vh;font:700 20px Arial'>Phaser could not load. Check your internet connection.</p>";
} else {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#101218",
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_WIDTH,
      height: GAME_HEIGHT
    },
    scene: [MenuScene, ArmoryScene, GameScene],
    render: {
      antialias: true,
      pixelArt: false
    }
  });

  let resizeTimer = null;
  let lastViewport = viewportSize();

  function applyResponsiveResize() {
    const nextViewport = viewportSize();
    if (nextViewport.width === lastViewport.width && nextViewport.height === lastViewport.height) return;
    lastViewport = nextViewport;
    updateResponsiveMetrics();
    game.scale.setGameSize(GAME_WIDTH, GAME_HEIGHT);
    game.scale.resize(GAME_WIDTH, GAME_HEIGHT);
    game.scale.refresh();
    const activeScenes = game.scene.getScenes(true);
    activeScenes.forEach((scene) => {
      if (scene?.scene) scene.scene.restart();
    });
  }

  function queueResponsiveResize(delay = 80) {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyResponsiveResize, delay);
  }

  window.addEventListener("resize", () => queueResponsiveResize(80));
  window.addEventListener("orientationchange", () => queueResponsiveResize(180));
  window.visualViewport?.addEventListener("resize", () => queueResponsiveResize(80));
  window.setInterval(applyResponsiveResize, 350);
}
