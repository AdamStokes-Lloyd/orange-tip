// Lightweight circle and capsule solid object collision detection and sliding
// resolution for the woodland-edge clearing. Designed so any future solid
// obstacle (stones, mossy logs, tree roots, puddles) plugs straight in.

export type ColliderKind =
  | 'plant_stem'
  | 'pupation_stem'
  | 'shelter_crown'
  | 'bush'
  | 'pool'
  | 'rock'
  | 'boundary';

export interface WorldCollider {
  id: string;
  kind: ColliderKind;
  x: number;
  z: number;
  /** Solid physical radius that entities cannot pass through. */
  radius: number;
  /** Unit direction and half length of the centre line for a rounded edge. */
  axis?: { x: number; z: number; halfLength: number };
  /** Optional height metadata used by flight/camera clearance checks. */
  height: number;
}

export interface CollisionContact {
  colliderId: string;
  kind: ColliderKind;
  /** Outward push normal from the obstacle towards the entity. */
  normalX: number;
  normalZ: number;
  penetration: number;
}

export interface CollisionResolution {
  x: number;
  z: number;
  contacts: CollisionContact[];
}

/**
 * Resolves solid collisions between a moving circle `(x, z, bodyRadius)` and
 * all static circles and capsules plus the circular glade boundary.
 * Uses multiple relaxation passes so corner contacts never tunnel or jitter.
 */
export function resolveCircleCollisions(
  startX: number,
  startZ: number,
  bodyRadius: number,
  colliders: readonly WorldCollider[],
  gladeRadius: number,
  boundaryMargin: number,
  ignoreColliderId?: string | null,
): CollisionResolution {
  let x = startX;
  let z = startZ;
  const contactMap = new Map<string, CollisionContact>();

  const maxDist = Math.max(0.5, gladeRadius - boundaryMargin - bodyRadius);

  for (let pass = 0; pass < 3; pass++) {
    for (const c of colliders) {
      if (ignoreColliderId && c.id === ignoreColliderId) continue;
      let dx = x - c.x;
      let dz = z - c.z;
      const axis = c.axis;
      if (axis) {
        // Slide along a continuous edge without catching between little circles.
        const projection = dx * axis.x + dz * axis.z;
        const t = Math.max(-axis.halfLength, Math.min(axis.halfLength, projection));
        dx -= t * axis.x;
        dz -= t * axis.z;
      }
      const minSep = bodyRadius + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minSep * minSep) continue;

      let dist = Math.sqrt(distSq);
      let nx: number;
      let nz: number;
      if (dist < 1e-6) {
        // On the centre line, push perpendicular to it.
        nx = axis ? axis.z : 1;
        nz = axis ? -axis.x : 0;
        dist = 0;
      } else {
        nx = dx / dist;
        nz = dz / dist;
      }

      const penetration = minSep - dist;
      x += nx * penetration;
      z += nz * penetration;

      const existing = contactMap.get(c.id);
      if (!existing || penetration > existing.penetration) {
        contactMap.set(c.id, {
          colliderId: c.id,
          kind: c.kind,
          normalX: nx,
          normalZ: nz,
          penetration,
        });
      }
    }

    // Clamp cleanly inside the woodland-edge perimeter.
    const radialDist = Math.hypot(x, z);
    if (radialDist > maxDist && radialDist > 1e-6) {
      const nx = -x / radialDist;
      const nz = -z / radialDist;
      const penetration = radialDist - maxDist;
      x = (x / radialDist) * maxDist;
      z = (z / radialDist) * maxDist;
      contactMap.set('glade-boundary', {
        colliderId: 'glade-boundary',
        kind: 'boundary',
        normalX: nx,
        normalZ: nz,
        penetration,
      });
    }
  }

  return {
    x,
    z,
    contacts: Array.from(contactMap.values()),
  };
}
