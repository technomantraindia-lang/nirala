/**
 * LoadingProgress - Minimalist Metallic Gold Progress Indicator Component
 * Smoothly interpolates progress (0–100%) across resource readiness and the
 * cinematic animation timeline, displaying:
 *   NIRALA ENGINEERS
 *   PRECISION IN ENGINEERING
 *   Loading Experience... 0–100%
 */
(function (global) {
  'use strict';

  class LoadingProgress {
    constructor(containerEl) {
      this.containerEl = containerEl;
      this.el = null;
      this.fillEl = null;
      this.pctEl = null;
      this.statusEl = null;

      this.currentValue = 0;
      this.targetValue = 0;
      this._rafId = null;

      this._render();
    }

    _render() {
      const wrap = document.createElement('div');
      wrap.className = 'nirala-loader-progress';
      wrap.innerHTML = `
        <p class="nirala-progress-brand">NIRALA ENGINEERS</p>
        <p class="nirala-progress-tagline">PRECISION IN ENGINEERING</p>
        <div class="nirala-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="nirala-progress-fill"></div>
        </div>
        <div class="nirala-progress-meta">
          <span class="nirala-progress-label">Loading Experience...</span>
          <span class="nirala-progress-pct">0%</span>
        </div>
      `;

      this.el = wrap;
      this.trackEl = wrap.querySelector('.nirala-progress-track');
      this.fillEl = wrap.querySelector('.nirala-progress-fill');
      this.pctEl = wrap.querySelector('.nirala-progress-pct');
      this.statusEl = wrap.querySelector('.nirala-progress-label');

      this.containerEl.appendChild(wrap);
    }

    show(reducedMotion = false) {
      if (!this.el) return;
      if (global.gsap && !reducedMotion) {
        global.gsap.to(this.el, {
          opacity: 1,
          y: 0,
          duration: 0.7,
          delay: 0.25,
          ease: 'power2.out'
        });
      } else {
        this.el.style.opacity = '1';
        this.el.style.transform = 'translateY(0)';
      }
      this._startSmoothing();
    }

    setTarget(pct) {
      const clamped = Math.max(this.targetValue, Math.min(100, pct));
      this.targetValue = clamped;
    }

    forceComplete() {
      this.targetValue = 100;
      this.currentValue = 100;
      this._applyDom(100);
    }

    _startSmoothing() {
      if (this._rafId) return;
      const tick = () => {
        const diff = this.targetValue - this.currentValue;
        if (Math.abs(diff) > 0.15) {
          this.currentValue += diff * 0.14;
        } else {
          this.currentValue = this.targetValue;
        }
        this._applyDom(Math.round(this.currentValue));
        if (this.currentValue < 100) {
          this._rafId = requestAnimationFrame(tick);
        } else {
          this._rafId = null;
        }
      };
      this._rafId = requestAnimationFrame(tick);
    }

    _applyDom(pct) {
      if (this.fillEl) this.fillEl.style.width = `${pct}%`;
      if (this.pctEl) this.pctEl.textContent = `${pct}%`;
      if (this.trackEl) this.trackEl.setAttribute('aria-valuenow', String(pct));
    }

    destroy() {
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }
  }

  global.NiralaLoadingProgress = LoadingProgress;
})(typeof window !== 'undefined' ? window : this);
