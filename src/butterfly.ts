// Shared flight for the two Blender adults and their painted fallbacks.

import {
  BackSide,
  CanvasTexture,
  CapsuleGeometry,
  CylinderGeometry,
  FrontSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { ramp } from './game/seasons';

export type Sex = 'female' | 'male';
/** Butterflies close their wings over their backs to rest. These moths leave them open. */
export type Kind = 'butterfly' | 'emperor' | 'marbled' | 'swallowtail' | 'wall';

export interface ButterflyPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  turnRate: number;
  /** -1 banked left, 1 banked right. */
  bank: number;
  /** 0 beating, 1 held open on a current. */
  soar: number;
  /** 0 in the air, 1 resting with wings closed. */
  rest: number;
  /** Nose up, for climbing a stem (radians). */
  climb: number;
  /** 0 crumpled as she leaves the chrysalis, 1 fully spread. */
  spread: number;
  drinking?: boolean;
  /** A beat of her wings as she drinks: -1 for the left, 1 for the right, fading to 0. */
  beat?: number;
  /** 1 to hold her wings shut at rest, in the rain. The Swallowtail and Wall can bask with them open. */
  shut?: number;
  /** How strongly a moth's antennae are stirred by a scent, 0 to 1. */
  smelling?: number;
  bloom?: Readonly<Vector3>;
}

export interface ButterflyVisual {
  readonly root: Group;
  /** One strong downstroke: -1 for the left wing, 1 for the right. */
  beat(side: number): void;
  update(dt: number, time: number, pose: Readonly<ButterflyPose>): void;
  dispose(): void;
}

/** Slower than life, where about ten beats a second would only flicker. */
const BEATS_PER_SECOND = 5.2;
const RAISED = 1.2;
const LOWERED = -0.45;
/**
 * The Swallowtail is built larger than the others, so her feet and tongue reach
 * further and her wings beat a little more slowly.
 */
const GREAT = { female: 1.3, male: 1.155 };
const GREAT_BEATS = 4.3;

