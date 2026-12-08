/**
 * MechanicalGear - Reusable 3D Precision Metallic Gear & Concentric Ring System
 * Builds realistic beveled PBR antique-gold and obsidian-steel gears matching
 * the exact proportions of the Nirala Engineers emblem (80-tooth outer ring,
 * stepped rims, inner bezel, segmented C-arcs, and 4 flanking studs).
 */
(function (global) {
  'use strict';

  class MechanicalGear {
    constructor(THREE, materials) {
      this.THREE = THREE;
      this.materials = materials;
      this.group = new THREE.Group();
      this.group.name = 'MechanicalGearSystem';

      this.outerGear = null;
      this.backingStator = null;
      this.counterRing = null;
      this.innerBezelRing = null;
      this.segmentedArcs = null;
      this.flankingStuds = null;

      this._build();
    }

    /**
     * Generates an 80-tooth external gear shape matching ne logo 2026.jpeg proportions.
     * Normalized radius scale: 1.0 logo half-width = 4.0 Three.js units.
     * Outer tip = 2.68 (0.670), Root = 2.57 (0.642), Inner rim = 2.42 (0.605)
     */
    _createOuterGearGeometry() {
      const THREE = this.THREE;
      const teeth = 80;
      const rTip = 2.68;
      const rRoot = 2.565;
      const rInner = 2.425;

      const shape = new THREE.Shape();
      const step = (Math.PI * 2) / teeth;

      for (let i = 0; i < teeth; i++) {
        const base = i * step;
        const a0 = base - step * 0.25;
        const a1 = base - step * 0.17;
        const a2 = base + step * 0.17;
        const a3 = base + step * 0.25;
        const a4 = base + step * 0.75;

        const p0x = Math.cos(a0) * rRoot;
        const p0y = Math.sin(a0) * rRoot;
        if (i === 0) {
          shape.moveTo(p0x, p0y);
        } else {
          shape.lineTo(p0x, p0y);
        }
        shape.lineTo(Math.cos(a1) * rTip, Math.sin(a1) * rTip);
        shape.lineTo(Math.cos(a2) * rTip, Math.sin(a2) * rTip);
        shape.lineTo(Math.cos(a3) * rRoot, Math.sin(a3) * rRoot);
        shape.lineTo(Math.cos(a4) * rRoot, Math.sin(a4) * rRoot);
      }
      shape.closePath();

      const hole = new THREE.Path();
      hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
      shape.holes.push(hole);

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: 0.13,
        bevelEnabled: true,
        bevelThickness: 0.022,
        bevelSize: 0.014,
        bevelSegments: 3,
        curveSegments: 96
      });
      geom.center();
      return geom;
    }

    /**
     * Helper to extrude a clean beveled circular ring.
     */
    _createRingGeometry(rInner, rOuter, depth = 0.09, bevelSize = 0.012, segments = 96) {
      const THREE = this.THREE;
      const shape = new THREE.Shape();
      shape.absarc(0, 0, rOuter, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
      shape.holes.push(hole);

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: bevelSize * 1.4,
        bevelSize,
        bevelSegments: 3,
        curveSegments: segments
      });
      geom.center();
      return geom;
    }

    /**
     * Helper to extrude a precision arc segment (used for the inner broken circle).
     */
    _createArcGeometry(rInner, rOuter, startAngle, endAngle, depth = 0.09) {
      const THREE = this.THREE;
      const shape = new THREE.Shape();
      shape.absarc(0, 0, rOuter, startAngle, endAngle, false);
      shape.lineTo(Math.cos(endAngle) * rInner, Math.sin(endAngle) * rInner);
      shape.absarc(0, 0, rInner, endAngle, startAngle, true);
      shape.closePath();

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.01,
        bevelSegments: 2,
        curveSegments: 48
      });
      return geom;
    }

    /**
     * Secondary counter-rotating notched collar visible during Stage 2 mechanical sequence.
     */
    _createNotchedCollar(rInner, rOuter, teethCount = 36) {
      const THREE = this.THREE;
      const shape = new THREE.Shape();
      const step = (Math.PI * 2) / teethCount;
      for (let i = 0; i < teethCount; i++) {
        const a = i * step;
        const aMid = a + step * 0.45;
        const aEnd = a + step * 0.9;
        const rLow = rOuter - 0.045;
        if (i === 0) shape.moveTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
        else shape.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
        shape.lineTo(Math.cos(aMid) * rOuter, Math.sin(aMid) * rOuter);
        shape.lineTo(Math.cos(aMid + step * 0.06) * rLow, Math.sin(aMid + step * 0.06) * rLow);
        shape.lineTo(Math.cos(aEnd) * rLow, Math.sin(aEnd) * rLow);
      }
      shape.closePath();

      const hole = new THREE.Path();
      hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
      shape.holes.push(hole);

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
        curveSegments: 64
      });
      geom.center();
      return geom;
    }

    _build() {
      const THREE = this.THREE;
      const { antiqueGold, champagneGold, obsidianSteel } = this.materials;

      // 1. Recessed Obsidian Steel Stator Backing Disc (adds AO, shadow plane & mechanical weight)
      const backingGeo = new THREE.CylinderGeometry(2.44, 2.48, 0.06, 72);
      backingGeo.rotateX(Math.PI / 2);
      this.backingStator = new THREE.Mesh(backingGeo, obsidianSteel);
      this.backingStator.position.z = -0.09;
      this.backingStator.receiveShadow = true;
      this.group.add(this.backingStator);

      // 2. Primary 80-Tooth Outer Gear Ring (Antique Gold)
      const outerGearGeo = this._createOuterGearGeometry();
      this.outerGear = new THREE.Mesh(outerGearGeo, antiqueGold);
      this.outerGear.castShadow = true;
      this.outerGear.receiveShadow = true;
      this.outerGear.position.z = 0;

      // Inner chamfer lip inside the 80-tooth gear for multi-stepped specular rim
      const chamferLipGeo = this._createRingGeometry(2.365, 2.43, 0.07, 0.01, 96);
      const chamferLip = new THREE.Mesh(chamferLipGeo, champagneGold);
      chamferLip.position.z = 0.025;
      this.outerGear.add(chamferLip);
      this.group.add(this.outerGear);

      // 3. Counter-Rotating Precision Collar Ring (Stage 2 mechanical layer)
      const counterCollarGeo = this._createNotchedCollar(1.48, 1.62, 36);
      this.counterRing = new THREE.Mesh(counterCollarGeo, champagneGold.clone());
      this.counterRing.material.transparent = true;
      this.counterRing.position.z = -0.025;
      this.counterRing.castShadow = true;
      this.counterRing.receiveShadow = true;
      this.group.add(this.counterRing);

      // 4. Complete Inner Circular Bezel Ring (matches frac 0.340–0.354 -> r = 1.36 to 1.42)
      const innerBezelGeo = this._createRingGeometry(1.36, 1.42, 0.09, 0.012, 84);
      this.innerBezelRing = new THREE.Mesh(innerBezelGeo, antiqueGold);
      this.innerBezelRing.position.z = 0.015;
      this.innerBezelRing.castShadow = true;
      this.innerBezelRing.receiveShadow = true;
      this.group.add(this.innerBezelRing);

      // 5. Inner Segmented Twin C-Arcs (matches frac 0.282–0.296 -> r = 1.13 to 1.19, gaps at 0 & PI)
      this.segmentedArcs = new THREE.Group();
      const gapHalfAngle = 0.30; // ~17 deg gap on left & right, matching original logo
      const topArcGeo = this._createArcGeometry(1.13, 1.19, gapHalfAngle, Math.PI - gapHalfAngle, 0.085);
      topArcGeo.translate(0, 0, -0.0425);
      const botArcGeo = this._createArcGeometry(1.13, 1.19, Math.PI + gapHalfAngle, Math.PI * 2 - gapHalfAngle, 0.085);
      botArcGeo.translate(0, 0, -0.0425);

      const topArc = new THREE.Mesh(topArcGeo, champagneGold);
      const botArc = new THREE.Mesh(botArcGeo, champagneGold);
      topArc.castShadow = true;
      botArc.castShadow = true;
      this.segmentedArcs.add(topArc, botArc);
      this.segmentedArcs.position.z = 0.025;
      this.group.add(this.segmentedArcs);

      // 6. Four Symmetric Flanking Gold Dots (matching the 4 circular dots in ne logo 2026.jpeg)
      this.flankingStuds = new THREE.Group();
      const dotR = 1.98;
      const dotAngles = [
        0.16,                 // right-upper (~9 deg)
        -0.16,                // right-lower (~-9 deg)
        Math.PI - 0.16,       // left-upper
        Math.PI + 0.16        // left-lower
      ];
      // Check logo angles: upper dot is ~16 deg above horizontal, lower dot is ~8 deg below horizontal
      const preciseDotAngles = [
        0.24,
        -0.12,
        Math.PI - 0.24,
        Math.PI + 0.12
      ];
      const dotGeo = new THREE.CylinderGeometry(0.085, 0.095, 0.08, 32);
      dotGeo.rotateX(Math.PI / 2);

      preciseDotAngles.forEach((ang) => {
        const stud = new THREE.Mesh(dotGeo, antiqueGold.clone());
        stud.material.transparent = true;
        stud.material.opacity = 0;
        stud.position.set(Math.cos(ang) * dotR, Math.sin(ang) * dotR, 0.03);
        stud.scale.set(0.01, 0.01, 0.01);
        stud.castShadow = true;
        this.flankingStuds.add(stud);
      });
      this.group.add(this.flankingStuds);
    }
  }

  global.NiralaMechanicalGear = MechanicalGear;
})(typeof window !== 'undefined' ? window : this);
