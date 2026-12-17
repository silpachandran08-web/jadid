/**
 * Factory Jadid For Packaging (FJ)
 * Zero-Glitch Frame-by-Frame Scroll Film Engine + Interactive Studio
 *
 * Renders all 288 1080p frames extracted from the Flow video onto a HiDPI
 * full-viewport canvas synchronized seamlessly with page scroll via
 * requestAnimationFrame inertia, keyframe-first preloading, and nearest-frame
 * fallback (zero black flashes, zero stutter, works on both http:// and file://).
 */

(function () {
  'use strict';

  const TOTAL_FRAMES = 144;
  const FRAME_PATH_PREFIX = 'assets/frames/frame_';
  const FRAME_PATH_EXT = '.webp';

  function frameUrl(index) {
    const padded = String(index).padStart(4, '0');
    return `${FRAME_PATH_PREFIX}${padded}${FRAME_PATH_EXT}`;
  }

  /* ========================================================================
     1. Zero-Glitch Scroll-Driven Frame-by-Frame Canvas Engine
     ======================================================================== */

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
  const scrimLeft = document.getElementById('cinema-scrim-left');
  const topNav = document.getElementById('top-nav');
  const railEl = document.getElementById('chapter-rail');

  // Floating Narrative Beats mapped to exact video frames (0.0 -> 1.0)
  const beatConfigs = [
    {
      id: 'beat-1',
      el: document.getElementById('beat-1'),
      inStart: 0.0,
      inEnd: 0.0,
      outStart: 0.16,
      outEnd: 0.23,
      scrim: 0.92,
      chapterEn: '01 • THE HARVEST',
      chapterAr: '٠١ • الحصاد',
      railId: 'beat-harvest',
    },
    {
      id: 'beat-2',
      el: document.getElementById('beat-2'),
      inStart: 0.25,
      inEnd: 0.30,
      outStart: 0.45,
      outEnd: 0.50,
      scrim: 0.72,
      chapterEn: '02 • YIELD & PURITY',
      chapterAr: '٠٢ • النقاء والتكرير',
      railId: 'beat-purity',
    },
    {
      id: 'beat-3',
      el: document.getElementById('beat-3'),
      inStart: 0.52,
      inEnd: 0.56,
      outStart: 0.64,
      outEnd: 0.68,
      scrim: 0.65,
      chapterEn: '03 • CLEANROOM PACKING',
      chapterAr: '٠٣ • التعبئة الآلية المعقمة',
      railId: 'beat-packing',
    },
    {
      id: 'beat-4',
      el: document.getElementById('beat-4'),
      inStart: 0.71,
      inEnd: 0.77,
      outStart: 1.02,
      outEnd: 1.05,
      scrim: 0.85,
      chapterEn: '04 • FIVE-STAR TABLES',
      chapterAr: '٠٤ • موائد الخمس نجوم',
      railId: 'beat-bespoke',
    },
  ];

  const frames = new Array(TOTAL_FRAMES + 1).fill(null);
  const frameReady = new Uint8Array(TOTAL_FRAMES + 1);
  let loadedCount = 0;

  let canvasWidth = 0;
  let canvasHeight = 0;
  let lastDrawnFrameIndex = -1;

  let targetProgress = 0;
  let smoothProgress = 0;
  let rafId = null;
  let isArabic = false;

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));

    if (w !== canvasWidth || h !== canvasHeight) {
      canvasWidth = w;
      canvasHeight = h;
      canvas.width = w;
      canvas.height = h;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      lastDrawnFrameIndex = -1; // Force crisp redraw at new resolution
      drawFrameForIndex(getCurrentFrameIndex(), true);
    }
  }

  function getBestAvailableFrame(desiredIndex) {
    if (frameReady[desiredIndex]) return desiredIndex;
    // Search outward from desiredIndex so there is NEVER a black frame or flicker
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
      // Viewport is wider than 16:9 -> match width, crop top/bottom slightly
      drawW = cw;
      drawH = cw / imgAspect;
      offsetX = 0;
      offsetY = (ch - drawH) * 0.5;
    } else {
      // Viewport is taller than 16:9 -> match height, keep subject well-framed
      drawH = ch;
      drawW = ch * imgAspect;
      // On narrow mobile screens during the final hotel table scene, shift slightly right so Braira & coffee stay centered
      const focalX = smoothProgress > 0.69 ? 0.62 : 0.5;
      offsetX = (cw - drawW) * focalX;
      offsetY = 0;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  }

  function drawFrameForIndex(desiredIndex, force) {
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
    const scrollable = stage.offsetHeight - window.innerHeight;
    if (scrollable <= 0) return 0;
    const scrolled = -rect.top;
    return Math.max(0, Math.min(1, scrolled / scrollable));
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
    let targetScrim = 0.25;

    for (let i = 0; i < beatConfigs.length; i++) {
      const b = beatConfigs[i];
      if (!b.el) continue;

      const fadeIn = b.inEnd > b.inStart ? smoothstep(b.inStart, b.inEnd, progress) : 1;
      const fadeOut = 1 - smoothstep(b.outStart, b.outEnd, progress);
      const opacity = clamp01(fadeIn * fadeOut);

      // Gentle editorial vertical motion: enters from +22px, exits toward -18px
      const enterOffset = (1 - fadeIn) * 24;
      const exitOffset = (1 - fadeOut) * -20;
      const translateY = enterOffset + exitOffset;

      b.el.style.opacity = opacity.toFixed(4);
      b.el.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0)`;

      if (opacity > 0.35) {
        b.el.classList.add('is-interactive');
      } else {
        b.el.classList.remove('is-interactive');
      }

      if (opacity > 0.25) {
        activeChapterEn = b.chapterEn;
        activeChapterAr = b.chapterAr;
        targetScrim = Math.max(targetScrim, b.scrim * opacity);
      }
    }

    if (scrimLeft) {
      scrimLeft.style.opacity = targetScrim.toFixed(3);
    }

    // Seamlessly cross-dissolve from tack-sharp HD opening still into moving scroll frames (0% -> 5%)
    if (heroSharpBackdrop) {
      const sharpAlpha = 1 - smoothstep(0.004, 0.055, progress);
      heroSharpBackdrop.style.opacity = sharpAlpha.toFixed(4);
      const subtleZoom = 1 + (1 - sharpAlpha) * 0.03;
      heroSharpBackdrop.style.transform = `scale(${subtleZoom.toFixed(4)}) translateZ(0)`;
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
    const inCinema = stageRect.bottom > 90;

    if (topNav) {
      topNav.classList.toggle('on-dark', inCinema);
    }
    if (railEl) {
      railEl.classList.toggle('rail-on-light', !inCinema);
    }

    // Active rail item determination
    let activeRailId = 'beat-harvest';
    if (inCinema) {
      const p = targetProgress;
      if (p < 0.24) activeRailId = 'beat-harvest';
      else if (p < 0.51) activeRailId = 'beat-purity';
      else if (p < 0.70) activeRailId = 'beat-packing';
      else activeRailId = 'beat-bespoke';
    } else {
      const sections = [
        { id: 'formats', railId: 'formats' },
        { id: 'customizer', railId: 'customizer' },
        { id: 'samples', railId: 'samples' },
      ];
      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.45) {
          activeRailId = s.railId;
        }
      }
    }

    document.querySelectorAll('.rail-item').forEach((item) => {
      item.classList.toggle('is-active', item.dataset.target === activeRailId);
    });
  }

  function tick() {
    const diff = targetProgress - smoothProgress;
    if (prefersReducedMotion || Math.abs(diff) < 0.00035) {
      smoothProgress = targetProgress;
    } else {
      // Smooth cinema inertia so wheel steps glide frame-by-frame
      smoothProgress += diff * 0.16;
    }

    const desiredFrame = getCurrentFrameIndex();
    drawFrameForIndex(desiredFrame, false);
    updateBeatsAndHUD(smoothProgress);

    if (Math.abs(targetProgress - smoothProgress) >= 0.00035) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  }

  function scheduleRender() {
    if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function onScroll() {
    targetProgress = computeScrollProgress();
    updateNavAndRailTheme();
    scheduleRender();
  }

  /* ========================================================================
     2. Priority Keyframe-First Preloader (Zero Stutter, Instant First Paint)
     ======================================================================== */

  function buildPreloadOrder() {
    const order = [];
    const seen = new Uint8Array(TOTAL_FRAMES + 1);

    // Phase A: Frame 1 first for immediate hero paint
    order.push(1);
    seen[1] = 1;

    // Phase B: Evenly distributed keyframes across all 12 seconds (every 8th frame = 36 keyframes)
    for (let i = 1; i <= TOTAL_FRAMES; i += 8) {
      if (!seen[i]) {
        order.push(i);
        seen[i] = 1;
      }
    }
    if (!seen[TOTAL_FRAMES]) {
      order.push(TOTAL_FRAMES);
      seen[TOTAL_FRAMES] = 1;
    }

    // Phase C: Interleaved mid-frames (every 4th, then every 2nd, then remaining)
    for (const step of [4, 2, 1]) {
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
    if (preloadBar) {
      preloadBar.style.width = `${pct}%`;
    }
    if (preloadText) {
      preloadText.textContent = isArabic
        ? `جاري تحميل المشاهد السينمائية ${pct}%`
        : `Loading HD Cinema Frames ${pct}%`;
    }
    if (loadedCount >= TOTAL_FRAMES && preloadToast) {
      setTimeout(() => {
        preloadToast.classList.add('is-done');
      }, 350);
    }
  }

  function loadSingleFrame(index) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const markReady = () => {
          frames[index] = img;
          frameReady[index] = 1;
          loadedCount++;
          updatePreloadUI();

          // If this is the frame currently needed on screen, draw immediately!
          const currentIdx = getCurrentFrameIndex();
          if (index === 1 || Math.abs(index - currentIdx) <= 4) {
            drawFrameForIndex(currentIdx, true);
          }
          resolve();
        };

        if (typeof img.decode === 'function') {
          img.decode().then(markReady).catch(markReady);
        } else {
          markReady();
        }
      };
      img.onerror = () => {
        loadedCount++;
        updatePreloadUI();
        resolve();
      };
      img.src = frameUrl(index);
    });
  }

  function startFramePreloading() {
    const queue = buildPreloadOrder();
    let cursor = 0;
    const CONCURRENCY = 6;

    // Defer slightly so the crisp hero backdrop & 3D crystal paint instantaneously first
    const kickOff = () => {
      loadSingleFrame(queue[cursor++]).then(() => {
        drawFrameForIndex(getCurrentFrameIndex(), true);

        function worker() {
          if (cursor >= queue.length) return;
          const nextIndex = queue[cursor++];
          loadSingleFrame(nextIndex).then(worker);
        }

        for (let w = 0; w < CONCURRENCY; w++) {
          worker();
        }
      });
    };

    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(kickOff, { timeout: 180 });
    } else {
      setTimeout(kickOff, 80);
    }
  }

  /* ========================================================================
     3. Smooth Chapter Jump Links (for both Film Beats & Editorial Sections)
     ======================================================================== */

  const beatScrollTargets = {
    'beat-harvest': 0.0,
    'beat-purity': 0.37,
    'beat-packing': 0.59,
    'beat-bespoke': 0.88,
  };

  function jumpToTarget(targetId) {
    if (targetId in beatScrollTargets && stage) {
      const stageTop = stage.getBoundingClientRect().top + window.scrollY;
      const scrollable = stage.offsetHeight - window.innerHeight;
      const destY = stageTop + scrollable * beatScrollTargets[targetId];
      window.scrollTo({ top: destY, behavior: 'smooth' });
      return true;
    }
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return true;
    }
    return false;
  }

  document.querySelectorAll('[data-jump]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const targetId = link.getAttribute('data-jump');
      if (targetId && jumpToTarget(targetId)) {
        e.preventDefault();
        // Close mobile drawer if open
        if (mobileDrawer && !mobileDrawer.classList.contains('hidden')) {
          mobileDrawer.classList.add('hidden');
        }
      }
    });
  });

  /* ========================================================================
     4. Mobile Navigation Drawer
     ======================================================================== */

  const menuToggle = document.getElementById('mobile-menu-btn');
  const mobileDrawer = document.getElementById('mobile-drawer');
  const drawerClose = document.getElementById('drawer-close');
  const drawerBackdrop = document.getElementById('drawer-backdrop');

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener('click', () => mobileDrawer.classList.remove('hidden'));
    if (drawerClose) drawerClose.addEventListener('click', () => mobileDrawer.classList.add('hidden'));
    if (drawerBackdrop) drawerBackdrop.addEventListener('click', () => mobileDrawer.classList.add('hidden'));
  }

  /* ========================================================================
     5. Interactive Live 3D Sachet Customizer (with Logo Upload + 3D Tilt)
     ======================================================================== */

  const brandInput = document.getElementById('brand-name-input');
  const mockupPacket = document.getElementById('mockup-packet');
  const mockupStage = document.getElementById('mockup-stage');
  const mockupBrandText = document.getElementById('mockup-brand-text');
  const mockupSugarText = document.getElementById('mockup-sugar-text');
  const mockupFormatTag = document.getElementById('mockup-format-tag');
  const logoUpload = document.getElementById('logo-upload');
  const logoRemove = document.getElementById('logo-remove');
  const logoWrap = document.getElementById('mockup-logo-wrap');
  const logoImg = document.getElementById('mockup-logo-img');

  if (brandInput && mockupBrandText) {
    brandInput.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      mockupBrandText.textContent = val || (isArabic ? 'اسم فندقك أو مطعمك' : 'Your Property Name');
    });
  }

  function setButtonGroupActive(buttons, activeBtn) {
    buttons.forEach((b) => {
      const isSelected = b === activeBtn;
      b.classList.toggle('bg-[#ffdeab]', isSelected);
      b.classList.toggle('text-[#271900]', isSelected);
      b.classList.toggle('border-[#ffdeab]', isSelected);
      b.classList.toggle('font-semibold', isSelected);

      b.classList.toggle('bg-white/5', !isSelected);
      b.classList.toggle('text-[#f3f0ea]', !isSelected);
      b.classList.toggle('border-white/20', !isSelected);
    });
  }

  const formatBtns = document.querySelectorAll('.custom-format-btn');
  formatBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setButtonGroupActive(formatBtns, btn);
      if (!mockupPacket) return;
      const fmt = btn.dataset.format;
      if (fmt === 'sachet') {
        mockupPacket.style.width = '224px';
        mockupPacket.style.height = '224px';
        if (mockupFormatTag) mockupFormatTag.textContent = 'SQUARE PILLOW SACHET';
      } else {
        mockupPacket.style.width = '144px';
        mockupPacket.style.height = '276px';
        if (mockupFormatTag) mockupFormatTag.textContent = 'TUBULAR SUGAR STICK';
      }
    });
  });

  const sugarBtns = document.querySelectorAll('.custom-sugar-btn');
  sugarBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setButtonGroupActive(sugarBtns, btn);
      if (mockupSugarText) mockupSugarText.textContent = btn.dataset.sugar;
    });
  });

  const finishBtns = document.querySelectorAll('.custom-finish-btn');
  finishBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setButtonGroupActive(finishBtns, btn);
      if (!mockupPacket) return;
      mockupPacket.classList.remove('packet-finish-matte', 'packet-finish-olive', 'packet-finish-black');
      const fin = btn.dataset.finish;
      if (fin === 'olive') mockupPacket.classList.add('packet-finish-olive');
      else if (fin === 'black') mockupPacket.classList.add('packet-finish-black');
      else mockupPacket.classList.add('packet-finish-matte');
    });
  });

  if (logoUpload && logoWrap && logoImg) {
    logoUpload.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        logoImg.src = ev.target.result;
        logoWrap.classList.remove('hidden');
        if (logoRemove) logoRemove.classList.remove('hidden');
      };
      reader.readAsDataURL(file);
    });
  }

  if (logoRemove && logoWrap && logoImg && logoUpload) {
    logoRemove.addEventListener('click', () => {
      logoImg.src = '';
      logoWrap.classList.add('hidden');
      logoRemove.classList.add('hidden');
      logoUpload.value = '';
    });
  }

  // Subtle 3D tilt hover over the packet mockup
  if (mockupStage && mockupPacket && !prefersReducedMotion) {
    mockupStage.addEventListener('mousemove', (e) => {
      const rect = mockupStage.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      mockupPacket.style.transform = `rotateY(${(x * 20).toFixed(1)}deg) rotateX(${(-y * 16).toFixed(1)}deg)`;
    });
    mockupStage.addEventListener('mouseleave', () => {
      mockupPacket.style.transform = 'rotateY(0deg) rotateX(0deg)';
    });
  }

  /* ========================================================================
     6. Full Bilingual EN / AR Translation Toggle
     ======================================================================== */

  const translations = {
    en: {
      brand_title: 'Factory Jadid For Packaging',
      nav_journey: 'The Journey',
      nav_formats: 'Formats',
      nav_branding: 'Custom Branding',
      nav_samples: 'Sample Box',
      nav_cta: 'Request Sample Box',
      hero_badge: 'مصنع جديد للتغليف • LUXURY HOSPITALITY PACKAGING',
      hero_title: 'From Sunlit Cane to Five-Star Tables.',
      hero_subtitle:
        'Bespoke white & brown sugar packaging crafted for luxury hotels, resorts, and Michelin-starred dining.',
      hero_cta_primary: 'Explore the Journey',
      hero_cta_secondary: 'Customize Your Brand',
      hero_scroll_hint: 'Scroll to scrub the harvest-to-table film',
      hero_trust_left: 'Saudi Made • ISO 22000 & SFDA Certified • Private Label',
      hero_trust_right: 'ضيافة فاخرة — Crafted in Riyadh for Global Hospitality',
      beat2_kicker: 'CHAPTER 02 • THE YIELD & PURITY',
      beat2_title: 'Uncompromised Crystal Precision.',
      beat2_desc:
        'Pure white cane and warm golden demerara crystals flow into brushed stainless-steel cleanroom hoppers—untouched, moisture-locked, and calibrated to the milligram.',
      beat3_kicker: 'CHAPTER 03 • AUTOMATED CLEANROOM PACKING',
      beat3_title: 'Zero-Touch Hygienic Craft.',
      beat3_desc:
        'Dual automated packaging lines seal 5g white and 4g brown sticks directly into our signature color-coded hospitality dispenser cartons.',
      beat4_kicker: 'CHAPTER 04 • BESPOKE HOSPITALITY',
      beat4_title: 'Your Name on Every Table.',
      beat4_desc:
        'Trusted by flagship five-star properties across the Kingdom—from embossed metallic olive-gold sachets to matte black-and-gold foil sticks.',
      beat4_cta: 'Open Custom Branding Studio',
      formats_kicker: 'PACKAGING FORMATS',
      formats_title: 'Tactile Formats for Every Table',
      formats_subtitle:
        'Engineered with 1px precision, artisanal paper stocks, metallic foil barriers, and signature hospitality color bands.',
      studio_kicker: 'BESPOKE BRANDING STUDIO',
      studio_title: 'Preview Your Property’s Crest in Real Time.',
      samples_kicker: 'COMPLIMENTARY SAMPLE KIT',
      samples_title: 'Experience the Tactile Difference.',
      samples_subtitle:
        'Order a complimentary Hospitality Sample Box containing our white sticks, brown sticks, metallic olive-gold sachets, and custom foil finishes—delivered directly to your procurement desk.',
    },
    ar: {
      brand_title: 'مصنع جديد للتغليف',
      nav_journey: 'الرحلة',
      nav_formats: 'الأشكال والتغليف',
      nav_branding: 'العلامة الخاصة',
      nav_samples: 'صندوق العينات',
      nav_cta: 'اطلب صندوق عينات',
      hero_badge: 'FACTORY JADID FOR PACKAGING • تغليف الضيافة الفاخرة',
      hero_title: 'من قصب السكر المشمس إلى أرقى الموائد.',
      hero_subtitle:
        'تغليف فاخر للسكر الأبيض والبني مصمم خصيصاً للفنادق والمنتجعات الخمس نجوم والمطاعم الراقية.',
      hero_cta_primary: 'استكشف الرحلة',
      hero_cta_secondary: 'صمّم علامتك الخاصة',
      hero_scroll_hint: 'مرّر للأسفل لمشاهدة الرحلة إطاراً بإطار',
      hero_trust_left: 'صنع في السعودية • معتمد غذائياً ISO 22000 • علامة تجارية خاصة',
      hero_trust_right: 'ضيافة فاخرة — صُنع في الرياض للضيافة العالمية',
      beat2_kicker: 'الفصل الثاني • النقاء والتكرير',
      beat2_title: 'دقة بلورية لا مثيل لها.',
      beat2_desc:
        'تنساب بلورات السكر الأبيض النقي والسكر البني الذهبي إلى قواديس الستانلس ستيل المعقمة دون لمس، وبعزل تام للرطوبة ودقة متناهية في الوزن.',
      beat3_kicker: 'الفصل الثالث • التعبئة الآلية المعقمة',
      beat3_title: 'حرفية آلية دون لمس.',
      beat3_desc:
        'خطوط تعبئة آلية مزدوجة تغلف أصابع السكر الأبيض 5 جم والبني 4 جم وتعبئها مباشرة في علب الضيافة الأنيقة.',
      beat4_kicker: 'الفصل الرابع • الضيافة المخصصة',
      beat4_title: 'اسم فندقك على كل مائدة.',
      beat4_desc:
        'نحظى بثقة أبرز الفنادق الفاخرة في المملكة — من الأظرف الذهبية المعدنية إلى الأصابع السوداء المزينة بالرقائق الذهبية.',
      beat4_cta: 'افتح استوديو التخصيص',
      formats_kicker: 'تشكيلة التغليف الفاخر',
      formats_title: 'تصاميم ملموسة لكل مائدة',
      formats_subtitle:
        'مصممة بدقة عالية باستخدام أفخر أنواع الورق، والرقائق المعدنية المقاومة للرطوبة، وألوان الضيافة المميزة.',
      studio_kicker: 'استوديو العلامة الخاصة',
      studio_title: 'عاين شعار فندقك على التغليف مباشرة.',
      samples_kicker: 'صندوق عينات مجاني للقطاع التجاري',
      samples_title: 'اختبر الفخامة بلمسة يدك.',
      samples_subtitle:
        'اطلب صندوق عينات ضيافة مجاني يضم أصابع السكر الأبيض والبني وأظرف الرقائق الذهبية والسوداء — يصل مباشرة إلى مكتب المشتريات لديكم.',
    },
  };

  const langToggles = document.querySelectorAll('.lang-toggle-btn');
  langToggles.forEach((btn) => {
    btn.addEventListener('click', () => {
      isArabic = !isArabic;
      document.documentElement.dir = isArabic ? 'rtl' : 'ltr';
      document.documentElement.lang = isArabic ? 'ar' : 'en';
      langToggles.forEach((b) => (b.textContent = isArabic ? 'EN / عربي' : 'EN / AR'));

      const dict = isArabic ? translations.ar : translations.en;
      document.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (dict[key]) el.textContent = dict[key];
      });
      updateBeatsAndHUD(smoothProgress);
      updatePreloadUI();
    });
  });

  /* ========================================================================
     7. B2B Sample Kit Inquiry Form
     ======================================================================== */

  const form = document.getElementById('b2b-inquiry-form');
  const feedback = document.getElementById('form-feedback');

  if (form && feedback) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      feedback.classList.remove('hidden');
      feedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      form.reset();
    });
  }

  /* ========================================================================
     8. Scroll Reveal Observer for Editorial Sections Below the Film
     ======================================================================== */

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
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  /* ========================================================================
     9. Initialize Everything
     ======================================================================== */

  let resizeTimer = null;
  window.addEventListener(
    'resize',
    () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resizeCanvas, 80);
    },
    { passive: true }
  );

  window.addEventListener('scroll', onScroll, { passive: true });

  // Kick off immediately
  resizeCanvas();
  targetProgress = computeScrollProgress();
  smoothProgress = targetProgress;
  updateBeatsAndHUD(smoothProgress);
  updateNavAndRailTheme();
  startFramePreloading();
})();