export function createButterflyVisual(
  scene: Scene,
  assets: AssetManager,
  modelKey: string,
  sex: Sex,
  startPhase = 0,
  kind: Kind = 'butterfly',
): ButterflyVisual {
  const root = new Group();
  root.rotation.order = 'YXZ';
  scene.add(root);
  const placeholder = assets.hasCustomModel(modelKey) ? null : buildPlaceholder(sex, kind);
  root.add(placeholder?.body ?? assets.instantiate(modelKey)!);

  // Authored parts are optional so a simple pair of hinges can still fly.
  function shape(name: string, key: string) {
    const mesh = root.getObjectByName(name);
    if (!(mesh instanceof Mesh)) return;
    const index = mesh.morphTargetDictionary?.[key];
    const weights = mesh.morphTargetInfluences;
    if (index === undefined || !weights) return;
    return (amount: number) => { weights[index] = amount; };
  }
  const wall = kind === 'wall';
  const great = kind === 'swallowtail';
  const size = great && !placeholder ? GREAT[sex] : 1;
  const beats = great ? GREAT_BEATS : BEATS_PER_SECOND;
  const legs = shape('Legs', 'Perch');
  const tongue = shape('Proboscis', 'Sip');
  let sip = 0;
  let shut = 1;
  const offset = new Vector3();
  const target = new Vector3();
  const wings = ['Left', 'Right'].flatMap((hand, index) => {
    const part = root.getObjectByName('Wing' + hand);
    if (!part) return [];
    const fore = part.getObjectByName('Fore' + hand);
    const hind = part.getObjectByName('Hind' + hand);
    return [{
      part, side: index ? 1 : -1, rest: part.rotation.z, dip: 0, fore, hind,
      flexFore: shape('Fore' + hand, 'Flex'), flexHind: shape('Hind' + hand, 'Flex'),
      // Only the Swallowtail has tails to stream behind her, and wings that come out crumpled.
      trail: shape('Hind' + hand, 'Trail'),
      crumpleFore: shape('Fore' + hand, 'Crumple'), crumpleHind: shape('Hind' + hand, 'Crumple'),
      stroke: 0, angle: 0, stream: 0,
    }];
  });
  const antennae = ['Left', 'Right'].flatMap((hand, index) => {
    const part = root.getObjectByName('Antenna' + hand);
    return part ? [{ part, side: index ? 1 : -1, x: part.rotation.x, y: part.rotation.y }] : [];
  });
  const basks = kind === 'emperor';
  let phase = startPhase;
  let roll = 0;
  let soar = 0;
  let rest = 0;

  return {
    root,
    beat(side) {
      for (const wing of wings) if (wing.side === side) wing.dip = 1;
    },
    update(dt, time, pose) {
      // An uneven beat is most of what makes a flutter look alive.
      phase += dt * Math.PI * 2 * beats * (1 + 0.22 * Math.sin(time * 2.3 + startPhase));
      soar += (pose.soar - soar) * (1 - Math.exp(-9 * dt));
      rest += (pose.rest - rest) * (1 - Math.exp(-6 * dt));
      const lean = pose.turnRate * 0.26 + pose.bank * 0.55;
      roll += (-lean * (1 - rest) - roll) * (1 - Math.exp(-6 * dt));

      const beating = (1 - soar) * (1 - rest);
      const stroke = Math.sin(phase);
      const flap = LOWERED + (RAISED - LOWERED) * (0.5 + 0.5 * stroke);
      const held = 0.3 + 0.05 * Math.sin(time * 9 + startPhase);
      // At rest the wings close over her back, and now and then ease apart.
      const ease = Math.max(0, Math.sin(time * 0.9 + startPhase)) ** 3;
      const closed = basks ? 0.2 + 0.16 * ease : (legs ? 1.49 : 1.36) - 0.3 * ease;
      legs?.(rest);
      sip += ((pose.drinking ? rest : 0) - sip) * (1 - Math.exp(-10 * dt));
      const inAir = flap * (1 - soar) + held * soar;
      // The Swallowtail basks with her great wings open, and shuts them to climb or in the rain.
      if (great || wall) {
        const wanted = Math.max(pose.shut ?? (wall && pose.drinking ? 1 : 0), ramp(pose.climb, 0, 0.8));
        shut += (wanted - shut) * (1 - Math.exp(-3.5 * dt));
      }
      const basking = wall ? 0.12 + 0.18 * ease : 0.36 + 0.34 * ease;
      // She never settles to drink: her wings go on beating.
      const feeding = great ? sip : 0;
      const flutter = 0.5 + 0.27 * Math.sin(time * 25 + 1.2 * Math.sin(time * 1.7) + startPhase);
      const beat = (pose.beat ?? 0) * feeding;
      const settled = (closed * shut + basking * (1 - shut)) * (1 - feeding) + flutter * feeding;
      for (const wing of wings) {
        wing.dip *= Math.exp(-7 * dt);
        // Each tap is one deep stroke, led by the wing on that side.
        const push = Math.abs(beat) * (beat * wing.side > 0 ? 1 : 0.4);
        wing.stroke += (push - wing.stroke) * (1 - Math.exp(-30 * dt));
        const angle =
          inAir * (1 - rest) + settled * rest - wing.dip * 1.15 * (1 - rest) - wing.stroke * 1.45;
        wing.part.rotation.z = wing.rest + wing.side * angle;
        wing.part.scale.setScalar(
          wing.crumpleFore ? 0.22 + 0.78 * pose.spread : 0.16 + 0.84 * pose.spread,
        );
        // They fill out from the base, so the tails are the last to uncurl.
        wing.crumpleFore?.(1 - ramp(pose.spread, 0.16, 0.85));
        wing.crumpleHind?.(1 - ramp(pose.spread, 0.35, 1));
        if (wing.trail && dt > 0) {
          // The tails lag behind the wing on every stroke, and ripple as she glides or turns.
          const pull = Math.max(-1, Math.min(1, (wing.angle - angle) / dt / 20));
          const ripple =
            soar * (0.14 + 0.2 * Math.sin(time * 7.3 + wing.side * 0.8)) +
            pose.turnRate * wing.side * 0.16 * (1 - rest) +
            0.06 * rest * Math.sin(time * 1.9 + wing.side);
          wing.stream += (pull + ripple - wing.stream) * (1 - Math.exp(-15 * dt));
          wing.trail(wing.stream);
        }
        wing.angle = angle;
        if (wing.fore && wing.hind) {
          // Tuck the forewing between the two marbled hindwings at rest.
          const fold = rest * (1 - 0.058 * ease) * shut * (1 - feeding);
          // The Wall leaves its orange forewing and large eye in sight above the hindwing.
          wing.fore.rotation.y = -wing.side * (basks ? 0.14 : wall ? 0.72 : 1.155) * fold;
          wing.hind.rotation.y = -wing.side * (basks ? 0 : 0.36) * fold;
          const flex = beating * (0.5 + 0.5 * Math.cos(phase)) + wing.stroke * 0.8;
          wing.flexFore?.(flex);
          wing.flexHind?.(flex * 0.92);
        }
      }
      // A beat holds her up, so her tongue can go a little deeper.
      tongue?.(sip * (1 + 0.16 * Math.abs(beat)));
      // Combing the air: spread a little wider, and quivering, as the scent grows.
      const smelling = pose.smelling ?? 0;
      for (const { part, side, x, y } of antennae) {
        part.rotation.x = x + 0.05 * Math.sin(time * 2.1 + side) + 0.07 * smelling * Math.sin(time * 38 + side);
        part.rotation.y = y - side * (0.16 * smelling + 0.03 * Math.sin(time * 1.4));
      }
      // Move onto the swaying blossom without shifting the simulation or camera.
      if (pose.bloom) {
        target.set(pose.bloom.x - pose.x, pose.bloom.y - pose.y, pose.bloom.z - pose.z);
        target.multiplyScalar(pose.rest);
      } else {
        target.set(0, 0, 0);
      }
      offset.lerp(target, 1 - Math.exp(-(pose.bloom ? 12 : 6) * dt));
      const lift =
        rest * (legs ? 0.16 : 0.12) * size + (tongue ? (great ? 0.015 : 0.043) * sip : 0) +
        0.06 * Math.abs(beat);
      root.position.set(
        pose.x,
        // The body rises on the downstroke, over a slower wavering.
        pose.y + (-stroke * 0.07 + Math.sin(time * 3.1 + startPhase) * 0.1) * beating + lift,
        pose.z,
      ).add(offset);
      // Most tip down to drink. The Swallowtail tips up, there and on the wind, which
      // shows her open wings to whoever is behind her.
      const level = great ? 0.17 : -0.05;
      const settle = great ? 0.22 * rest : 0.1 * rest - (tongue ? 0.2 * sip : 0);
      root.rotation.set(
        0.12 * beating + level * soar + settle * (1 - Math.min(1, pose.climb)) + pose.climb,
        -pose.yaw,
        // The tapped wing pushes that side of her up.
        roll + 0.13 * beat,
      );
    },
    dispose() {
      scene.remove(root);
      placeholder?.dispose();
    },
  };
}

