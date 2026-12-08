/**
 * LoadingScreen - Orchestrates the 4-stage Cinematic 3D Loading Experience
 * Stages:
 *   1. Cinematic Opening (Obsidian void, central golden spotlight, dust motes, outer gear emergence)
 *   2. Mechanical Gear Animation (80-tooth gear + counter-rotating concentric beveled rings)
 *   3. Central Turbine Reveal (3D 5-blade swept turbine wheel rotation & lighting reflections)
 *   4. Logo Assembly (Exact Nirala Engineers emblem registration + golden light sweep)
 *   5. Final Exit (Brief hold, spotlight fade, subtle scale-down & smooth cross-fade into homepage)
 */
(function (global) {
  'use strict';

  class LoadingScreen {
    constructor(options = {}) {
      this.options = {
        logoSrc: 'images/ne logo 2026.jpeg',
        maxTimeoutMs: 5600,
        minDisplayMs: 3200,
        skipOnInternalNav: true,
        ...options
      };

      this.overlay = null;
      this.spotlightEl = null;
      this.stageEl = null;
      this.canvasWrap = null;
      this.fallbackEl = null;
      this.progress = null;

      this.scene = null;
      this.camera = null;
      this.renderer = null;
      this.pmremTarget = null;
      this.rootGroup = null;
      this.gearSystem = null;
      this.turbine = null;
      this.logoReveal = null;
      this.dustPoints = null;
      this.keySpotLight = null;
      this.rimLight = null;

      this._texturesToDispose = [];
      this._materialsToDispose = [];
      this._rafId = null;
      this._timeline = null;
      this._isDestroyed = false;
      this._isExiting = false;
      this._pageReady = document.readyState === 'complete';
      this._sequenceReady = false;
      this._startTime = performance.now();
      this._reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this._onResizeBound = this._handleResize.bind(this);
    }

    /**
     * Determines whether the loading screen should run on this page load.
     * Plays on initial entry and explicit page reloads; skips on bfcache restore
     * or same-origin internal subpage navigation back to Home.
     */
    _shouldShow() {
      if (!this.options.skipOnInternalNav) return true;
      try {
        const navEntry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
        const navType = navEntry ? navEntry.type : 'navigate';

        if (navType === 'back_forward') return false;
        if (navType === 'reload') return true;

        const seen = sessionStorage.getItem('nirala_intro_seen') === '1';
        const ref = document.referrer || '';
        const sameOriginRef = ref && ref.startsWith(window.location.origin);
        if (seen && sameOriginRef) return false;
      } catch (e) {}
      return true;
    }

    init() {
      if (global.__niralaLoaderInitialized) return;
      global.__niralaLoaderInitialized = true;

      if (!this._shouldShow()) return;

      try {
        sessionStorage.setItem('nirala_intro_seen', '1');
      } catch (e) {}

      this._mountOverlay();
      this._trackPageReadiness();

      const hasWebGL = this._detectWebGL();
      if (this._reducedMotion || !hasWebGL || !global.THREE) {
        this._runFallbackMode();
      } else {
        try {
          this._initThreeScene();
        } catch (err) {
          console.warn('3D loader fallback activated:', err);
          this._runFallbackMode();
        }
      }

      // Safety maximum timeout so users are never stuck on the loading screen
      this._maxTimer = setTimeout(() => {
        this._pageReady = true;
        this._sequenceReady = true;
        this._triggerExit();
      }, Math.max(this.options.maxTimeoutMs + 3500, 9500));
    }

    _mountOverlay() {
      document.body.classList.add('nirala-loading-active');

      const overlay = document.createElement('div');
      overlay.className = 'nirala-loader-overlay';
      overlay.id = 'niralaLoadingScreen';
      overlay.setAttribute('role', 'status');
      overlay.setAttribute('aria-label', 'Loading Nirala Engineers');

      overlay.innerHTML = `
        <div class="nirala-loader-spotlight"></div>
        <div class="nirala-loader-stage">
          <div class="nirala-loader-canvas-wrap"></div>
          <div class="nirala-loader-fallback">
            <img src="${this.options.logoSrc}" alt="Nirala Engineers Emblem" />
            <div class="nirala-loader-fallback-sweep"></div>
          </div>
        </div>
      `;

      document.body.insertBefore(overlay, document.body.firstChild);

      this.overlay = overlay;
      this.spotlightEl = overlay.querySelector('.nirala-loader-spotlight');
      this.stageEl = overlay.querySelector('.nirala-loader-stage');
      this.canvasWrap = overlay.querySelector('.nirala-loader-canvas-wrap');
      this.fallbackEl = overlay.querySelector('.nirala-loader-fallback');

      this.progress = new global.NiralaLoadingProgress(overlay);
      this.progress.show(this._reducedMotion);
    }

    _detectWebGL() {
      try {
        const canvas = document.createElement('canvas');
        return !!(
          window.WebGLRenderingContext &&
          (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
        );
      } catch (e) {
        return false;
      }
    }

    _trackPageReadiness() {
      const markReady = () => {
        this._pageReady = true;
        if (this.progress) {
          this.progress.setTarget(this._sequenceReady ? 100 : 92);
        }
        this._maybeExit();
      };

      if (document.readyState === 'complete' || (this._reducedMotion && document.readyState !== 'loading')) {
        this._pageReady = true;
      } else {
        window.addEventListener('load', markReady, { once: true });
        document.addEventListener('DOMContentLoaded', () => {
          if (this._reducedMotion) {
            markReady();
          } else if (this.progress) {
            this.progress.setTarget(45);
          }
        }, { once: true });
      }
    }

    /**
     * Generates a procedural brushed-metal bump/roughness CanvasTexture so gold
     * surfaces show authentic machined anisotropy instead of flat plastic shading.
     */
    _createBrushedMetalTexture() {
      const THREE = global.THREE;
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, size, size);

      for (let i = 0; i < 420; i++) {
        const y = Math.random() * size;
        const alpha = 0.04 + Math.random() * 0.12;
        const lum = Math.random() > 0.5 ? 225 : 40;
        ctx.strokeStyle = `rgba(${lum},${lum},${lum},${alpha})`;
        ctx.lineWidth = 0.7 + Math.random() * 1.1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y + (Math.random() - 0.5) * 3);
        ctx.stroke();
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 3);
      this._texturesToDispose.push(tex);
      return tex;
    }

    /**
     * Builds a studio environment map via PMREMGenerator with warm champagne
     * softboxes and dark obsidian contrast strips for crisp PBR metallic reflections.
     */
    _createStudioEnvironment(renderer) {
      const THREE = global.THREE;
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();

      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x090a0d);

      const addSoftbox = (color, intensity, pos, scale, rot = [0, 0, 0]) => {
        const geo = new THREE.PlaneGeometry(1, 1);
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(color).multiplyScalar(intensity),
          side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(...pos);
        mesh.scale.set(...scale);
        mesh.rotation.set(...rot);
        envScene.add(mesh);
      };

      // Warm key overhead softbox
      addSoftbox('#ffebc2', 4.2, [0, 7, 5], [10, 4, 1], [Math.PI * 0.35, 0, 0]);
      // Side champagne specular strip
      addSoftbox('#ffd98a', 3.4, [7, 2, 3], [3, 9, 1], [0, -Math.PI * 0.4, 0]);
      // Cool subtle rim balance on opposite side for bevel definition
      addSoftbox('#8fa6c2', 1.4, [-7, -2, 2], [3, 8, 1], [0, Math.PI * 0.4, 0]);
      // Warm lower bounce strip
      addSoftbox('#b78b38', 1.8, [0, -6, 4], [8, 3, 1], [-Math.PI * 0.35, 0, 0]);

      const rt = pmrem.fromScene(envScene, 0.04);
      pmrem.dispose();
      envScene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      return rt;
    }

    _createMaterials(brushedTex) {
      const THREE = global.THREE;

      const antiqueGold = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#c6a04c'),
        metalness: 0.94,
        roughness: 0.24,
        roughnessMap: brushedTex,
        bumpMap: brushedTex,
        bumpScale: 0.006,
        clearcoat: 0.32,
        clearcoatRoughness: 0.22,
        envMapIntensity: 1.55
      });

      const champagneGold = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#e2c275'),
        metalness: 0.96,
        roughness: 0.17,
        roughnessMap: brushedTex,
        bumpMap: brushedTex,
        bumpScale: 0.004,
        clearcoat: 0.48,
        clearcoatRoughness: 0.15,
        envMapIntensity: 1.75
      });

      const obsidianSteel = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#101216'),
        metalness: 0.22,
        roughness: 0.68,
        roughnessMap: brushedTex,
        envMapIntensity: 0.22
      });

      this._materialsToDispose.push(antiqueGold, champagneGold, obsidianSteel);
      return { antiqueGold, champagneGold, obsidianSteel };
    }

    _createDustParticles() {
      const THREE = global.THREE;
      const count = 88;
      const positions = new Float32Array(count * 3);
      const phases = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 9.5;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 7.5;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 4.0 - 0.5;
        phases[i] = Math.random() * Math.PI * 2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.userData.phases = phases;
      geo.userData.basePositions = positions.slice();

      // Soft circular particle sprite
      const sprite = document.createElement('canvas');
      sprite.width = 32;
      sprite.height = 32;
      const sctx = sprite.getContext('2d');
      const grad = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255, 232, 165, 1)');
      grad.addColorStop(0.4, 'rgba(216, 179, 93, 0.45)');
      grad.addColorStop(1, 'rgba(216, 179, 93, 0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 32, 32);

      const spriteTex = new THREE.CanvasTexture(sprite);
      this._texturesToDispose.push(spriteTex);

      const mat = new THREE.PointsMaterial({
        map: spriteTex,
        size: 0.095,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this._materialsToDispose.push(mat);

      const pts = new THREE.Points(geo, mat);
      pts.name = 'GoldenDust';
      return pts;
    }

    async _initThreeScene() {
      const THREE = global.THREE;

      const width = this.canvasWrap.clientWidth || 420;
      const height = this.canvasWrap.clientHeight || 420;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.canvasWrap.appendChild(renderer.domElement);
      this.renderer = renderer;

      const scene = new THREE.Scene();
      this.scene = scene;

      this.pmremTarget = this._createStudioEnvironment(renderer);
      scene.environment = this.pmremTarget.texture;

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 40);
      camera.position.set(0, 0, 9.2);
      this.camera = camera;

      // Cinematic Lighting Rig
      const ambient = new THREE.AmbientLight(0x28231a, 0.55);
      scene.add(ambient);

      const keySpot = new THREE.SpotLight(0xffe09c, 0, 22, Math.PI * 0.28, 0.72, 1.4);
      keySpot.position.set(2.4, 3.6, 7.2);
      keySpot.castShadow = true;
      keySpot.shadow.mapSize.set(1024, 1024);
      keySpot.shadow.bias = -0.0005;
      scene.add(keySpot);
      this.keySpotLight = keySpot;

      const rimLight = new THREE.DirectionalLight(0xffd782, 0);
      rimLight.position.set(-4.5, -2.5, 4.0);
      scene.add(rimLight);
      this.rimLight = rimLight;

      const coolFill = new THREE.PointLight(0x88a4c7, 0.65, 16);
      coolFill.position.set(-4.2, 3.0, 5.2);
      scene.add(coolFill);

      // Root Assembly Group
      this.rootGroup = new THREE.Group();
      scene.add(this.rootGroup);

      const brushedTex = this._createBrushedMetalTexture();
      const materials = this._createMaterials(brushedTex);

      this.gearSystem = new global.NiralaMechanicalGear(THREE, materials);
      this.turbine = new global.NiralaTurbine3D(THREE, materials);
      this.logoReveal = new global.NiralaLogoReveal(THREE, this.options.logoSrc);

      this.rootGroup.add(this.gearSystem.group);
      this.rootGroup.add(this.turbine.group);
      this.rootGroup.add(this.logoReveal.group);

      this.dustPoints = this._createDustParticles();
      scene.add(this.dustPoints);

      // Load exact logo lettering texture before/during opening stage
      this.logoReveal.loadOriginalLogo();

      window.addEventListener('resize', this._onResizeBound);
      // Warm-compile shaders on frame 1 before starting timeline so Stage 1–4 never lose time to GPU compile
      this.renderer.render(this.scene, this.camera);
      this._startTime = performance.now();
      if (this._maxTimer) {
        clearTimeout(this._maxTimer);
        this._maxTimer = setTimeout(() => {
          this._pageReady = true;
          this._sequenceReady = true;
          this._triggerExit();
        }, this.options.maxTimeoutMs);
      }
      this._startRenderLoop();
      this._playCinematicTimeline();
    }

    _playCinematicTimeline() {
      const gsap = global.gsap;
      if (!gsap) {
        this._runFallbackMode();
        return;
      }

      const root = this.rootGroup;
      const gear = this.gearSystem;
      const turbine = this.turbine;
      const reveal = this.logoReveal;

      // Initial Stage 1 hidden/emergent state
      root.scale.set(0.84, 0.84, 0.84);
      root.position.set(0, 0, -1.5);
      root.rotation.set(0.24, -0.34, -0.35);

      gear.counterRing.position.z = -0.025;
      gear.counterRing.material.opacity = 0;
      gear.innerBezelRing.scale.set(0.82, 0.82, 0.82);
      gear.segmentedArcs.scale.set(0.75, 0.75, 0.75);
      gear.segmentedArcs.rotation.z = -Math.PI * 0.65;

      // Keep turbine just in front of obsidian backing (-0.06) so it remains visible as it rises
      turbine.group.position.z = -0.02;
      turbine.group.scale.set(0.18, 0.18, 0.18);
      turbine.wheelGroup.rotation.z = -Math.PI * 1.4;

      const tl = gsap.timeline({
        onUpdate: () => {
          if (this.progress && !this._isExiting) {
            const p = Math.min(95, Math.round(tl.progress() * 94));
            this.progress.setTarget(this._pageReady ? Math.max(p, 65) : p);
          }
        },
        onComplete: () => {
          this._sequenceReady = true;
          if (this.progress) {
            this.progress.setTarget(this._pageReady ? 100 : 96);
          }
          this._maybeExit();
        }
      });
      this._timeline = tl;

      // ------------------------------------------------------------------
      // STAGE 1: CINEMATIC OPENING (0.0s – 0.85s)
      // ------------------------------------------------------------------
      tl.to(this.spotlightEl, {
        opacity: 1,
        scale: 1,
        duration: 0.9,
        ease: 'power2.out'
      }, 0)
      .to(this.keySpotLight, {
        intensity: 3.1,
        duration: 0.95,
        ease: 'power2.out'
      }, 0)
      .to(this.rimLight, {
        intensity: 1.45,
        duration: 1.0,
        ease: 'power2.out'
      }, 0.1)
      .to(this.dustPoints.material, {
        opacity: 0.34,
        duration: 1.1,
        ease: 'sine.out'
      }, 0.1)
      .to(root.position, {
        z: 0,
        duration: 1.15,
        ease: 'power3.out'
      }, 0.05)
      .to(root.scale, {
        x: 1, y: 1, z: 1,
        duration: 1.15,
        ease: 'power3.out'
      }, 0.05);

      // ------------------------------------------------------------------
      // STAGE 2: MECHANICAL GEAR ANIMATION (0.55s – 1.85s)
      // ------------------------------------------------------------------
      tl.to(gear.outerGear.rotation, {
        z: Math.PI * 0.45,
        duration: 2.0,
        ease: 'power2.inOut'
      }, 0.35)
      .to(gear.counterRing.material, {
        opacity: 0.88,
        duration: 0.55,
        ease: 'power2.out'
      }, 0.55)
      .to(gear.counterRing.rotation, {
        z: -Math.PI * 0.85,
        duration: 1.6,
        ease: 'power2.inOut'
      }, 0.55)
      .to(gear.innerBezelRing.scale, {
        x: 1, y: 1, z: 1,
        duration: 0.85,
        ease: 'back.out(1.2)'
      }, 0.65)
      .to(gear.segmentedArcs.scale, {
        x: 1, y: 1, z: 1,
        duration: 0.85,
        ease: 'power3.out'
      }, 0.75)
      .to(gear.segmentedArcs.rotation, {
        z: 0,
        duration: 1.6,
        ease: 'power3.inOut'
      }, 0.75)
      .to(this.camera.position, {
        z: 7.75,
        duration: 1.4,
        ease: 'power2.inOut'
      }, 0.6);

      // ------------------------------------------------------------------
      // STAGE 3: CENTRAL TURBINE REVEAL (1.25s – 2.5s)
      // ------------------------------------------------------------------
      tl.to(turbine.group.position, {
        z: 0.04,
        duration: 1.0,
        ease: 'power3.out'
      }, 1.2)
      .to(turbine.group.scale, {
        x: 1, y: 1, z: 1,
        duration: 1.05,
        ease: 'power3.out'
      }, 1.2)
      .to(turbine.wheelGroup.rotation, {
        z: 0,
        duration: 1.55,
        ease: 'power3.out'
      }, 1.2)
      .to(root.rotation, {
        x: 0.06,
        y: 0.14,
        z: 0,
        duration: 1.3,
        ease: 'power2.inOut'
      }, 1.1);

      // ------------------------------------------------------------------
      // STAGE 4: LOGO ASSEMBLY & GOLDEN LIGHT SWEEP (2.2s – 3.35s)
      // ------------------------------------------------------------------
      tl.to(root.rotation, {
        x: 0,
        y: 0,
        z: 0,
        duration: 0.9,
        ease: 'power3.out'
      }, 2.15)
      .to(this.camera.position, {
        z: 7.4,
        duration: 0.9,
        ease: 'power3.out'
      }, 2.15)
      .to(gear.counterRing.material, {
        opacity: 0,
        duration: 0.55,
        ease: 'power2.out'
      }, 2.2)
      .to(gear.outerGear.rotation, {
        z: 0,
        duration: 0.75,
        ease: 'power3.out'
      }, 2.15);

      // Pop the 4 flanking gold studs cleanly into the annulus
      gear.flankingStuds.children.forEach((stud, idx) => {
        tl.to(stud.scale, {
          x: 1, y: 1, z: 1,
          duration: 0.35,
          ease: 'back.out(1.7)'
        }, 2.38 + idx * 0.04);
        tl.to(stud.material, {
          opacity: 1,
          duration: 0.3,
          ease: 'power2.out'
        }, 2.38 + idx * 0.04);
      });

      // Reveal exact original NIRALA / ENGINEERS lettering cleanly over 3D metalwork (no 2D ghosting behind 3D turbine)
      tl.to(reveal.revealState, {
        letteringOpacity: 1,
        glazeOpacity: 0,
        duration: 0.6,
        ease: 'power2.out',
        onUpdate: () => reveal.syncOpacity()
      }, 2.45);

      // Cinematic Golden Light Sweep across assembled metallic emblem
      tl.to(reveal.sweepUniforms.uIntensity, {
        value: 0.95,
        duration: 0.25,
        ease: 'power1.out'
      }, 2.65)
      .to(reveal.sweepUniforms.uProgress, {
        value: 1.4,
        duration: 0.85,
        ease: 'power2.inOut'
      }, 2.65)
      .to(reveal.sweepUniforms.uIntensity, {
        value: 0,
        duration: 0.28,
        ease: 'power1.in'
      }, 3.25);
    }

    _startRenderLoop() {
      if (this._isDestroyed) return;
      const clock = new global.THREE.Clock();

      const render = () => {
        if (this._isDestroyed) return;
        this._rafId = requestAnimationFrame(render);

        const t = clock.getElapsedTime();
        if (this.dustPoints) {
          const posAttr = this.dustPoints.geometry.getAttribute('position');
          const base = this.dustPoints.geometry.userData.basePositions;
          const phases = this.dustPoints.geometry.userData.phases;
          for (let i = 0; i < phases.length; i++) {
            const ph = phases[i];
            posAttr.array[i * 3] = base[i * 3] + Math.sin(t * 0.35 + ph) * 0.08;
            posAttr.array[i * 3 + 1] = base[i * 3 + 1] + Math.cos(t * 0.28 + ph) * 0.09;
          }
          posAttr.needsUpdate = true;
        }

        if (this.renderer && this.scene && this.camera) {
          this.renderer.render(this.scene, this.camera);
        }
      };

      this._rafId = requestAnimationFrame(render);
    }

    _handleResize() {
      if (!this.renderer || !this.camera || !this.canvasWrap) return;
      const w = this.canvasWrap.clientWidth || 420;
      const h = this.canvasWrap.clientHeight || 420;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    }

    _runFallbackMode() {
      if (this.canvasWrap) this.canvasWrap.style.display = 'none';
      if (this.fallbackEl) this.fallbackEl.classList.add('is-active');
      if (this.spotlightEl) {
        this.spotlightEl.style.opacity = '1';
        this.spotlightEl.style.transform = 'translate(-50%, -50%) scale(1)';
      }

      const duration = this._reducedMotion ? 700 : 1900;
      if (this.progress) {
        this.progress.setTarget(80);
      }

      setTimeout(() => {
        this._sequenceReady = true;
        if (this.progress) this.progress.setTarget(100);
        this._maybeExit();
      }, duration);
    }

    _maybeExit() {
      if (!this._sequenceReady || !this._pageReady || this._isExiting) return;
      const elapsed = performance.now() - this._startTime;
      const wait = this._reducedMotion ? 0 : Math.max(0, this.options.minDisplayMs - elapsed);
      setTimeout(() => this._triggerExit(), wait);
    }

    _triggerExit() {
      if (this._isExiting || this._isDestroyed) return;
      this._isExiting = true;

      if (this._maxTimer) {
        clearTimeout(this._maxTimer);
        this._maxTimer = null;
      }

      if (this.progress) this.progress.forceComplete();

      const gsap = global.gsap;
      const finalize = () => {
        if (!this.overlay) return;
        this.overlay.classList.add('is-exiting');
        document.body.classList.remove('nirala-loading-active');

        setTimeout(() => {
          this.destroy();
        }, 780);
      };

      if (gsap && !this._reducedMotion && this.stageEl) {
        // Brief hold on assembled logo, fade spotlight, scale emblem down gently, then fade overlay
        const exitTl = gsap.timeline({ onComplete: finalize });
        exitTl.to({}, { duration: 0.32 })
          .to(this.spotlightEl, {
            opacity: 0,
            duration: 0.45,
            ease: 'power2.in'
          }, 0.25)
          .to(this.stageEl, {
            scale: 0.92,
            opacity: 0,
            duration: 0.52,
            ease: 'power2.inOut'
          }, 0.30)
          .to(this.progress.el, {
            opacity: 0,
            y: 6,
            duration: 0.35,
            ease: 'power2.in'
          }, 0.25);
      } else {
        setTimeout(finalize, 200);
      }
    }

    destroy() {
      if (this._isDestroyed) return;
      this._isDestroyed = true;

      window.removeEventListener('resize', this._onResizeBound);

      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      if (this._timeline) {
        this._timeline.kill();
        this._timeline = null;
      }
      if (this.progress) {
        this.progress.destroy();
      }
      if (this.logoReveal) {
        this.logoReveal.dispose();
      }

      if (this.scene) {
        this.scene.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      }

      this._texturesToDispose.forEach((t) => t.dispose());
      this._materialsToDispose.forEach((m) => m.dispose());

      if (this.pmremTarget) {
        this.pmremTarget.dispose();
        this.pmremTarget = null;
      }
      if (this.renderer) {
        this.renderer.dispose();
        this.renderer = null;
      }
      if (this.overlay) {
        this.overlay.classList.add('is-hidden');
        this.overlay.remove();
        this.overlay = null;
      }
      document.body.classList.remove('nirala-loading-active');
    }
  }

  global.NiralaLoadingScreen = LoadingScreen;
  global.NiralaLoader = {
    replay() {
      try { sessionStorage.removeItem('nirala_intro_seen'); } catch (e) {}
      global.__niralaLoaderInitialized = false;
      const screen = new LoadingScreen({ skipOnInternalNav: false });
      screen.init();
      return screen;
    }
  };
})(typeof window !== 'undefined' ? window : this);
