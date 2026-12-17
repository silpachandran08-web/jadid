/**
 * Factory Jadid For Packaging (FJ)
 * Mobile-Tuned Zero-Glitch WebP Scroll Film Engine + Real WebGL 3D Studio Controller
 */

const TOTAL_FRAMES = 144;
const FRAME_PATH_PREFIX = 'assets/frames/frame_';
const FRAME_PATH_EXT = '.webp';

function frameUrl(index) {
  return `${FRAME_PATH_PREFIX}${String(index).padStart(4, '0')}${FRAME_PATH_EXT}`;
}

/* ==========================================================================
   1. Mobile-Tuned Frame-by-Frame Canvas Scroll Engine
   ========================================================================== */

const stage = document.getElementById('journey-stage');
const canvas = document.getElementById('scroll-canvas');
const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
const heroSharpBackdrop = document.getElementById('hero-sharp-backdrop');

const progressFill = document.getElementById('cinema-progress-fill');
const frameReadout = document.getElementById('cinema-frame-readout');
const chapterTag = document.getElementById('cinema-chapter-tag');
const preloadToast = document.getElementById('preload-toast');
const preloadText = document.getElementById('preload-text');
const preloadBar = document.getElementById('preload-bar');
const topNav = document.getElementById('top-nav');
const railEl = document.getElementById('chapter-rail');

const beatConfigs = [
  {
    id: 'beat-1',
    el: document.getElementById('beat-1'),
    inStart: 0.0,
    inEnd: 0.0,
    outStart: 0.14,
    outEnd: 0.22,
    chapterEn: '01 / HARVEST',
    chapterAr: '٠١ / الحصاد',
  },
  {
    id: 'beat-2',
    el: document.getElementById('beat-2'),
    inStart: 0.24,
    inEnd: 0.29,
    outStart: 0.45,
    outEnd: 0.50,
    chapterEn: '02 / YIELD & PURITY',
    chapterAr: '٠٢ / النقاء والتكرير',
  },
  {
    id: 'beat-3',
    el: document.getElementById('beat-3'),
    inStart: 0.52,
    inEnd: 0.56,
    outStart: 0.65,
    outEnd: 0.69,
    chapterEn: '03 / CLEANROOM PACKING',
    chapterAr: '٠٣ / التعبئة المعقمة',
  },
  {
    id: 'beat-4',
    el: document.getElementById('beat-4'),
    inStart: 0.72,
    inEnd: 0.78,
    outStart: 1.02,
    outEnd: 1.05,
    chapterEn: '04 / FIVE-STAR TABLES',
    chapterAr: '٠٤ / موائد الخمس نجوم',
  },
];

const frames = new Array(TOTAL_FRAMES + 1).fill(null);
const frameReady = new Uint8Array(TOTAL_FRAMES + 1);
let loadedCount = 0;

let canvasWidth = 0;
let canvasHeight = 0;
let lastCssWidth = 0;
let lastCssHeight = 0;
let lastDrawnFrameIndex = -1;

let targetProgress = 0;
let smoothProgress = 0;
let rafId = null;
let isArabic = false;

const prefersReducedMotion =
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const isTouchDevice =
  'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768;

/**
 * Resize canvas cleanly while ignoring small mobile browser address-bar height jitters (< 120px)
 * so scrolling on iOS Safari / Chrome Mobile never clears or stutters the canvas!
 */
function resizeCanvas(force) {
  if (!canvas || !ctx) return;
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.round(rect.width);
  const cssH = Math.round(rect.height);

  if (!force && cssW === lastCssWidth && Math.abs(cssH - lastCssHeight) < 120) {
    return;
  }

  lastCssWidth = cssW;
  lastCssHeight = cssH;

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = Math.max(1, Math.round(cssW * dpr));
  const h = Math.max(1, Math.round(cssH * dpr));

  canvasWidth = w;
  canvasHeight = h;
  canvas.width = w;
  canvas.height = h;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  lastDrawnFrameIndex = -1;
  drawFrameForIndex(getCurrentFrameIndex(), true);
}

