import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  SphereGeometry,
  Object3D,
  type Scene,
  Vector3,
} from 'three';
import { mulberry32, type WorldLayout } from './game/worldLayout';

// All the small details share a handful of draws. Keep litter below the
// walking plane's visual tolerance and tall blades out of the first approach.
export function addUnderstory(scene: Scene, layout: WorldLayout) {
  const random = mulberry32(layout.seed ^ 8045);
  const material = new MeshLambertMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  const meshes: InstancedMesh[] = [];
  const dewMaterial = new MeshPhongMaterial({
    color: 0x9ac3a1,
    specular: 0xffffff,
    shininess: 45,
    transparent: true,
    opacity: 0.73,
    depthWrite: false,
  });
  const selectNearby: ((x: number, z: number, radius: number) => void)[] = [];
  const dummy = new Object3D();
  const colour = new Color();
  const tau = 2 * Math.PI;
  const radial = (a: number, r: number, h: number) =>
    new Vector3(Math.cos(a) * r, h, Math.sin(a) * r);
  const coords: number[] = [],
    colours: number[] = [],
    indices: number[] = [];
  function pt(p: Vector3, hex: number, brightness = 1) {
    const c = colour.setHex(hex).multiplyScalar(brightness);
    colours.push(c.r, c.g, c.b);
    coords.push(p.x, p.y, p.z);
    return coords.length / 3 - 1;
  }
  function quad(a: number, b: number, c: number, d: number) {
    indices.push(a, b, c, a, c, d);
  }

  function scatter(name: string, count: number, size: number, tall = false) {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(coords, 3));
    geo.setAttribute('color', new Float32BufferAttribute(colours, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    coords.length = colours.length = indices.length = 0;
    const mesh = new InstancedMesh(geo, material, count);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = tall;
    let i = 0;
    for (let n = 0; n < count * 4 && i < count; n++) {
      const a = random() * tau;
      const r = Math.sqrt(random()) * (layout.gladeRadius + 2);
      const x = r * Math.sin(a),
        z = r * Math.cos(a);
      const scale = (0.42 + 0.92 * random()) * size;
      if (r < 1.45 || (z < 0 && z > -4 && Math.abs(x - 0.22 * z) < 0.66))
        continue;
      if (
        Math.hypot(x - layout.pupationStem.x, z - layout.pupationStem.z) < 0.85
      )
        continue;
      if (
        layout.plants.some(
          (p) => Math.hypot(x - p.x, z - p.z) < (tall ? 0.87 : 0.33),
        )
      )
        continue;
      if (
        layout.shelters.some(
          (s) => Math.hypot(x - s.x, z - s.z) < (tall ? s.coverRadius : 0.28),
        )
      )
        continue;
      dummy.position.set(x, 0, z);
      dummy.rotation.y = a + random() * tau;
      dummy.scale.set(scale, scale * (0.68 + 0.49 * random()), scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const shade = 0.59 + random() * 0.72;
      mesh.setColorAt(
        i,
        colour.setRGB(shade * (0.75 + 0.45 * random()), shade, shade * 0.96),
      );
      i++;
    }
    mesh.count = i;
    let droplets: InstancedMesh | undefined;
    let drops: Float32Array | undefined;
    if (tall) {
      // Sample a point on the upper half of a blade, using the same instance
      // transform as its tuft. Keep the droplets to a single extra draw.
      const dew = new InstancedMesh(
        new SphereGeometry(1, 6, 4),
        dewMaterial,
        Math.floor(i / 5),
      );
      const attach = new Vector3();
      const other = new Vector3();
      for (let j = 0; j < dew.count; j++) {
        const index = (j % 6) * 7 + 4;
        attach.fromBufferAttribute(geo.getAttribute('position'), index);
        other.fromBufferAttribute(geo.getAttribute('position'), index + 1);
        mesh.getMatrixAt(j * 5, dummy.matrix);
        dummy.position.copy(attach.lerp(other, 0.5)).applyMatrix4(dummy.matrix);
        dummy.scale.setScalar(0.009 + (0.006 * (j % 4)) / 3);
        dummy.updateMatrix();
        dew.setMatrixAt(j, dummy.matrix);
      }
      scene.add(dew);
      meshes.push(dew);
      dew.frustumCulled = false;
      dew.name = 'Dew';
      droplets = dew;
      drops = new Float32Array(dew.instanceMatrix.array);
    }
    // Store the seeded placements once. Compact visible instances only when
    // the player moves a half unit, so we don't submit the whole glade.
    const matrices = mesh.instanceMatrix.array.slice();
    const tints = mesh.instanceColor!.array.slice();
    mesh.frustumCulled = false;
    selectNearby.push((x, z, radius) => {
      const distance = tall ? radius * 1.48 : radius;
      let visible = 0;
      let wet = 0;
      for (let n = 0; n < i; n++) {
        const dx = x - matrices[16 * n + 12],
          dz = z - matrices[16 * n + 14];
        if (dx * dx + dz * dz > distance * distance) continue;
        for (let k = 0; k < 16; k++)
          mesh.instanceMatrix.array[visible * 16 + k] = matrices[n * 16 + k];
        for (let k = 0; k < 3; k++)
          mesh.instanceColor!.array[visible * 3 + k] = tints[n * 3 + k];
        // Keep each drop tied to its source tuft as the view moves.
        if (
          drops &&
          droplets &&
          radius > 6 &&
          n % 5 === 0 &&
          n / 5 < drops.length / 16
        ) {
          const start = (n / 5) * 16;
          droplets.instanceMatrix.array.set(
            drops.subarray(start, start + 16),
            wet++ * 16,
          );
        }
        visible++;
      }
      if (droplets) {
        droplets.visible = wet > 0;
        droplets.count = wet;
        droplets.instanceMatrix.needsUpdate = true;
      }
      mesh.count = visible;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    });
    meshes.push(mesh);
    scene.add(mesh);
  }

  for (let j = 0; j < 6; j++) {
    const a = j * 2.4;
    const width = radial(a + 1.57, 0.015 + 0.022 * random(), 0);
    const h = 0.24 + 0.36 * random();
    const lean = 0.1 + 0.25 * random();
    const shade = j === 2 ? 0xc1b35b : j % 2 ? 0x81aa39 : 0x4c8f39;
    for (let k = 0; k <= 3; k++) {
      const t = k / 3;
      const center = radial(
        a,
        0.04 + lean * t * t,
        h * (1.48 * t - 0.58 * t * t) - 0.008,
      );
      if (k === 3) {
        const tip = pt(center, shade, 1.61);
        indices.push(tip - 2, tip - 1, tip);
      } else {
        const left = pt(
          center.clone().addScaledVector(width, 1 - t),
          shade,
          0.16 + t * 1.45,
        );
        pt(center.addScaledVector(width, t - 1), shade, 0.28 + t * 1.72);
        if (k) quad(left - 2, left - 1, left + 1, left);
      }
    }
  }
  scatter('Woodland grasses', 870, 1, true);

  // Low lobed leaves with a raised central vein and curled margins.
  for (let j = 0; j <= 14; j++) {
    const t = j / 14;
    const span =
      (0.095 + 0.023 * Math.cos(8 * Math.PI * t)) *
        Math.sqrt(Math.sin(Math.PI * t)) +
      0.001;
    const h = 0.006 + 0.02 * t * t + 0.013 * Math.sin(8 * t) ** 2;
    const k = pt(new Vector3(-span, h, 0.47 * t), 0x894320, 0.63 + 0.48 * t);
    pt(new Vector3(0, 0.017 + 0.022 * t * t, 0.47 * t), 0xe6ab51);
    pt(new Vector3(span * 0.91, h + 0.009, 0.47 * t), 0xae6429, 1 - 0.33 * t);
    if (j) {
      quad(k - 3, k, k + 1, k - 2);
      quad(k - 2, k + 1, k + 2, k - 1);
    }
  }
  scatter('Curled leaf litter', 195, 1.04);

  // Scattered grit and a snapped twig with a lighter break.
  for (let j = 0; j < 4; j++) {
    const origin = radial(j * 2.31, 0.09 * j, 0);
    const r = random() * 0.055 + 0.025;
    const top = pt(
      origin.clone().add(new Vector3(0.01, 0.54 * r, 0)),
      0xab9b81,
    );
    for (let k = 0; k < 5; k++) {
      pt(
        origin
          .clone()
          .add(radial((k * tau) / 5, r * (0.7 + 0.5 * random()), -0.004)),
        0x433934,
      );
      indices.push(top, top + 1 + ((k + 1) % 5), top + 1 + k);
    }
  }
  for (let j = 0; j < 4; j++) {
    const center = new Vector3(0.12 * j, 0.018, 0.024 * Math.sin(j * 2) + 0.23);
    for (let k = 0; k < 5; k++) {
      const v = radial((k * tau) / 5, 0.018, 0.016 * Math.sin((k * tau) / 5));
      const here = pt(
        center.clone().add(new Vector3(0, v.y, v.x)),
        j === 3 ? 0xb8864f : 0x633c22,
        1 + v.y * 28,
      );
      const next = k === 4 ? here - 4 : here + 1;
      if (j) quad(here - 5, next - 5, next, here);
    }
  }
  scatter('Pebbles and twigs', 268, 0.98);

  for (let j = 0; j < 13; j++) {
    const a = j * 2.399;
    const p = radial(a, 0.014 * j, 0.003);
    const base = pt(p, 0x253d18);
    pt(p.clone().add(radial(a - 0.66, 0.039, 0.049)), 0x608315);
    pt(p.clone().add(radial(a + 0.66, 0.039, 0.049)), 0x89ac31);
    pt(p.clone().add(radial(a, 0.072, 0.057 + 0.035 * random())), 0xbac740);
    quad(base, base + 1, base + 3, base + 2);
  }
  scatter('Star moss', 650, 1.18);
  let lastX = Infinity,
    lastZ = Infinity,
    lastRadius = -1;
  return {
    focus(x: number, z: number, radius: number) {
      if (Math.hypot(x - lastX, z - lastZ) < 0.5 && radius === lastRadius)
        return;
      lastX = x;
      lastZ = z;
      lastRadius = radius;
      for (const select of selectNearby) select(x, z, radius);
    },
    dispose() {
      for (const mesh of meshes) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.dispose();
      }
      material.dispose();
      dewMaterial.dispose();
    },
  };
}
