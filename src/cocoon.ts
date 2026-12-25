// The Emperor Moth's cocoon: papery, brown and pear-shaped, with a ring of
// stiff spines that let the moth out and keep everything else from getting in.

import {
  Color,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshLambertMaterial,
  Vector2,
} from 'three';

const PALE = new Color(0xe9dcc0);
const SPUN = new Color(0xffffff);

export function buildCocoon() {
  const root = new Group();
  // From the round foot to the neck, which stays open behind the spines.
  const outline = [
    [0.02, -0.52], [0.13, -0.49], [0.215, -0.38], [0.245, -0.22], [0.235, -0.04],
    [0.195, 0.14], [0.145, 0.28], [0.108, 0.38], [0.098, 0.44],
  ].map(([r, y]) => new Vector2(r, y));
  const shell = new LatheGeometry(outline, 18);
  const at = shell.getAttribute('position');
  const colour: number[] = [];
  const ink = new Color();
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const y = at.getY(i);
    const z = at.getZ(i);
    // Rough, as if matted out of coarse thread.
    const rough = 1 + 0.045 * Math.sin(y * 41 + Math.atan2(z, x) * 5) + 0.03 * Math.sin(y * 23 - Math.atan2(z, x) * 3);
    at.setXYZ(i, x * rough, y, z * rough);
    ink.setHex(0x8a6236).lerp(PALE, 0.32 + 0.24 * Math.sin(y * 37 + Math.atan2(z, x) * 6));
    colour.push(ink.r, ink.g, ink.b);
  }
  shell.setAttribute('color', new Float32BufferAttribute(colour, 3));
  shell.computeVertexNormals();
  const silk = new MeshLambertMaterial({
    vertexColors: true,
    side: DoubleSide,
    transparent: true,
    emissive: 0x3a2a14,
    emissiveIntensity: 0.25,
  });
  const body = new Mesh(shell, silk);
  root.add(body);

  const spine = new ConeGeometry(0.013, 0.2, 4);
  spine.translate(0, 0.1, 0);
  const stiff = new MeshLambertMaterial({ color: 0x6b4a28 });
  const spines = Array.from({ length: 16 }, (_, i) => {
    const hinge = new Group();
    hinge.position.y = 0.41;
    hinge.rotation.y = (i / 16) * Math.PI * 2;
    const one = new Mesh(spine, stiff);
    one.position.x = 0.094;
    hinge.add(one);
    root.add(hinge);
    return one;
  });

  function open(hatched: number) {
    // They meet in a point over the neck, and are pushed apart from inside.
    for (const one of spines) one.rotation.z = 0.46 - 0.95 * hatched;
    silk.emissiveIntensity = 0.25 + 0.2 * hatched;
  }
  open(0);

  return {
    root,
    open,
    /** From the first threads (0) to the finished case (1). */
    thicken(progress: number) {
      const spun = Math.min(1, progress * 1.5);
      silk.opacity = 0.35 + 0.65 * spun;
      silk.color.copy(PALE).lerp(SPUN, spun);
      // Once solid it is drawn as a solid, so the snow and the moth sort properly against it.
      silk.transparent = spun < 1;
      for (const one of spines) one.scale.setScalar(Math.max(0.01, Math.min(1, progress * 2 - 0.8)));
    },
    dispose() {
      for (const item of [shell, silk, spine, stiff]) item.dispose();
    },
  };
}
