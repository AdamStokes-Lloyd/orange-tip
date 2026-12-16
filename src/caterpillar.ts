// An orange-tip caterpillar: blue-green, with a pale stripe along each side.
// The body is a chain of spheres. The head crawls, and each sphere behind it
// sits on the path the head has already taken, so the body bends as it turns.

import {
  CanvasTexture,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
  SRGBColorSpace,
  type Camera,
  type Scene,
  Vector3,
} from 'three';

const BODY_COLOUR = 0x5ecfc0;
const STRIPE_COLOUR = 0xfff6e8;
const EYE_COLOUR = 0x163028;
const FOOT_COLOUR = 0x2c7a68;

/** World units per second at a full push of the stick. */
const MAX_SPEED = 0.95;

/** Radians per second. A right-angle turn takes about a second. */
const TURN_SPEED = 2;

/** How quickly crawling speeds up and slows down. */
const SPEED_EASE = 7;

/** Distance between the centres of neighbouring body spheres. */
const SEGMENT_GAP = 0.3;

/** Head first, then the body, tapering to the tail. */
const RADII = [0.25, 0.23, 0.26, 0.27, 0.25, 0.21, 0.17, 0.13];

/** Flatten the spheres a little so they look more like segments than marbles. */
const SQUASH = 0.86;

/** How far the head moves before we store another point on its path. */
const TRAIL_STEP = 0.045;

const BODY_LENGTH = (RADII.length - 1) * SEGMENT_GAP;

export type Caterpillar = {
  /** The head, including how high its centre sits. */
  readonly position: Vector3;
  getYaw(): number;
  /** How far the tail sits to the side of the way the head is facing. */
  getSideReach(): number;
  update(dt: number, moveX: number, moveY: number, camera: Camera): void;
};