type Point = [number, number];

/** Wing outlines: across from the hinge, then forwards. */
function traceForewing(path: Shape | CanvasRenderingContext2D) {
  path.moveTo(0, -0.06);
  path.lineTo(0, 0.1);
  path.bezierCurveTo(0.3, 0.42, 0.62, 0.68, 0.9, 0.72);
  path.bezierCurveTo(1.04, 0.72, 1.02, 0.48, 0.94, 0.3);
  path.bezierCurveTo(0.88, 0.14, 0.82, 0.02, 0.72, -0.06);
  path.lineTo(0, -0.06);
}
function traceHindwing(path: Shape | CanvasRenderingContext2D) {
  path.moveTo(0, 0.04);
  path.bezierCurveTo(0.3, 0.1, 0.6, 0.1, 0.76, -0.02);
  path.bezierCurveTo(0.9, -0.2, 0.82, -0.48, 0.62, -0.6);
  path.bezierCurveTo(0.42, -0.72, 0.14, -0.62, 0.03, -0.42);
  path.lineTo(0, 0.04);
}

const PAINT = 256;
const PAINT_TOP = 0.78;
const PAINT_SPAN = 1.55;

/** Paints both wings of one side, seen from above or from below. */
function paintWing(sex: Sex, face: 'upper' | 'under', kind: Kind): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PAINT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the wings');
  const unit = PAINT / PAINT_SPAN;
  ctx.setTransform(unit, 0, 0, -unit, 0, PAINT_TOP * unit);

  function dab(at: Point, size: number, colour: string) {
    ctx!.fillStyle = colour;
    ctx!.beginPath();
    ctx!.arc(at[0], at[1], size, 0, Math.PI * 2);
    ctx!.fill();
  }
  function veins(ends: Point[]) {
    ctx!.strokeStyle = 'rgba(96,100,92,0.32)';
    ctx!.lineWidth = 0.009;
    for (const [x, y] of ends) {
      ctx!.beginPath();
      ctx!.moveTo(0.02, 0.02);
      ctx!.quadraticCurveTo(x * 0.55, y * 0.42, x, y);
      ctx!.stroke();
    }
  }

  function hindwing() {
    ctx!.save();
    ctx!.beginPath();
    traceHindwing(ctx!);
    ctx!.clip();
    ctx!.fillStyle = '#fbfaf2';
    ctx!.fillRect(-1, -1, 3, 3);
    // Moss-like blotches, only faintly visible through from above.
    ctx!.globalAlpha = face === 'under' ? 0.95 : 0.13;
    let n = 7;
    const next = () => ((n = (n * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 46; i++) {
      const at: Point = [next() * 0.9, 0.08 - next() * 0.8];
      dab(at, 0.028 + next() * 0.045, i % 3 ? '#7f8f3c' : '#a3a63f');
      dab([at[0] + 0.04, at[1] - 0.03], 0.02 + next() * 0.03, '#6b7f3a');
    }
    ctx!.globalAlpha = 1;
    veins([[0.78, -0.05], [0.84, -0.26], [0.7, -0.5], [0.45, -0.64], [0.18, -0.58]]);
    ctx!.restore();
  }

  function forewing() {
    ctx!.save();
    ctx!.beginPath();
    traceForewing(ctx!);
    ctx!.clip();
    ctx!.fillStyle = '#fdfcf6';
    ctx!.fillRect(-1, -1, 3, 3);
    if (sex === 'male') {
      const orange = ctx!.createLinearGradient(0.46, 0.2, 0.62, 0.28);
      orange.addColorStop(0, 'rgba(255,146,28,0)');
      orange.addColorStop(0.5, face === 'upper' ? '#ff921c' : 'rgba(255,160,60,0.8)');
      ctx!.fillStyle = orange;
      ctx!.fillRect(0.4, -0.2, 1, 1.2);
    }
    // The dark tip: broad and grey-black on her, a thin edge on him.
    const reach = sex === 'female' ? 0.27 : 0.16;
    const dark = face === 'upper' ? '#3d3f3f' : '#b8bb92';
    const tip = ctx!.createRadialGradient(1.0, 0.7, reach * 0.55, 1.0, 0.7, reach * 1.35);
    tip.addColorStop(0, dark);
    tip.addColorStop(0.62, dark);
    tip.addColorStop(1, 'rgba(90,92,90,0)');
    ctx!.fillStyle = tip;
    ctx!.fillRect(0.4, 0, 1, 1);
    dab([0.56, 0.36], sex === 'female' ? 0.045 : 0.032, '#383a3a');
    const dusk = ctx!.createRadialGradient(0, 0.02, 0.02, 0, 0.02, 0.32);
    dusk.addColorStop(0, 'rgba(92,96,92,0.75)');
    dusk.addColorStop(1, 'rgba(92,96,92,0)');
    ctx!.fillStyle = dusk;
    ctx!.fillRect(-1, -1, 3, 3);
    veins([[0.92, 0.66], [0.99, 0.48], [0.93, 0.28], [0.84, 0.1], [0.7, -0.05]]);
    ctx!.restore();
  }

  // Plain washes of the right colours, and the four eyes that make it an Emperor.
  function emperor() {
    const grey = sex === 'female' ? '#b9c0cc' : '#9b8579';
    for (const [trace, wash, eye] of [
      [traceHindwing, sex === 'female' ? grey : '#e08f24', [0.5, -0.26]],
      [traceForewing, grey, [0.56, 0.32]],
    ] as [typeof traceForewing, string, Point][]) {
      ctx!.save();
      ctx!.beginPath();
      trace(ctx!);
      ctx!.clip();
      ctx!.fillStyle = wash;
      ctx!.fillRect(-1, -1, 3, 3);
      ctx!.beginPath();
      trace(ctx!);
      for (const [colour, width] of [['#4d3b39', 0.2], ['#f1e8dd', 0.07]] as const) {
        ctx!.strokeStyle = colour;
        ctx!.lineWidth = width;
        ctx!.stroke();
      }
      dab(eye, 0.115, '#2a2220');
      dab(eye, 0.095, '#c99a4a');
      dab(eye, 0.065, '#17171c');
      ctx!.restore();
    }
  }

  // Chequered black and white. Underneath the black fades to grey bands, with a
  // row of small eyes, and she has a yellowish tinge there that he lacks.
  function marbled() {
    const under = face === 'under';
    const white = under && sex === 'female' ? '#f3e9bd' : '#faf7ea';
    const black = '#1f1c1b';
    const wings: [typeof traceForewing, boolean][] = under
      ? [[traceForewing, false], [traceHindwing, true]]
      : [[traceHindwing, true], [traceForewing, false]];
    for (const [trace, hind] of wings) {
      ctx!.save();
      ctx!.beginPath();
      trace(ctx!);
      ctx!.clip();
      ctx!.fillStyle = white;
      ctx!.fillRect(-1, -1, 3, 3);
      const ink = under ? (hind ? '#a9a48c' : '#6d685c') : black;
      // Squares between the veins, darkest at the edge and beside the body.
      ctx!.strokeStyle = ink;
      ctx!.beginPath();
      trace(ctx!);
      ctx!.lineWidth = under ? 0.09 : 0.2;
      ctx!.stroke();
      const bands: [Point, Point, number][] = hind
        ? [[[0.0, -0.16], [0.42, 0.06], 0.1], [[0.3, -0.62], [0.72, -0.16], 0.09]]
        : [[[0.0, 0.16], [0.3, 0.02], 0.12], [[0.4, 0.6], [0.5, 0.0], 0.13], [[0.66, 0.72], [0.8, 0.02], 0.07]];
      for (const [from, to, width] of bands) {
        ctx!.lineWidth = width;
        ctx!.beginPath();
        ctx!.moveTo(...from);
        ctx!.lineTo(...to);
        ctx!.stroke();
      }
      const ends: Point[] = hind
        ? [[0.78, -0.05], [0.84, -0.26], [0.7, -0.5], [0.45, -0.64], [0.18, -0.58]]
        : [[0.92, 0.66], [0.99, 0.48], [0.93, 0.28], [0.84, 0.1], [0.7, -0.05]];
      ctx!.lineWidth = 0.022;
      for (const [x, y] of ends) {
        ctx!.beginPath();
        ctx!.moveTo(0.02, 0.02);
        ctx!.quadraticCurveTo(x * 0.55, y * 0.42, x, y);
        ctx!.stroke();
      }
      const edge: Point[] = hind
        ? [[0.75, -0.13], [0.76, -0.27], [0.69, -0.4], [0.58, -0.51], [0.42, -0.58], [0.25, -0.56]]
        : [[0.9, 0.6], [0.92, 0.45], [0.88, 0.32], [0.82, 0.2], [0.75, 0.08]];
      if (under && hind) {
        for (const eye of edge) {
          dab(eye, 0.052, '#8d7a4c');
          dab(eye, 0.038, black);
          dab(eye, 0.013, '#dfe6f2');
        }
      } else {
        // A white mark in each dark square along the edge.
        for (const spot of edge) dab(spot, 0.034, white);
        if (under) dab([0.84, 0.52], 0.04, black);
      }
      ctx!.restore();
    }
  }

  // Yellow between black veins, inside a dark border with yellow marks along it.
  function swallowtail() {
    const under = face === 'under';
    const yellow = under ? '#f8eab0' : '#f6dc77';
    const black = '#1c1816';
    const wings: [typeof traceForewing, boolean][] = under
      ? [[traceForewing, false], [traceHindwing, true]]
      : [[traceHindwing, true], [traceForewing, false]];
    for (const [trace, hind] of wings) {
      ctx!.save();
      ctx!.beginPath();
      trace(ctx!);
      ctx!.clip();
      ctx!.fillStyle = yellow;
      ctx!.fillRect(-1, -1, 3, 3);
      ctx!.strokeStyle = black;
      ctx!.lineWidth = under ? 0.16 : 0.34;
      ctx!.beginPath();
      trace(ctx!);
      ctx!.stroke();
      const ends: Point[] = hind
        ? [[0.78, -0.05], [0.84, -0.26], [0.7, -0.5], [0.45, -0.64], [0.18, -0.58]]
        : [[0.92, 0.66], [0.99, 0.48], [0.93, 0.28], [0.84, 0.1], [0.7, -0.05]];
      ctx!.lineWidth = under ? 0.016 : 0.026;
      for (const [x, y] of ends) {
        ctx!.beginPath();
        ctx!.moveTo(0.02, 0.02);
        ctx!.quadraticCurveTo(x * 0.55, y * 0.42, x, y);
        ctx!.stroke();
      }
      const edge: Point[] = hind
        ? [[0.76, -0.13], [0.78, -0.27], [0.71, -0.4], [0.59, -0.52], [0.43, -0.6]]
        : [[0.93, 0.6], [0.94, 0.45], [0.89, 0.32], [0.83, 0.2], [0.76, 0.08]];
      for (const spot of edge) {
        dab(spot, 0.042, yellow);
        // The blue band lies just inside the yellow marks of the hind wing.
        if (hind) dab([spot[0] * 0.86, spot[1] * 0.84], 0.045, '#6a90c8');
      }
      if (hind) dab([0.24, -0.53], 0.055, '#c4452a');
      ctx!.restore();
    }
  }

  // Orange, barred and edged with brown, with an eye at each tip and a row of small
  // ones behind. He has a dark slanting band. Underneath, the hind wing is grey as stone.
  function wall() {
    const under = face === 'under';
    const brown = under ? '#7d6248' : '#4d3120';
    const wings: [typeof traceForewing, boolean][] = under
      ? [[traceForewing, false], [traceHindwing, true]]
      : [[traceHindwing, true], [traceForewing, false]];
    for (const [trace, hind] of wings) {
      ctx!.save();
      ctx!.beginPath();
      trace(ctx!);
      ctx!.clip();
      const grey = under && hind;
      ctx!.fillStyle = grey ? '#a39884' : under ? '#e0a050' : '#d8862c';
      ctx!.fillRect(-1, -1, 3, 3);
      ctx!.strokeStyle = grey ? '#6f6353' : brown;
      ctx!.beginPath();
      trace(ctx!);
      ctx!.lineWidth = grey ? 0.05 : 0.13;
      ctx!.stroke();
      const bars: [Point, Point, number][] = hind
        ? [[[0, -0.2], [0.42, 0.02], under ? 0.03 : 0.16], [[0.24, -0.56], [0.7, -0.08], 0.03]]
        : [[[0.2, 0.26], [0.32, 0], 0.04], [[0.36, 0.42], [0.46, 0], 0.04], [[0.62, 0.62], [0.7, 0.04], 0.05]];
      if (!hind && !under && sex === 'male') bars.push([[0.22, 0.02], [0.52, 0.3], 0.11]);
      for (const [from, to, width] of bars) {
        ctx!.lineWidth = width;
        ctx!.beginPath();
        ctx!.moveTo(...from);
        ctx!.lineTo(...to);
        ctx!.stroke();
      }
      const eyes: [Point, number][] = hind
        ? [[[0.68, -0.2], 0.035], [[0.64, -0.33], 0.045], [[0.54, -0.43], 0.045], [[0.4, -0.5], 0.035]]
        : [[[0.8, 0.5], 0.065]];
      for (const [at, size] of eyes) {
        dab(at, size * 1.5, grey ? '#d8bd84' : '#eba24a');
        dab(at, size, '#1d1512');
        dab(at, size * 0.35, '#fffaf0');
      }
      ctx!.restore();
    }
  }

  // Whichever wing lies nearer the eye is painted last.
  if (kind === 'emperor') emperor();
  else if (kind === 'marbled') marbled();
  else if (kind === 'swallowtail') swallowtail();
  else if (kind === 'wall') wall();
  else if (face === 'upper') {
    hindwing();
    forewing();
  } else {
    forewing();
    hindwing();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** About 2 units across the wings and facing -Z. */
function buildPlaceholder(sex: Sex, kind: Kind) {
  const body = new Group();
  const shapes = [new Shape(), new Shape()];
  traceForewing(shapes[0]);
  traceHindwing(shapes[1]);
  const wingGeo = new ShapeGeometry(shapes, 8);
  const at = wingGeo.getAttribute('position');
  const uv = wingGeo.getAttribute('uv');
  for (let i = 0; i < at.count; i++) {
    uv.setXY(i, at.getX(i) / PAINT_SPAN, 1 - (PAINT_TOP - at.getY(i)) / PAINT_SPAN);
  }
  wingGeo.rotateX(-Math.PI / 2);

  const upperMap = paintWing(sex, 'upper', kind);
  const underMap = paintWing(sex, 'under', kind);
  // Thin wings glow a little when the sun is behind them.
  const upper = new MeshLambertMaterial({
    map: upperMap,
    emissiveMap: upperMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.26,
    side: FrontSide,
  });
  const under = new MeshLambertMaterial({
    map: underMap,
    emissiveMap: underMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.26,
    side: BackSide,
  });
  const fur = new MeshLambertMaterial({ color: kind === 'marbled' ? 0x3a3734 : kind === 'wall' ? 0x5b4632 : 0x5d6460 });
  const eye = new MeshLambertMaterial({ color: 0x7c8f4c });
  const bodyGeo = new CapsuleGeometry(0.055, 0.42, 3, 8);
  const ball = new SphereGeometry(1, 10, 8);
  const limb = new CylinderGeometry(0.007, 0.007, 1, 4);

  const abdomen = new Mesh(bodyGeo, fur);
  abdomen.rotation.x = Math.PI / 2;
  abdomen.position.z = 0.16;
  const thorax = new Mesh(ball, fur);
  thorax.scale.set(0.085, 0.085, 0.15);
  thorax.position.z = -0.1;
  const head = new Mesh(ball, fur);
  head.scale.setScalar(0.065);
  head.position.z = -0.27;
  body.add(abdomen, thorax, head);
  for (const side of [-1, 1]) {
    const bead = new Mesh(ball, eye);
    bead.scale.setScalar(0.036);
    bead.position.set(side * 0.045, 0.015, -0.29);
    const feeler = new Mesh(limb, fur);
    feeler.scale.y = 0.34;
    feeler.position.set(side * 0.09, 0.09, -0.42);
    feeler.rotation.set(-1.05, 0, -side * 0.42);
    body.add(bead, feeler);

    const wing = new Group();
    wing.name = side < 0 ? 'WingLeft' : 'WingRight';
    wing.position.set(side * 0.04, 0.05, -0.08);
    for (const material of [upper, under]) {
      const blade = new Mesh(wingGeo, material);
      blade.scale.x = side;
      blade.castShadow = material === upper;
      wing.add(blade);
    }
    body.add(wing);
  }

  return {
    body,
    dispose() {
      for (const item of [wingGeo, upperMap, underMap, upper, under, fur, eye, bodyGeo, ball, limb]) {
        item.dispose();
      }
    },
  };
}
