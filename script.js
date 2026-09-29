import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// Canvas setup
const canvas = document.getElementById("game");
const ctx = canvas ? canvas.getContext("2d") : null;

// --- Resolution-independent sizing -----------------------------------------
let viewW = window.innerWidth;
let viewH = window.innerHeight;
let DPR = 1;

const VEG_BASE_MAX_HEIGHT_PX = 45 + 2.2 * 55;
let vegGlobalScale = 1;
function updateVegGlobalScale() {
  if (!viewH) return;
  const targetMaxHeight = viewH * 0.5;
  vegGlobalScale = Math.min(1.7, Math.max(0.5, targetMaxHeight / VEG_BASE_MAX_HEIGHT_PX));
}

function resizeCanvas() {
  if (!canvas) return;
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  DPR = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
  canvas.style.width = viewW + 'px';
  canvas.style.height = viewH + 'px';
  canvas.width = Math.round(viewW * DPR);
  canvas.height = Math.round(viewH * DPR);
  if (ctx) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  updateVegGlobalScale();
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
window.addEventListener('orientationchange', resizeCanvas);

// Physics variables
let x = 100;
let y = canvas ? viewH / 2 : 300;
let vx = 0;
let vy = 0;
let rotation = 0;
const gravity = 0.6;
const jumpForce = 18;
const moveAccel = 0.8;
const maxSpeed = 15;
const airResist = 0.985;
const groundFriction = 0.92;
let onGround = false;
const ballRadius = 34;

let keys = {};
let gameStarted = false;
let currentSection = -1;
let contactIconsAnimated = false;

let cameraY = 0;
let zoomLevel = 1;
let _zoomTarget = 1;

// ===== END OF ROAD (after Contact) =====
const CONTACT_X = 11000;
const END_FADE_START_X = 11350;
const WORLD_END_X = 12100;

let endOfRoadState = {
  fading: false,
  fade: 1,
  archiveShown: false,
  rabbitHoleShown: false,
  transitionT: 0,
  screenFade: 0
};

const STAR_COUNT_FAR = 70;
const STAR_COUNT_MID = 38;
const STAR_COUNT_NEAR = 18;
const starsFar = [];
const starsMid = [];
const starsNear = [];
const STAR_WORLD_WIDTH = 17000;

(function initStars() {
  for (let i = 0; i < STAR_COUNT_FAR; i++) {
    starsFar.push({
      wx: Math.random() * STAR_WORLD_WIDTH,
      y: Math.random() * 0.6,
      r: 0.6 + Math.random() * 0.6,
      tw: Math.random() * Math.PI * 2
    });
  }
  for (let i = 0; i < STAR_COUNT_MID; i++) {
    starsMid.push({
      wx: Math.random() * STAR_WORLD_WIDTH,
      y: Math.random() * 0.58,
      r: 1.0 + Math.random() * 0.9,
      tw: Math.random() * Math.PI * 2
    });
  }
  for (let i = 0; i < STAR_COUNT_NEAR; i++) {
    starsNear.push({
      wx: Math.random() * STAR_WORLD_WIDTH,
      y: Math.random() * 0.56,
      r: 1.6 + Math.random() * 1.6,
      tw: Math.random() * Math.PI * 2
    });
  }
})();

const horizonLights = [
  { x: 600, hue: 'warm', size: 1.0, intensity: 1.0 },
  { x: 900, hue: 'warm', size: 0.8, intensity: 0.8 },
  { x: 1300, hue: 'warm', size: 1.1, intensity: 1.1 },
  { x: 1800, hue: 'berlin', size: 1.2, intensity: 1.2 },
  { x: 2100, hue: 'berlin', size: 0.9, intensity: 1.0 },
  { x: 2400, hue: 'berlin', size: 1.3, intensity: 1.3 },
  { x: 2800, hue: 'berlin', size: 1.0, intensity: 1.0 },
  { x: 3200, hue: 'berlin', size: 1.1, intensity: 1.1 },
  { x: 3600, hue: 'warm', size: 0.85, intensity: 0.9 },
  { x: 4100, hue: 'travel', size: 1.0, intensity: 1.0 },
  { x: 4700, hue: 'travel', size: 1.15, intensity: 1.15 },
  { x: 5100, hue: 'travel', size: 0.9, intensity: 0.95 },
  { x: 5500, hue: 'travel', size: 1.05, intensity: 1.05 },
  { x: 5900, hue: 'travel', size: 1.2, intensity: 1.2 },
  { x: 6400, hue: 'travel', size: 0.95, intensity: 0.95 },
  { x: 6900, hue: 'travel', size: 1.0, intensity: 1.0 },
  { x: 7300, hue: 'greece', size: 1.1, intensity: 1.1 },
  { x: 7800, hue: 'greece', size: 1.3, intensity: 1.3 },
  { x: 8300, hue: 'greece', size: 1.0, intensity: 1.0 },
  { x: 8800, hue: 'greece', size: 1.15, intensity: 1.15 },
  { x: 9300, hue: 'greece', size: 0.95, intensity: 0.95 },
  { x: 9700, hue: 'greece', size: 1.2, intensity: 1.2 }
];

const HUE_PALETTE = {
  warm:   { core: [255, 222, 150], glow: [212, 175, 55] },
  berlin: { core: [255, 214, 128], glow: [220, 160, 50] },
  travel: { core: [255, 200, 132], glow: [200, 138, 42] },
  greece: { core: [214, 228, 245], glow: [164, 190, 215] }
};

const resonanceParticles = [];
const PARTICLE_MAX = 120;
let resonanceTimer = 0;
let wasOnGround = false;

function spawnResonanceParticle() {
  if (resonanceParticles.length >= PARTICLE_MAX) return;
  const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.6;
  const speed = 0.25 + Math.random() * 0.7;
  const golden = Math.random() < 0.75;
  const wx = x + (Math.random() - 0.5) * 18;
  const wy = y - ballRadius * 0.2 + (Math.random() - 0.5) * 8;
  resonanceParticles.push({
    wx, wy,
    pwx: wx, pwy: wy,
    vx: Math.cos(angle) * speed * 0.4 + vx * 0.05,
    vy: Math.sin(angle) * speed - 0.2 - Math.random() * 0.3,
    life: 1,
    r0: 1.2 + Math.random() * 1.8,
    golden,
    seed: Math.random() * Math.PI * 2,
    twinkleSpeed: 4 + Math.random() * 5,
    sparkle: golden && Math.random() < 0.16
  });
}

function spawnLandingDust() {
  const count = 6 + Math.floor(Math.random() * 4);
  for (let i = 0; i < count; i++) {
    if (resonanceParticles.length >= PARTICLE_MAX) break;
    const side = Math.random() < 0.5 ? -1 : 1;
    const speed = 0.4 + Math.random() * 1.0;
    const up = 0.2 + Math.random() * 0.6;
    const dwx = x + side * Math.random() * ballRadius * 0.7;
    const dwy = getGround(x) - ballRadius + 2;
    resonanceParticles.push({
      wx: dwx, wy: dwy,
      pwx: dwx, pwy: dwy,
      vx: side * speed * (0.5 + Math.random()),
      vy: -up,
      life: 1,
      r0: 1.0 + Math.random() * 1.4,
      golden: Math.random() < 0.4,
      seed: Math.random() * Math.PI * 2,
      twinkleSpeed: 4 + Math.random() * 5,
      sparkle: false
    });
  }
}

const soundRings = [];
const RING_MAX = 12;

function spawnSoundRing(worldX, worldY) {
  if (soundRings.length >= RING_MAX) soundRings.shift();
  soundRings.push({ wx: worldX, wy: worldY, t: 0, life: 1 });
}

function rand(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function biomeForWorldX(wx) {
  if (wx < 1400) return 'home';
  if (wx < 3600) return 'berlin';
  if (wx < 5800) return 'travel';
  return 'greece';
}

function poissonScatter(width, minDist, rngFn) {
  const cell = minDist / Math.SQRT2;
  const cols = Math.ceil(width / cell);
  const grid = new Array(cols).fill(-1);
  const points = [];
  function accept(px) {
    const ci = Math.floor(px / cell);
    for (let i = Math.max(0, ci - 2); i <= Math.min(cols - 1, ci + 2); i++) {
      if (grid[i] < 0) continue;
      if (Math.abs(px - points[grid[i]]) < minDist) return false;
    }
    return true;
  }
  for (let attempt = 0; attempt < width * 40; attempt++) {
    const px = rngFn() * width;
    if (!accept(px)) continue;
    points.push(px);
    grid[Math.floor(px / cell)] = points.length - 1;
    if (points.length > 350) break;
  }
  return points;
}

function buildVegSet(densityScale, minDist, rng, sizeRange, typeWeights) {
  const worldEnd = 10500;
  const points = poissonScatter(worldEnd, minDist, rng);
  const list = [];
  for (let i = 0; i < points.length; i++) {
    const wx = points[i];
    const biome = biomeForWorldX(wx);
    const biomeScale = (
      biome === 'berlin' ? densityScale * 1.05 :
      biome === 'travel' ? densityScale * 0.58 :
      biome === 'greece' ? densityScale * 0.95 :
      densityScale * 0.45
    );
    if (rng() > biomeScale) continue;
    const sMin = sizeRange[0];
    const sMax = sizeRange[1];
    const size = sMin + rng() * (sMax - sMin);
    let type = 'grass';
    const w = typeWeights;
    const r = rng();
    let acc = 0;
    for (const key in w) {
      acc += w[key];
      if (r < acc) { type = key; break; }
    }
    list.push({
      wx: wx,
      size: size,
      seed: Math.floor(rng() * 1e7),
      type: type,
      biome: biome
    });
  }
  return list;
}

const rngFar = rand(918273);
const rngMid = rand(445566);
const rngNear = rand(1234567);
const rngGlow = rand(778899);
const rngFore = rand(3141592);

const vegFar = buildVegSet(0.82, 55, rngFar, [0.25, 0.55], { slap: 1.0 });
const vegMid = buildVegSet(0.62, 90, rngMid, [0.55, 1.15], { cypress: 0.30, olive: 0.40, bush: 0.30 });
const vegNear = buildVegSet(0.70, 55, rngNear, [0.85, 1.55], {
  grass: 0.44, reed: 0.16, bush: 0.18, olivetree: 0.14, cypress: 0.08
});
const vegFore = buildVegSet(0.16, 320, rngFore, [1.3, 2.2], { cypress: 0.5, olivetree: 0.5 });
updateVegGlobalScale();

const glowFlowers = [];
(function buildGlowFlowers() {
  const count = 10;
  for (let i = 0; i < count; i++) {
    const wx = 7200 + rngGlow() * 3000;
    glowFlowers.push({
      wx: wx,
      size: 0.7 + rngGlow() * 0.7,
      phase: rngGlow() * Math.PI * 2
    });
  }
})();

const LEFT_HILL_BASE_X = 100;
const LEFT_HILL_TOP_X = -650;
const LEFT_HILL_END_X = -820;
const LEFT_HILL_BLEND = 220;
const LEFT_REVEAL_X = -620;

const leftSecretState = { alpha: 0 };
const endSecretState = { alpha: 0 };

function hash2(wx, salt) {
  const s = Math.sin(wx * 0.013 + salt * 17.23) * 43758.5453;
  return s - Math.floor(s);
}

function fbm(wx, salt, lac, gain, oct) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    const phase = hash2(Math.floor(wx * freq / 50) + salt * 101, i + 1) * 1000;
    sum += amp * Math.sin(wx * freq * 0.0041 + phase);
    norm += amp;
    amp *= gain;
    freq *= lac;
  }
  return sum / Math.max(0.001, norm);
}

function leftHillOffset(worldX, totalRise, exponent, noiseSalt) {
  const hillP = Math.min(1, Math.max(0, (LEFT_HILL_BASE_X - worldX) / (LEFT_HILL_BASE_X - LEFT_HILL_TOP_X)));
  const riseCurve = Math.pow(hillP, exponent) * 0.94 + (1 - Math.cos(hillP * Math.PI)) * 0.5 * 0.06;
  const noise = noiseSalt ? fbm(worldX, noiseSalt, 2.1, 0.48, 3) * 6 : 0;
  return -riseCurve * totalRise + noise;
}

function withLeftHill(worldX, flatValFn, totalRise, exponent, noiseSalt) {
  if (worldX >= LEFT_HILL_BASE_X + LEFT_HILL_BLEND) return flatValFn(worldX);
  const seam = flatValFn(LEFT_HILL_BASE_X + LEFT_HILL_BLEND);
  const hillSide = seam + leftHillOffset(worldX, totalRise, exponent, noiseSalt);
  if (worldX <= LEFT_HILL_BASE_X - LEFT_HILL_BLEND) return hillSide;
  const t = (worldX - (LEFT_HILL_BASE_X - LEFT_HILL_BLEND)) / (LEFT_HILL_BLEND * 2);
  const s = t * t * (3 - 2 * t);
  const flatSide = flatValFn(worldX);
  return flatSide * s + hillSide * (1 - s);
}

function getSteepHillHeight(worldX) {
  const base = canvas ? viewH * 0.65 : 400;
  const flatVal = (wx) => Math.sin(wx * 0.0008) * 80 + Math.cos(wx * 0.002) * 35;
  return base + withLeftHill(worldX, flatVal, 620, 1.6, 31.5);
}

function getGround(worldX) {
  return getSteepHillHeight(worldX);
}

function hillClimbHeightMid(worldX) {
  const flatVal = (wx) => Math.sin(wx * 0.00055 + 2.3) * 68 + Math.cos(wx * 0.0014) * 28;
  return withLeftHill(worldX, flatVal, 590, 1.5, 41.2);
}

