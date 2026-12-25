import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Frustum,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  Quaternion,
  Sphere,
  InstancedMesh,
  MeshDepthMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  RGBADepthPacking,
  SphereGeometry,
  Object3D,
  type Scene,
  type Texture,
  Vector3,
} from 'three';
import { mulberry32, type WorldLayout } from './game/worldLayout';
import type { AssetManager } from './assets/assetManager';
import { fadeIn, shownOf } from './fadeIn';
import { followSeasons, seasonUniforms } from './seasonShade';

// Sample the same broad pools of light on the soil and everything rooted in it.
export function canopyLight(x: number, z: number) {
  const light =
    Math.sin(1.3 * x - 0.8 * z) -
    Math.sin(2.1 * z + 0.67 * x) +
    0.65 * Math.cos(4 * x - 3 * z) +
    0.58 * Math.sin(3.8 * z + x) +
    0.29 * Math.cos(7 * z + 6 * x);
  return Math.max(0, Math.min(1, light * 0.45 + 0.58));
}

// The ground stays walkable. Press the small vegetation beneath the curved
// body, including when turning. Compare to the trail in 3D so the grass
// springs back as the larva climbs. Shadow and colour passes share this code.
const press = (drop: boolean, stalk: boolean) => `
  #include <begin_vertex>
  // Keep a stalk and all its spikelets on the same side of the trail.
  vec3 sampleAt = ${stalk ? 'instanceMatrix[3].xyz' : '(instanceMatrix * vec4(position, 1.0)).xyz'};
  sampleAt.y = 0.0;
  vec3 delta = sampleAt - back[0];
  float nearest = dot(delta,delta);
  if (nearest < 12.25) {
    for (int i=1; i<6; i++) {
      delta = sampleAt - back[i];
      nearest = min(nearest,dot(delta,delta));
    }
    float spring = mix(.045, 1., smoothstep(.088, .32, nearest));
    ${drop ? 'transformed.y += (spring-1.) * instanceMatrix[3].y / length(instanceMatrix[1].xyz);' : 'transformed.y *= spring;'}
  }
`;

// Bend in world space so neighbouring tufts, dew and shadows move together.
// Use the game camera for the sightline even in the sun's depth pass.
const breeze = `
  vec3 p = (instanceMatrix * vec4(transformed, 1.)).xyz;
  vec2 lane = grassEye.xz - grassTarget.xz;
  float along = clamp(dot(sampleAt.xz - grassTarget.xz, lane) / max(dot(lane, lane), .001), 0., 1.);
  float gap = length(sampleAt.xz - grassTarget.xz - along * lane);
  float clearView = mix(1., smoothstep(.04, .76, gap), .84 * smoothstep(.02, .38, along));
  float h = max(0., p.y);
  float height = (min(h, .19) + max(0., h - .19) * clearView) * (1. - .82 * grassCold);
  float gust = sin(grassTime * 1.46 + dot(p.xz, vec2(.83, .46)));
  float ripple = sin(grassTime * 2.24 - dot(p.xz, vec2(.4, 1.72)));
  vec3 offset = vec3(.058 * gust, 0., .027 * ripple) * height * height;
  offset.y = height - h;
  // The instance axes include non-uniform scale. Project back to local space.
  mat3 axes = mat3(instanceMatrix);
  transformed += (offset * axes) / vec3(dot(axes[0], axes[0]), dot(axes[1], axes[1]), dot(axes[2], axes[2]));
`;

/** The share of each plant's drawing distance over which it fades in. */
const FADE = 0.3;

