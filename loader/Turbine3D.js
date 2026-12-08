/**
 * Turbine3D - Reusable 3D Swept 5-Blade Turbine Wheel Component
 * Faithfully models the central turbine impeller of the Nirala Engineers logo:
 * hollow central hub ring + 5 swept double-contoured blades with hollow windows
 * and beveled metallic antique/champagne gold extrusion.
 */
(function (global) {
  'use strict';

  class Turbine3D {
    constructor(THREE, materials) {
      this.THREE = THREE;
      this.materials = materials;
      this.group = new THREE.Group();
      this.group.name = 'Turbine3DWheel';
      this.wheelGroup = new THREE.Group();
      this.group.add(this.wheelGroup);

      this._build();
    }

    /**
     * Builds a single swept, windowed turbine blade matching the exact curved
     * spoke+shroud outline in ne logo 2026.jpeg, rotated 5x around Z.
     */
    _createBladeGeometry() {
      const THREE = this.THREE;
      const rHub = 0.36;
      const rOuter = 1.075;
      const rWindowInner = 0.455;
      const rWindowOuter = 0.965;

      // Swept curve helper: returns {x, y} along an S-curved blade spine
      const polar = (r, theta) => new THREE.Vector2(Math.cos(theta) * r, Math.sin(theta) * r);

      // Outer contour of one swept blade + outer rim arc segment
      // Notice in the original logo: each blade curves clockwise as it moves outward,
      // with a wide curved outer rim spanning ~54 degrees.
      const shape = new THREE.Shape();
      const leadInner = -0.15;
      const leadMid = -0.12;
      const leadOuter = -0.32;

      const trailInner = 0.24;
      const trailMid = 0.40;
      const trailOuter = 0.48;

      const pStart = polar(rHub, leadInner);
      shape.moveTo(pStart.x, pStart.y);

      // Leading curved edge (hub -> outer shroud)
      const c1 = polar(0.62, leadMid);
      const c2 = polar(0.84, -0.22);
      const pLeadTip = polar(rOuter, leadOuter);
      shape.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, pLeadTip.x, pLeadTip.y);

      // Outer circular shroud arc
      shape.absarc(0, 0, rOuter, leadOuter, trailOuter, false);

      // Trailing curved edge (outer shroud -> hub)
      const c3 = polar(0.86, trailOuter - 0.05);
      const c4 = polar(0.62, trailMid);
      const pTrailHub = polar(rHub, trailInner);
      shape.bezierCurveTo(c3.x, c3.y, c4.x, c4.y, pTrailHub.x, pTrailHub.y);

      // Close back along hub rim
      shape.absarc(0, 0, rHub, trailInner, leadInner, true);
      shape.closePath();

      // Hollow cutout window inside the blade (creates the signature outlined impeller look)
      const hole = new THREE.Path();
      const wLeadInner = -0.05;
      const wLeadOuter = -0.20;
      const wTrailInner = 0.13;
      const wTrailOuter = 0.37;

      const hw0 = polar(rWindowInner, wLeadInner);
      hole.moveTo(hw0.x, hw0.y);
      hole.bezierCurveTo(
        polar(0.65, -0.03).x, polar(0.65, -0.03).y,
        polar(0.82, -0.13).x, polar(0.82, -0.13).y,
        polar(rWindowOuter, wLeadOuter).x, polar(rWindowOuter, wLeadOuter).y
      );
      hole.absarc(0, 0, rWindowOuter, wLeadOuter, wTrailOuter, false);
      hole.bezierCurveTo(
        polar(0.80, 0.33).x, polar(0.80, 0.33).y,
        polar(0.63, 0.27).x, polar(0.63, 0.27).y,
        polar(rWindowInner, wTrailInner).x, polar(rWindowInner, wTrailInner).y
      );
      hole.absarc(0, 0, rWindowInner, wTrailInner, wLeadInner, true);
      hole.closePath();

      shape.holes.push(hole);

      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.013,
        bevelSegments: 3,
        curveSegments: 36
      });
      geom.center();
      // Keep origin at (0,0,0) radial center instead of bounding-box center
      // So compute offset only along Z:
      return this._createCenteredBladeGeometry(shape);
    }

    _createCenteredBladeGeometry(shape) {
      const THREE = this.THREE;
      const depth = 0.11;
      const geom = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.013,
        bevelSegments: 3,
        curveSegments: 36
      });
      // Translate only along Z so radial (0,0) rotation axis stays exact
      geom.translate(0, 0, -depth / 2);
      return geom;
    }

    _build() {
      const THREE = this.THREE;
      const { antiqueGold, champagneGold, obsidianSteel } = this.materials;

      // 1. Central Hollow Hub Ring (matches frac 0.063–0.098 -> r = 0.25 to 0.39)
      const hubShape = new THREE.Shape();
      hubShape.absarc(0, 0, 0.39, 0, Math.PI * 2, false);
      const hubHole = new THREE.Path();
      hubHole.absarc(0, 0, 0.245, 0, Math.PI * 2, true);
      hubShape.holes.push(hubHole);

      const hubDepth = 0.15;
      const hubGeo = new THREE.ExtrudeGeometry(hubShape, {
        depth: hubDepth,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.015,
        bevelSegments: 3,
        curveSegments: 64
      });
      hubGeo.translate(0, 0, -hubDepth / 2);

      const hubMesh = new THREE.Mesh(hubGeo, champagneGold);
      hubMesh.castShadow = true;
      hubMesh.receiveShadow = true;
      this.wheelGroup.add(hubMesh);

      // 2. Five Swept Windowed Turbine Blades (72° apart, aligned to top-center orientation of logo)
      const bladeGeo = this._createBladeGeometry();
      const baseOffset = 0.34; // aligns top blade cleanly to ne logo 2026.jpeg orientation

      for (let i = 0; i < 5; i++) {
        const bladeMesh = new THREE.Mesh(bladeGeo, antiqueGold);
        bladeMesh.rotation.z = baseOffset + (i * Math.PI * 2) / 5;
        bladeMesh.castShadow = true;
        bladeMesh.receiveShadow = true;
        this.wheelGroup.add(bladeMesh);
      }

      // 3. Recessed Precision Shaft Collar behind Hub (adds industrial depth)
      const collarGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.1, 40);
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, obsidianSteel);
      collar.position.z = -0.04;
      this.wheelGroup.add(collar);
    }
  }

  global.NiralaTurbine3D = Turbine3D;
})(typeof window !== 'undefined' ? window : this);
