/**
 * Factory Jadid For Packaging (FJ) — Real-Time WebGL 3D Packaging Studio
 * Powered by Three.js (procedural PBR geometries + live 1024px CanvasTexture).
 * Zero external .glb files needed; supports 360° mouse & touch orbit on desktop & mobile.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export class FJStudio3D {
  constructor(containerEl) {
    this.container = containerEl;
    this.state = {
      brandName: 'Your Hotel Name',
      format: 'stick',     // 'stick' | 'sachet' | 'box'
      sugar: 'white',      // 'white' | 'brown'
      finish: 'matte',     // 'matte' | 'bronze' | 'obsidian'
      logoImage: null,
    };

    this.isDragging = false;
    this.pointerStart = { x: 0, y: 0 };
    this.targetRot = { x: 0.12, y: -0.32 };
    this.currentRot = { x: 0.12, y: -0.32 };
    this.autoSpin = true;
    this.lastInteractTime = 0;

    this.initScene();
    this.initTextures();
    this.buildModel();
    this.bindPointerEvents();
    this.resize();
    this.animate();
  }

  initScene() {
    this.scene = new THREE.Scene();

    const w = Math.max(280, this.container.clientWidth || 420);
    const h = Math.max(320, this.container.clientHeight || 420);

    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 50);
    this.camera.position.set(0, 0.15, 5.4);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Clear fallback content and mount WebGL canvas
    this.container.innerHTML = '';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    // Procedural Studio Softbox Environment for realistic foil & matte paper reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(env, 0.04).texture;
    env.dispose();
    pmrem.dispose();

    // Sculptural 3-Point Studio Lighting
    const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.2);
    keyLight.position.set(3.5, 4.5, 4.0);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9e8f5, 1.15);
    rimLight.position.set(-4.0, 2.0, -3.5);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xf3e4d0, 0.75);
    fillLight.position.set(-2.5, -2.5, 3.0);
    this.scene.add(fillLight);

    const ambient = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(ambient);

    // Subtle grounded studio contact shadow disc
    const shadowGeo = new THREE.PlaneGeometry(3.0, 3.0);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sctx = shadowCanvas.getContext('2d');
    const grad = sctx.createRadialGradient(128, 128, 10, 128, 128, 120);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.12)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    this.shadowMesh = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = -1.68;
    this.scene.add(this.shadowMesh);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);
  }

  initTextures() {
    // High-res dynamic front print canvas (1024x1024)
    this.texCanvas = document.createElement('canvas');
    this.texCanvas.width = 1024;
    this.texCanvas.height = 1024;
    this.texCtx = this.texCanvas.getContext('2d');

    this.frontTexture = new THREE.CanvasTexture(this.texCanvas);
    this.frontTexture.colorSpace = THREE.SRGBColorSpace;
    this.frontTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    // Subtle procedural tactile paper micro-grain bump map
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 256;
    bumpCanvas.height = 256;
    const bctx = bumpCanvas.getContext('2d');
    const imgData = bctx.createImageData(256, 256);
    for (let i = 0; i < imgData.data.length; i += 4) {
      const n = 120 + ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 28;
      imgData.data[i] = imgData.data[i + 1] = imgData.data[i + 2] = n;
      imgData.data[i + 3] = 255;
    }
    bctx.putImageData(imgData, 0, 0);
    this.paperBump = new THREE.CanvasTexture(bumpCanvas);
    this.paperBump.wrapS = THREE.RepeatWrapping;
    this.paperBump.wrapT = THREE.RepeatWrapping;
    this.paperBump.repeat.set(4, 4);
  }

  getPalette() {
    const isBrown = this.state.sugar === 'brown';
    const fin = this.state.finish;

    if (fin === 'obsidian') {
      return {
        bg: '#141618',
        bgGrad: '#1e2125',
        ink: '#f3efe6',
        subInk: '#c9b489',
        accent: isBrown ? '#b8864b' : '#2a9aa5',
        bandBg: isBrown ? '#7d562d' : '#1b6d77',
        bandText: '#ffffff',
        metalness: 0.25,
        roughness: 0.38,
        clearcoat: 0.22,
        crimpTint: '#0e1012',
      };
    }

    if (fin === 'bronze') {
      return {
        bg: '#9a7e38',
        bgGrad: '#b89b4b',
        ink: '#17191c',
        subInk: '#4e5259',
        accent: isBrown ? '#6d4a26' : '#162544',
        bandBg: isBrown ? '#6d4a26' : '#1d7883',
        bandText: '#ffffff',
        innerCard: '#faf8f3',
        metalness: 0.72,
        roughness: 0.28,
        clearcoat: 0.45,
        crimpTint: '#7a6227',
      };
    }

    // Matte Paper White (default architectural paper)
    return {
      bg: '#faf8f4',
      bgGrad: '#f0ece4',
      ink: '#13161b',
      subInk: '#555a61',
      accent: isBrown ? '#8b6137' : '#1d7883',
      bandBg: isBrown ? '#8b6137' : '#1d7883',
      bandText: '#ffffff',
      metalness: 0.04,
      roughness: 0.68,
      clearcoat: 0.06,
      crimpTint: '#e7e2d8',
    };
  }

  redrawTexture() {
    const ctx = this.texCtx;
    const W = 1024;
    const H = 1024;
    const pal = this.getPalette();
    const isBrown = this.state.sugar === 'brown';
    const isStick = this.state.format === 'stick';
    const isBox = this.state.format === 'box';

    // Base substrate gradient
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, pal.bg);
    g.addColorStop(1, pal.bgGrad);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Subtle crimp seal zones top & bottom
    if (!isBox) {
      ctx.fillStyle = pal.crimpTint;
      ctx.fillRect(0, 0, W, 68);
      ctx.fillRect(0, H - 68, W, 68);
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 3;
      for (let x = 0; x < W; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 68);
        ctx.moveTo(x, H - 68);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
    }

    // Decorative Arabesque geometric border accent when Raw Brown Sugar is selected!
    if (isBrown && !isBox) {
      ctx.strokeStyle = this.state.finish === 'obsidian' ? 'rgba(210,168,104,0.55)' : 'rgba(139,97,55,0.45)';
      ctx.lineWidth = 3;
      const drawBorderBand = (yBase) => {
        for (let x = 36; x < W - 36; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x + 24, yBase);
          ctx.lineTo(x + 48, yBase + 18);
          ctx.lineTo(x + 24, yBase + 36);
          ctx.lineTo(x, yBase + 18);
          ctx.closePath();
          ctx.stroke();
        }
      };
      drawBorderBand(78);
      drawBorderBand(H - 114);
    }

    // Metallic bronze foil gets an architectural cream inner print label (just like luxury foil sachets)
    if (pal.innerCard && !isBox) {
      const mx = isStick ? 115 : 105;
      const my = 140;
      const mw = W - mx * 2;
      const mh = H - my * 2;
      ctx.fillStyle = pal.innerCard;
      ctx.beginPath();
      ctx.roundRect(mx, my, mw, mh, 24);
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 5;
      ctx.stroke();
    } else if (!isBox) {
      // Crisp hairline architectural perimeter
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 4;
      ctx.strokeRect(86, 132, W - 172, H - 264);
      ctx.globalAlpha = 1;
    }

    // Color-coded Sugar Identity Band (makes White 5g vs Raw Brown 4g unmistakably distinct!)
    if (isBox) {
      // Vertical FJ Dispenser Carton Stripe (Teal for White 500g / Deep Navy + Kraft for Brown 400g)
      const stripeW = 460;
      const sx = (W - stripeW) / 2;
      ctx.fillStyle = isBrown ? '#162544' : '#1d7883';
      ctx.fillRect(sx, 0, stripeW, H * 0.72);

      // Lower specification bar
      ctx.fillStyle = isBrown ? '#1d7883' : '#162544';
      ctx.fillRect(sx, H * 0.67, stripeW, 58);

      // Front dispenser cutout preview window
      ctx.fillStyle = isBrown ? '#7c5935' : '#e6e4de';
      ctx.fillRect(sx + 24, H * 0.77, stripeW - 48, 175);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 4;
      ctx.strokeRect(sx + 24, H * 0.77, stripeW - 48, 175);
      // Stacked sticks inside window
      for (let i = 0; i < 4; i++) {
        const sy = H * 0.785 + i * 40;
        ctx.fillStyle = isBrown ? '#a57a4c' : '#ffffff';
        ctx.fillRect(sx + 34, sy, stripeW - 68, 30);
        ctx.strokeStyle = 'rgba(0,0,0,0.1)';
        ctx.strokeRect(sx + 34, sy, stripeW - 68, 30);
      }

      // Box Typography
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 32px "IBM Plex Mono", monospace';
      ctx.fillText((this.state.brandName || 'FACTORY JADID').toUpperCase().slice(0, 24), W / 2, 118);

      ctx.font = '700 72px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(isBrown ? 'سكر بني' : 'سكر أبيض', W / 2, 275);

      ctx.font = '400 78px "Instrument Serif", Georgia, serif';
      ctx.fillText(isBrown ? 'Brown Sugar' : 'White Sugar', W / 2, 385);

      ctx.font = '500 30px "Manrope", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText(isBrown ? '4gm / 100 sticks' : '5gm / 100 sticks', W / 2, 490);
      ctx.fillText(isBrown ? '٤ جرام / ١٠٠ ظرف' : '٥ جرام / ١٠٠ ظرف', W / 2, 540);

      ctx.fillStyle = '#ffffff';
      ctx.font = '600 34px "IBM Plex Mono", monospace';
      ctx.fillText(isBrown ? 'NET 400gm' : 'NET 500gm', W / 2, H * 0.708);
    } else {
      // Stick & Sachet Layout
      ctx.textAlign = 'center';

      // Top heritage badge
      ctx.fillStyle = pal.subInk;
      ctx.font = '600 24px "IBM Plex Mono", monospace';
      ctx.fillText('FJ  •  BESPOKE HOSPITALITY', W / 2, 215);

      // Optional Uploaded Crest / Logo
      let textCenterY = 475;
      if (this.state.logoImage) {
        const maxLogo = 150;
        const aspect = this.state.logoImage.width / Math.max(1, this.state.logoImage.height);
        const lw = aspect >= 1 ? maxLogo : maxLogo * aspect;
        const lh = aspect >= 1 ? maxLogo / aspect : maxLogo;
        ctx.drawImage(this.state.logoImage, (W - lw) / 2, 260, lw, lh);
        textCenterY = 505;
      } else {
        // Minimal architectural FJ geometric rule
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(W / 2 - 58, 325);
        ctx.lineTo(W / 2 + 58, 325);
        ctx.stroke();
      }

      // Property Name (auto-wrapped cleanly up to 2 lines)
      ctx.fillStyle = pal.ink;
      const name = (this.state.brandName || 'Your Hotel Name').trim();
      const fontSize = isStick ? 68 : 74;
      ctx.font = `400 ${fontSize}px "Instrument Serif", "IBM Plex Sans Arabic", Georgia, serif`;

      const words = name.split(/\s+/);
      let line1 = name;
      let line2 = '';
      if (words.length > 2 && name.length > 15) {
        const mid = Math.ceil(words.length / 2);
        line1 = words.slice(0, mid).join(' ');
        line2 = words.slice(mid).join(' ');
      }

      if (line2) {
        ctx.fillText(line1, W / 2, textCenterY - 26);
        ctx.fillText(line2, W / 2, textCenterY + 52);
      } else {
        ctx.fillText(line1, W / 2, textCenterY + 14);
      }

      // Prominent Color-Coded Sugar Band (Unmistakable White 5g vs Raw Brown 4g visual change!)
      const bandY = 635;
      const bandW = isStick ? 680 : 710;
      const bandH = 112;
      ctx.fillStyle = pal.bandBg;
      ctx.beginPath();
      ctx.roundRect((W - bandW) / 2, bandY, bandW, bandH, 10);
      ctx.fill();

      ctx.fillStyle = pal.bandText;
      ctx.font = '600 32px "IBM Plex Mono", monospace';
      ctx.fillText(isBrown ? 'RAW BROWN SUGAR  •  4g' : 'PURE WHITE SUGAR  •  5g', W / 2, bandY + 48);

      ctx.font = '500 30px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(isBrown ? 'سكر بني طبيعي  •  ٤ جم' : 'سكر أبيض نقي  •  ٥ جم', W / 2, bandY + 90);

      // Bottom Origin Spec
      ctx.fillStyle = pal.subInk;
      ctx.font = '500 22px "IBM Plex Mono", monospace';
      ctx.fillText('PACKED BY FACTORY JADID • SAUDI MADE', W / 2, 825);
    }

    this.frontTexture.needsUpdate = true;
  }

  /**
   * Builds real pillowed 3D pouch geometry (smoothly inflated belly + crisp flat crimped seals)
   */
  createPouchGeometry(width, height, depth, segX, segY) {
    const geo = new THREE.BoxGeometry(width, height, depth, segX, segY, 2);
    const pos = geo.attributes.position;
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const crimpH = height * 0.085;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);

      const nx = x / halfW; // -1..1
      const ny = y / halfH; // -1..1
      const absY = Math.abs(y);

      let profileZ = 1.0;

      if (absY > halfH - crimpH) {
        // Flat crimped heat-seal flange + subtle vertical ridge corrugation
        const ridge = Math.sin(x * 46) * 0.008;
        profileZ = 0.06;
        pos.setZ(i, Math.sign(z) * depth * 0.5 * profileZ + ridge);
      } else {
        // Smooth organic pillow inflation tapering naturally into the heat seals
        const innerY = absY / (halfH - crimpH); // 0..1
        const bellyY = Math.cos(innerY * Math.PI * 0.5);
        const bellyX = Math.pow(Math.max(0.05, 1 - nx * nx * 0.65), 0.55);
        profileZ = 0.08 + 0.92 * Math.pow(bellyY, 0.55) * bellyX;
        pos.setZ(i, z * profileZ);
      }
    }

    geo.computeVertexNormals();
    return geo;
  }

  buildModel() {
    // Dispose old meshes cleanly
    while (this.rootGroup.children.length > 0) {
      const child = this.rootGroup.children[0];
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
      this.rootGroup.remove(child);
    }

    this.redrawTexture();
    const pal = this.getPalette();

    const frontMat = new THREE.MeshPhysicalMaterial({
      map: this.frontTexture,
      bumpMap: this.paperBump,
      bumpScale: 0.008,
      metalness: pal.metalness,
      roughness: pal.roughness,
      clearcoat: pal.clearcoat,
      clearcoatRoughness: 0.25,
    });

    const sideMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pal.bg),
      bumpMap: this.paperBump,
      bumpScale: 0.006,
      metalness: pal.metalness,
      roughness: pal.roughness,
      clearcoat: pal.clearcoat,
    });

    let mesh;
    if (this.state.format === 'sachet') {
      const geo = this.createPouchGeometry(2.15, 2.25, 0.34, 28, 32);
      mesh = new THREE.Mesh(geo, [sideMat, sideMat, sideMat, sideMat, frontMat, frontMat]);
      this.shadowMesh.position.y = -1.42;
      this.shadowMesh.scale.set(1.0, 1.0, 1.0);
    } else if (this.state.format === 'box') {
      const geo = new THREE.BoxGeometry(1.75, 2.45, 1.12);
      const boxSide = new THREE.MeshPhysicalMaterial({
        color: 0xf7f5f0,
        roughness: 0.72,
        metalness: 0.02,
        bumpMap: this.paperBump,
        bumpScale: 0.005,
      });
      mesh = new THREE.Mesh(geo, [boxSide, boxSide, boxSide, boxSide, frontMat, boxSide]);
      this.shadowMesh.position.y = -1.52;
      this.shadowMesh.scale.set(1.15, 1.15, 1.0);
    } else {
      // Tubular Sugar Stick (tall slender 3D pillow stick with serrated crimped seals)
      const geo = this.createPouchGeometry(0.92, 2.72, 0.34, 24, 40);
      mesh = new THREE.Mesh(geo, [sideMat, sideMat, sideMat, sideMat, frontMat, frontMat]);
      this.shadowMesh.position.y = -1.62;
      this.shadowMesh.scale.set(0.75, 0.75, 1.0);
    }

    this.activeMesh = mesh;
    this.rootGroup.add(mesh);
  }

  updateState(partial) {
    const formatChanged = partial.format && partial.format !== this.state.format;
    const finishChanged = partial.finish && partial.finish !== this.state.finish;
    Object.assign(this.state, partial);

    if (formatChanged || finishChanged) {
      this.buildModel();
    } else {
      this.redrawTexture();
    }

    // Give a subtle responsive nudge so the user sees immediate tactile 3D feedback
    this.targetRot.y += 0.14;
    this.lastInteractTime = performance.now();
  }

  bindPointerEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.autoSpin = false;
      this.pointerStart = { x: e.clientX, y: e.clientY };
      dom.setPointerCapture(e.pointerId);
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.pointerStart.x;
      const dy = e.clientY - this.pointerStart.y;
      this.pointerStart = { x: e.clientX, y: e.clientY };
      this.targetRot.y += dx * 0.011;
      this.targetRot.x = Math.max(-0.85, Math.min(0.85, this.targetRot.x + dy * 0.009));
      this.lastInteractTime = performance.now();
    });

    const endDrag = () => {
      this.isDragging = false;
      this.lastInteractTime = performance.now();
    };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);

    window.addEventListener('resize', () => this.resize(), { passive: true });
  }

  resize() {
    if (!this.container || !this.renderer) return;
    const w = Math.max(260, this.container.clientWidth);
    const h = Math.max(300, this.container.clientHeight);
    this.camera.aspect = w / h;
    // Pull camera back slightly on narrow portrait screens so full 3D model fits cleanly
    this.camera.position.z = w < 380 ? 6.1 : 5.3;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const now = performance.now();
    // Gentle showcase turn when idle
    if (!this.isDragging && now - this.lastInteractTime > 3200) {
      this.targetRot.y += 0.0045;
    }

    this.currentRot.x += (this.targetRot.x - this.currentRot.x) * 0.1;
    this.currentRot.y += (this.targetRot.y - this.currentRot.y) * 0.1;

    if (this.rootGroup) {
      this.rootGroup.rotation.x = this.currentRot.x;
      this.rootGroup.rotation.y = this.currentRot.y;
      // Subtle serene float
      this.rootGroup.position.y = Math.sin(now * 0.0018) * 0.055;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