function getGroundMid(worldX) {
  const base = canvas ? viewH * 0.61 : 380;
  return base + hillClimbHeightMid(worldX);
}

function hillClimbHeightFar(worldX) {
  const flatVal = (wx) => Math.sin(wx * 0.00035 + 1.1) * 55 + Math.cos(wx * 0.0009) * 22;
  return withLeftHill(worldX, flatVal, 560, 1.45, 51.8);
}

function getGroundFar(worldX) {
  const base = canvas ? viewH * 0.56 : 360;
  return base + hillClimbHeightFar(worldX);
}

function getSlope(worldX) {
  const delta = 1;
  return (getGround(worldX + delta) - getGround(worldX - delta)) / (2 * delta);
}

const sectionPositions = [
  { x: 500, index: 0, title: "Home" },
  { x: 2000, index: 1, title: "About" },
  { x: 3800, index: 2, title: "Story" },
  { x: 5600, index: 3, title: "Manifesto" },
  { x: 7400, index: 4, title: "Album" },
  { x: 9200, index: 5, title: "Partners" },
  { x: 11000, index: 6, title: "Contact" }
];

const NARRATIVE_ZOOM_SECTION_INDICES = [2, 3, 4];
const NARRATIVE_ZOOM_LEVEL = 0.5;
const NARRATIVE_ZOOM_RANGE = 1500;

function computeNarrativeZoomFactor() {
  let closest = Infinity;
  for (let i = 0; i < NARRATIVE_ZOOM_SECTION_INDICES.length; i++) {
    const pos = sectionPositions[NARRATIVE_ZOOM_SECTION_INDICES[i]];
    if (!pos) continue;
    const d = Math.abs(x - pos.x);
    if (d < closest) closest = d;
  }
  if (closest >= NARRATIVE_ZOOM_RANGE) return 0;
  const t = 1 - closest / NARRATIVE_ZOOM_RANGE;
  return t * t * (3 - 2 * t);
}

const audioOrbs = [
  { x: 1500, audioFile: '/audio/berlin-dawn.wav', collected: false },
  { x: 4500, audioFile: '/audio/alexanderplatz-drift.wav', collected: false },
  { x: 7500, audioFile: '/audio/baltic-wind.wav', collected: false }
];

let currentAudio = null;
let audioFadeInterval = null;
const parallaxSpeed = 0.3;

const backgroundImageUrls = [
  'https://i.postimg.cc/qM7chvD6/47q-V1tx5Q9WJ8PRicr-u-M-j-U4e200V.webp',
  'https://i.postimg.cc/HLtj9QVL/s0tzj4cvv-Za-Fwb-PEg-O23-Qr2XDd-Sw.webp',
  'https://i.postimg.cc/KzPXMNz6/7Dq-Ohvblw-WWER0r-VFUdl9-V5W9d-TB4.webp',
  'https://i.postimg.cc/kXhHDZsv/7Jis-ILL-a7Acebc2b1n-YY-VX0q-RBDs-%281%29.webp',
  'https://i.postimg.cc/mD8wJz6G/7cl-Jx48Nq-P4ylu-Xb9d-G-X-32ftn-BHd.webp',
  'https://i.postimg.cc/GhBWPdHz/Mw-KTVh-Nq-Hr-QOp-PQi-CYIk-P-Zx-Rs8PL1.webp',
  'https://i.postimg.cc/rFdBGMKZ/ua4GT-cov-X6-f-SSfubzz-V-ZFUt-M1ZX.webp'
];

const bgImages = [];
let bgReadyCount = 0;
backgroundImageUrls.forEach((url, idx) => {
  const img = new Image();
  img.onload = () => { bgReadyCount++; };
  img.onerror = () => {};
  img.src = url;
  bgImages[idx] = img;
});

let bgCurrentIndex = 0;
let bgNextIndex = 1;
let bgFadeProgress = 0;
const BG_FADE_DURATION = 2.5;
const BG_HOLD_DURATION = 4.0;
let bgTimer = 0;
let bgPhase = 'hold';
const BG_MAX_OPACITY = 0.55;

function updateBackgroundSlideshow(dt) {
  if (bgImages.length < 2 || bgReadyCount < 1) return;
  bgTimer += dt;
  if (bgPhase === 'hold') {
    if (bgTimer >= BG_HOLD_DURATION && bgReadyCount >= 2) {
      bgPhase = 'fade';
      bgTimer = 0;
      bgFadeProgress = 0;
      let attempts = 0;
      do {
        bgNextIndex = (bgCurrentIndex + 1 + attempts) % bgImages.length;
        attempts++;
      } while ((!bgImages[bgNextIndex].complete || bgImages[bgNextIndex].naturalWidth === 0) && attempts < bgImages.length);
    }
  } else if (bgPhase === 'fade') {
    bgFadeProgress = Math.min(1, bgTimer / BG_FADE_DURATION);
    if (bgFadeProgress >= 1) {
      bgCurrentIndex = bgNextIndex;
      bgFadeProgress = 0;
      bgPhase = 'hold';
      bgTimer = 0;
    }
  }
}

function drawCoverImage(context, img, alpha, yOffset = 0) {
  if (!img || !img.complete || img.naturalWidth === 0 || alpha <= 0) return;
  const cw = viewW;
  const ch = viewH;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const z = Math.max(0.3, Math.min(1, zoomLevel || 1));
  const zoomCompensate = 1 / z;
  const scale = Math.max(cw / iw, ch / ih) * 1.04 * zoomCompensate;
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (cw - dw) / 2;
  const dy = (ch - dh) / 2 + yOffset;
  context.save();
  context.globalAlpha = alpha;
  context.drawImage(img, dx, dy, dw, dh);
  context.restore();
}

function drawBackgroundVignette(context) {
  if (!context || !canvas) return;
  const cw = viewW;
  const ch = viewH;
  const z = Math.max(0.3, Math.min(1, zoomLevel || 1));
  const expand = 1 / z;
  const ox = cw * 0.5 * (1 - expand);
  const oy = ch * 0.5 * (1 - expand);
  const ew = cw * expand;
  const eh = ch * expand;
  const cx = ox + ew / 2;
  const cy = oy + eh / 2;
  const innerR = Math.min(ew, eh) * 0.32;
  const outerR = Math.sqrt(ew * ew + eh * eh) / 2;
  const g = context.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
  g.addColorStop(0, 'rgba(3, 5, 8, 0)');
  g.addColorStop(0.55, 'rgba(3, 5, 8, 0.55)');
  g.addColorStop(1, 'rgba(3, 5, 8, 0.98)');
  context.save();
  context.fillStyle = g;
  context.fillRect(ox, oy, ew, eh);
  context.restore();
}

function drawBackgroundGalleryImages(context) {
  if (!context || !canvas || bgReadyCount === 0) return;
  const currentImg = bgImages[bgCurrentIndex];
  const nextImg = bgImages[bgNextIndex];
  const currentAlpha = BG_MAX_OPACITY * (1 - bgFadeProgress);
  const nextAlpha = BG_MAX_OPACITY * bgFadeProgress;

  const upOffset = -viewH * 0.25;
  const yOffsetFor = (idx) => (idx === 2 || idx === 5 || idx === 6) ? upOffset : 0;

  drawCoverImage(context, currentImg, currentAlpha, yOffsetFor(bgCurrentIndex));
  if (bgPhase === 'fade' && nextImg) {
    drawCoverImage(context, nextImg, nextAlpha, yOffsetFor(bgNextIndex));
  }
  drawBackgroundVignette(context);
}

// Input listeners
document.addEventListener("keydown", e => {
  if (!gameStarted) {
    if (e.key === 'Enter' || e.code === 'Enter') { e.preventDefault(); startGame(); }
    return;
  }
  if (endOfRoadState.rabbitHoleShown) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeRabbitHoleScreen();
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'KeyD') {
      e.preventDefault();
      rhDeckManager.next();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'KeyA') {
      e.preventDefault();
      rhDeckManager.prev();
      return;
    }
    return;
  }
  keys[e.key.toLowerCase()] = true;
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
    e.preventDefault();
  }
});

document.addEventListener("keyup", e => {
  if (!gameStarted) return;
  keys[e.key.toLowerCase()] = false;
});

function drawFlowerOfLife(context, cx, cy, radius) {
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    context.arc(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), radius, 0, Math.PI * 2);
  }
  context.stroke();
}

function drawGiantBackgroundFlowerOfLife(context) {
  if (!context || !canvas) return;
  const time = Date.now() * 0.001;
  const cw = viewW;
  const ch = viewH;
  const maxDim = Math.max(cw, ch);

  context.save();
  context.strokeStyle = 'rgba(212, 175, 55, 0.032)';
  context.lineWidth = 1.1;
  context.save();
  context.translate(cw * 0.5, ch * 0.5);
  context.rotate(time * 0.04);
  drawFlowerOfLife(context, 0, 0, maxDim * 0.18);
  context.restore();
  context.restore();
}