export function addUnderstory(
  scene: Scene,
  layout: WorldLayout,
  atlas: Texture | null = null,
  assets?: AssetManager,
  /** Seen from far off and at speed, so the grass fades in instead of appearing. */
  open = false,
  /** Short turf or young sedge under an open sky, with no trees near to drop leaves or twigs. */
  ground: 'wood' | 'turf' | 'sedge' = 'wood',
) {
  const turf = ground !== 'wood';
  const wet = ground === 'sedge';
  const random = mulberry32(layout.seed ^ 8045);
  const dapple = (x: number, z: number) => (turf ? 0.72 + 0.28 * canopyLight(x, z) : canopyLight(x, z));
  const material = new MeshLambertMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  const grasses = material.clone();
  const stalks = material.clone();
  const meadow = assets?.instantiate('habitat.meadow');
  function model(name: string): BufferGeometry | undefined {
    const obj = meadow?.getObjectByName(name);
    return obj instanceof Mesh && obj.geometry.hasAttribute('color')
      ? obj.geometry.clone()
      : undefined;
  }
  const cutouts = new MeshPhongMaterial({
    map: atlas,
    vertexColors: true,
    side: DoubleSide,
    alphaTest: 0.49,

    specular: 0x0e0d09,
    shininess: 18,
  });
  // Leaves and moss are cut out of the atlas. Without it they are plain white cards.
  cutouts.visible = atlas !== null;
  const shadow = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  const grassShadow = shadow.clone();
  const grassTime = { value: 0 };
  const grassEye = { value: new Vector3() };
  const grassTarget = { value: new Vector3() };
  const back = Array.from({ length: 6 }, () => new Vector3(0, 100, 0));
  const meshes: InstancedMesh[] = [];
  const dewMaterial = new MeshPhongMaterial({
    color: 0x9ac3a1,
    specular: 0xffffff,
    shininess: 45,
    transparent: true,
    opacity: 0.51,
    depthWrite: false,
  });
  for (const mat of [
    material,
    cutouts,
    shadow,
    dewMaterial,
    grasses,
    stalks,
    grassShadow,
  ]) {
    const moves =
      mat === stalks ||
      mat === grasses ||
      mat === grassShadow ||
      mat === dewMaterial;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.back = { value: back };
      // A drop has its origin on the blade, unlike the other meshes.
      if (moves)
        Object.assign(shader.uniforms, {
          grassTime,
          grassEye,
          grassTarget,
          grassCold: seasonUniforms.uCold,
        });
      const deform =
        press(mat === dewMaterial, mat === stalks) + (moves ? breeze : '');
      shader.vertexShader =
        'uniform vec3 back[6];\n' +
        (moves
          ? 'uniform float grassTime, grassCold; uniform vec3 grassEye, grassTarget;\n'
          : '') +
        shader.vertexShader.replace('#include <begin_vertex>', deform);
      if (turf && mat !== dewMaterial)
        // Thin leaves let the light through, so both sides are lit alike.
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_begin>',
          'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
        );
    };
    mat.customProgramCacheKey = () =>
      (turf ? 'turf-' : '') +
      (mat === stalks
        ? 'stalk'
        : mat === dewMaterial
          ? 'dew'
          : moves
            ? 'grass'
            : 'ground-cover');
  }
  followSeasons(material);
  followSeasons(grasses);
  followSeasons(stalks);
  followSeasons(cutouts);
  if (open) for (const mat of [material, grasses, stalks, cutouts]) fadeIn(mat);
  // Reject whole tufts behind or well outside the camera, allowing for
  // displaced tips, shadows and small camera moves between compactions.
  const frustum = new Frustum();
  const clip = new Matrix4();
  const lastEye = new Vector3();
  const lastTurn = new Quaternion();
  const bounds = new Sphere(new Vector3(), 2);
  let lastFov = -1,
    lastAspect = -1;
  const selectNearby: ((x: number, z: number, radius: number) => void)[] = [];
  const dummy = new Object3D();
  const colour = new Color();
  const tau = 2 * Math.PI;
  const radial = (a: number, r: number, h: number) =>
    new Vector3(Math.cos(a) * r, h, Math.sin(a) * r);
  const coords: number[] = [],
    colours: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  function pt(p: Vector3, hex: number, brightness = 1) {
    const c = colour.setHex(hex).multiplyScalar(brightness);
    colours.push(c.r, c.g, c.b);
    coords.push(p.x, p.y, p.z);
    return coords.length / 3 - 1;
  }
  function quad(a: number, b: number, c: number, d: number) {
    indices.push(a, b, c, a, c, d);
  }

  // Scatter in drifts, with a few colonies framing the starter path. Only
  // the taller clumps need a wide exclusion around the food and shelters.
  type Kind =
    | 'grass'
    | 'litter'
    | 'wood'
    | 'moss'
    | 'spores'
    | 'spring'
    | 'ear'
    | 'panicle';
  const banks = [
    [-1.08, 0.73],
    [1.24, 0.36],
    [-1.8, -2.6],
    [0.73, -1.89],
    [-0.73, 2.15],
    [2.6, -0.75],
  ];
  for (let i = 0; i < 162; i++) {
    const a = random() * tau;
    const r = Math.sqrt(random()) * (layout.gladeRadius + 1);
    banks.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  const tuft = model('ArchingTuft');
  const ear = model('NoddingEar');
  const panicle = model('OpenPanicle');
  const meadowRandom = mulberry32(layout.seed ^ 0x5092);
  type Stem = { x: number; z: number; height: number; tuftIndex: number };
  const stems = { ear: [] as Stem[], panicle: [] as Stem[] };
  const innerCount = 385;
  const fringeCount = 360;

  function leaveOut() {
    coords.length = colours.length = indices.length = uv.length = 0;
  }

  function scatter(
    name: string,
    kind: Kind,
    count: number,
    size: number,
    range = 1,
    authored?: BufferGeometry,
  ) {
    const seedHead = kind === 'ear' || kind === 'panicle';
    const tall = kind === 'grass' || kind === 'spring' || seedHead;
    const geo = authored ?? new BufferGeometry();
    if (!authored) {
      geo.setAttribute('position', new Float32BufferAttribute(coords, 3));
      geo.setAttribute('color', new Float32BufferAttribute(colours, 3));
      if (uv.length) geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      if (turf) {
        // Lit as one soft surface with the ground, or a low moon would leave each blade black.
        const { position, normal } = geo.attributes;
        for (let i = 0; i < position.count; i++) {
          const up = new Vector3(position.getX(i) * 0.9, 1, position.getZ(i) * 0.9).normalize();
          normal.setXYZ(i, up.x, up.y, up.z);
        }
      }
    }
    const mesh = new InstancedMesh(
      geo,
      seedHead ? stalks : tall ? grasses : uv.length ? cutouts : material,
      count,
    );
    leaveOut();
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = kind === 'grass' || kind === 'wood';
    if (mesh.castShadow) mesh.customDepthMaterial = tall ? grassShadow : shadow;
    let i = 0;
    const heads = seedHead ? stems[kind] : null;
    if (heads) {
      for (const root of heads) {
        dummy.position.set(root.x, 0, root.z);
        dummy.rotation.y = meadowRandom() * tau;
        const height = root.height * (0.83 + 0.36 * meadowRandom());
        dummy.scale.set(0.82 + meadowRandom() * 0.34, height, 0.93);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        colour.setRGB(
          0.92 + 0.31 * meadowRandom(),
          1,
          0.76 + 0.34 * meadowRandom(),
        );
        mesh.setColorAt(
          i++,
          colour.multiplyScalar(0.77 + 0.49 * dapple(root.x, root.z)),
        );
      }
    } else {
      for (let n = 0; n < count * 6 && i < count; n++) {
        const a = random() * tau;
        const bank = banks[n % banks.length];
        const colony = kind === 'moss' || kind === 'spores';
        const grouped = colony || (random() < 0.58 && !(turf && kind === 'grass'));
        const r = grouped
          ? 0.65 * random() ** 0.68 + (colony ? 0 : 0.47)
          : Math.sqrt(random()) * (layout.gladeRadius + 2);
        // A broken fringe of taller grasses runs into the feet of the hedge.
        const fringe = kind === 'spring' && i >= innerCount;
        const distance = fringe ? layout.gladeRadius - 2.5 + 5.5 * random() : r;
        const x = distance * Math.sin(a) + (grouped && !fringe ? bank[0] : 0);
        const z = distance * Math.cos(a) + (grouped && !fringe ? bank[1] : 0);
        const scale = (0.55 + 0.74 * random()) * size;
        if (kind === 'spring' && Math.hypot(x, z) < 4.7) continue;
        // Leave a winding gap to the first host and clear the spawn trail.
        if (
          !(turf && kind === 'grass') &&
          z > -4 &&
          z < 2.8 &&
          Math.abs(x - (z < 0 ? 0.23 * z : 0.09)) <
            (tall || colony ? 0.7 : 0.42)
        )
          continue;
        if (
          Math.hypot(x - layout.pupationStem.x, z - layout.pupationStem.z) <
          0.88
        )
          continue;
        if (
          layout.plants.some(
            (p) =>
              Math.hypot(x - p.x, z - p.z) < (tall || colony ? 0.86 : 0.42),
          )
        )
          continue;
        if (
          layout.shelters.some(
            (s) => Math.hypot(x - s.x, z - s.z) < (tall ? s.coverRadius : 0.4),
          )
        )
          continue;

        if (layout.pools.some((pool) => Math.hypot(x - pool.x, z - pool.z) < pool.radius + (tall ? 0.42 : 0.6)))
          continue;

        if (kind === 'spring' && tuft) {
          const edge = Math.hypot(x, z) > layout.gladeRadius - 3;
          const open = meadowRandom() < 0.38;
          if (meadowRandom() < (edge ? 0.68 : 0.29)) {
            // Let both stems share the tuft's placement and culling threshold.
            const group = open ? stems.panicle : stems.ear;
            const height = (0.53 + 0.38 * scale) * (edge ? 1.08 : 0.88);
            group.push({ x, z, height, tuftIndex: i });
            if (meadowRandom() < 0.35)
              group.push({ x, z, height: height * 0.83, tuftIndex: i });
          }
        }
        dummy.position.set(x, 0, z);
        dummy.rotation.y = a + random() * tau;
        dummy.scale.set(scale, scale * (0.69 + 0.46 * random()), scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        const shade =
          (0.78 + 0.48 * random()) * (0.44 + 0.67 * dapple(x, z));
        if (kind === 'litter') {
          const dry = random();
          colour.setRGB(
            0.36 + 0.73 * dry,
            0.41 + 0.67 * dry,
            0.52 + 0.59 * random(),
          );
        } else if (turf && colony) {
          // Dry moss of open ground, more gold than green. In the fen it is the brightest thing there.
          if (wet) colour.setRGB(1.05 + 0.4 * random(), 1.55, 0.5 + 0.3 * random());
          else colour.setRGB(1.2 + 0.4 * random(), 1.3, 0.85 + 0.3 * random());
        } else {
          colour.setRGB(0.72 + 0.51 * random(), 1, 0.86 + 0.3 * random());
        }
        mesh.setColorAt(i, colour.multiplyScalar(shade));
        i++;
      }
    }
    mesh.count = i;
    let droplets: InstancedMesh | undefined;
    let drops: Float32Array | undefined;
    if (kind === 'grass') {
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
        dummy.scale.setScalar(0.008 + (0.006 * (j % 4)) / 3);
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
    const shown = open ? shownOf(mesh) : null;
    selectNearby.push((x, z, radius) => {
      const distance = radius * range;
      // Thin the far edge of each layer across a band rather than
      // revealing whole colonies at once as the camera advances.
      let visible = 0;
      let wet = 0;
      for (let n = 0; n < i; n++) {
        const dx = x - matrices[16 * n + 12],
          dz = z - matrices[16 * n + 14];
        const source = heads ? heads[n].tuftIndex : n;
        const limit = distance * (0.66 + ((source * 61) % 101) * 0.0044);
        const away = dx * dx + dz * dz;
        if (away > limit * limit) continue;
        if (lastFov > 0) {
          bounds.center.set(
            x - dx,
            seedHead || kind === 'spring' ? 1 : 0.23,
            z - dz,
          );
          if (!frustum.intersectsSphere(bounds)) continue;
        }
        if (shown) shown.array[visible] = Math.min(1, (limit - Math.sqrt(away)) / (limit * FADE));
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
      if (shown) shown.needsUpdate = true;
    });
    meshes.push(mesh);
    scene.add(mesh);
  }

  // Turf is finer, shorter and thicker, with more dry blades in it.
  for (let j = 0; j < (turf ? 15 : 6); j++) {
    const a = j * 2.4;
    const width = radial(a + 1.57, wet ? 0.008 + 0.009 * random() : turf ? 0.006 + 0.006 * random() : 0.007 + 0.01 * random(), 0);
    const h = wet ? 0.12 + 0.34 * random() : turf ? 0.1 + 0.26 * random() : 0.23 + 0.34 * random();
    const lean = turf ? 0.16 + 0.26 * random() : 0.12 + 0.29 * random();
    const foot = turf ? 0.03 + 0.17 * random() : 0.025;
    const shade = wet
      ? [0x7fa844, 0x5f9238, 0xb7b562, 0x8fb94c, 0x54803a][j % 5]
      : turf
      ? [0x8ea353, 0x74923f, 0xbdb06c, 0x82994c, 0x6a8a45][j % 5]
      : j === 2 ? 0xb1a955 : j % 2 ? 0x8db647 : 0x62953c;
    for (let k = 0; k <= 3; k++) {
      const t = k / 3;
      const center = radial(
        a,
        foot + lean * t * t,
        h * (1.87 * t - (j % 3 === 0 ? 1.46 : 0.94) * t * t) - 0.008,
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
  if (turf) scatter(wet ? 'Young sedge' : 'Short turf', 'grass', wet ? 2900 : 3600, 0.96, 1.32);
  else scatter('Woodland grasses', 'grass', 1040, 0.96, 1.32);

  // Curl two leaf blades independently. The outer edges lift and the
  // pointed blade twists across the lobed one. Both share the vein atlas.
  for (let j = 0; j < 2; j++) {
    const angle = j * 1.12 - 0.48;
    const along = radial(angle, 1, 0),
      side = radial(angle + Math.PI / 2, 1, 0);
    for (let row = 0; row <= 5; row++) {
      const t = row / 5;
      for (let k = 0; k <= 4; k++) {
        const s = k / 2 - 1;
        const p = along.clone().multiplyScalar((t - 0.46) * (j ? 0.68 : 0.55));
        p.addScaledVector(
          side,
          0.219 * s + 0.052 * Math.sin(5 * t + j) + 0.102 * j,
        );
        p.y =
          0.009 +
          0.009 * j +
          0.115 * s * s * (0.55 + 0.45 * Math.sin(5 * t + j)) +
          0.071 * t ** 5 +
          0.013 * Math.cos(12 * t + s * 3);
        const i = pt(p, j ? 0xa3a3ae : 0xfff9df, 0.8 + 0.23 * s + 0.29 * t);
        uv.push(0.5 * j + 0.011 + (0.478 * k) / 4, 0.506 + 0.488 * t);
        if (row && k) quad(i - 6, i - 1, i, i - 5);
      }
    }
  }
  if (turf) leaveOut();
  else scatter('Curled leaf litter', 'litter', 670, 1.12, 0.88);

  // Cracked twig, a tapering fork and a fan of copper-coloured needles.
  function branch(path: Vector3[], r: number, bark: number, tip: number) {
    const axis = path[path.length - 1].clone().sub(path[0]).normalize();
    const across = axis
      .clone()
      .cross(new Vector3(0, 1, 0))
      .normalize();
    const normal = across.clone().cross(axis);
    path.forEach((p, j) => {
      const t = j / (path.length - 1);
      const radius = r * (1 - 0.57 * t);
      for (let k = 0; k < 5; k++) {
        const a = (tau * k) / 5;
        const v = p.clone().addScaledVector(across, radius * Math.cos(a));
        v.addScaledVector(normal, radius * Math.sin(a));
        const i = pt(
          v,
          t === 1 ? tip : bark,
          (0.76 + 0.34 * Math.sin(a)) * (1 + 0.1 * Math.cos(j * 13 + k)),
        );
        if (j) {
          const next = k === 4 ? i - 4 : i + 1;
          quad(i - 5, next - 5, next, i);
          if (t === 1 && k > 1) indices.push(i - k, i - 1, i);
        }
      }
    });
  }
  const fork = new Vector3(0.09, 0.022, -0.014);
  branch(
    [
      new Vector3(-0.52, 0.018, -0.006),
      new Vector3(-0.21, 0.035, 0.03),
      fork,
      new Vector3(0.27, 0.035, -0.094),
      new Vector3(0.44, 0.021, -0.082),
    ],
    0.032,
    0x614232,
    0xc08c4d,
  );
  branch(
    [fork, new Vector3(0.16, 0.044, 0.062), new Vector3(0.33, 0.048, 0.097)],
    0.016,
    0x65462f,
    0xad8549,
  );
  for (let n = 0; n < 7; n++) {
    const a = 2.4 * n;
    const root = radial(a, 0.15 + random() * 0.25, 0.006);
    const i = pt(root, 0x633729);
    pt(root.clone().add(radial(a + 1.57, 0.013, 0.002)), 0xbe7a41);
    pt(root.clone().add(radial(a + 0.86, 0.214, 0.032)), 0xcf9357);
    pt(root.clone().add(radial(a + 0.87, 0.226, 0.036)), 0xaa6833);
    pt(root.clone().add(radial(a + 0.75, 0.39, 0.006)), 0x8f5926);
    quad(i, i + 1, i + 2, i + 3);
    indices.push(i + 2, i + 3, i + 4);
  }
  if (turf) leaveOut();
  else scatter('Forked wood and needles', 'wood', 290, 0.97, 0.84);

  // Non-planar, intersecting sprays in a low dome. The forward lean of
  // outer sprays gives a continuous silhouette even when seen from above.
  for (let j = 0; j < 7; j++) {
    const a = j * 2.4;
    const tall = j % 3 === 0;
    const h = tall ? 0.355 : 0.248;
    const width = tall ? 0.26 : 0.32;
    const base = radial(a, 0.049 * j, -0.012);
    const tangent = radial(a + 1.57, width, 0);
    for (let k = 0; k <= 2; k++) {
      const t = k / 2;
      for (let s = -1; s <= 1; s++) {
        const p = base.clone().addScaledVector(tangent, s * (0.82 + 0.3 * t));
        p.add(
          radial(
            a,
            0.024 * j * t * t + 0.051 * (1 - s * s),
            h * t * (1.13 - 0.045 * j - 0.15 * s * s),
          ),
        );
        const i = pt(p, 0xffffff, 0.45 + 0.78 * t);
        uv.push((tall ? 0.5 : 0) + 0.014 + 0.236 * (s + 1), 0.01 + 0.476 * t);
        if (k && s > -1) quad(i - 4, i - 3, i, i - 1);
      }
    }
  }
  scatter('Moss colonies', 'moss', wet ? 620 : turf ? 330 : 1020, turf ? 0.62 : 0.95, 1.04);

  // A few slender capsule stalks interrupt the edge of the moss cushions.
  for (let j = 0; j < 3; j++) {
    const a = j * 2.4;
    const h = 0.26 + 0.2 * random();
    const end = radial(a, 0.15, h);
    branch(
      [radial(a, 0.1, 0), radial(a, 0.115, 0.63 * h), end],
      0.0045,
      0x98501b,
      0xcfa343,
    );
    branch(
      [
        end,
        end.clone().add(radial(a, 0.026, 0.034)),
        end.clone().add(radial(a, 0.066, 0.039)),
      ],
      0.012,
      0xc5a14e,
      0x9d702a,
    );
  }
  if (turf) leaveOut();
  else scatter('Moss capsules', 'spores', 132, 0.94, 0.68);

  // Keep the fallback and its random draws so placements match with or
  // without the meadow asset.
  for (let j = 0; j < 7; j++) {
    const a = j * 2.4;
    const reach = 0.31 + 0.35 * random();
    const h = 0.25 + 0.33 * random();
    const width = 0.043 + 0.032 * random();
    if (tuft) continue;
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      const mid = radial(
        a + 0.19 * t,
        0.026 + reach * t ** 1.33,
        h * Math.sin(t * 2.31) - 0.014,
      );
      const edge = radial(
        a + 1.57 + 0.39 * t,
        width * (0.05 + Math.sin(Math.PI * t) ** 0.72),
        0.019 * Math.sin(t * 4 + j),
      );
      const tint = j % 2 ? 0x668539 : 0x537838;
      const i = pt(mid.clone().sub(edge), tint, 0.22 + 0.73 * t);
      pt(mid.add(edge), tint, 0.43 + 0.83 * t);
      if (k) quad(i - 2, i - 1, i + 1, i);
    }
  }
  scatter(
    'Spring ground foliage',
    'spring',
    innerCount + (tuft ? fringeCount : 0),
    1.04,
    1.87,
    tuft,
  );
  if (ear && stems.ear.length)
    scatter('Nodding ears', 'ear', stems.ear.length, 1, 1.87, ear);
  if (panicle && stems.panicle.length)
    scatter('Open panicles', 'panicle', stems.panicle.length, 1, 1.87, panicle);

  // The rootlets stay below proleg height outside each solid fern crown.
  // Build once per layout, independent of how the fronds sway above them.
  for (let j = 0; j < 8; j++) {
    const a = j * 2.4;
    const reach = 0.4 + 0.26 * random();
    const mid = radial(a + 0.14, reach * 0.52, 0.003);
    branch(
      [
        radial(a, 0.055, 0.068),
        radial(a - 0.07, 0.15, 0.016),
        mid,
        radial(a - 0.08, reach * 0.77, 0.006),
        radial(a + 0.04, reach, -0.024),
      ],
      0.036,
      0x62482f,
      0x392819,
    );
    if (j % 2 === 0)
      branch(
        [
          mid,
          radial(a + 0.38, reach * 0.66, 0.006),
          radial(a + 0.46, reach * 0.8, -0.015),
        ],
        0.017,
        0x80613a,
        0x543829,
      );
  }
  const roots = new BufferGeometry();
  roots.setAttribute('position', new Float32BufferAttribute(coords, 3));
  roots.setAttribute('color', new Float32BufferAttribute(colours, 3));
  roots.setIndex(indices);
  roots.computeVertexNormals();
  const ferns = layout.shelters.filter((s) => s.kind === 'fern');
  const rootMesh = new InstancedMesh(roots, material, ferns.length);
  rootMesh.name = 'Fern rootlets';
  rootMesh.receiveShadow = true;
  dummy.scale.setScalar(1);
  ferns.forEach((fern, i) => {
    dummy.position.set(fern.x, 0, fern.z);
    dummy.rotation.y = fern.rotation;
    dummy.updateMatrix();
    rootMesh.setMatrixAt(i, dummy.matrix);
  });
  if (open) shownOf(rootMesh);
  scene.add(rootMesh);
  meshes.push(rootMesh);

  let lastX = Infinity,
    lastZ = Infinity,
    lastRadius = -1;
  return {
    setAtlas(texture: Texture) {
      cutouts.map = texture;
      cutouts.visible = true;
      cutouts.needsUpdate = true;
    },
    /** Tints every plant alike, for the cool cast of a moonlit night. */
    setCast(cast: Color) {
      material.color.copy(cast);
      cutouts.color.copy(cast);
      grasses.color.copy(cast);
      stalks.color.copy(cast);
    },
    focus(
      x: number,
      z: number,
      radius: number,
      trail?: readonly Vector3[],
      camera?: PerspectiveCamera,
      time = 0,
    ) {
      grassTime.value = time;
      grassTarget.value.set(x, 0, z);
      grassEye.value.copy(camera?.position ?? grassTarget.value);
      for (let i = 0; i < back.length; i++) {
        if (trail?.[i]) back[i].copy(trail[i]);
        else back[i].set(0, 100, 0);
      }
      const changed = camera
        ? camera.fov !== lastFov ||
          camera.aspect !== lastAspect ||
          lastEye.distanceToSquared(camera.position) > 0.16 ||
          Math.abs(lastTurn.dot(camera.quaternion)) < 0.9998
        : lastFov > 0;
      if (
        !changed &&
        Math.hypot(x - lastX, z - lastZ) < 0.5 &&
        radius === lastRadius
      )
        return;
      lastFov = camera?.fov ?? -1;
      if (camera) {
        lastAspect = camera.aspect;
        lastTurn.copy(camera.quaternion);
        lastEye.copy(camera.position);
        camera.updateMatrixWorld();
        frustum.setFromProjectionMatrix(
          clip.multiplyMatrices(
            camera.projectionMatrix,
            camera.matrixWorldInverse,
          ),
        );
      }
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
      grasses.dispose();
      stalks.dispose();
      grassShadow.dispose();
      cutouts.dispose();
      shadow.dispose();
      dewMaterial.dispose();
    },
  };
}
