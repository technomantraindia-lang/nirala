/**
 * LogoReveal - Preserves the exact original Nirala Engineers emblem & lettering
 * Extracts the authentic typography ("NIRALA" & "ENGINEERS") and complete emblem
 * from images/ne logo 2026.jpeg onto high-DPI keyed GPU textures, and provides a
 * custom GLSL diagonal golden light sweep across the assembled 3D emblem.
 */
(function (global) {
  'use strict';

  class LogoReveal {
    constructor(THREE, logoSrc = 'images/ne logo 2026.jpeg') {
      this.THREE = THREE;
      this.logoSrc = logoSrc;
      this.group = new THREE.Group();
      this.group.name = 'LogoRevealLayer';

      this.letteringMesh = null;
      this.emblemGlazeMesh = null;
      this.sweepMesh = null;
      this.sweepUniforms = {
        uProgress: { value: -0.45 },
        uIntensity: { value: 0.0 }
      };

      this._textures = [];
      this._loaded = false;
      this.revealState = {
        letteringOpacity: 0,
        glazeOpacity: 0
      };
      this._buildSweepLayer();
    }

    syncOpacity() {
      if (this.letteringMesh) {
        this.letteringMesh.material.opacity = this.revealState.letteringOpacity;
      }
      if (this.emblemGlazeMesh) {
        this.emblemGlazeMesh.material.opacity = this.revealState.glazeOpacity;
      }
    }

    /**
     * Loads the original logo JPEG and builds keyed alpha textures:
     * 1) Lettering annulus texture (exact "NIRALA" & "ENGINEERS" typography)
     * 2) Full emblem texture (for subtle final lock-in glaze & fallback)
     */
    loadOriginalLogo() {
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            this._createKeyedTextures(img);
            this._loaded = true;
          } catch (e) {
            console.warn('LogoReveal texture build fallback:', e);
          }
          resolve(this._loaded);
        };
        img.onerror = () => resolve(false);
        img.src = this.logoSrc;
      });
    }

    _createKeyedTextures(img) {
      const THREE = this.THREE;
      const size = 1024;
      const cx = size / 2;
      const cy = size / 2;

      // 1. Key out the dark obsidian background (#1a1e21) smoothly
      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = size;
      rawCanvas.height = size;
      const rawCtx = rawCanvas.getContext('2d');
      rawCtx.drawImage(img, 0, 0, size, size);

      const imgData = rawCtx.getImageData(0, 0, size, size);
      const data = imgData.data;

      // Sample top-left background color
      const bgR = data[0];
      const bgG = data[1];
      const bgB = data[2];

      // Build two ImageData buffers: full keyed emblem & lettering-only annulus
      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = size;
      fullCanvas.height = size;
      const fullCtx = fullCanvas.getContext('2d');
      const fullData = fullCtx.createImageData(size, size);

      const textCanvas = document.createElement('canvas');
      textCanvas.width = size;
      textCanvas.height = size;
      const textCtx = textCanvas.getContext('2d');
      const textData = textCtx.createImageData(size, size);

      for (let y = 0; y < size; y++) {
        const dy = (y - cy) / cy;
        for (let x = 0; x < size; x++) {
          const dx = (x - cx) / cx;
          const rNorm = Math.sqrt(dx * dx + dy * dy);
          const idx = (y * size + x) * 4;

          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];

          const dist = Math.sqrt(
            (r - bgR) * (r - bgR) +
            (g - bgG) * (g - bgG) +
            (b - bgB) * (b - bgB)
          );

          // Smooth alpha ramp for anti-aliased edges
          let alpha = 0;
          if (dist > 22) {
            alpha = Math.min(255, Math.round(((dist - 22) / 38) * 255));
          }

          // Full emblem buffer
          fullData.data[idx] = r;
          fullData.data[idx + 1] = g;
          fullData.data[idx + 2] = b;
          fullData.data[idx + 3] = alpha;

          // Lettering-only annulus (0.368 <= rNorm <= 0.592), excluding the 4 flanking dots
          let textAlpha = 0;
          if (rNorm >= 0.368 && rNorm <= 0.592) {
            // Exclude left/right dot sectors (around horizontal axis |dy| < 0.20)
            const absAngleFromHoriz = Math.abs(Math.atan2(Math.abs(dy), Math.abs(dx)));
            if (absAngleFromHoriz > 0.24) {
              textAlpha = alpha;
            }
          }

          // Boost metallic sheen slightly for 3D scene match
          textData.data[idx] = Math.min(255, Math.round(r * 1.12));
          textData.data[idx + 1] = Math.min(255, Math.round(g * 1.10));
          textData.data[idx + 2] = Math.min(255, Math.round(b * 1.06));
          textData.data[idx + 3] = textAlpha;
        }
      }

      fullCtx.putImageData(fullData, 0, 0);
      textCtx.putImageData(textData, 0, 0);

      const textTex = new THREE.CanvasTexture(textCanvas);
      textTex.encoding = THREE.sRGBEncoding;
      textTex.anisotropy = 8;
      this._textures.push(textTex);

      const fullTex = new THREE.CanvasTexture(fullCanvas);
      fullTex.encoding = THREE.sRGBEncoding;
      fullTex.anisotropy = 8;
      this._textures.push(fullTex);

      // Plane size 8.0 matches normalized logo scale (1.0 half-width = 4.0 units)
      const planeGeo = new THREE.PlaneGeometry(8.0, 8.0);

      const textMat = new THREE.MeshBasicMaterial({
        map: textTex,
        transparent: true,
        opacity: this.revealState.letteringOpacity,
        depthWrite: false
      });
      this.letteringMesh = new THREE.Mesh(planeGeo, textMat);
      this.letteringMesh.position.z = 0.085;
      this.group.add(this.letteringMesh);

      const glazeMat = new THREE.MeshBasicMaterial({
        map: fullTex,
        transparent: true,
        opacity: this.revealState.glazeOpacity,
        depthWrite: false
      });
      this.emblemGlazeMesh = new THREE.Mesh(planeGeo, glazeMat);
      this.emblemGlazeMesh.position.z = 0.095;
      this.group.add(this.emblemGlazeMesh);
      this.syncOpacity();
    }

    /**
     * Diagonal golden light sweep shader masked strictly to the circular emblem.
     */
    _buildSweepLayer() {
      const THREE = this.THREE;
      const geo = new THREE.CircleGeometry(2.74, 72);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.sweepUniforms,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uProgress;
          uniform float uIntensity;
          varying vec2 vUv;
          void main() {
            vec2 centered = vUv - 0.5;
            float dist = length(centered) * 2.0;
            float circleMask = 1.0 - smoothstep(0.95, 1.0, dist);

            // Diagonal coordinate (bottom-left to top-right)
            float diag = (vUv.x * 0.78 + vUv.y * 0.62);
            float band = exp(-pow((diag - uProgress) / 0.11, 2.0));
            float core = exp(-pow((diag - uProgress) / 0.035, 2.0));

            vec3 goldTint = vec3(0.92, 0.76, 0.40);
            vec3 champagneCore = vec3(1.0, 0.94, 0.78);
            vec3 col = goldTint * band * 0.65 + champagneCore * core * 0.55;
            float alpha = (band * 0.6 + core * 0.5) * circleMask * uIntensity;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });

      this.sweepMesh = new THREE.Mesh(geo, mat);
      this.sweepMesh.position.z = 0.14;
      this.group.add(this.sweepMesh);
    }

    dispose() {
      this._textures.forEach((t) => t.dispose());
      this._textures = [];
    }
  }

  global.NiralaLogoReveal = LogoReveal;
})(typeof window !== 'undefined' ? window : this);
