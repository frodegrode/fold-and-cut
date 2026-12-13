import * as THREE from 'three';

/**
 * En enkel men trovärdig sax. Lokalt koordinatsystem:
 * x = klippriktning (spetsarna pekar mot +x), y = upp, z = sidled. Skruven sitter i origo.
 * Bladen ligger i ett lodrätt plan, så att saxen klipper genom en liggande bunt.
 */
export class Scissors {
  readonly root = new THREE.Group();
  private upper = new THREE.Group();
  private lower = new THREE.Group();

  constructor(handleColor = '#c62828') {
    const steel = new THREE.MeshPhysicalMaterial({ color: '#d9dde2', metalness: 1, roughness: 0.22, clearcoat: 0.4 });
    const plastic = new THREE.MeshPhysicalMaterial({ color: handleColor, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    const screwMat = new THREE.MeshStandardMaterial({ color: '#8a8f96', metalness: 1, roughness: 0.35 });

    const blade = (sign: number) => {
      // Bladets profil i xy-planet: rak egg längs y=0, ryggen buktar mot sign*y.
      const s = new THREE.Shape();
      s.moveTo(-0.05, 0);
      s.lineTo(0.62, 0.0);
      s.quadraticCurveTo(0.5, sign * 0.05, 0.18, sign * 0.075);
      s.quadraticCurveTo(0.02, sign * 0.08, -0.05, sign * 0.05);
      s.lineTo(-0.05, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 16 });
      g.translate(0, 0, sign > 0 ? 0.001 : -0.016);
      return new THREE.Mesh(g, steel);
    };
    const handle = (sign: number) => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 14, 40), plastic);
      ring.scale.set(1.25, 0.8, 1);
      ring.position.set(-0.27, sign * 0.1, sign > 0 ? 0.008 : -0.008);
      const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.2, 16), plastic);
      shank.rotation.z = Math.PI / 2 + sign * 0.45;
      shank.position.set(-0.12, sign * 0.045, sign > 0 ? 0.008 : -0.008);
      g.add(ring, shank);
      return g;
    };
    this.upper.add(blade(1), handle(-1));
    this.lower.add(blade(-1), handle(1));
    // Bladen korsar: övre bladets egg är nedåt, undre uppåt
    this.upper.rotation.x = 0;
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.05, 20), screwMat);
    screw.rotation.x = Math.PI / 2;
    this.root.add(this.upper, this.lower, screw);
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.root.visible = false;
  }

  /** Öppning 0 = stängd, 1 = helt öppen. */
  setOpen(t: number) {
    const a = 0.03 + t * 0.32;
    this.upper.rotation.z = a / 2;
    this.lower.rotation.z = -a / 2;
  }
}
