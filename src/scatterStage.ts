// Draws a female scattering her eggs: a reddish haze of flower heads over each
// patch of the right grass, a faint mark where an egg let go now would land, the
// eggs on their way down, and what becomes of each one.

import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  RingGeometry,
  type Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
} from 'three';
import type { FlightEvent, FlightSimulation } from './game/flight';
import type { ScatterState } from './game/scatter';
import { mulberry32 } from './game/worldLayout';

/** Bunches of flower heads for each square unit of a patch. */
const BUNCHES = 1;
const RED = new Color(0xc4837c);
/** A patch with all its eggs goes quiet, the colour of seeding grass. */
const SOWN = new Color(0xd9d8ae);
const TINT = 0.42;
const SOFT = 0.7;

const EGG_SIZE = 0.115;
/** Greenish as they leave her, and white soon afterwards. */
const FRESH = new Color(0xdcecb4);
const WHITE = new Color(0xfffdf4);
const DULL = new Color(0x8d8468);
const WHITEN_TIME = 7;
/** A lost egg slips away between the stems. */
const LOST_TIME = 1.1;
/** Room for lost ones and those in the air, besides all the ones that count. */
const SPARE_EGGS = 14;

const PUFFS = 6;
const PUFF = {
  counted: { colour: new Color(0xfff2b8), size: 1.9, time: 0.85, strength: 1 },
  sown: { colour: new Color(0xe9e4cd), size: 0.9, time: 0.6, strength: 0.6 },
  lost: { colour: new Color(0x5a4f3c), size: 0.75, time: 0.6, strength: 0.75 },
};

export interface ScatterVisual {
  update(dt: number, time: number, sim: FlightSimulation, events: readonly FlightEvent[]): void;
  /** From not there at all (0) to in full flower (1). */
  show(amount: number): void;
  dispose(): void;
}

export function createScatterVisual(
  scene: Scene,
  scatter: ScatterState,
  eggsToLay: number,
): ScatterVisual {
  const root = new Group();
  scene.add(root);
  const haze = createHaze(root, scatter);
  const eggs = createFallingEggs(root, eggsToLay + SPARE_EGGS);
  const puffs = createPuffs(root);
  const mark = createMark(root);

  return {
    update(dt, time, sim, events) {
      for (const event of events) {
        if (event.type !== 'egg_landed') continue;
        eggs.settle(event.x, event.z, event.where === 'counted');
        puffs.start(event.x, event.z, PUFF[event.where]);
      }
      haze.update(dt, time);
      eggs.update(dt, scatter);
      puffs.update(dt);
      const { mode } = sim.butterfly;
      const aiming =
        sim.phase === 'flying' && (mode === 'flying' || (mode === 'perched' && scatter.over !== null));
      mark.update(dt, time, aiming ? scatter : null);
    },
    show(amount) {
      root.visible = amount > 0;
      haze.show(amount);
    },
    dispose() {
      scene.remove(root);
      for (const part of [haze, eggs, puffs, mark]) part.dispose();
    },
  };
}

