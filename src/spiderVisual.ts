// Draws the spiders of the fen: each stretched along its stem, or down on the
// ground, with a faint web round it that shows how far off it can feel a
// footstep, and the ring that closes on its target.

import {
  CylinderGeometry,
  Group,
  type Material,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  type Scene,
  type SkinnedMesh,
  SphereGeometry,
  Vector3,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { clearSight } from './clearSight';
import type { PredatorSpecies } from './data/species';
import { thinNearLens } from './fadeIn';
import type { FenState } from './game/simulation';
import type { Spider } from './game/spiders';
import { createHunterShadow, createTargetRing } from './hunterMarks';
import { FLINCHES, HIGHEST_ON_STEM, rigSpider } from './spiderRig';
import type { WaspVisual } from './wasp';
import { createWebs } from './webCircle';

const UP = new Vector3(0, 1, 0);
/** How far the horn throws it back, and how high. */
const THROWN = [0.34, 0.16] as const;

/** What the web feels of the caterpillar. */
interface Walker {
  readonly x: number;
  readonly z: number;
  readonly speed: number;
  readonly isMunching: boolean;
}

export function createSpidersVisual(
  scene: Scene,
  assets: AssetManager,
  species: PredatorSpecies,
  fen: FenState,
  /** The webs show up only when the caterpillar comes near. */
  near: Walker,
): WaspVisual {
  const root = new Group();
  root.name = 'Spiders';
  scene.add(root);
  const placeholder = assets.hasCustomModel(species.modelKey) ? null : buildPlaceholder();
  const webs = createWebs(root, species.spotRadius);
  const target = createTargetRing(scene);
  const shadow = createHunterShadow(scene, 0.5);
  /** Lying still, it thins out in front of the lens as its plant does. Awake, it is always there to see. */
  let awake: Material | null = null;
  let resting: Material | null = null;
  let shown = true;
  let before = 0;

  let bodies: ReturnType<typeof makeBody>[] = [];
  function makeBody() {
    const body: Object3D = placeholder?.body.clone() ?? assets.instantiate(species.modelKey)!;
    root.add(body);
    const rig = rigSpider(body, bodies.length % 2 ? 1 : -1);
    const skin = body.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh | undefined;
    if (skin && !awake) {
      awake = skin.material as Material;
      resting = awake.clone();
      thinNearLens(resting, 1.05);
      clearSight(resting);
      // On the move it catches the light a little, so that it shows up on dark moss.
      if (awake instanceof MeshStandardMaterial) {
        awake.emissiveMap = awake.map;
        awake.emissive.set(0xffffff);
        awake.emissiveIntensity = 0.26;
      }
    }
    return { body, rig, skin, web: webs.add(), turned: 0, thrown: 0, scared: false };
  }

  const across = new Vector3();
  const out = new Vector3();
  const down = new Vector3(0, -1, 0);
  const basis = new Matrix4();
  const onStem = new Quaternion();
  const onGround = new Quaternion();
  const about = new Quaternion();

  function place(one: (typeof bodies)[number], spider: Readonly<Spider>, time: number, dt: number) {
    const { body } = one;
    // Head up and belly to the stem, or flat on the ground and facing its way.
    out.set(Math.sin(spider.home.side), 0, -Math.cos(spider.home.side));
    across.crossVectors(out, down);
    onStem.setFromRotationMatrix(basis.makeBasis(across, out, down));
    // It swings round on the stem, to run down it head first.
    const hunting = spider.state === 'warning' || spider.state === 'strike';
    one.turned += ((hunting ? 1 : 0) - one.turned) * (1 - Math.exp(-(hunting ? 17 : 9) * dt));
    onStem.multiply(about.setFromAxisAngle(UP, Math.PI * one.turned));
    onGround.setFromAxisAngle(UP, -spider.yaw);
    body.quaternion.slerpQuaternions(onGround, onStem, spider.grip);

    const stir = spider.state === 'patrol' ? spider.alert ** 2 * 0.012 * Math.sin(time * 23) : 0;
    const high = Math.min(spider.y, HIGHEST_ON_STEM + (1 - spider.grip) * 2);
    body.position.set(spider.x + across.x * stir, high, spider.z + across.z * stir);

    // Thrown back by the horn, away from the caterpillar.
    if (spider.scared && !one.scared) one.thrown = FLINCHES * 1.6;
    one.scared = spider.scared;
    if (one.thrown > 0) {
      one.thrown = Math.max(0, one.thrown - dt);
      const arc = Math.sin((one.thrown / (FLINCHES * 1.6)) * Math.PI);
      const awayX = spider.x - near.x;
      const awayZ = spider.z - near.z;
      const far = Math.hypot(awayX, awayZ) || 1;
      body.position.x += (awayX / far) * THROWN[0] * arc;
      body.position.z += (awayZ / far) * THROWN[0] * arc;
      body.position.y += THROWN[1] * arc;
    }
  }

  return {
    update(_, time) {
      const { spiders } = fen;
      const dt = Math.max(0, Math.min(0.1, time - before));
      before = time;
      while (bodies.length < spiders.length) bodies.push(makeBody());
      const drowned = 1 - 0.94 * fen.weather.rain;
      webs.pluck(near, (near.speed > 0.08 ? Math.min(1, near.speed / 1.4) : near.isMunching ? 0.4 : 0) * drowned, time, dt);
      let hunter: Readonly<Spider> | null = null;
      bodies.forEach((one, i) => {
        const spider = spiders[i];
        one.body.visible = !!spider;
        if (!spider) return one.web.hide();
        place(one, spider, time, dt);
        one.rig?.pose(spider, one.body, time, dt);
        if (one.skin && awake && resting) {
          one.skin.material = spider.state === 'patrol' && spider.alert < 0.3 ? resting : awake;
        }
        if (spider.state === 'warning' || spider.state === 'strike') hunter = spider;
        const { home, alert } = spider;
        const off = Math.hypot(near.x - home.x, near.z - home.z) / species.spotRadius;
        const showing = Math.max(0, Math.min(1, (1.7 - off) / 0.5));
        const minds = spider.cooldownTimer > 0 ? 0 : 1;
        one.web.show(home.x, home.z, showing * minds, alert);
      });
      const active = hunter as Readonly<Spider> | null;
      shadow.mesh.visible = shown && !!active;
      if (active) shadow.mesh.position.set(active.x, 0.006, active.z);
      if (active?.state === 'warning') {
        target.show(active.targetX, 0, active.targetZ, active.warningProgress, time);
      } else target.hide();
    },
    setVisible(visible) {
      shown = visible;
      root.visible = visible;
      shadow.mesh.visible = shadow.mesh.visible && visible;
      if (!visible) target.hide();
    },
    dispose() {
      scene.remove(root);
      bodies = [];
      webs.dispose();
      resting?.dispose();
      placeholder?.dispose();
      target.dispose();
      shadow.dispose();
    },
  };
}

/** A plain stand-in, about 1.5 units from toe to toe and facing -Z. */
function buildPlaceholder() {
  const body = new Group();
  const pale = new MeshLambertMaterial({ color: 0xcfc97e, emissive: 0x2c2a10 });
  const dark = new MeshLambertMaterial({ color: 0xb8782c, emissive: 0x2a1605 });
  const ball = new SphereGeometry(1, 10, 7);
  const limb = new CylinderGeometry(0.008, 0.014, 1, 4);
  limb.translate(0, 0.5, 0);
  const blob = (material: MeshLambertMaterial, size: [number, number, number], z: number) => {
    const mesh = new Mesh(ball, material);
    mesh.scale.set(...size);
    mesh.position.set(0, 0.06, z);
    mesh.castShadow = true;
    body.add(mesh);
  };
  blob(pale, [0.085, 0.08, 0.26], 0.24);
  blob(dark, [0.075, 0.06, 0.11], -0.1);
  // Four legs stretched forward and four back, all close to the line of the stem.
  for (const side of [-1, 1]) {
    for (const [turn, long] of [[0.1, 0.72], [0.24, 0.62], [Math.PI - 0.34, 0.36], [Math.PI - 0.14, 0.6]]) {
      const leg = new Mesh(limb, dark);
      leg.position.set(side * 0.05, 0.06, -0.1);
      leg.scale.y = long;
      leg.rotation.order = 'YXZ';
      leg.rotation.set(-Math.PI / 2, -side * turn, 0);
      body.add(leg);
    }
  }
  return {
    body,
    dispose() {
      for (const item of [pale, dark, ball, limb]) item.dispose();
    },
  };
}