function seedRand(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function windSway(time, wx, layer) {
  const slow = 0.35 + layer * 0.2;
  const fast = 1.2 + layer * 0.3;
  return Math.sin(time * slow + wx * 0.0021) * 0.45 +
    Math.sin(time * fast + wx * 0.0053) * 0.3 +
    Math.sin(time * 2.4 + wx * 0.011) * 0.22;
}

function drawVegFar(offset) {
  if (!ctx || !canvas) return;
  const parallax = 0.40;
  const off = offset * parallax;
  const time = Date.now() * 0.001;
  ctx.save();
  for (let i = 0; i < vegFar.length; i++) {
    const v = vegFar[i];
    const sx = v.wx - off;
    if (sx < -50 || sx > viewW + 50) continue;
    const gy = getGroundFar(v.wx);
    const h = (12 + 22 * v.size);
    const sway = windSway(time, v.wx, 0) * 0.8;
    const baseX = sx;
    const topX = sx + sway;
    ctx.lineWidth = Math.max(1.0, 1.4 * v.size);
    ctx.strokeStyle = 'rgba(12, 15, 22, 0.82)';
    ctx.beginPath();
    ctx.moveTo(baseX - 1, gy);
    ctx.quadraticCurveTo(baseX + sway * 0.5, gy - h * 0.55, topX, gy - h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.08)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(baseX, gy - 1);
    ctx.quadraticCurveTo(baseX + sway * 0.5, gy - h * 0.55 - 0.5, topX + 0.6, gy - h + 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCypressMid(c, baseX, baseY, size, seed, time) {
  const rng = seedRand(seed);
  const height = 30 + size * 50;
  const sway = windSway(time, c.wx || seed, 0.8) * 1.8;
  const layers = 4 + Math.floor(rng() * 2);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(baseX - 1.5 * size, baseY);
  ctx.lineTo(baseX + 1.5 * size, baseY);
  const topX = baseX + sway;
  const topY = baseY - height;
  for (let i = 0; i < layers; i++) {
    const t = (i + 1) / layers;
    const rY = baseY - height * t;
    const halfW = size * 5.5 * (0.35 + 0.65 * Math.sin(t * Math.PI)) + (rng() - 0.5) * 0.2;
    const stepSway = sway * t * (0.8 + rng() * 0.3);
    const rightX = baseX + stepSway + halfW;
    ctx.lineTo(rightX, rY);
  }
  ctx.lineTo(topX, topY);
  for (let i = layers - 1; i >= 0; i--) {
    const t = (i + 1) / layers;
    const rY = baseY - height * t;
    const halfW = size * 5.2 * (0.35 + 0.65 * Math.sin(t * Math.PI)) + (rng() - 0.5) * 0.15;
    const stepSway = sway * t * (0.8 + rng() * 0.3);
    const leftX = baseX + stepSway - halfW;
    ctx.lineTo(leftX, rY);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(7, 10, 16, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

function drawOliveMid(m, baseX, baseY, size, seed, time) {
  const rng = seedRand(seed);
  const height = 20 + size * 30;
  const sway = windSway(time, m.wx || seed, 0.7) * 1.2;
  ctx.save();
  ctx.strokeStyle = 'rgba(8, 11, 17, 0.95)';
  ctx.lineWidth = Math.max(1.1, size * 1.3);
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(baseX + sway * 0.5, baseY - height * 0.55, baseX + sway, baseY - height);
  ctx.stroke();
  const cx = baseX + sway;
  const cy = baseY - height - size * 4;
  const rBig = size * 10 + rng() * size * 3;
  const blobs = 3 + Math.floor(rng() * 2);
  for (let b = 0; b < blobs; b++) {
    const ang = (b / blobs) * Math.PI * 2 + rng() * 0.5;
    const rr = rBig * (0.68 + rng() * 0.4);
    const offBX = cx + Math.cos(ang) * rBig * 0.55 + (rng() - 0.5) * 2;
    const offBY = cy + Math.sin(ang) * rBig * 0.45 + (rng() - 0.5) * 2;
    ctx.beginPath();
    const petalR = rr * 0.92;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = offBX + Math.cos(a) * petalR;
      const py = offBY + Math.sin(a) * petalR * 0.82;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(8, 11, 17, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.11)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBushMid(m, baseX, baseY, size, seed, time) {
  const rng = seedRand(seed);
  const height = 12 + size * 16;
  const sway = windSway(time, m.wx || seed, 0.6) * 0.8;
  ctx.save();
  const width = size * 12 + rng() * size * 5;
  const cx = baseX + sway;
  const cy = baseY - height * 0.5;
  const blobs = 4 + Math.floor(rng() * 3);
  for (let b = 0; b < blobs; b++) {
    const ang = -Math.PI + b / (blobs - 1) * Math.PI;
    const bx = cx + Math.cos(ang) * width * 0.32 + (rng() - 0.5) * 3;
    const by = cy + Math.sin(ang) * height * 0.38 + (rng() - 0.5) * 2;
    const br = (size * 4.5 + rng() * size * 2.5);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = bx + Math.cos(a) * br;
      const py = by + Math.sin(a) * br * 0.75;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(8, 11, 18, 0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.10)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  ctx.restore();
}

function drawVegMid(offset) {
  if (!ctx || !canvas) return;
  const parallax = 0.72;
  const off = offset * parallax;
  const time = Date.now() * 0.001;
  for (let i = 0; i < vegMid.length; i++) {
    const m = vegMid[i];
    const sx = m.wx - off;
    if (sx < -80 || sx > viewW + 80) continue;
    const gy = getGroundMid(m.wx);
    const sz = m.size * Math.sqrt(vegGlobalScale);
    if (m.type === 'cypress') drawCypressMid(m, sx, gy, sz, m.seed, time);
    else if (m.type === 'olive') drawOliveMid(m, sx, gy - 2, sz, m.seed, time);
    else drawBushMid(m, sx, gy, sz, m.seed, time);
  }
}

function drawGrassNear(n, baseX, baseY, size, seed, time) {
  const rng = seedRand(seed);
  const blades = 5 + Math.floor(rng() * 4);
  const clumpW = size * 4 + rng() * size * 2;
  ctx.save();
  for (let i = 0; i < blades; i++) {
    const t = blades === 1 ? 0.5 : i / (blades - 1);
    const bx = baseX - clumpW * 0.5 + t * clumpW + (rng() - 0.5) * 1.2;
    const h = (size * 5 + rng() * size * 4) * (0.6 + t * 0.4);
    const sway = windSway(time, n.wx + i * 17, 1) * 3.5;
    const tipX = bx + sway;
    const tipY = baseY - h;
    const midX = bx + sway * 0.5;
    const midY = baseY - h * 0.55;
    ctx.strokeStyle = 'rgba(14, 18, 26, 0.95)';
    ctx.lineWidth = Math.max(0.8, size * 0.8);
    ctx.beginPath();
    ctx.moveTo(bx, baseY);
    ctx.quadraticCurveTo(midX, midY, tipX, tipY);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCypressNear(n, baseX, baseY, size, seed, time) {
  const rng = seedRand(seed);
  const height = 45 + size * 55;
  const sway = windSway(time, n.wx, 0.9) * 2.4;
  const layers = 5 + Math.floor(rng() * 2);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(baseX - 2 * size, baseY);
  ctx.lineTo(baseX + 2 * size, baseY);
  const topX = baseX + sway;
  const topY = baseY - height;
  for (let i = 0; i < layers; i++) {
    const t = (i + 1) / layers;
    const rY = baseY - height * t;
    const halfW = size * 6.5 * (0.32 + 0.68 * Math.sin(t * Math.PI)) + (rng() - 0.5) * size * 0.3;
    const stepSway = sway * t * (0.82 + rng() * 0.3);
    ctx.lineTo(baseX + stepSway + halfW, rY);
  }
  ctx.lineTo(topX, topY);
  for (let i = layers - 1; i >= 0; i--) {
    const t = (i + 1) / layers;
    const rY = baseY - height * t;
    const halfW = size * 6.2 * (0.32 + 0.68 * Math.sin(t * Math.PI)) + (rng() - 0.5) * size * 0.25;
    const stepSway = sway * t * (0.82 + rng() * 0.3);
    ctx.lineTo(baseX + stepSway - halfW, rY);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(8, 11, 19, 0.97)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.15)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

function drawOliveTreeNear(n, baseX, baseY, size, seed, time) {
  const rng = seedRand(seed);
  const trunkH = 22 + size * 30;
  const sway = windSway(time, n.wx, 0.8) * 1.6;
  ctx.save();
  ctx.strokeStyle = 'rgba(14, 17, 25, 0.97)';
  ctx.lineWidth = Math.max(1.4, size * 1.5);
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(baseX + sway * 0.5, baseY - trunkH * 0.55, baseX + sway, baseY - trunkH);
  ctx.stroke();
  const crownCx = baseX + sway;
  const crownCy = baseY - trunkH - size * 3;
  const blobs = 4 + Math.floor(rng() * 2);
  for (let b = 0; b < blobs; b++) {
    const ang = (b / blobs) * Math.PI * 2 + rng() * 0.6;
    const dist = (size * 6 + rng() * size * 2);
    const rBig = (size * 6 + rng() * size * 2.2);
    const bX = crownCx + Math.cos(ang) * dist * 0.55;
    const bY = crownCy + Math.sin(ang) * dist * 0.5;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rr = rBig * (0.88 + 0.18 * Math.sin(i * 1.7 + b));
      const px = bX + Math.cos(a) * rr;
      const py = bY + Math.sin(a) * rr * 0.78;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(9, 12, 20, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.13)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  ctx.restore();
}

function drawVegNear(offset) {
  if (!ctx || !canvas) return;
  const parallax = 1.0;
  const off = offset * parallax;
  const time = Date.now() * 0.001;
  for (let i = 0; i < vegNear.length; i++) {
    const n = vegNear[i];
    const sx = n.wx - off;
    if (sx < -80 || sx > viewW + 80) continue;
    const gy = getGround(n.wx);
    const slope = Math.abs(getSlope(n.wx));
    if (slope > 0.55) continue;
    const sz = n.size * vegGlobalScale;
    if (n.type === 'cypress') drawCypressNear(n, sx, gy, sz, n.seed, time);
    else if (n.type === 'olivetree') drawOliveTreeNear(n, sx, gy, sz, n.seed, time);
    else drawGrassNear(n, sx, gy, sz, n.seed, time);
  }
}

function drawVegFore(offset) {
  if (!ctx || !viewW) return;
  const parallax = 1.45;
  const off = offset * parallax;
  const time = Date.now() * 0.001;
  ctx.save();
  ctx.filter = 'blur(3px)';
  for (let i = 0; i < vegFore.length; i++) {
    const n = vegFore[i];
    const sx = n.wx - off;
    if (sx < -280 || sx > viewW + 280) continue;
    const gy = getGround(n.wx) + viewH * 0.06;
    const sz = n.size * vegGlobalScale * 1.15;
    if (n.type === 'cypress') drawCypressNear(n, sx, gy, sz, n.seed, time);
    else drawOliveTreeNear(n, sx, gy, sz, n.seed, time);
  }
  ctx.restore();
}

function drawStarfield(context, offset) {
  if (!context || !canvas) return;
  const ch = viewH;
  const time = Date.now() * 0.001;
  const PARALLAX_FAR = 0.10;
  const PARALLAX_MID = 0.28;
  const PARALLAX_NEAR = 0.52;

  function drawLayer(stars, parallax, baseAlpha, glow) {
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      let sx = s.wx - offset * parallax;
      sx = ((sx % STAR_WORLD_WIDTH) + STAR_WORLD_WIDTH) % STAR_WORLD_WIDTH;
      if (sx > STAR_WORLD_WIDTH / 2) sx -= STAR_WORLD_WIDTH;
      const screenX = sx + viewW / 2 - STAR_WORLD_WIDTH / 2 + offset * (1 - parallax);
      const screenY = s.y * ch;
      if (screenX < -10 || screenX > viewW + 10) continue;
      const twinkle = 0.72 + 0.28 * Math.sin(time * 1.6 + s.tw);
      const alpha = baseAlpha * twinkle;
      if (glow) {
        const grd = context.createRadialGradient(screenX, screenY, 0, screenX, screenY, s.r * 3.2);
        grd.addColorStop(0, 'rgba(255, 236, 180, ' + (alpha * 0.65) + ')');
        grd.addColorStop(0.4, 'rgba(228, 188, 85, ' + (alpha * 0.22) + ')');
        grd.addColorStop(1, 'rgba(212, 175, 55, 0)');
        context.fillStyle = grd;
        context.beginPath();
        context.arc(screenX, screenY, s.r * 3.2, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = 'rgba(255, 240, 200, ' + alpha + ')';
      context.beginPath();
      context.arc(screenX, screenY, s.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  drawLayer(starsFar, PARALLAX_FAR, 0.28, false);
  drawLayer(starsMid, PARALLAX_MID, 0.42, false);
  drawLayer(starsNear, PARALLAX_NEAR, 0.58, true);
}

function drawAtmosphereBands(context) {
  if (!context || !canvas) return;
  const cw = viewW;
  const ch = viewH;
  const z = Math.max(0.3, Math.min(1, zoomLevel || 1));
  const expand = 1 / z;
  const ox = cw * 0.5 * (1 - expand);
  const oy = ch * 0.5 * (1 - expand);
  const ew = cw * expand;
  const eh = ch * expand;

  const lowFog = context.createLinearGradient(0, oy + eh * 0.48, 0, oy + eh);
  lowFog.addColorStop(0, 'rgba(3, 5, 8, 0)');
  lowFog.addColorStop(0.35, 'rgba(3, 5, 8, 0.45)');
  lowFog.addColorStop(0.65, 'rgba(3, 5, 8, 0.82)');
  lowFog.addColorStop(1, 'rgba(3, 5, 8, 0.95)');
  context.fillStyle = lowFog;
  context.fillRect(ox, oy + eh * 0.48, ew, eh * 0.52);

  const maskTop = oy + eh * 0.62;
  const maskH = (oy + eh) - maskTop + ch * 0.15;
  context.fillStyle = 'rgba(3, 5, 8, 0.92)';
  context.fillRect(ox - cw * 0.1, maskTop, ew + cw * 0.2, maskH);
}

function getZoomDrawRange() {
  const z = zoomLevel || 1;
  const cw = canvas ? viewW : 0;
  if (z >= 0.999) return { min: 0, max: cw };
  const half = cw / 2;
  return { min: half * (1 - 1 / z), max: half * (1 + 1 / z) };
}

function buildTerrainPath(context, offset, getHeightFn, step) {
  step = step || 6;
  const range = getZoomDrawRange();
  context.beginPath();
  let first = true;
  for (let i = range.min; i <= range.max; i += step) {
    const worldX = i + offset;
    const gy = getHeightFn(worldX);
    if (first) { context.moveTo(i, gy); first = false; }
    else context.lineTo(i, gy);
  }
  const lastWorldX = range.max + offset;
  context.lineTo(range.max, getHeightFn(lastWorldX));
  context.lineTo(range.max, viewH + 120);
  context.lineTo(range.min, viewH + 120);
  context.closePath();
}

function drawHillsFar(offset) {
  if (!ctx || !canvas) return;
  const parallaxOffset = offset * 0.40;
  ctx.save();
  buildTerrainPath(ctx, parallaxOffset, getGroundFar, 10);
  ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
  ctx.fill();
  ctx.restore();
}

function drawHorizonLights(offset) {
  if (!ctx || !canvas) return;
  const parallaxOffset = offset * 0.40;
  const time = Date.now() * 0.001;
  for (let i = 0; i < horizonLights.length; i++) {
    const l = horizonLights[i];
    const screenX = l.x - parallaxOffset;
    if (screenX < -80 || screenX > viewW + 80) continue;
    const y = getGroundFar(l.x) - (22 + 22 * l.size);
    const palette = HUE_PALETTE[l.hue] || HUE_PALETTE.warm;
    const [rc, gc, bc] = palette.core;
    const [rg, gg, bg] = palette.glow;
    const pulse = 0.82 + 0.18 * Math.sin(time * (1.1 + l.size * 0.3) + i);
    const size = 22 * l.size * pulse;
    const intensity = l.intensity;

    const grd = ctx.createRadialGradient(screenX, y, 0, screenX, y, size * 2.1);
    grd.addColorStop(0, 'rgba(' + rc + ',' + gc + ',' + bc + ',' + (0.32 * intensity) + ')');
    grd.addColorStop(0.32, 'rgba(' + rg + ',' + gg + ',' + bg + ',' + (0.14 * intensity) + ')');
    grd.addColorStop(0.7, 'rgba(' + rg + ',' + gg + ',' + bg + ',' + (0.05 * intensity) + ')');
    grd.addColorStop(1, 'rgba(' + rg + ',' + gg + ',' + bg + ',0)');
    ctx.save();
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(screenX, y, size * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawHillsMid(offset) {
  if (!ctx || !canvas) return;
  const parallaxOffset = offset * 0.72;
  ctx.save();
  buildTerrainPath(ctx, parallaxOffset, getGroundMid, 8);
  ctx.fillStyle = 'rgba(7, 9, 14, 0.90)';
  ctx.fill();
  ctx.restore();
}

function drawGround(offset) {
  if (!ctx || !canvas) return;
  ctx.save();
  buildTerrainPath(ctx, offset, getGround, 6);
  ctx.fillStyle = '#07090e';
  ctx.fill();
  ctx.restore();

  ctx.save();
  const step = 6;
  const range = getZoomDrawRange();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.40)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  let first2 = true;
  for (let i = range.min; i <= range.max; i += step) {
    const worldX = i + offset;
    const gy = getGround(worldX);
    if (first2) { ctx.moveTo(i, gy); first2 = false; }
    else ctx.lineTo(i, gy);
  }
  const lastWorldX = range.max + offset;
  ctx.lineTo(range.max, getGround(lastWorldX));
  ctx.stroke();
  ctx.restore();
}

function updateWorldParticles(dt) {
  resonanceTimer += dt;
  const interval = currentAudio ? 0.06 : 0.14;
  while (resonanceTimer >= interval) {
    resonanceTimer -= interval;
    spawnResonanceParticle();
  }
  for (let i = resonanceParticles.length - 1; i >= 0; i--) {
    const p = resonanceParticles[i];
    if (p.pwx === undefined) { p.pwx = p.wx; p.pwy = p.wy; }
    p.pwx = p.wx;
    p.pwy = p.wy;
    p.wx += p.vx;
    p.wy += p.vy;
    p.vy += 0.012;
    p.vx *= 0.992;
    p.life -= dt * 0.55;
    if (p.life <= 0) resonanceParticles.splice(i, 1);
  }
  for (let i = soundRings.length - 1; i >= 0; i--) {
    const r = soundRings[i];
    r.t += dt;
    r.life = Math.max(0, 1 - r.t / 4);
    if (r.life <= 0) soundRings.splice(i, 1);
  }
  if (!wasOnGround && onGround && Math.abs(vy) < 2 && Math.abs(vx) + Math.abs(vy) > 3.5) {
    spawnLandingDust();
  }
  wasOnGround = onGround;
}

function drawWorldParticles(offset) {
  if (!ctx || !canvas) return;
  const time = Date.now() * 0.001;
  for (let i = 0; i < soundRings.length; i++) {
    const r = soundRings[i];
    const sx = r.wx - offset;
    const sy = r.wy;
    if (sx < -200 || sx > viewW + 200) continue;
    const baseR = 30 + r.t * 90;
    for (let k = 0; k < 3; k++) {
      const rad = baseR + k * 22;
      const a = r.life * (0.14 - k * 0.035);
      if (a <= 0) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(212, 175, 55, ' + a + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, -Math.PI * 0.95, -Math.PI * 0.05);
      ctx.stroke();
      ctx.restore();
    }
  }

  for (let i = 0; i < resonanceParticles.length; i++) {
    const p = resonanceParticles[i];
    const sx = p.wx - offset;
    const sy = p.wy;
    if (sx < -20 || sx > viewW + 20) continue;
    const twinkle = 0.72 + Math.sin(time * (p.twinkleSpeed || 5) + (p.seed || 0)) * 0.28;
    const r = p.r0 * (0.85 + (1 - p.life) * 1.2) * twinkle;
    const alpha = Math.max(0, p.life) * (p.golden ? 0.58 : 0.34) * twinkle;
    const [cr, cg, cb] = p.golden ? [255, 230, 165] : [220, 220, 235];
    const [gr, gg, gb] = p.golden ? [212, 175, 55] : [180, 180, 200];

    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3.2);
    glow.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',' + (alpha * 0.5) + ')');
    glow.addColorStop(0.45, 'rgba(' + gr + ',' + gg + ',' + gb + ',' + (alpha * 0.16) + ')');
    glow.addColorStop(1, 'rgba(' + gr + ',' + gg + ',' + gb + ',0)');
    ctx.save();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(' + cr + ',' + cg + ',' + cb + ',' + alpha + ')';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawAudioOrbs(offset) {
  if (!ctx || !canvas) return;
  audioOrbs.forEach(orb => {
    if (orb.collected) return;
    const screenX = orb.x - offset;
    if (screenX < -150 || screenX > viewW + 150) return;
    const groundY = getGround(orb.x);
    const orbY = groundY - 55;
    const time = Date.now() * 0.001;
    const baseRadius = 25;
    const floatBob = Math.sin(time * 1.6 + orb.x * 0.001) * 6;
    const radius = baseRadius;
    const y = orbY + floatBob;

    const bigGlow = ctx.createRadialGradient(screenX, y, 0, screenX, y, radius * 3.5);
    bigGlow.addColorStop(0, 'rgba(212, 175, 55, 0.25)');
    bigGlow.addColorStop(0.5, 'rgba(185, 145, 45, 0.08)');
    bigGlow.addColorStop(1, 'rgba(80, 55, 10, 0)');
    ctx.save();
    ctx.fillStyle = bigGlow;
    ctx.beginPath();
    ctx.arc(screenX, y, radius * 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const orbGradient = ctx.createRadialGradient(screenX - radius * 0.28, y - radius * 0.34, radius * 0.05, screenX, y, radius);
    orbGradient.addColorStop(0, 'rgba(252, 238, 190, 0.92)');
    orbGradient.addColorStop(0.5, 'rgba(202, 168, 76, 0.72)');
    orbGradient.addColorStop(1, 'rgba(112, 84, 28, 0.38)');
    ctx.save();
    ctx.fillStyle = orbGradient;
    ctx.beginPath();
    ctx.arc(screenX, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

const sectionRevealed = new Set();
function revealSectionContent(sectionEl) {
  if (typeof gsap === 'undefined' || !sectionEl) return;
  const hairline = sectionEl.querySelector('.hairline');
  const heading = sectionEl.querySelector('h1, h2');
  const rest = sectionEl.querySelectorAll(
    '.eyebrow, .lead, .subtitle, .subtext, p:not(.lead), .story-entry, .music-player, .contact-icons'
  );
  const partnerCards = sectionEl.querySelectorAll('.partner-card');
  const all = [hairline, heading, ...rest, ...partnerCards].filter(Boolean);
  if (!all.length) return;
  gsap.killTweensOf(all);

  const tl = gsap.timeline();
  if (hairline) {
    tl.fromTo(hairline, { scaleX: 0, opacity: 0 }, { scaleX: 1, opacity: 0.6, duration: 0.5, ease: 'power2.out' }, 0);
  }
  if (heading) {
    tl.fromTo(heading,
      { clipPath: 'inset(0 0 100% 0)', y: 14 },
      { clipPath: 'inset(0 0 0% 0)', y: 0, duration: 0.85, ease: 'expo.out' },
      hairline ? 0.08 : 0
    );
  }
  if (rest.length) {
    tl.fromTo(rest,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out', stagger: 0.05, overwrite: true },
      heading ? 0.32 : 0.1
    );
  }
  if (partnerCards.length) {
    gsap.set(partnerCards, { transformPerspective: 900 });
    tl.fromTo(partnerCards,
      { opacity: 0, y: 70, rotationX: -75, transformOrigin: '50% 100%' },
      { opacity: 1, y: 0, rotationX: 0, duration: 1, ease: 'power4.out', stagger: 0.22, overwrite: true },
      heading ? 0.34 : 0.12
    );
  }
}

function updateSections() {
  if (!canvas) return;
  let closestIndex = 0;
  let closestDistance = Infinity;
  sectionPositions.forEach((pos, index) => {
    const sectionEl = document.getElementById('s' + index);
    const distance = pos.x - x;
    if (Math.abs(distance) < closestDistance) {
      closestDistance = Math.abs(distance);
      closestIndex = index;
    }
    if (!sectionEl) return;
    const parallaxX = distance * parallaxSpeed;
    const terrainY = getGround(pos.x);
    const verticalOffset = (viewH * 0.5 - terrainY) * 0.3;
    sectionEl.style.transform = 'translate(calc(-50% + ' + parallaxX + 'px), calc(-50% + ' + verticalOffset + 'px))';
    const revealRange = (index === 6) ? 900 : 800;
    if (Math.abs(distance) < revealRange) {
      sectionEl.classList.add('visible');
      let opacity = Math.max(0, 1 - (Math.abs(distance) / revealRange));
      if (index === 6 && x > CONTACT_X && endOfRoadState.fading) {
        opacity *= endOfRoadState.fade;
      }
      sectionEl.style.opacity = opacity;
      if (!sectionRevealed.has(index)) {
        sectionRevealed.add(index);
        revealSectionContent(sectionEl);
      }
      if (index === 6 && !contactIconsAnimated) {
        document.querySelectorAll('.contact-icon').forEach(el => el.classList.add('visible'));
        contactIconsAnimated = true;
      }
    } else {
      sectionEl.classList.remove('visible');
      sectionEl.style.opacity = 0;
      if (Math.abs(distance) > 1600) sectionRevealed.delete(index);
    }
  });

  if (closestIndex !== currentSection) {
    currentSection = closestIndex;
  }
}

function checkAudioOrbCollision() {
  audioOrbs.forEach(orb => {
    if (orb.collected) return;
    const distance = Math.abs(x - orb.x);
    if (distance < ballRadius + 30) {
      orb.collected = true;
      const groundY = getGround(orb.x);
      const orbY = groundY - 55;
      for (let k = 0; k < 3; k++) {
        setTimeout(() => spawnSoundRing(orb.x, orbY), k * 180);
      }
      playAudio(orb.audioFile);
    }
  });
}

function playAudio(audioFile) {
  if (currentAudio) {
    fadeOutAudio(currentAudio, () => {
      currentAudio = null;
      startNewAudio(audioFile);
    });
  } else {
    startNewAudio(audioFile);
  }
}

function startNewAudio(audioFile) {
  const audio = new Audio(audioFile);
  audio.volume = 0;
  audio.loop = true;
  const playPromise = audio.play();
  if (playPromise !== undefined) {
    playPromise.then(() => {
      currentAudio = audio;
      fadeInAudio(audio);
    }).catch(() => {});
  }
}

function fadeInAudio(audio) {
  let volume = 0;
  const targetVolume = 0.5;
  const fadeSpeed = 0.02;
  if (audioFadeInterval) clearInterval(audioFadeInterval);
  audioFadeInterval = setInterval(() => {
    volume += fadeSpeed;
    if (volume >= targetVolume) {
      volume = targetVolume;
      clearInterval(audioFadeInterval);
      audioFadeInterval = null;
    }
    audio.volume = volume;
  }, 50);
}

function fadeOutAudio(audio, callback) {
  let volume = audio.volume;
  const fadeSpeed = 0.02;
  if (audioFadeInterval) clearInterval(audioFadeInterval);
  audioFadeInterval = setInterval(() => {
    volume -= fadeSpeed;
    if (volume <= 0) {
      volume = 0;
      clearInterval(audioFadeInterval);
      audioFadeInterval = null;
      audio.pause();
      audio.currentTime = 0;
      if (callback) callback();
    }
    audio.volume = volume;
  }, 50);
}

function updateCamera(dt) {
  if (!canvas) return;
  const ch = viewH;
  const ballScreenY = y - cameraY;
  const deadTop = ch * 0.32;
  const deadBot = ch * 0.76;
  const targetLerp = dt ? 1 - Math.pow(0.001, dt) : 0.08;
  let target = cameraY;
  if (ballScreenY < deadTop) target = y - deadTop;
  else if (ballScreenY > deadBot) target = y - deadBot;
  cameraY += (target - cameraY) * Math.min(1, targetLerp);
}

function update(dt) {
  if (!gameStarted) return;
  if (endOfRoadState.rabbitHoleShown) return;
  if (typeof videoPlayer !== 'undefined' && videoPlayer.isOpen) {
    updateCamera(dt);
    return;
  }

  const timeScale = dt * 60;
  if (keys['a'] || keys['arrowleft']) vx -= moveAccel * timeScale;
  if (keys['d'] || keys['arrowright']) vx += moveAccel * timeScale;
  vx = Math.max(-maxSpeed, Math.min(maxSpeed, vx));
  vx *= Math.pow(onGround ? groundFriction : airResist, timeScale);
  vy += gravity * timeScale;
  x += vx * timeScale;
  y += vy * timeScale;
  rotation += (vx * timeScale) / ballRadius;
  const ground = getGround(x);
  if (y + ballRadius >= ground) {
    y = ground - ballRadius;
    vy = vy > 2 ? -vy * 0.3 : 0;
    onGround = true;
    const slope = getSlope(x);
    vx += slope * 0.55 * timeScale;
    if (slope < -0.35 && onGround && !keys['a'] && !keys['arrowleft']) {
      vx += 0.22 * timeScale;
    }
  } else {
    onGround = false;
  }
  if (keys[' '] && onGround) {
    vy = -jumpForce;
    onGround = false;
  }
  updateSections();
  checkAudioOrbCollision();
  if (x < LEFT_HILL_END_X) { x = LEFT_HILL_END_X; vx = 0; }
  if (x > WORLD_END_X) {
    x = WORLD_END_X;
    if (vx > 0) vx = 0;
  }
  if (x >= END_FADE_START_X && !endOfRoadState.rabbitHoleShown) {
    const linear = Math.min(1, Math.max(0, (x - END_FADE_START_X) / (WORLD_END_X - END_FADE_START_X)));
    const s1 = linear * linear * (3 - 2 * linear);
    const eased = s1 * s1 * (3 - 2 * s1);
    endOfRoadState.fading = true;
    endOfRoadState.fade = 1 - eased;
    const drag = 0.94 - 0.12 * linear;
    if (vx > 0) vx *= Math.pow(Math.max(0.78, drag), Math.max(0.5, dt * 60));
    endOfRoadState.screenFade = Math.max(0, (eased - 0.35) / 0.65);
    if (eased >= 0.85) {
      endOfRoadState.fade = 0;
      openRabbitHoleScreen();
    }
  } else if (!endOfRoadState.rabbitHoleShown) {
    endOfRoadState.fading = false;
    endOfRoadState.fade += (1 - endOfRoadState.fade) * Math.min(1, dt * 3.2);
    endOfRoadState.screenFade = Math.max(0, endOfRoadState.screenFade - dt * 1.6);
  }

  const inLeftSecret = x <= LEFT_REVEAL_X;
  leftSecretState.alpha = inLeftSecret ? Math.min(1, leftSecretState.alpha + dt * 1.8) : Math.max(0, leftSecretState.alpha - dt * 2.2);

  const narrativeZoomTarget = 1 - computeNarrativeZoomFactor() * (1 - NARRATIVE_ZOOM_LEVEL);
  _zoomTarget = narrativeZoomTarget;
  const zoomLerp = 1 - Math.pow(0.0006, dt);
  zoomLevel += (_zoomTarget - zoomLevel) * zoomLerp;

  updateCamera(dt);
}

const BRUSHED_RING_COUNT = 34;
const brushedRingSeeds = (function () {
  const seeds = [];
  for (let i = 0; i < BRUSHED_RING_COUNT; i++) {
    seeds.push({
      rFrac: Math.random(),
      tone: Math.random(),
      start: Math.random() * Math.PI * 2,
      span: 0.6 + Math.random() * 1.8
    });
  }
  return seeds;
})();

function drawBall(screenX, screenY) {
  if (!ctx || !canvas) return;
  const r = ballRadius;

  if (onGround) {
    ctx.save();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const shadowY = getGround(x) + 12;
    const shadowW = r * 1.15;
    const g = ctx.createRadialGradient(screenX, shadowY, 0, screenX, shadowY, shadowW);
    g.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
    g.addColorStop(0.3, 'rgba(160, 120, 40, 0.12)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(screenX, shadowY, shadowW, shadowW * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(screenX, screenY);
  ctx.rotate(rotation);

  const aura = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.75);
  aura.addColorStop(0, 'rgba(212, 175, 55, 0.18)');
  aura.addColorStop(0.7, 'rgba(120, 85, 20, 0.03)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
  ctx.fill();

  const shell = ctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.08, 0, 0, r);
  shell.addColorStop(0, 'rgba(250, 232, 178, 0.95)');
  shell.addColorStop(0.28, 'rgba(205, 168, 78, 0.88)');
  shell.addColorStop(0.68, 'rgba(135, 102, 36, 0.82)');
  shell.addColorStop(1, 'rgba(38, 26, 8, 0.55)');
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < BRUSHED_RING_COUNT; i++) {
    const seed = brushedRingSeeds[i];
    const ringR = r * (0.20 + seed.rFrac * 0.74);
    ctx.strokeStyle = seed.tone > 0.5 ? 'rgba(255, 240, 200, 0.07)' : 'rgba(40, 26, 8, 0.07)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, seed.start, seed.start + seed.span);
    ctx.stroke();
  }

  const dingR = r * 0.30;
  const dingOff = -r * 0.035;
  const dingOuter = ctx.createRadialGradient(-dingR * 0.22, -dingR * 0.32 + dingOff, dingR * 0.05, 0, dingOff, dingR);
  dingOuter.addColorStop(0, 'rgba(245, 220, 150, 0.82)');
  dingOuter.addColorStop(1, 'rgba(95, 70, 24, 0.40)');
  ctx.fillStyle = dingOuter;
  ctx.beginPath();
  ctx.arc(0, dingOff, dingR, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function draw(offset) {
  if (!ctx || !canvas) return;
  ctx.save();
  ctx.fillStyle = '#030508';
  ctx.fillRect(0, 0, viewW, viewH);
  const zoom = zoomLevel || 1;
  if (zoom !== 1) {
    const zcx = viewW / 2;
    const zcy = viewH * 0.44;
    ctx.translate(zcx, zcy);
    ctx.scale(zoom, zoom);
    ctx.translate(-zcx, -zcy);
  }
  drawGiantBackgroundFlowerOfLife(ctx);
  drawStarfield(ctx, offset);
  drawBackgroundGalleryImages(ctx, offset);
  drawAtmosphereBands(ctx);
  if (Math.abs(cameraY) > 0.01) ctx.translate(0, -cameraY);
  drawHillsFar(offset);
  drawVegFar(offset);
  drawHorizonLights(offset);
  drawHillsMid(offset);
  drawVegMid(offset);
  drawGround(offset);
  drawVegNear(offset);
  drawWorldParticles(offset);
  drawAudioOrbs(offset);
  const edgeFade = leftSecretState.alpha;
  if (gameStarted && edgeFade < 0.99 && endOfRoadState.fade > 0.01) {
    ctx.save();
    ctx.globalAlpha = (1 - edgeFade) * endOfRoadState.fade;
    drawBall(viewW / 2, y);
    ctx.restore();
  }
  drawVegFore(offset);
  ctx.restore();

  if (endOfRoadState.screenFade > 0.01 && !endOfRoadState.rabbitHoleShown) {
    ctx.save();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = 'rgba(5, 5, 5, ' + (endOfRoadState.screenFade * 0.92) + ')';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  updateBackgroundSlideshow(dt);
  update(dt);
  updateWorldParticles(dt);
  if (canvas) draw(x - viewW / 2);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Navigation links
const navLinkSectionIndex = {
  '#home': 0,
  '#about': 1,
  '#story': 2,
  '#manifesto': 3,
  '#album': 4,
  '#partners': 5,
  '#contact': 6
};

document.querySelectorAll('.nav-links a').forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const hash = link.getAttribute('href');
    const navLinksEl = document.getElementById('navLinks');
    const hamburgerEl = document.getElementById('hamburger');
    if (navLinksEl) navLinksEl.classList.remove('active');
    if (hamburgerEl) hamburgerEl.classList.remove('active');
    if (hash === '#rabbit-hole' || hash === '#archive') {
      openRabbitHoleScreen();
      return;
    }
    const index = navLinkSectionIndex[hash];
    if (index !== undefined && sectionPositions[index]) {
      x = sectionPositions[index].x;
      vx = 0;
      if (endOfRoadState.rabbitHoleShown) closeRabbitHoleScreen();
    }
  });
});

const hamburgerBtn = document.getElementById('hamburger');
const navLinksMenu = document.getElementById('navLinks');
if (hamburgerBtn && navLinksMenu) {
  hamburgerBtn.addEventListener('click', () => {
    hamburgerBtn.classList.toggle('active');
    navLinksMenu.classList.toggle('active');
  });
}

// QR Tip Popup
const qrPopupEl = document.getElementById('qrPopup');
const qrCloseBtn = document.getElementById('qrCloseBtn');
if (qrCloseBtn && qrPopupEl) {
  qrCloseBtn.addEventListener('click', () => { qrPopupEl.classList.remove('visible'); });
}
if (qrPopupEl) {
  qrPopupEl.addEventListener('click', (e) => {
    if (e.target === qrPopupEl) qrPopupEl.classList.remove('visible');
  });
}

const tipButtonEl = document.getElementById('tipButton');
const tipButtonMobileEl = document.getElementById('tipButtonMobile');
function addTipButtonListener(button) {
  if (button && qrPopupEl) {
    button.addEventListener('click', () => { qrPopupEl.classList.add('visible'); });
  }
}
addTipButtonListener(tipButtonEl);
addTipButtonListener(tipButtonMobileEl);

// Video Modal
const videoPlayer = {
  modal: null,
  video: null,
  vimeoFrame: null,
  titleEl: null,
  bigPlay: null,
  playBtn: null,
  muteBtn: null,
  progressFilled: null,
  progressHandle: null,
  progressBar: null,
  timeEl: null,
  isOpen: false
};

function initVideoPlayer() {
  videoPlayer.modal = document.getElementById('videoModal');
  videoPlayer.video = document.getElementById('handpanVideo');
  videoPlayer.vimeoFrame = document.getElementById('vimeoFrame');
  videoPlayer.titleEl = document.getElementById('videoPlayerTitle');
  videoPlayer.bigPlay = document.getElementById('videoBigPlay');
  videoPlayer.playBtn = document.getElementById('vcPlay');
  videoPlayer.muteBtn = document.getElementById('vcMute');
  videoPlayer.progressFilled = document.getElementById('vcProgressFilled');
  videoPlayer.progressHandle = document.getElementById('vcProgressHandle');
  videoPlayer.progressBar = document.getElementById('vcProgress');
  videoPlayer.timeEl = document.getElementById('vcTime');

  if (!videoPlayer.modal || !videoPlayer.video) return;

  const closeBtn = document.getElementById('videoPlayerClose');
  const backdrop = document.getElementById('videoModalBackdrop');
  if (closeBtn) closeBtn.addEventListener('click', closeVideoModal);
  if (backdrop) backdrop.addEventListener('click', closeVideoModal);
}

function closeVideoModal() {
  if (!videoPlayer.modal) return;
  videoPlayer.modal.classList.remove('visible');
  videoPlayer.modal.setAttribute('aria-hidden', 'true');
  videoPlayer.isOpen = false;
  if (videoPlayer.video) {
    videoPlayer.video.pause();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initVideoPlayer);
} else {
  initVideoPlayer();
}

// Touch zones on canvas
const touchLeftEl = document.getElementById('touchLeft');
const touchRightEl = document.getElementById('touchRight');
const touchArrowLeftEl = document.querySelector('.touch-arrow.left');
const touchArrowRightEl = document.querySelector('.touch-arrow.right');

function bindTouchZone(el, moveKey) {
  if (!el) return;
  const onStart = (e) => {
    if (e.cancelable) e.preventDefault();
    keys[moveKey] = true;
    el.classList.add('active');
  };
  const onEnd = (e) => {
    if (e.cancelable) e.preventDefault();
    keys[moveKey] = false;
    el.classList.remove('active');
  };
  el.addEventListener('pointerdown', onStart);
  el.addEventListener('pointerup', onEnd);
  el.addEventListener('pointercancel', onEnd);
  el.addEventListener('pointerleave', onEnd);
  el.addEventListener('touchstart', onStart, { passive: false });
  el.addEventListener('touchend', onEnd, { passive: false });
}
bindTouchZone(touchLeftEl, 'a');
bindTouchZone(touchRightEl, 'd');
bindTouchZone(touchArrowLeftEl, 'a');
bindTouchZone(touchArrowRightEl, 'd');

// Mouse wheel navigation
window.addEventListener('wheel', (e) => {
  if (!gameStarted || endOfRoadState.rabbitHoleShown) return;
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  vx += Math.sign(delta) * Math.min(2.5, Math.abs(delta) * 0.04);
}, { passive: true });

// Custom cursor
const cursorEl = document.getElementById('cursor');
if (cursorEl && window.matchMedia('(pointer: fine)').matches) {
  cursorEl.style.opacity = '0';
  document.addEventListener('mousemove', (e) => {
    cursorEl.style.left = e.clientX + 'px';
    cursorEl.style.top = e.clientY + 'px';
    cursorEl.style.transform = 'translate(-50%, -50%)';
    cursorEl.style.opacity = '1';
  });
  document.addEventListener('mouseleave', () => { cursorEl.style.opacity = '0'; });
} else if (cursorEl) {
  cursorEl.style.display = 'none';
  document.body.style.cursor = 'auto';
}

function startGame() {
  if (gameStarted) return;
  gameStarted = true;
  x = sectionPositions[0] ? sectionPositions[0].x : 500;
  vx = 0; vy = 0; y = getGround(x) - ballRadius; onGround = true; cameraY = 0; keys = {};
  const welcome = document.getElementById('welcome');
  if (welcome) {
    welcome.classList.add('hidden');
    setTimeout(() => { welcome.style.display = 'none'; }, 950);
  }
  document.body.classList.remove('pre-enter');
  if (canvas) {
    try { canvas.focus({ preventScroll: true }); } catch (e) {}
  }
}

(function () {
  const btn = document.getElementById('welcomeEnter');
  if (btn) btn.addEventListener('click', (e) => { e.preventDefault(); startGame(); });
})();

// Music player
const MUSIC_TRACKS = [
  { title:'Berlin Dawn', subtitle:'Handpan · Improvised · Berlin', src:'/audio/berlin-dawn.wav' },
  { title:'Alexanderplatz Drift', subtitle:'Handpan · Improvised · Berlin', src:'/audio/alexanderplatz-drift.wav' },
  { title:"Hitchhiker's Scale", subtitle:'Handpan · Improvised · Travels', src:'/audio/hitchhikers-scale.wav' },
  { title:'Baltic Wind', subtitle:'Handpan · Improvised · Travels', src:'/audio/baltic-wind.wav' },
  { title:'Athens Courtyard', subtitle:'Handpan · Improvised · Greece', src:'/audio/athens-courtyard.wav' },
  { title:'Resonance', subtitle:'Handpan · Improvised', src:'/audio/resonance.wav' }
];

const musicPlayer = { audio:null, index:-1, els:{} };
function mpFormatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function mpUpdateProgress() {
  const a = musicPlayer.audio;
  if (!a || !a.duration) return;
  const p = (a.currentTime / a.duration) * 100;
  if (musicPlayer.els.filled) musicPlayer.els.filled.style.width = p + '%';
  if (musicPlayer.els.handle) musicPlayer.els.handle.style.left = p + '%';
  if (musicPlayer.els.current) musicPlayer.els.current.textContent = mpFormatTime(a.currentTime);
  if (musicPlayer.els.duration) musicPlayer.els.duration.textContent = mpFormatTime(a.duration);
}

function mpSetPlayingUI(playing) {
  const pi = musicPlayer.els.playBtn && musicPlayer.els.playBtn.querySelector('.mp-icon-play');
  const pa = musicPlayer.els.playBtn && musicPlayer.els.playBtn.querySelector('.mp-icon-pause');
  if (pi) pi.style.display = playing ? 'none' : 'block';
  if (pa) pa.style.display = playing ? 'block' : 'none';
}

function mpHighlightTrack(i) {
  if (!musicPlayer.els.tracklist) return;
  musicPlayer.els.tracklist.querySelectorAll('.mp-track').forEach((li, j) => li.classList.toggle('active', j === i));
}

function mpLoadTrack(index, autoplay) {
  if (index < 0 || index >= MUSIC_TRACKS.length) return;
  const t = MUSIC_TRACKS[index];
  musicPlayer.index = index;
  const a = musicPlayer.audio;
  if (!a) return;
  a.src = t.src;
  a.load();
  if (musicPlayer.els.title) musicPlayer.els.title.textContent = t.title;
  if (musicPlayer.els.subtitle) musicPlayer.els.subtitle.textContent = t.subtitle;
  if (musicPlayer.els.trackNum) musicPlayer.els.trackNum.textContent = String(index + 1).padStart(2, '0');
  mpHighlightTrack(index);
  mpSetPlayingUI(false);
  if (autoplay) {
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
  }
}

function mpTogglePlay() {
  const a = musicPlayer.audio;
  if (!a) return;
  if (musicPlayer.index < 0) { mpLoadTrack(0, true); return; }
  if (a.paused) a.play().catch(() => {});
  else a.pause();
}

function mpPrev() {
  if (musicPlayer.index < 0) { mpLoadTrack(0, true); return; }
  mpLoadTrack((musicPlayer.index - 1 + MUSIC_TRACKS.length) % MUSIC_TRACKS.length, true);
}

function mpNext() {
  if (musicPlayer.index < 0) { mpLoadTrack(0, true); return; }
  mpLoadTrack((musicPlayer.index + 1) % MUSIC_TRACKS.length, true);
}

function initMusicPlayer() {
  if (!document.getElementById('musicPlayer')) return;
  musicPlayer.audio = document.getElementById('mpAudio');
  musicPlayer.els = {
    title: document.getElementById('mpTitle'),
    subtitle: document.getElementById('mpSubtitle'),
    trackNum: document.getElementById('mpTrackNum'),
    filled: document.getElementById('mpProgressFilled'),
    handle: document.getElementById('mpProgressHandle'),
    progress: document.getElementById('mpProgress'),
    current: document.getElementById('mpCurrentTime'),
    duration: document.getElementById('mpDuration'),
    playBtn: document.getElementById('mpPlay'),
    prevBtn: document.getElementById('mpPrev'),
    nextBtn: document.getElementById('mpNext'),
    tracklist: document.getElementById('mpTracklist')
  };
  const a = musicPlayer.audio;
  if (!a) return;
  a.addEventListener('timeupdate', mpUpdateProgress);
  a.addEventListener('loadedmetadata', mpUpdateProgress);
  a.addEventListener('play', () => mpSetPlayingUI(true));
  a.addEventListener('pause', () => mpSetPlayingUI(false));
  a.addEventListener('ended', mpNext);
  if (musicPlayer.els.playBtn) musicPlayer.els.playBtn.addEventListener('click', (e) => { e.stopPropagation(); mpTogglePlay(); });
  if (musicPlayer.els.prevBtn) musicPlayer.els.prevBtn.addEventListener('click', (e) => { e.stopPropagation(); mpPrev(); });
  if (musicPlayer.els.nextBtn) musicPlayer.els.nextBtn.addEventListener('click', (e) => { e.stopPropagation(); mpNext(); });
  if (musicPlayer.els.progress) {
    musicPlayer.els.progress.addEventListener('click', (e) => {
      e.stopPropagation();
      const r = musicPlayer.els.progress.getBoundingClientRect();
      const cx = e.clientX - r.left;
      a.currentTime = Math.max(0, Math.min(1, cx / r.width)) * a.duration;
      mpUpdateProgress();
    });
  }
  if (musicPlayer.els.tracklist) {
    musicPlayer.els.tracklist.querySelectorAll('.mp-track').forEach((li) => {
      const idx = parseInt(li.getAttribute('data-index'), 10);
      li.addEventListener('click', (e) => {
        e.stopPropagation();
        if (musicPlayer.index === idx && !a.paused) a.pause();
        else mpLoadTrack(idx, true);
      });
    });
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initMusicPlayer);
else initMusicPlayer();


// ==========================================================================
// TACTILE FEEDBACK (Web Vibration API helper)
// Subtle, high-fidelity tactile confirmations for mobile touch interactions
// ==========================================================================
function triggerHaptic(type = 'light') {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      switch (type) {
        case 'light':
          navigator.vibrate(10); // subtle tap for pips, step markers, close buttons
          break;
        case 'medium':
          navigator.vibrate(20); // distinct tap for drawer toggle and swipe navigation
          break;
        case 'double':
          navigator.vibrate([12, 35, 14]); // double pulse for audio preview toggle
          break;
        case 'success':
          navigator.vibrate([14, 28, 22]); // confirmed chapter selection jump
          break;
        default:
          navigator.vibrate(12);
      }
    } catch (e) {
      // Gracefully ignore if browser policies or devices lack vibration support
    }
  }
}

// ==========================================================================
// REDESIGNED RABBIT HOLE SCROLL & SECTION REVEAL MANAGER
// Up-and-down smooth scrollable journey with dynamic section fade-in / fade-out
// and bespoke reveals for each section.
// ==========================================================================

const rhScrollManager = {
  container: null,
  sections: [],
  sideNav: null,
  pips: [],
  sectionObserver: null,
  breadcrumb: null,
  progressBar: null,
  progressGlow: null,
  progressTrack: null,
  progressPercent: null,
  progressionStat: null,
  chapterSteps: [],
  separators: [],
  scrollTriggers: [],
  tocDrawer: null,
  tocBackdrop: null,
  tocToggleBtn: null,
  tocFloatingBtn: null,
  tocCloseBtn: null,
  tocItems: [],
  tocProgressVal: null,
  tocMiniFill: null,
  isTocOpen: false,
  backdropGeometry: null,
  parallaxAura: null,
  parallaxHarmonics: null,
  parallaxFlower: null,
  parallaxNodes: null,
  reducedMotion: false,
  mouseParallax: {
    x: 0,
    y: 0,
    targetX: 0,
    targetY: 0,
    dampeningFactor: 0.065 // Tuned organic dampening factor for silky mouse response
  },
  scrollVelocity: {
    current: 0,
    target: 0,
    lastScrollTop: 0,
    lastScrollTime: 0
  },
  parallaxRafId: null,
  activePreviewAudio: null,
  activePreviewBtn: null,
  touchStartY: 0,
  touchStartTime: 0,
  isScrollingProgrammatically: false,
  currentSectionIndex: 0,

  sectionTitles: [
    "01 / 07 · Early Life",
    "02 / 07 · Way to Music",
    "03 / 07 · Street Stories",
    "04 / 07 · Artisans & Makers",
    "05 / 07 · Instruments",
    "06 / 07 · Audio Vault",
    "07 / 07 · Notes from the Road"
  ],

  init() {
    this.container = document.getElementById('rabbit-hole');
    this.sections = Array.from(document.querySelectorAll('.rh-section'));
    this.sideNav = document.querySelector('.rh-side-nav');
    this.pips = Array.from(document.querySelectorAll('.rh-side-pip'));
    this.breadcrumb = document.getElementById('rhBreadcrumb');
    this.progressBar = document.getElementById('rhProgressBar');
    this.progressGlow = document.getElementById('rhProgressGlow');
    this.progressTrack = document.getElementById('rhProgressTrack');
    this.progressPercent = document.getElementById('rhProgressPercent');
    this.progressionStat = document.getElementById('rhProgressionStat');
    this.chapterSteps = Array.from(document.querySelectorAll('.rh-chapter-step'));
    this.separators = Array.from(document.querySelectorAll('.rh-section-separator'));
    this.backdropGeometry = document.getElementById('rhBackdropGeometry') || document.querySelector('.rh-backdrop-geometry');
    this.parallaxAura = document.getElementById('rhParallaxAura');
    this.parallaxHarmonics = document.getElementById('rhParallaxHarmonics');
    this.parallaxFlower = document.getElementById('rhParallaxFlower');
    this.parallaxNodes = document.getElementById('rhParallaxNodes');
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!this.container || !this.sections.length) return;

    // Listen to scroll events on container
    this.container.addEventListener('scroll', () => {
      this.handleScroll();
    }, { passive: true });

    // Event delegation on .rh-side-nav to smoothly scroll to corresponding section ID
    if (this.sideNav) {
      this.sideNav.addEventListener('click', (e) => {
        const pip = e.target.closest('.rh-side-pip');
        if (!pip) return;
        e.preventDefault();
        triggerHaptic('light');

        // Extract target section ID from data-target, data-section-id, href, or data-sec-target
        let targetId = pip.getAttribute('data-target') || 
                       pip.getAttribute('data-section-id') || 
                       pip.getAttribute('href');

        if (!targetId && pip.hasAttribute('data-sec-target')) {
          targetId = 'rhSec' + pip.getAttribute('data-sec-target');
        }

        if (targetId) {
          if (targetId.startsWith('#')) targetId = targetId.slice(1);
          const targetSection = document.getElementById(targetId);
          if (targetSection) {
            const targetIndex = this.sections.indexOf(targetSection);
            if (targetIndex !== -1) {
              this.scrollToSection(targetIndex);
            }
          }
        }
      });
    }

    // Click on chapter progression steps to smooth-scroll
    this.chapterSteps.forEach((step) => {
      step.addEventListener('click', (e) => {
        e.preventDefault();
        triggerHaptic('light');
        const target = parseInt(step.getAttribute('data-sec-target'), 10);
        if (!isNaN(target)) {
          this.scrollToSection(target);
        }
      });
    });

    // Initialize Table of Contents Slide-in Drawer
    this.initToc();

    // Initialize IntersectionObserver to dynamically update active state styling
    this.initIntersectionObserver();

    // Initialize GSAP ScrollTrigger dynamic exit transitions
    this.initScrollTriggers();

    // Keyboard navigation when rabbit hole is open
    document.addEventListener('keydown', (e) => {
      if (!endOfRoadState.rabbitHoleShown) return;

      // Escape closes TOC if open, without closing whole Rabbit Hole
      if (e.key === 'Escape') {
        if (this.isTocOpen) {
          e.preventDefault();
          e.stopPropagation();
          this.closeToc();
          return;
        }
      }

      // Quick toggle TOC with 't' key
      if ((e.key === 't' || e.key === 'T') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') {
          e.preventDefault();
          this.toggleToc();
          return;
        }
      }

      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        this.scrollToSection(Math.min(this.sections.length - 1, this.currentSectionIndex + 1));
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        this.scrollToSection(Math.max(0, this.currentSectionIndex - 1));
      }
    });

    // Touch swipe gestures for mobile
    this.bindTouchSwipe();

    // Inline audio previews
    this.initAudioPreviews();

    // Mouse movement listeners for interactive spatial parallax with smooth dampening
    const onPointerMove = (e) => {
      if (!endOfRoadState.rabbitHoleShown || this.reducedMotion) return;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      // Normalized coordinates from -1.0 (left/top) to +1.0 (right/bottom)
      this.mouseParallax.targetX = Math.max(-1, Math.min(1, (e.clientX - w / 2) / (w / 2)));
      this.mouseParallax.targetY = Math.max(-1, Math.min(1, (e.clientY - h / 2) / (h / 2)));
    };

    window.addEventListener('mousemove', onPointerMove, { passive: true });
    if (this.container) {
      this.container.addEventListener('mousemove', onPointerMove, { passive: true });
    }

    const onPointerLeave = () => {
      this.mouseParallax.targetX = 0;
      this.mouseParallax.targetY = 0;
    };

    window.addEventListener('mouseleave', onPointerLeave, { passive: true });
    if (this.container) {
      this.container.addEventListener('mouseleave', onPointerLeave, { passive: true });
    }

    // Start RAF rendering loop for continuous parallax physics
    this.startParallaxLoop();

    // Initial positioning & progress setup
    this.handleScroll();
  },

  initToc() {
    this.tocDrawer = document.getElementById('rhTocDrawer');
    if (!this.tocDrawer) return;
    this.tocBackdrop = document.getElementById('rhTocBackdrop');
    this.tocToggleBtn = document.getElementById('rhTocToggleBtn');
    this.tocFloatingBtn = document.getElementById('rhTocFloatingBtn');
    this.tocCloseBtn = document.getElementById('rhTocCloseBtn');
    this.tocItems = Array.from(document.querySelectorAll('.rh-toc-item'));
    this.tocProgressVal = document.getElementById('rhTocProgressVal');
    this.tocMiniFill = document.getElementById('rhTocMiniFill');

    // Header TOC button
    if (this.tocToggleBtn) {
      this.tocToggleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        triggerHaptic(this.isTocOpen ? 'light' : 'medium');
        this.toggleToc();
      });
    }

    // Persistent floating edge button
    if (this.tocFloatingBtn) {
      this.tocFloatingBtn.addEventListener('click', (e) => {
        e.preventDefault();
        triggerHaptic('medium');
        this.openToc();
      });
    }

    // Drawer close button
    if (this.tocCloseBtn) {
      this.tocCloseBtn.addEventListener('click', (e) => {
        e.preventDefault();
        triggerHaptic('light');
        this.closeToc();
      });
    }

    // Backdrop click
    if (this.tocBackdrop) {
      this.tocBackdrop.addEventListener('click', () => {
        triggerHaptic('light');
        this.closeToc();
      });
    }

    // Event delegation on TOC chapter list container
    const tocList = document.querySelector('.rh-toc-list');
    if (tocList) {
      tocList.addEventListener('click', (e) => {
        const item = e.target.closest('.rh-toc-item');
        if (!item) return;
        e.preventDefault();
        e.stopPropagation();
        triggerHaptic('success');
        const target = parseInt(item.getAttribute('data-sec-target'), 10);
        if (!isNaN(target)) {
          this.closeToc();
          setTimeout(() => {
            this.scrollToSection(target);
          }, 40);
        }
      });
    }

    // Direct click listener on each TOC chapter button as fallback
    this.tocItems.forEach((item) => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerHaptic('success');
        const target = parseInt(item.getAttribute('data-sec-target'), 10);
        if (!isNaN(target)) {
          this.closeToc();
          setTimeout(() => {
            this.scrollToSection(target);
          }, 40);
        }
      });
    });
  },

  openToc() {
    if (!this.tocDrawer) return;
    triggerHaptic('medium');
    this.isTocOpen = true;
    this.tocDrawer.classList.add('open');
    this.tocDrawer.setAttribute('aria-hidden', 'false');
    if (this.tocBackdrop) this.tocBackdrop.classList.add('open');
    if (this.tocToggleBtn) this.tocToggleBtn.setAttribute('aria-expanded', 'true');
    if (this.tocFloatingBtn) this.tocFloatingBtn.setAttribute('aria-expanded', 'true');
    if (this.tocCloseBtn) {
      setTimeout(() => this.tocCloseBtn.focus(), 60);
    }
  },

  closeToc() {
    if (!this.tocDrawer) return;
    this.isTocOpen = false;
    this.tocDrawer.classList.remove('open');
    this.tocDrawer.setAttribute('aria-hidden', 'true');
    if (this.tocBackdrop) this.tocBackdrop.classList.remove('open');
    if (this.tocToggleBtn) this.tocToggleBtn.setAttribute('aria-expanded', 'false');
    if (this.tocFloatingBtn) this.tocFloatingBtn.setAttribute('aria-expanded', 'false');
  },

  toggleToc() {
    if (this.isTocOpen) {
      this.closeToc();
    } else {
      this.openToc();
    }
  },

  // Initialize IntersectionObserver to dynamically update active state styling on .rh-side-pip
  initIntersectionObserver() {
    if (!('IntersectionObserver' in window) || !this.container || !this.sections.length) return;

    if (this.sectionObserver) {
      this.sectionObserver.disconnect();
    }

    const sectionEntries = new Map();

    const observerOptions = {
      root: this.container,
      rootMargin: '-15% 0px -35% 0px',
      threshold: [0, 0.1, 0.25, 0.5, 0.75, 1.0]
    };

    this.sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          sectionEntries.set(entry.target, entry.intersectionRatio);
        } else {
          sectionEntries.delete(entry.target);
        }
      });

      if (this.isScrollingProgrammatically) return;

      if (sectionEntries.size > 0) {
        let bestSec = null;
        let maxRatio = -1;

        sectionEntries.forEach((ratio, sec) => {
          if (ratio > maxRatio) {
            maxRatio = ratio;
            bestSec = sec;
          }
        });

        if (bestSec) {
          const idx = this.sections.indexOf(bestSec);
          if (idx !== -1 && idx !== this.currentSectionIndex) {
            this.currentSectionIndex = idx;
            this.updateActiveNav(idx);
          }
        }
      }
    }, observerOptions);

    this.sections.forEach((sec) => {
      this.sectionObserver.observe(sec);
    });
  },

  handleScroll() {
    if (!this.container) return;

    // --- Dynamic Scroll Progress Percentage Calculation ---
    const scrollTop = this.container.scrollTop;
    const maxScroll = this.container.scrollHeight - this.container.clientHeight;
    let scrollPercent = 0;
    if (maxScroll > 0) {
      scrollPercent = Math.min(100, Math.max(0, (scrollTop / maxScroll) * 100));
    }

    // --- Dynamic Scroll Velocity Tracking ---
    const now = performance.now();
    const lastTime = this.scrollVelocity.lastScrollTime || now;
    const dt = Math.max(8, now - lastTime);
    const deltaY = scrollTop - (this.scrollVelocity.lastScrollTop || 0);
    this.scrollVelocity.lastScrollTop = scrollTop;
    this.scrollVelocity.lastScrollTime = now;
    const rawVelocity = (deltaY / dt) * 16;
    this.scrollVelocity.target = Math.max(-55, Math.min(55, rawVelocity));

    // --- Parallax Movement for Background Geometry Elements ---
    this.updateParallax(scrollTop, scrollPercent);

    // --- Update Proximity Glow on Chapter Horizontal Separators ---
    this.updateSeparatorsProximity();

    // Update Top Visual Progress Bar & Glow Spark
    if (this.progressBar) {
      this.progressBar.style.width = scrollPercent.toFixed(1) + '%';
    }
    if (this.progressGlow) {
      this.progressGlow.style.left = scrollPercent.toFixed(1) + '%';
      if (scrollPercent > 0.5) {
        this.progressGlow.classList.add('active');
      } else {
        this.progressGlow.classList.remove('active');
      }
    }
    if (this.progressTrack) {
      this.progressTrack.setAttribute('aria-valuenow', Math.round(scrollPercent));
    }
    if (this.progressPercent) {
      this.progressPercent.textContent = Math.round(scrollPercent) + '%';
    }
    if (this.progressionStat) {
      this.progressionStat.innerHTML = `<span class="rh-stat-highlight">${Math.round(scrollPercent)}%</span> Explored · Chapter ${this.currentSectionIndex + 1} of ${this.sections.length}`;
    }

    // Update TOC overall progress in real time
    if (this.tocProgressVal) {
      this.tocProgressVal.textContent = Math.round(scrollPercent) + '%';
    }
    if (this.tocMiniFill) {
      this.tocMiniFill.style.width = scrollPercent.toFixed(1) + '%';
    }

    // --- Section Visibility Calculation ---
    const containerRect = this.container.getBoundingClientRect();
    const viewportHeight = containerRect.height || window.innerHeight;
    const viewportCenter = containerRect.top + viewportHeight / 2;

    let closestIndex = 0;
    let minDistance = Infinity;

    this.sections.forEach((sec, idx) => {
      const rect = sec.getBoundingClientRect();
      const secCenter = rect.top + rect.height / 2;
      const distToCenter = Math.abs(secCenter - viewportCenter);

      if (distToCenter < minDistance) {
        minDistance = distToCenter;
        closestIndex = idx;
      }

      // If the section is scrolled well past the top:
      if (rect.bottom < viewportHeight * 0.22) {
        sec.classList.remove('in-view', 'pending-below');
        sec.classList.add('scrolled-past');
      } else if (rect.top > viewportHeight * 0.88) {
        // Pending below viewport
        sec.classList.remove('in-view', 'scrolled-past');
        sec.classList.add('pending-below');
      } else {
        // In viewport view
        sec.classList.remove('scrolled-past', 'pending-below');
        sec.classList.add('in-view');
      }
    });

    // Boundary checks for top and bottom of scroll track
    if (scrollPercent <= 0.5 && this.currentSectionIndex !== 0) {
      this.currentSectionIndex = 0;
      this.updateActiveNav(0);
    } else if (scrollPercent >= 99.5 && this.currentSectionIndex !== this.sections.length - 1) {
      this.currentSectionIndex = this.sections.length - 1;
      this.updateActiveNav(this.sections.length - 1);
    } else if (!this.sectionObserver && closestIndex !== this.currentSectionIndex) {
      this.currentSectionIndex = closestIndex;
      this.updateActiveNav(closestIndex);
    }
  },

  updateActiveNav(index) {
    if (this.breadcrumb && this.sectionTitles[index]) {
      this.breadcrumb.textContent = this.sectionTitles[index];
    }

    // Side pips
    this.pips.forEach((pip, idx) => {
      const isActive = idx === index;
      pip.classList.toggle('active', isActive);
      pip.setAttribute('aria-current', isActive ? 'true' : 'false');
    });

    // Chapter Steps in the Progression Strip
    this.chapterSteps.forEach((step, idx) => {
      const isActive = idx === index;
      const isCompleted = idx < index;
      step.classList.toggle('active', isActive);
      step.classList.toggle('completed', isCompleted);
      step.setAttribute('aria-current', isActive ? 'true' : 'false');
    });

    // Table of Contents Drawer Items
    this.tocItems.forEach((item, idx) => {
      const isActive = idx === index;
      const isCompleted = idx < index;
      item.classList.toggle('active', isActive);
      item.classList.toggle('completed', isCompleted);
      item.setAttribute('aria-current', isActive ? 'true' : 'false');
      const badge = item.querySelector('.rh-toc-item-badge');
      if (badge) {
        badge.textContent = isActive ? 'Active' : (isCompleted ? 'Completed' : 'Pending');
      }
    });

    if (this.progressionStat) {
      const maxScroll = this.container.scrollHeight - this.container.clientHeight;
      const pct = maxScroll > 0 ? Math.round(Math.min(100, Math.max(0, (this.container.scrollTop / maxScroll) * 100))) : 0;
      this.progressionStat.innerHTML = `<span class="rh-stat-highlight">${pct}%</span> Explored · Chapter ${index + 1} of ${this.sections.length}`;
    }
  },

  scrollToSection(index) {
    if (index < 0 || index >= this.sections.length || !this.container) return;
    const targetSec = this.sections[index];
    if (!targetSec) return;

    this.isScrollingProgrammatically = true;

    // Fixed sticky top header offset (default ~64px)
    const stickyHeader = document.querySelector('.rh-sticky-header');
    const headerHeight = stickyHeader ? stickyHeader.offsetHeight : 64;

    // Calculate exact scroll target inside this.container (#rabbit-hole)
    let targetScrollTop = 0;
    if (index === 0) {
      targetScrollTop = 0;
    } else {
      const containerRect = this.container.getBoundingClientRect();
      const secRect = targetSec.getBoundingClientRect();
      targetScrollTop = (this.container.scrollTop + (secRect.top - containerRect.top)) - (headerHeight + 8);
    }

    // Clamp between 0 and maxScroll
    const maxScroll = Math.max(0, this.container.scrollHeight - this.container.clientHeight);
    targetScrollTop = Math.max(0, Math.min(targetScrollTop, maxScroll));

    // Update active nav states immediately for snappy visual feedback
    this.currentSectionIndex = index;
    this.updateActiveNav(index);

    // Smooth scroll using GSAP if available, with robust fallback
    if (typeof gsap !== 'undefined' && gsap.to) {
      gsap.killTweensOf(this.container);
      gsap.to(this.container, {
        scrollTop: targetScrollTop,
        duration: 0.85,
        ease: 'power2.inOut',
        overwrite: 'auto',
        onUpdate: () => {
          this.handleScroll();
        },
        onComplete: () => {
          this.isScrollingProgrammatically = false;
          this.handleScroll();
        }
      });
    } else {
      this.container.scrollTo({
        top: targetScrollTop,
        behavior: 'smooth'
      });
      setTimeout(() => {
        this.isScrollingProgrammatically = false;
        this.handleScroll();
      }, 750);
    }
  },

  bindTouchSwipe() {
    let startY = 0;
    let startTime = 0;

    this.container.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      startTime = performance.now();
    }, { passive: true });

    this.container.addEventListener('touchend', (e) => {
      if (!startY) return;
      const endY = e.changedTouches[0]?.clientY || startY;
      const deltaY = endY - startY;
      const duration = performance.now() - startTime;
      const velocity = Math.abs(deltaY) / Math.max(1, duration);

      // Fast vertical flick
      if (Math.abs(deltaY) > 70 && velocity > 0.35) {
        triggerHaptic('medium');
        if (deltaY < 0) {
          // Swiped up -> next section
          this.scrollToSection(Math.min(this.sections.length - 1, this.currentSectionIndex + 1));
        } else {
          // Swiped down -> prev section
          this.scrollToSection(Math.max(0, this.currentSectionIndex - 1));
        }
      }
      startY = 0;
    }, { passive: true });
  },

  initAudioPreviews() {
    const previewButtons = document.querySelectorAll('.rh-preview-btn');
    previewButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerHaptic('double');
        const src = btn.getAttribute('data-preview-src');
        if (!src) return;

        if (this.activePreviewAudio && !this.activePreviewAudio.paused && this.activePreviewBtn === btn) {
          this.activePreviewAudio.pause();
          this.setPreviewPlayingState(btn, false);
          return;
        }

        if (this.activePreviewAudio) {
          this.activePreviewAudio.pause();
          if (this.activePreviewBtn) this.setPreviewPlayingState(this.activePreviewBtn, false);
        }

        const audio = new Audio(src);
        audio.volume = 0.65;
        this.activePreviewAudio = audio;
        this.activePreviewBtn = btn;

        audio.play().then(() => {
          this.setPreviewPlayingState(btn, true);
        }).catch(() => {});

        audio.addEventListener('ended', () => {
          this.setPreviewPlayingState(btn, false);
        });
      });
    });
  },

  setPreviewPlayingState(btn, isPlaying) {
    const playIcon = btn.querySelector('.rh-icon-play');
    const pauseIcon = btn.querySelector('.rh-icon-pause');
    if (playIcon) playIcon.style.display = isPlaying ? 'none' : 'block';
    if (pauseIcon) pauseIcon.style.display = isPlaying ? 'block' : 'none';
  },

  stopAudioPreview() {
    if (this.activePreviewAudio) {
      this.activePreviewAudio.pause();
      if (this.activePreviewBtn) this.setPreviewPlayingState(this.activePreviewBtn, false);
      this.activePreviewAudio = null;
      this.activePreviewBtn = null;
    }
  },

  startParallaxLoop() {
    if (this.parallaxRafId) return;

    const tick = () => {
      if (endOfRoadState.rabbitHoleShown) {
        this.renderParallaxFrame();
      }
      this.parallaxRafId = requestAnimationFrame(tick);
    };
    this.parallaxRafId = requestAnimationFrame(tick);
  },

  stopParallaxLoop() {
    if (this.parallaxRafId) {
      cancelAnimationFrame(this.parallaxRafId);
      this.parallaxRafId = null;
    }
  },

  updateParallax(scrollTop, scrollPercent) {
    if (this.reducedMotion) return;
    this.renderParallaxFrame();
  },

  renderParallaxFrame() {
    if (!this.container || this.reducedMotion) return;

    // Smooth lerping of mouse coordinates with tuned dampening factor
    const dampening = this.mouseParallax.dampeningFactor || 0.065;
    this.mouseParallax.x += (this.mouseParallax.targetX - this.mouseParallax.x) * dampening;
    this.mouseParallax.y += (this.mouseParallax.targetY - this.mouseParallax.y) * dampening;

    // Smooth lerping and exponential decay of scroll velocity
    this.scrollVelocity.current += (this.scrollVelocity.target - this.scrollVelocity.current) * 0.12;
    this.scrollVelocity.target *= 0.88;

    const mx = this.mouseParallax.x;
    const my = this.mouseParallax.y;
    const vel = this.scrollVelocity.current;

    const scrollTop = this.container.scrollTop;
    const maxScroll = this.container.scrollHeight - this.container.clientHeight;
    const progress = maxScroll > 0 ? scrollTop / maxScroll : 0;

    // Base Backdrop Container: 3D perspective warp responsive to mouse movement
    if (this.backdropGeometry) {
      const containerTiltX = -my * 2.8;
      const containerTiltY = mx * 2.8;
      this.backdropGeometry.style.transform = 
        `perspective(1200px) rotateX(${containerTiltX.toFixed(2)}deg) rotateY(${containerTiltY.toFixed(2)}deg)`;
    }

    // Layer 1: Concentric Harmonic Rings (Far depth plane: translateZ -80px)
    // Counter-clockwise spin, subtle mouse tilt, deep spatial plane
    if (this.parallaxHarmonics) {
      const rot = -progress * 55 + vel * 0.09;
      const x = mx * 24;
      const y = -scrollTop * 0.07 + my * 18;
      const tiltX = -my * 4.0;
      const tiltY = mx * 4.0;
      const scale = 1 + Math.min(0.06, Math.abs(vel) * 0.0012);
      this.parallaxHarmonics.style.transform = 
        `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, -80px) rotate(${rot.toFixed(1)}deg) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    }

    // Layer 2: Handpan Resonator Flower & Sacred Geometry (Mid depth plane: translateZ 0px)
    // Clockwise spin, balanced mouse sway, rotational warp with scroll velocity
    if (this.parallaxFlower) {
      const rot = progress * 72 - vel * 0.15;
      const x = mx * 48;
      const y = -scrollTop * 0.14 + my * 34;
      const tiltX = -my * 7.5;
      const tiltY = mx * 7.5;
      const scale = 1 + Math.min(0.08, Math.abs(vel) * 0.0018);
      this.parallaxFlower.style.transform = 
        `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0px) rotate(${rot.toFixed(1)}deg) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    }

    // Layer 3: Overtone Constellation Nodes (Near foreground plane: translateZ 75px)
    // Foreground nodes react with pronounced spatial displacement, lateral drift & inertial trail
    if (this.parallaxNodes) {
      const rot = progress * 32 + vel * 0.22;
      const driftX = Math.sin(progress * Math.PI) * 16;
      const x = mx * 84 + driftX;
      // Inertial lag effect: scroll velocity causes foreground nodes to trail dynamically
      const inertiaY = -vel * 0.75;
      const y = -scrollTop * 0.22 + my * 58 + inertiaY;
      const tiltX = -my * 12.0;
      const tiltY = mx * 12.0;
      const scale = 1 + Math.min(0.12, Math.abs(vel) * 0.0025);
      this.parallaxNodes.style.transform = 
        `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 75px) rotate(${rot.toFixed(1)}deg) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    }

    // Layer 4: Deep Ambient Aura Halo (Atmospheric deep plane: translateZ -140px)
    if (this.parallaxAura) {
      const x = mx * 16;
      const y = -scrollTop * 0.04 + my * 11;
      const scale = 1 + Math.min(0.09, Math.abs(vel) * 0.002);
      this.parallaxAura.style.transform = 
        `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, -140px) scale(${scale.toFixed(3)})`;
    }
  },

  updateSeparatorsProximity() {
    if (!this.separators || !this.separators.length || !this.container) return;
    const containerRect = this.container.getBoundingClientRect();
    const viewportHeight = containerRect.height || window.innerHeight;
    const viewportCenter = containerRect.top + viewportHeight / 2;
    // Radius around the viewport center in which the separator illuminates
    const glowRadius = viewportHeight * 0.44;

    this.separators.forEach((sep) => {
      const rect = sep.getBoundingClientRect();
      const sepCenter = rect.top + rect.height / 2;
      const dist = Math.abs(sepCenter - viewportCenter);

      if (dist < glowRadius) {
        // Proximity normalized from 0 (at glowRadius) to 1 (at dead center)
        const raw = 1 - (dist / glowRadius);
        // Smooth Hermite easing curve (smoothstep: 3x^2 - 2x^3)
        const proximity = raw * raw * (3 - 2 * raw);
        sep.classList.add('near-glow');
        sep.style.setProperty('--glow-proximity', proximity.toFixed(3));
      } else {
        sep.classList.remove('near-glow');
        sep.style.setProperty('--glow-proximity', '0');
      }
    });
  },

  initScrollTriggers() {
    if (this.reducedMotion || !this.sections.length || !this.container) return;

    this.killScrollTriggers();

    this.sections.forEach((sec, idx) => {
      if (idx === 0) {
        // Chapter 1 is at the top of the track on arrival
        const tween = gsap.fromTo(sec,
          { scale: 1, filter: 'blur(0px)', opacity: 1, y: 0 },
          {
            scale: 0.85,
            filter: 'blur(14px)',
            opacity: 0,
            y: -75,
            ease: 'power2.in',
            scrollTrigger: {
              trigger: sec,
              scroller: this.container,
              start: 'top 5%',
              end: 'bottom top',
              scrub: 0.7,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                sec.style.pointerEvents = self.progress > 0.92 ? 'none' : 'auto';
              }
            }
          }
        );
        if (tween.scrollTrigger) this.scrollTriggers.push(tween.scrollTrigger);
      } else {
        // Chapters 2 through 7: Cinematic entrance, focal reading plateau, dynamic blur & scale-down exit
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sec,
            scroller: this.container,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.7,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              sec.style.pointerEvents = (self.progress < 0.1 || self.progress > 0.9) ? 'none' : 'auto';
            }
          }
        });

        // 1. Entrance: smoothly scale in, clear blur, and fade in as chapter enters from bottom
        tl.fromTo(sec,
          { scale: 0.93, filter: 'blur(8px)', opacity: 0.2, y: 45 },
          { scale: 1, filter: 'blur(0px)', opacity: 1, y: 0, ease: 'power1.out', duration: 1 }
        );

        // 2. Focus: steady, crisp reading plateau while chapter is centered in view
        tl.to(sec, { scale: 1, filter: 'blur(0px)', opacity: 1, y: 0, duration: 1.3 });

        // 3. Exit: dynamic cinematic blur, scale-down, and upward drift as it exits the viewport
        tl.to(sec, {
          scale: 0.85,
          filter: 'blur(14px)',
          opacity: 0,
          y: -75,
          ease: 'power2.in',
          duration: 1.1
        });

        if (tl.scrollTrigger) this.scrollTriggers.push(tl.scrollTrigger);
      }
    });

    ScrollTrigger.refresh();
  },

  killScrollTriggers() {
    if (this.scrollTriggers && this.scrollTriggers.length) {
      this.scrollTriggers.forEach((st) => {
        try { st.kill(); } catch (e) {}
      });
      this.scrollTriggers = [];
    }
  },

  reset() {
    if (this.container) {
      this.container.scrollTop = 0;
    }
    this.currentSectionIndex = 0;
    this.mouseParallax.x = 0;
    this.mouseParallax.y = 0;
    this.mouseParallax.targetX = 0;
    this.mouseParallax.targetY = 0;
    this.scrollVelocity.current = 0;
    this.scrollVelocity.target = 0;
    this.scrollVelocity.lastScrollTop = 0;
    this.scrollVelocity.lastScrollTime = performance.now();
    this.updateActiveNav(0);
    this.initIntersectionObserver();
    this.closeToc();
    if (this.progressBar) this.progressBar.style.width = '0%';
    if (this.progressGlow) {
      this.progressGlow.style.left = '0%';
      this.progressGlow.classList.remove('active');
    }
    if (this.progressPercent) this.progressPercent.textContent = '0%';
    if (this.progressTrack) this.progressTrack.setAttribute('aria-valuenow', '0');
    if (this.tocProgressVal) this.tocProgressVal.textContent = '0%';
    if (this.tocMiniFill) this.tocMiniFill.style.width = '0%';
    this.renderParallaxFrame();
    if (this.separators) {
      this.separators.forEach((sep) => {
        sep.classList.remove('near-glow');
        sep.style.setProperty('--glow-proximity', '0');
      });
    }
    if (this.sections && this.sections.length && !this.reducedMotion) {
      gsap.set(this.sections[0], { scale: 1, filter: 'blur(0px)', opacity: 1, y: 0 });
    }
    if (typeof ScrollTrigger !== 'undefined') {
      ScrollTrigger.refresh();
    }
    this.handleScroll();
  }
};

// Initialize scroll manager when DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => rhScrollManager.init());
} else {
  rhScrollManager.init();
}

// ===== RABBIT HOLE SCREEN OPEN / CLOSE =====
function openRabbitHoleScreen() {
  if (endOfRoadState.rabbitHoleShown) return;
  triggerHaptic('medium');
  endOfRoadState.archiveShown = true;
  endOfRoadState.rabbitHoleShown = true;
  endOfRoadState.fading = false;
  endOfRoadState.fade = 0;
  endOfRoadState.screenFade = 1;
  keys = {};
  vx = 0;

  // Particle transition effect
  const transitionOverlay = document.getElementById('rabbitHoleTransition');
  if (transitionOverlay) {
    transitionOverlay.classList.add('active');
    createGoldenParticles();
    setTimeout(() => {
      transitionOverlay.classList.remove('active');
    }, 600);
  }

  const el = document.getElementById('rabbit-hole');
  if (el) {
    el.classList.remove('rabbit-hole-closing');
    el.setAttribute('aria-hidden', 'false');
    void el.offsetWidth;
    setTimeout(() => {
      el.classList.add('visible');
      rhScrollManager.reset();
      rhScrollManager.startParallaxLoop();
      if (typeof ScrollTrigger !== 'undefined') {
        ScrollTrigger.refresh();
      }
      const closeBtn = document.getElementById('rabbitHoleBackBtn');
      if (closeBtn) closeBtn.focus();
    }, 80);
  }
  document.body.classList.add('rabbit-hole-open');
}

function closeRabbitHoleScreen() {
  const el = document.getElementById('rabbit-hole');
  if (el && el.classList.contains('visible')) {
    el.classList.add('rabbit-hole-closing');
    el.classList.remove('visible');
    el.setAttribute('aria-hidden', 'true');

    // Stop active audio preview, close TOC & stop parallax animation loop
    rhScrollManager.stopAudioPreview();
    rhScrollManager.closeToc();
    rhScrollManager.stopParallaxLoop();

    const transitionOverlay = document.getElementById('rabbitHoleTransition');
    if (transitionOverlay) {
      transitionOverlay.classList.add('active');
      setTimeout(() => {
        transitionOverlay.classList.remove('active');
      }, 600);
    }

    const finish = () => {
      el.classList.remove('rabbit-hole-closing');
      endOfRoadState.archiveShown = false;
      endOfRoadState.rabbitHoleShown = false;
      endOfRoadState.fading = false;
      endOfRoadState.fade = 1;
      endOfRoadState.screenFade = 0;
      x = CONTACT_X;
      vx = 0;
      vy = 0;
      y = getGround(x) - ballRadius;
      onGround = true;
      cameraY = 0;
      keys = {};
      document.body.classList.remove('rabbit-hole-open');
      if (canvas) {
        try { canvas.focus({ preventScroll: true }); } catch (e) {}
      }
    };

    setTimeout(finish, 450);
  } else {
    endOfRoadState.archiveShown = false;
    endOfRoadState.rabbitHoleShown = false;
    endOfRoadState.fading = false;
    endOfRoadState.fade = 1;
    endOfRoadState.screenFade = 0;
    x = CONTACT_X;
    vx = 0;
    vy = 0;
    y = getGround(x) - ballRadius;
    onGround = true;
    cameraY = 0;
    keys = {};
    document.body.classList.remove('rabbit-hole-open');
    if (canvas) {
      try { canvas.focus({ preventScroll: true }); } catch (e) {}
    }
  }
}

function createGoldenParticles() {
  const container = document.getElementById('rabbitHoleParticles');
  if (!container) return;
  container.innerHTML = '';
  for (let i = 0; i < 28; i++) {
    const particle = document.createElement('div');
    particle.className = 'rabbit-hole-particle';
    particle.style.left = Math.random() * 100 + '%';
    particle.style.animationDelay = Math.random() * 2 + 's';
    particle.style.animationDuration = (2 + Math.random() * 1.5) + 's';
    const size = 2 + Math.random() * 3;
    particle.style.width = size + 'px';
    particle.style.height = size + 'px';
    container.appendChild(particle);
  }
}

(function initBackBtn() {
  const btn = document.getElementById('rabbitHoleBackBtn');
  if (btn) {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      triggerHaptic('light');
      closeRabbitHoleScreen();
    });
  }
})();

// Backward compatibility exports
window.openRabbitHoleScreen = openRabbitHoleScreen;
window.closeRabbitHoleScreen = closeRabbitHoleScreen;
window.rhScrollManager = rhScrollManager;