export function createCaterpillar(scene: Scene): Caterpillar {
  // A little colour in the shadows, so the unlit side stays blue-green rather than black.
  const bodyMaterial = new MeshLambertMaterial({
    color: BODY_COLOUR,
    flatShading: true,
    emissive: 0x14584c,
    emissiveIntensity: 0.45,
  });
  const stripeMaterial = new MeshLambertMaterial({ color: STRIPE_COLOUR, flatShading: true });
  const eyeMaterial = new MeshLambertMaterial({ color: EYE_COLOUR, flatShading: true });
  const footMaterial = new MeshLambertMaterial({ color: FOOT_COLOUR, flatShading: true });

  // One sphere shape, scaled differently for each part.
  const sphere = new SphereGeometry(1, 8, 6);
  const smallSphere = new SphereGeometry(1, 6, 5);

  const segments: Group[] = [];

  RADII.forEach((radius, index) => {
    const segment = new Group();

    const body = new Mesh(sphere, bodyMaterial);
    body.scale.set(radius, radius * SQUASH, radius * (index === 0 ? 1.08 : 1));
    segment.add(body);

    // A pale dash on each flank. The dashes overlap, so they read as one stripe.
    const stripeSize = radius * 0.42;
    for (const side of [-1, 1]) {
      const stripe = new Mesh(smallSphere, stripeMaterial);
      stripe.scale.set(stripeSize * 0.7, stripeSize * 0.55, stripeSize * 1.85);
      stripe.position.set(side * radius * 0.86, radius * 0.02, 0);
      segment.add(stripe);
    }

    if (index === 0) {
      for (const side of [-1, 1]) {
        const eye = new Mesh(smallSphere, eyeMaterial);
        eye.scale.setScalar(radius * 0.2);
        eye.position.set(side * radius * 0.4, radius * 0.2, -radius * 0.8);
        segment.add(eye);
      }
    } else if (index > 1 && index < RADII.length - 1) {
      // Little feet on the lower sides, so it is a caterpillar and not a snake.
      for (const side of [-1, 1]) {
        const foot = new Mesh(smallSphere, footMaterial);
        foot.scale.set(radius * 0.22, radius * 0.18, radius * 0.28);
        foot.position.set(side * radius * 0.78, -radius * SQUASH * 0.42, 0);
        segment.add(foot);
      }
    }

    scene.add(segment);
    segments.push(segment);
  });

  const shadow = new Mesh(new CircleGeometry(1.15, 20), shadowMaterial());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  scene.add(shadow);

  // Old footsteps, oldest first. The live head is stored separately.
  const trail: Vector3[] = [];
  const steps = Math.round(BODY_LENGTH / TRAIL_STEP);
  for (let i = steps; i >= 1; i--) {
    const distance = i * TRAIL_STEP;
    // A gentle bend at the start, so the side stripe is visible before you move.
    const bend = Math.sin((distance / BODY_LENGTH) * Math.PI) * 0.22;
    trail.push(new Vector3(bend, 0, distance));
  }

  let headX = 0;
  let headZ = 0;
  let yaw = 0;
  let speed = 0;
  let sideReach = 0;

  const position = new Vector3();
  const here = new Vector3();
  const ahead = new Vector3();
  const camForward = new Vector3();
  const camRight = new Vector3();
  const wish = new Vector3();

  layout();

  return {
    position,
    getYaw: () => yaw,
    getSideReach: () => sideReach,
    update(dt, moveX, moveY, camera) {
      const push = Math.min(1, Math.hypot(moveX, moveY));
      let targetSpeed = 0;

      if (push > 0.01) {
        steeringDirection(camera, moveX, moveY, camForward, camRight, wish);
        if (wish.lengthSq() > 1e-8) {
          wish.normalize();
          // yaw 0 faces world -Z, which is three.js's "forward".
          const desiredYaw = Math.atan2(wish.x, -wish.z);
          let turn = desiredYaw - yaw;
          turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          const maxTurn = TURN_SPEED * dt;
          yaw += Math.max(-maxTurn, Math.min(maxTurn, turn));

          // Crawl slower while still swinging round to face the stick.
          const facing = Math.max(0.2, Math.cos(turn));
          targetSpeed = MAX_SPEED * push * facing;
        }
      }

      const ease = 1 - Math.exp(-SPEED_EASE * dt);
      speed += (targetSpeed - speed) * ease;
      if (speed < 0.001) speed = 0;

      headX += Math.sin(yaw) * speed * dt;
      headZ += -Math.cos(yaw) * speed * dt;
      recordHead();
      layout();
    },
  };

  function recordHead() {
    let lastX = trail.length > 0 ? trail[trail.length - 1].x : headX;
    let lastZ = trail.length > 0 ? trail[trail.length - 1].z : headZ;
    let dx = headX - lastX;
    let dz = headZ - lastZ;
    let distance = Math.hypot(dx, dz);

    // If a frame jumps a long way, drop several points so the body still bends.
    while (distance >= TRAIL_STEP) {
      lastX += (dx / distance) * TRAIL_STEP;
      lastZ += (dz / distance) * TRAIL_STEP;
      trail.push(new Vector3(lastX, 0, lastZ));
      dx = headX - lastX;
      dz = headZ - lastZ;
      distance = Math.hypot(dx, dz);
    }

    const keep = Math.ceil(BODY_LENGTH / TRAIL_STEP) + 8;
    if (trail.length > keep) trail.splice(0, trail.length - keep);
  }

  /** A point `distance` units back along the path the head has walked. */
  function pointBehind(distance: number, target: Vector3) {
    let remaining = distance;
    let newerX = headX;
    let newerZ = headZ;

    for (let i = trail.length - 1; i >= 0; i--) {
      const older = trail[i];
      const span = Math.hypot(newerX - older.x, newerZ - older.z);
      if (span >= remaining && span > 0) {
        const t = remaining / span;
        target.set(
          newerX + (older.x - newerX) * t,
          0,
          newerZ + (older.z - newerZ) * t,
        );
        return;
      }
      remaining -= span;
      newerX = older.x;
      newerZ = older.z;
    }

    target.set(newerX, 0, newerZ);
  }

  function layout() {
    for (let i = 0; i < segments.length; i++) {
      const distance = i * SEGMENT_GAP;
      pointBehind(distance, here);
      // Sit the belly just into the ground so there is no bright gap underneath.
      const y = RADII[i] * SQUASH - 0.015;
      const segment = segments[i];
      segment.position.set(here.x, y, here.z);

      if (i === 0) {
        // Three.js rotates +Y counter-clockwise, while +yaw turns clockwise towards +X.
        segment.rotation.set(0, -yaw, 0);
        position.set(here.x, y, here.z);
      } else {
        pointBehind(Math.max(0, distance - 0.18), ahead);
        ahead.y = y;
        segment.lookAt(ahead);
      }
    }

    pointBehind(BODY_LENGTH * 0.45, here);
    shadow.position.x = here.x;
    shadow.position.z = here.z;

    const tail = segments[segments.length - 1];
    const dx = tail.position.x - headX;
    const dz = tail.position.z - headZ;
    // Right-hand side of the way the head is facing. Straight body gives about 0.
    sideReach = Math.abs(dx * Math.cos(yaw) + dz * Math.sin(yaw));
  }
}

function steeringDirection(
  camera: Camera,
  moveX: number,
  moveY: number,
  forward: Vector3,
  right: Vector3,
  wish: Vector3,
) {
  // Column 0 of the camera matrix is "right". The camera looks down its
  // own -Z axis, and column 2 is +Z, so the view direction is the reverse of that.
  camera.updateMatrixWorld();
  const m = camera.matrixWorld.elements;
  right.set(m[0], 0, m[2]);
  forward.set(-m[8], 0, -m[10]);
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  else right.normalize();
  if (forward.lengthSq() < 1e-8) forward.set(0, 0, -1);
  else forward.normalize();

  // Stick up crawls the way the camera is looking. Stick right crawls to the screen's right.
  wish.copy(right).multiplyScalar(moveX).addScaledVector(forward, moveY);
}

function shadowMaterial(): MeshBasicMaterial {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the shadow');

  const fade = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, 'rgba(24, 36, 16, 0.55)');
  fade.addColorStop(0.45, 'rgba(24, 36, 16, 0.22)');
  fade.addColorStop(1, 'rgba(24, 36, 16, 0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
}