/** The flower heads, and a blush on the ground beneath them that shows from far off. */
function createHaze(root: Group, { patches, perPatch, breeze }: ScatterState) {
  const rand = mulberry32(4127);
  const bunches = patches.map((patch) => Math.round(BUNCHES * Math.PI * patch.radius ** 2));
  const geo = headsGeometry();
  const map = paintHeads();
  const wind = { uTime: { value: 0 }, uBreeze: { value: new Vector2() } };
  const mat = new MeshLambertMaterial({
    map,
    transparent: true,
    opacity: SOFT,
    alphaTest: 0.03,
    depthWrite: false,
  });
  bendWith(mat, wind);
  const total = bunches.reduce((sum, n) => sum + n, 0);
  const heads = new InstancedMesh(geo, mat, total);
  const blush = paintBlush();
  const groundGeo = new CircleGeometry(1, 28);
  const groundMat = new MeshBasicMaterial({
    map: blush,
    transparent: true,
    opacity: TINT,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const ground = new InstancedMesh(groundGeo, groundMat, patches.length);
  // One copy of each for the whole of the downs, so neither has a middle to judge by.
  heads.frustumCulled = ground.frustumCulled = false;

  const dummy = new Object3D();
  const colour = new Color();
  const shades: number[] = [];
  let next = 0;
  const starts = patches.map((patch, i) => {
    const start = next;
    for (let j = 0; j < bunches[i]; j++) {
      // Thickest in the middle, thinning out towards the edge.
      const angle = j * 2.39996 + rand() * 0.8;
      const out = patch.radius * Math.sqrt((j + 0.5) / bunches[i]) * (0.9 + 0.12 * rand());
      dummy.position.set(patch.x + Math.cos(angle) * out, 0, patch.z + Math.sin(angle) * out);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      const size = 0.8 + 0.4 * rand();
      dummy.scale.set(size, size * (1.12 - 0.3 * (out / patch.radius) ** 2), size);
      dummy.updateMatrix();
      heads.setMatrixAt(next++, dummy.matrix);
      shades.push(0.86 + 0.28 * rand());
    }
    dummy.position.set(patch.x, 0.012, patch.z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.setScalar(patch.radius * 1.12);
    dummy.updateMatrix();
    ground.setMatrixAt(i, dummy.matrix);
    return start;
  });
  /** How far each has turned from red to pale, and how far it has been drawn. */
  const turned = patches.map(() => 0);
  function paint(i: number) {
    colour.lerpColors(RED, SOWN, turned[i]);
    ground.setColorAt(i, colour);
    for (let j = 0; j < bunches[i]; j++) {
      const at = starts[i] + j;
      heads.setColorAt(at, colour.lerpColors(RED, SOWN, turned[i]).multiplyScalar(shades[at]));
    }
    if (ground.instanceColor) ground.instanceColor.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  }
  patches.forEach((_, i) => paint(i));
  root.add(ground, heads);

  return {
    update(dt: number, time: number) {
      wind.uTime.value = time;
      wind.uBreeze.value.set(breeze.x, breeze.z);
      patches.forEach((patch, i) => {
        if (patch.eggs < perPatch || turned[i] === 1) return;
        turned[i] = Math.min(1, turned[i] + dt / 1.4);
        paint(i);
      });
    },
    show(amount: number) {
      mat.opacity = SOFT * amount;
      groundMat.opacity = TINT * amount;
    },
    dispose() {
      for (const item of [geo, map, mat, heads, blush, groundGeo, groundMat, ground]) item.dispose();
    },
  };
}

/** Two crossed cards, lit from above like the grass around them, whichever side is seen. */
function headsGeometry() {
  const at: number[] = [];
  const uv: number[] = [];
  const up: number[] = [];
  const index: number[] = [];
  for (const [x, z] of [[0.85, 0], [0, 0.85]]) {
    const n = at.length / 3;
    at.push(-x, 0.4, -z, x, 0.4, z, x, 1.8, z, -x, 1.8, -z);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let i = 0; i < 4; i++) up.push(0, 1, 0);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3, n + 2, n + 1, n, n + 3, n + 2, n);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(at, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new Float32BufferAttribute(up, 3));
  geo.setIndex(index);
  return geo;
}

/** Feathery flower heads on stems too fine to see lower down. Pale, so that they can be tinted. */
function paintHeads(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the grass heads');
  const rand = mulberry32(88);
  for (let i = 0; i < 11; i++) {
    const foot = size * (0.3 + 0.4 * rand());
    const topX = size * (0.09 + 0.82 * ((i + rand()) / 13));
    const topY = size * (0.05 + 0.34 * rand());
    const stem = ctx.createLinearGradient(0, topY, 0, size);
    stem.addColorStop(0, 'rgba(240,226,206,0.95)');
    stem.addColorStop(0.55, 'rgba(214,214,180,0.4)');
    stem.addColorStop(1, 'rgba(200,210,170,0)');
    ctx.strokeStyle = stem;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(foot, size);
    ctx.quadraticCurveTo(foot, size * 0.5, topX, topY);
    ctx.stroke();
    // Little branches, each with a spikelet or two, shorter towards the tip.
    const long = size * (0.26 + 0.12 * rand());
    for (let j = 0; j < 40; j++) {
      const t = j / 40;
      const side = j % 2 ? 1 : -1;
      const reach = side * (1 + 19 * Math.sin(Math.PI * t ** 0.8) * rand());
      const x = topX + (foot - topX) * 0.16 * t + reach;
      const y = topY + long * t;
      const light = 205 + Math.round(50 * rand());
      ctx.fillStyle = `rgba(${light},${light - 8},${light - 10},${0.45 + 0.5 * rand()})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 1.6, 4.2, side * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function paintBlush(): CanvasTexture {
  return paintDisc((soft) => {
    soft.addColorStop(0, 'rgba(255,255,255,0.95)');
    soft.addColorStop(0.72, 'rgba(255,255,255,0.8)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
  });
}

function paintDisc(stops: (soft: CanvasGradient) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint a soft disc');
  const soft = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops(soft);
  ctx.fillStyle = soft;
  ctx.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

/** Leans the tops the way the breeze blows, with ripples running through them. */
function bendWith(material: Material, wind: Record<'uTime' | 'uBreeze', { value: unknown }>) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wind);
    shader.vertexShader =
      'uniform float uTime;\nuniform vec2 uBreeze;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
  float ripple = sin(uTime * 2.1 - dot(mvPosition.xz, uBreeze) * 0.9);
  mvPosition.xz += uBreeze * transformed.y * transformed.y * (0.055 + 0.03 * ripple);
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  material.customProgramCacheKey = () => 'bends-with-breeze';
}

/** Eggs in the air and on the ground, far larger than life so that a phone can show them. */
function createFallingEggs(root: Group, room: number) {
  const geo = new SphereGeometry(EGG_SIZE, 10, 8);
  const mat = new MeshLambertMaterial({ emissive: 0x6e6d58 });
  const mesh = new InstancedMesh(geo, mat, room);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  root.add(mesh);
  const settled: { x: number; z: number; age: number; counts: boolean }[] = [];
  const dummy = new Object3D();
  const colour = new Color();
  return {
    settle(x: number, z: number, counts: boolean) {
      settled.push({ x, z, age: 0, counts });
    },
    update(dt: number, { falling }: ScatterState) {
      let n = 0;
      function place(x: number, y: number, z: number, size: number) {
        if (n >= room) return;
        dummy.position.set(x, y, z);
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
        mesh.setColorAt(n++, colour);
      }
      for (const egg of falling) {
        colour.copy(FRESH);
        place(egg.x, egg.y, egg.z, 1);
      }
      for (let i = settled.length - 1; i >= 0; i--) {
        const egg = settled[i];
        egg.age += dt;
        if (!egg.counts && egg.age > LOST_TIME) {
          settled.splice(i, 1);
          continue;
        }
        if (egg.counts) {
          colour.lerpColors(FRESH, WHITE, Math.min(1, egg.age / WHITEN_TIME));
          // A small bounce as it comes to rest.
          const bounce = Math.max(0, Math.sin(egg.age * 9)) * Math.exp(-egg.age * 5) * 0.5;
          place(egg.x, EGG_SIZE + bounce, egg.z, 1.15);
        } else {
          const gone = egg.age / LOST_TIME;
          colour.lerpColors(FRESH, DULL, gone);
          place(egg.x, EGG_SIZE * (1 - gone), egg.z, 1 - gone);
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      for (const item of [geo, mat, mesh]) item.dispose();
    },
  };
}

/** A soft ring that spreads where an egg lands: bright if it counts, small and dull if not. */
function createPuffs(root: Group) {
  const map = paintDisc((soft) => {
    soft.addColorStop(0, 'rgba(255,255,255,0.5)');
    soft.addColorStop(0.55, 'rgba(255,255,255,0.16)');
    soft.addColorStop(0.78, 'rgba(255,255,255,1)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
  });
  const geo = new CircleGeometry(1, 28);
  const pool = Array.from({ length: PUFFS }, () => {
    const mat = new MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const mesh = new Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    root.add(mesh);
    return { mesh, mat, age: 0, kind: PUFF.lost };
  });
  let next = 0;
  return {
    start(x: number, z: number, kind: (typeof PUFF)[keyof typeof PUFF]) {
      const puff = pool[next];
      next = (next + 1) % PUFFS;
      puff.age = 0;
      puff.kind = kind;
      puff.mat.color.copy(kind.colour);
      puff.mesh.position.set(x, 0.12, z);
      puff.mesh.visible = true;
    },
    update(dt: number) {
      for (const puff of pool) {
        if (!puff.mesh.visible) continue;
        puff.age += dt;
        const t = puff.age / puff.kind.time;
        puff.mesh.visible = t < 1;
        const spread = 1 - (1 - Math.min(1, t)) ** 2;
        puff.mesh.scale.setScalar(puff.kind.size * (0.25 + 0.75 * spread));
        puff.mat.opacity = puff.kind.strength * Math.max(0, 1 - t);
      }
    },
    dispose() {
      map.dispose();
      geo.dispose();
      for (const { mat } of pool) mat.dispose();
    },
  };
}

/** Where an egg let go now would land: faint, and golden over grass that still needs one. */
function createMark(root: Group) {
  const geo = new RingGeometry(0.34, 0.44, 32);
  const dotGeo = new CircleGeometry(0.1, 14);
  const faint = new Color(0xfffaf0);
  const gold = new Color(0xffd34d);
  const mat = new MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    // The grass would hide it, and it has to be seen from above.
    depthTest: false,
    fog: false,
    side: DoubleSide,
  });
  const mark = new Group();
  mark.rotation.x = -Math.PI / 2;
  mark.userData.playOnly = true;
  mark.add(new Mesh(geo, mat), new Mesh(dotGeo, mat));
  mark.visible = false;
  root.add(mark);
  let lit = 0;
  return {
    update(dt: number, time: number, scatter: ScatterState | null) {
      mark.visible = scatter !== null;
      if (!scatter) return;
      lit += ((scatter.over ? 1 : 0) - lit) * (1 - Math.exp(-14 * dt));
      mark.position.set(scatter.aim.x, 0.1, scatter.aim.z);
      mark.scale.setScalar(1 + lit * (0.35 + 0.08 * Math.sin(time * 9)));
      mat.color.lerpColors(faint, gold, lit);
      mat.opacity = 0.42 + 0.5 * lit;
    },
    dispose() {
      geo.dispose();
      dotGeo.dispose();
      mat.dispose();
    },
  };
}