function getBestAvailableFrame(desiredIndex) {
  if (frameReady[desiredIndex]) return desiredIndex;
  for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
    const lower = desiredIndex - offset;
    if (lower >= 1 && frameReady[lower]) return lower;
    const upper = desiredIndex + offset;
    if (upper <= TOTAL_FRAMES && frameReady[upper]) return upper;
  }
  return -1;
}

function drawCoverImage(img) {
  if (!ctx || !img || !img.naturalWidth || !img.naturalHeight) return;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const cw = canvasWidth;
  const ch = canvasHeight;

  const imgAspect = iw / ih;
  const canvasAspect = cw / ch;

  let drawW, drawH, offsetX, offsetY;

  if (canvasAspect > imgAspect) {
    drawW = cw;
    drawH = cw / imgAspect;
    offsetX = 0;
    offsetY = (ch - drawH) * 0.5;
  } else if (canvasAspect < 0.78) {
    // Portrait phone optimization: avoid extreme 3.5x zoom sloppiness by smart balanced framing
    // Shows crisp cinema frame cleanly in upper-middle stage above the bottom editorial plate
    ctx.fillStyle = '#111315';
    ctx.fillRect(0, 0, cw, ch);

    const targetHeight = ch * 0.68;
    drawH = targetHeight;
    drawW = targetHeight * imgAspect;
    // Focus slightly right on the final marble table scene so FJ sachets + coffee stay centered
    const focalX = smoothProgress > 0.68 ? 0.63 : 0.5;
    offsetX = (cw - drawW) * focalX;
    offsetY = ch * 0.1;
  } else {
    drawH = ch;
    drawW = ch * imgAspect;
    const focalX = smoothProgress > 0.68 ? 0.6 : 0.5;
    offsetX = (cw - drawW) * focalX;
    offsetY = 0;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

const ANCHOR_STEP = 10;
const frameLoading = new Uint8Array(TOTAL_FRAMES + 1);
const MAX_DECODED_MOBILE = 36;

function isAnchorFrame(idx) {
  return idx === 1 || idx === TOTAL_FRAMES || idx % ANCHOR_STEP === 0;
}

function evictDistantFramesIfMobile(centerIdx) {
  if (!isTouchDevice) return;
  let decoded = 0;
  for (let i = 1; i <= TOTAL_FRAMES; i++) {
    if (frameReady[i]) decoded++;
  }
  if (decoded <= MAX_DECODED_MOBILE) return;

  // Evict farthest non-anchor frames from GPU memory (they stay in browser HTTP cache for ~2ms reload)
  const candidates = [];
  for (let i = 1; i <= TOTAL_FRAMES; i++) {
    if (frameReady[i] && !isAnchorFrame(i)) {
      candidates.push({ idx: i, dist: Math.abs(i - centerIdx) });
    }
  }
  candidates.sort((a, b) => b.dist - a.dist);
  const toDrop = decoded - MAX_DECODED_MOBILE;
  for (let k = 0; k < toDrop && k < candidates.length; k++) {
    const id = candidates[k].idx;
    frames[id] = null;
    frameReady[id] = 0;
  }
}

function ensureWindowLoaded(centerIdx) {
  const radius = isTouchDevice ? 10 : 14;
  for (let offset = 0; offset <= radius; offset++) {
    const fwd = centerIdx + offset;
    if (fwd >= 1 && fwd <= TOTAL_FRAMES && !frameReady[fwd] && !frameLoading[fwd]) {
      loadSingleFrame(fwd, false);
    }
    const bwd = centerIdx - offset;
    if (bwd >= 1 && bwd <= TOTAL_FRAMES && !frameReady[bwd] && !frameLoading[bwd]) {
      loadSingleFrame(bwd, false);
    }
  }
  evictDistantFramesIfMobile(centerIdx);
}

function drawFrameForIndex(desiredIndex, force) {
  if (!frameReady[desiredIndex] && !frameLoading[desiredIndex]) {
    ensureWindowLoaded(desiredIndex);
  }
  const bestIndex = getBestAvailableFrame(desiredIndex);
  if (bestIndex === -1) return;
  if (!force && bestIndex === lastDrawnFrameIndex) return;
  const img = frames[bestIndex];
  if (!img) return;
  drawCoverImage(img);
  lastDrawnFrameIndex = bestIndex;
}

function getCurrentFrameIndex() {
  const clamped = Math.max(0, Math.min(1, smoothProgress));
  return Math.min(TOTAL_FRAMES, Math.max(1, Math.round(clamped * (TOTAL_FRAMES - 1)) + 1));
}

function computeScrollProgress() {
  if (!stage) return 0;
  const rect = stage.getBoundingClientRect();
  const stickyH = canvas ? canvas.clientHeight || window.innerHeight : window.innerHeight;
  const scrollable = stage.offsetHeight - stickyH;
  if (scrollable <= 0) return 0;
  return Math.max(0, Math.min(1, -rect.top / scrollable));
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function updateBeatsAndHUD(progress) {
  let activeChapterEn = beatConfigs[0].chapterEn;
  let activeChapterAr = beatConfigs[0].chapterAr;

  for (let i = 0; i < beatConfigs.length; i++) {
    const b = beatConfigs[i];
    if (!b.el) continue;

    const fadeIn = b.inEnd > b.inStart ? smoothstep(b.inStart, b.inEnd, progress) : 1;
    const fadeOut = 1 - smoothstep(b.outStart, b.outEnd, progress);
    const opacity = clamp01(fadeIn * fadeOut);
    const translateY = (1 - fadeIn) * 18 + (1 - fadeOut) * -14;

    b.el.style.opacity = opacity.toFixed(4);
    b.el.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0)`;
    b.el.classList.toggle('is-interactive', opacity > 0.35);

    if (opacity > 0.25) {
      activeChapterEn = b.chapterEn;
      activeChapterAr = b.chapterAr;
    }
  }

  // Smoothly cross-dissolve tack-sharp opening still into WebP scroll frames (0% -> 5%)
  if (heroSharpBackdrop) {
    const sharpAlpha = 1 - smoothstep(0.004, 0.055, progress);
    heroSharpBackdrop.style.opacity = sharpAlpha.toFixed(4);
    heroSharpBackdrop.style.transform = `scale(${(1 + (1 - sharpAlpha) * 0.025).toFixed(4)}) translateZ(0)`;
    heroSharpBackdrop.style.visibility = sharpAlpha <= 0.002 ? 'hidden' : 'visible';
  }

  if (progressFill) {
    progressFill.style.transform = `scaleX(${clamp01(progress).toFixed(4)})`;
  }

  const frameIdx = getCurrentFrameIndex();
  if (frameReadout) {
    frameReadout.textContent = `${String(frameIdx).padStart(3, '0')} / ${TOTAL_FRAMES}`;
  }
  if (chapterTag) {
    chapterTag.textContent = isArabic ? activeChapterAr : activeChapterEn;
  }
}

function updateNavAndRailTheme() {
  if (!stage) return;
  const stageRect = stage.getBoundingClientRect();
  const inCinema = stageRect.bottom > 75;

  if (topNav) topNav.classList.toggle('on-cinema', inCinema);
  if (railEl) railEl.classList.toggle('rail-on-light', !inCinema);

  let activeRailId = 'beat-harvest';
  if (inCinema) {
    const p = targetProgress;
    if (p < 0.24) activeRailId = 'beat-harvest';
    else if (p < 0.51) activeRailId = 'beat-purity';
    else if (p < 0.71) activeRailId = 'beat-packing';
    else activeRailId = 'beat-bespoke';
  } else {
    const sections = ['formats', 'customizer', 'samples'];
    for (const id of sections) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.45) {
        activeRailId = id;
      }
    }
  }

  document.querySelectorAll('.rail-item').forEach((item) => {
    item.classList.toggle('is-active', item.dataset.target === activeRailId);
  });
}

function tick() {
  const diff = targetProgress - smoothProgress;
  // Snappier response on mobile touch screens so native momentum never feels rubbery or laggy
  const ease = isTouchDevice ? 0.38 : 0.22;

  if (prefersReducedMotion || Math.abs(diff) < 0.0005) {
    smoothProgress = targetProgress;
  } else {
    smoothProgress += diff * ease;
  }

  drawFrameForIndex(getCurrentFrameIndex(), false);
  updateBeatsAndHUD(smoothProgress);

  if (Math.abs(targetProgress - smoothProgress) >= 0.0005) {
    rafId = requestAnimationFrame(tick);
  } else {
    rafId = null;
  }
}

function scheduleRender() {
  if (!rafId) rafId = requestAnimationFrame(tick);
}

function onScroll() {
  targetProgress = computeScrollProgress();
  updateNavAndRailTheme();
  scheduleRender();
}

/* ==========================================================================
   2. Lightweight Keyframe-First WebP Preloader (5.7 MB Total)
   ========================================================================== */

function buildPreloadOrder() {
  const order = [];
  const seen = new Uint8Array(TOTAL_FRAMES + 1);

  order.push(1);
  seen[1] = 1;

  for (const step of [8, 4, 2, 1]) {
    for (let i = 1; i <= TOTAL_FRAMES; i += step) {
      if (!seen[i]) {
        order.push(i);
        seen[i] = 1;
      }
    }
  }
  return order;
}

function updatePreloadUI() {
  const pct = Math.round((loadedCount / TOTAL_FRAMES) * 100);
  if (preloadBar) preloadBar.style.width = `${pct}%`;
  if (preloadText) {
    preloadText.textContent = isArabic ? `تحميل الإطارات ${pct}%` : `SYNCING FRAMES ${pct}%`;
  }
  if (loadedCount >= TOTAL_FRAMES && preloadToast) {
    setTimeout(() => preloadToast.classList.add('is-done'), 300);
  }
}

const frameEverLoaded = new Uint8Array(TOTAL_FRAMES + 1);

function loadSingleFrame(index, countProgress = true) {
  if (frameReady[index] || frameLoading[index]) return Promise.resolve();
  frameLoading[index] = 1;
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const done = () => {
        frameLoading[index] = 0;
        frames[index] = img;
        frameReady[index] = 1;
        if (countProgress && !frameEverLoaded[index]) {
          frameEverLoaded[index] = 1;
          loadedCount++;
          updatePreloadUI();
        }
        const cur = getCurrentFrameIndex();
        if (index === 1 || Math.abs(index - cur) <= 3) {
          drawFrameForIndex(cur, true);
        }
        evictDistantFramesIfMobile(cur);
        resolve();
      };
      if (typeof img.decode === 'function') {
        img.decode().then(done).catch(done);
      } else {
        done();
      }
    };
    img.onerror = () => {
      frameLoading[index] = 0;
      if (countProgress && !frameEverLoaded[index]) {
        frameEverLoaded[index] = 1;
        loadedCount++;
        updatePreloadUI();
      }
      resolve();
    };
    img.src = frameUrl(index);
  });
}

function startFramePreloading() {
  const queue = buildPreloadOrder();
  let cursor = 0;
  const CONCURRENCY = isTouchDevice ? 4 : 6;

  const kickOff = () => {
    loadSingleFrame(queue[cursor++]).then(() => {
      drawFrameForIndex(getCurrentFrameIndex(), true);
      function worker() {
        if (cursor >= queue.length) return;
        loadSingleFrame(queue[cursor++]).then(worker);
      }
      for (let w = 0; w < CONCURRENCY; w++) worker();
    });
  };

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(kickOff, { timeout: 150 });
  } else {
    setTimeout(kickOff, 60);
  }
}

/* ==========================================================================
   3. Smooth Chapter Jump Navigation & Mobile Drawer
   ========================================================================== */

const beatScrollTargets = {
  'beat-harvest': 0.0,
  'beat-purity': 0.36,
  'beat-packing': 0.59,
  'beat-bespoke': 0.90,
};

const mobileDrawer = document.getElementById('mobile-drawer');
const menuToggle = document.getElementById('mobile-menu-btn');
const drawerClose = document.getElementById('drawer-close');
const drawerBackdrop = document.getElementById('drawer-backdrop');

if (menuToggle && mobileDrawer) {
  menuToggle.addEventListener('click', () => mobileDrawer.classList.remove('hidden'));
  if (drawerClose) drawerClose.addEventListener('click', () => mobileDrawer.classList.add('hidden'));
  if (drawerBackdrop) drawerBackdrop.addEventListener('click', () => mobileDrawer.classList.add('hidden'));
}

document.querySelectorAll('[data-jump]').forEach((link) => {
  link.addEventListener('click', (e) => {
    const targetId = link.getAttribute('data-jump');
    if (!targetId) return;

    if (targetId in beatScrollTargets && stage) {
      e.preventDefault();
      const stageTop = stage.getBoundingClientRect().top + window.scrollY;
      const stickyH = canvas ? canvas.clientHeight || window.innerHeight : window.innerHeight;
      const scrollable = stage.offsetHeight - stickyH;
      window.scrollTo({ top: stageTop + scrollable * beatScrollTargets[targetId], behavior: 'smooth' });
    } else {
      const el = document.getElementById(targetId);
      if (el) {
        e.preventDefault();
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    if (mobileDrawer && !mobileDrawer.classList.contains('hidden')) {
      mobileDrawer.classList.add('hidden');
    }
  });
});

/* ==========================================================================
   4. Real-Time WebGL 3D Packaging Studio Controller (Desktop & Mobile Fixed!)
   ========================================================================== */

const studioViewport = document.getElementById('studio-3d-viewport');
const studioLiveSpec = document.getElementById('studio-live-spec');
const brandInput = document.getElementById('brand-name-input');
const logoUpload = document.getElementById('logo-upload');
const logoRemove = document.getElementById('logo-remove');

const studioState = {
  brandName: 'Your Hotel Name',
  format: 'stick',
  sugar: 'white',
  finish: 'matte',
  logoImage: null,
};

let studio3d = null;
let fallbackPreviewEl = null;

function renderFallbackPreview() {
  if (!studioViewport || studio3d) return;
  if (!fallbackPreviewEl) {
    studioViewport.innerHTML = '';
    fallbackPreviewEl = document.createElement('div');
    fallbackPreviewEl.className = 'w-full h-full flex items-center justify-center p-6';
    studioViewport.appendChild(fallbackPreviewEl);
  }
  const isBrown = studioState.sugar === 'brown';
  const bg =
    studioState.finish === 'obsidian'
      ? '#141618'
      : studioState.finish === 'bronze'
      ? '#9a7e38'
      : '#faf8f4';
  const ink = studioState.finish === 'obsidian' ? '#f3efe6' : '#13161b';
  const bandBg = isBrown ? '#8b6137' : '#1d7883';
  const w = studioState.format === 'sachet' ? '210px' : studioState.format === 'box' ? '180px' : '136px';
  const h = studioState.format === 'sachet' ? '210px' : studioState.format === 'box' ? '245px' : '270px';

  fallbackPreviewEl.innerHTML = `
    <div style="width:${w};height:${h};background:${bg};color:${ink};border:1px solid rgba(255,255,255,0.22);box-shadow:0 24px 48px rgba(0,0,0,0.55);display:flex;flex-direction:column;justify-content:space-between;align-items:center;padding:22px 14px;text-align:center;transition:all 0.3s ease;">
      <span style="font-family:'IBM Plex Mono',monospace;font-size:9px;letter-spacing:0.14em;opacity:0.7;">FJ • BESPOKE</span>
      <span style="font-family:'Instrument Serif',serif;font-size:22px;line-height:1.1;word-break:break-word;">${studioState.brandName || 'Your Hotel Name'}</span>
      <div style="width:100%;background:${bandBg};color:#fff;padding:7px 6px;font-family:'IBM Plex Mono',monospace;font-size:9px;letter-spacing:0.08em;">
        ${isBrown ? 'RAW BROWN • 4g<br/>سكر بني' : 'WHITE SUGAR • 5g<br/>سكر أبيض'}
      </div>
    </div>
  `;
}

function updateStudioSpecText() {
  if (!studioLiveSpec) return;
  const fmtMap = { stick: 'TUBULAR STICK', sachet: 'SQUARE SACHET', box: '100-STICK BOX' };
  const sugMap = { white: 'PURE WHITE 5g', brown: 'RAW BROWN 4g' };
  const finMap = { matte: 'MATTE WHITE', bronze: 'METALLIC BRONZE', obsidian: 'OBSIDIAN GOLD' };
  studioLiveSpec.textContent = `${fmtMap[studioState.format]} • ${sugMap[studioState.sugar]} • ${finMap[studioState.finish]}`;
}

function applyStudioUpdate(partial) {
  Object.assign(studioState, partial);
  updateStudioSpecText();
  if (studio3d) {
    studio3d.updateState(partial);
  } else {
    renderFallbackPreview();
  }
}

// Dynamically boot Three.js 3D Studio (with instant clean fallback if offline)
async function initStudio3D() {
  if (!studioViewport) return;
  try {
    const mod = await import('./studio3d.js');
    studio3d = new mod.FJStudio3D(studioViewport);
    studio3d.updateState(studioState);
  } catch (err) {
    console.warn('3D WebGL fallback active:', err);
    renderFallbackPreview();
  }
}

// Format Buttons
const formatBtns = document.querySelectorAll('.custom-format-btn');
formatBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    formatBtns.forEach((b) => {
      b.classList.remove('is-active');
      b.setAttribute('aria-pressed', 'false');
    });
    btn.classList.add('is-active');
    btn.setAttribute('aria-pressed', 'true');
    applyStudioUpdate({ format: btn.dataset.format });
  });
});

// Sugar Variety Buttons (Fixed for both desktop & mobile — unmistakable White 5g vs Raw Brown 4g!)
const sugarBtns = document.querySelectorAll('.custom-sugar-btn');
sugarBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    sugarBtns.forEach((b) => {
      b.classList.remove('is-active-teal', 'is-active-brown', 'is-active');
      b.setAttribute('aria-pressed', 'false');
    });
    const sugarVal = btn.dataset.sugar;
    btn.classList.add(sugarVal === 'brown' ? 'is-active-brown' : 'is-active-teal');
    btn.setAttribute('aria-pressed', 'true');
    applyStudioUpdate({ sugar: sugarVal });
  });
});

// Finish Buttons
const finishBtns = document.querySelectorAll('.custom-finish-btn');
finishBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    finishBtns.forEach((b) => {
      b.classList.remove('is-active');
      b.setAttribute('aria-pressed', 'false');
    });
    btn.classList.add('is-active');
    btn.setAttribute('aria-pressed', 'true');
    applyStudioUpdate({ finish: btn.dataset.finish });
  });
});

// Brand Name Input
if (brandInput) {
  brandInput.addEventListener('input', (e) => {
    applyStudioUpdate({ brandName: e.target.value.trim() || 'Your Hotel Name' });
  });
}

// Crest / Logo Upload
if (logoUpload) {
  logoUpload.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        if (logoRemove) logoRemove.classList.remove('hidden');
        applyStudioUpdate({ logoImage: img });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

if (logoRemove && logoUpload) {
  logoRemove.addEventListener('click', () => {
    logoUpload.value = '';
    logoRemove.classList.add('hidden');
    applyStudioUpdate({ logoImage: null });
  });
}

/* ==========================================================================
   5. Bilingual EN / AR Switcher
   ========================================================================== */

const translations = {
  en: {
    brand_title: 'Factory Jadid',
    nav_journey: '01 Process',
    nav_formats: '02 Formats',
    nav_branding: '03 3D Studio',
    nav_samples: '04 Samples',
    nav_cta: 'Request Sample Box',
    hero_badge: 'مصنع جديد للتغليف • SAUDI HOSPITALITY PACKAGING',
    hero_title: 'From Sunlit Cane to <em>Five-Star Tables.</em>',
    hero_subtitle:
      'Precision white & raw brown sugar sticks, square sachets, and tabletop cartons manufactured in Saudi Arabia for luxury hospitality.',
    hero_cta_primary: 'Explore Formats',
    hero_cta_secondary: 'Launch 3D Branding Studio',
    hero_scroll_hint: 'SCROLL TO PLAY PROCESS ↓',
    hero_trust_left: 'SAUDI MADE • ISO 22000 & SFDA • PRIVATE LABEL',
    beat2_kicker: '02 / YIELD & PURITY',
    beat2_title: 'Uncompromised Crystal Precision.',
    beat2_desc:
      'Single-origin white cane and unrefined golden brown crystals flow through brushed stainless-steel cleanroom hoppers—moisture-locked and calibrated to 4g and 5g portions.',
    beat3_kicker: '03 / AUTOMATED PACKING',
    beat3_title: 'Zero-Touch Hygienic Lines.',
    beat3_desc:
      'Dual high-speed filling lines hermetically seal White Sugar 5g and Brown Sugar 4g sticks directly into color-coded 100-stick hospitality cartons.',
    beat4_kicker: '04 / FIVE-STAR PRESENTATION',
    beat4_title: 'Your Name on Every Table.',
    beat4_desc:
      'Finished in matte paper white, metallic bronze foil, or obsidian black with gold embossing—ready for your hotel’s crest in English and Arabic.',
    beat4_cta: 'OPEN 3D BRANDING STUDIO →',
    formats_kicker: '02 / PACKAGING FORMATS',
    formats_title: 'Tactile Formats for Every Table.',
    formats_subtitle:
      'Precision-dosed hospitality silhouettes crafted from food-grade uncoated papers, multi-barrier foils, and architectural dispenser boards.',
    studio_kicker: '03 / INTERACTIVE 3D BRANDING STUDIO',
    studio_title: 'Preview Your Property’s Crest in Real Time.',
    samples_kicker: '04 / COMPLIMENTARY SAMPLE KIT',
    samples_title: 'Experience the Tactile Difference.',
    samples_subtitle:
      'Order a complimentary B2B Sample Box containing our white 5g sticks, raw brown 4g sticks, metallic foil sachets, and custom finish swatches—dispatched directly to your procurement office.',
  },
  ar: {
    brand_title: 'مصنع جديد',
    nav_journey: '٠١ الرحلة',
    nav_formats: '٠٢ الأشكال',
    nav_branding: '٠٣ استوديو 3D',
    nav_samples: '٠٤ العينات',
    nav_cta: 'اطلب صندوق عينات',
    hero_badge: 'FACTORY JADID • تغليف الضيافة السعودي الفاخر',
    hero_title: 'من قصب السكر المشمس إلى أرقى الموائد.',
    hero_subtitle:
      'أصابع وأظرف وعلب السكر الأبيض والبني الطبيعي المصنعة في المملكة العربية السعودية لقطاع الضيافة الفاخرة.',
    hero_cta_primary: 'استكشف الأشكال',
    hero_cta_secondary: 'افتح استوديو التصميم ثلاثي الأبعاد',
    hero_scroll_hint: 'مرّر للأسفل لمشاهدة المراحل ↓',
    hero_trust_left: 'صنع في السعودية • معتمد غذائياً ISO 22000 • علامة تجارية خاصة',
    beat2_kicker: '٠٢ / النقاء والتكرير',
    beat2_title: 'دقة بلورية لا مثيل لها.',
    beat2_desc:
      'تنساب بلورات السكر الأبيض النقي والسكر البني الطبيعي عبر خطوط معقمة من الستانلس ستيل بوزن دقيق ٤ جم و٥ جم.',
    beat3_kicker: '٠٣ / التعبئة الآلية المعقمة',
    beat3_title: 'خطوط تعبئة آلية دون لمس.',
    beat3_desc:
      'خطوط تعبئة مزدوجة تغلف أصابع السكر الأبيض ٥ جم والبني ٤ جم وتعبئها مباشرة في علب الضيافة الأنيقة.',
    beat4_kicker: '٠٤ / تقديم خمس نجوم',
    beat4_title: 'اسم فندقك على كل مائدة.',
    beat4_desc:
      'خيارات تشطيب بالورق الأبيض المطفي أو الرقائق البرونزية المعدنية أو الأسود والذهبي لتبرز هوية منشأتك.',
    beat4_cta: 'افتح استوديو 3D ←',
    formats_kicker: '٠٢ / تشكيلة التغليف',
    formats_title: 'تصاميم ملموسة لكل مائدة.',
    formats_subtitle:
      'خيارات ضيافة عالية الدقة من الورق الغذائي والرقائق العازلة للرطوبة وعلب التوزيع المكتبية.',
    studio_kicker: '٠٣ / استوديو التصميم ثلاثي الأبعاد',
    studio_title: 'عاين شعار منشأتك ثلاثي الأبعاد مباشرة.',
    samples_kicker: '٠٤ / صندوق عينات مجاني',
    samples_title: 'اختبر الجودة بلمسة يدك.',
    samples_subtitle:
      'اطلب صندوق عينات ضيافة مجاني يضم أصابع السكر الأبيض ٥ جم والبني ٤ جم وأظرف الرقائق المعدنية ليصل مباشرة إلى مكتب المشتريات.',
  },
};

const langToggles = document.querySelectorAll('.lang-toggle-btn');
langToggles.forEach((btn) => {
  btn.addEventListener('click', () => {
    isArabic = !isArabic;
    document.documentElement.dir = isArabic ? 'rtl' : 'ltr';
    document.documentElement.lang = isArabic ? 'ar' : 'en';
    langToggles.forEach((b) => (b.textContent = isArabic ? 'EN / عربي' : 'AR / EN'));

    const dict = isArabic ? translations.ar : translations.en;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) {
        if (key === 'hero_title' && !isArabic) el.innerHTML = dict[key];
        else el.textContent = dict[key];
      }
    });
    updateBeatsAndHUD(smoothProgress);
    updatePreloadUI();
  });
});

/* ==========================================================================
   6. B2B Inquiry Form & Scroll Reveal
   ========================================================================== */

const form = document.getElementById('b2b-inquiry-form');
const feedback = document.getElementById('form-feedback');
if (form && feedback) {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    feedback.classList.remove('hidden');
    form.reset();
  });
}

const revealEls = document.querySelectorAll('.reveal-up');
if ('IntersectionObserver' in window && revealEls.length) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );
  revealEls.forEach((el) => observer.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add('is-visible'));
}

/* ==========================================================================
   7. Boot Everything Cleanly
   ========================================================================== */

let resizeTimer = null;
window.addEventListener(
  'resize',
  () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => resizeCanvas(false), 120);
  },
  { passive: true }
);
window.addEventListener('orientationchange', () => setTimeout(() => resizeCanvas(true), 200));
window.addEventListener('scroll', onScroll, { passive: true });

resizeCanvas(true);
targetProgress = computeScrollProgress();
smoothProgress = targetProgress;
updateBeatsAndHUD(smoothProgress);
updateNavAndRailTheme();
startFramePreloading();
updateStudioSpecText();
initStudio3D();
