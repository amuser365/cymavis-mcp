// Rock Balancing — contact readings from the physics replay, for sound (RB3) and later views (RB5).
// Read-only: it asks the world which pairs touch and how fast they meet; it never changes the world,
// so the replay stays the same run the check saw. Nothing here is a measured property of real rock.

type Rapier = typeof import('@dimforge/rapier2d-deterministic-compat');
type World = InstanceType<Rapier['World']>;
type RigidBody = ReturnType<World['createRigidBody']>;
type Collider = ReturnType<World['createCollider']>;

/** Index of a stone in the recipe; FLOOR for the ground. */
export const FLOOR = -1;

export interface ImpactReading {
  /** The two parts that met (stone indices, or FLOOR), lower index first. */
  a: number;
  b: number;
  /** Closing speed along the contact normal just before the step, m/s. */
  speed: number;
  /** Where they met, model metres. */
  x: number;
  y: number;
}

export interface SlideReading {
  a: number;
  b: number;
  /** Sliding speed along the contact surface after the step, m/s (rolling without slip reads ~0). */
  speed: number;
  x: number;
  y: number;
}

export interface ContactFrame {
  impacts: ImpactReading[];
  slides: SlideReading[];
}

interface Part {
  index: number;
  body: RigidBody;
  /** One collider, or several for a compound natural object (one body). */
  colliders: Collider[];
  fixed: boolean;
}

interface Motion {
  vx: number;
  vy: number;
  w: number;
  cx: number;
  cy: number;
}

/** Below this closing speed a meeting is a settle, not a hit (one gravity step is ~0.08 m/s). */
export const MIN_IMPACT_SPEED = 0.12;
/** Below this the surfaces are resting or creeping, not sliding. */
export const MIN_SLIDE_SPEED = 0.02;

function motion(body: RigidBody): Motion {
  const v = body.linvel();
  const c = body.worldCom();
  return { vx: v.x, vy: v.y, w: body.angvel(), cx: c.x, cy: c.y };
}

/** Velocity of the material point at (px, py) of a rigid body in 2D: v + ω × r. */
function pointVelocity(m: Motion, px: number, py: number): [number, number] {
  return [m.vx - m.w * (py - m.cy), m.vy + m.w * (px - m.cx)];
}

/**
 * Call `before()` right before `world.step()` and `after()` right after it.
 * `parts` must list the floor (index FLOOR) and every stone with its colliders. A stone made of
 * several pieces still gives one reading per pair of stones and step (the strongest contact), so a
 * stone landing across two pieces knocks once.
 */
export function createContactReader(world: World, parts: Part[]) {
  let previous: Motion[] = parts.map((p) => motion(p.body));
  return {
    before() {
      previous = parts.map((p) => motion(p.body));
    },
    after(): ContactFrame {
      const impacts: ImpactReading[] = [];
      const slides: SlideReading[] = [];
      for (let i = 0; i < parts.length; i += 1) {
        for (let j = i + 1; j < parts.length; j += 1) {
          const A = parts[i];
          const B = parts[j];
          if (A.fixed && B.fixed) continue;
          let closing = 0;
          let slide = 0;
          let px = 0;
          let py = 0;
          for (const ca of A.colliders) for (const cb of B.colliders) world.contactPair(ca, cb, (manifold, flipped) => {
            const n = manifold.normal();
            // The normal points from the manifold's first collider to its second.
            const [first, second] = flipped ? [j, i] : [i, j];
            let pushing = 0;
            for (let k = 0; k < manifold.numContacts(); k += 1) pushing += manifold.contactImpulse(k);
            if (pushing <= 0) return;
            const now1 = motion(parts[first].body);
            const now2 = motion(parts[second].body);
            for (let k = 0; k < manifold.numSolverContacts(); k += 1) {
              const p = manifold.solverContactPoint(k);
              if (!p) continue;
              const [a1x, a1y] = pointVelocity(previous[first], p.x, p.y);
              const [b1x, b1y] = pointVelocity(previous[second], p.x, p.y);
              const c = (a1x - b1x) * n.x + (a1y - b1y) * n.y;
              if (c > closing) { closing = c; px = p.x; py = p.y; }
              const [a2x, a2y] = pointVelocity(now1, p.x, p.y);
              const [b2x, b2y] = pointVelocity(now2, p.x, p.y);
              const rx = a2x - b2x;
              const ry = a2y - b2y;
              const along = rx * n.x + ry * n.y;
              const s = Math.hypot(rx - along * n.x, ry - along * n.y);
              if (s > slide) { slide = s; if (closing === 0) { px = p.x; py = p.y; } }
            }
          });
          const a = Math.min(A.index, B.index);
          const b = Math.max(A.index, B.index);
          if (closing >= MIN_IMPACT_SPEED) impacts.push({ a, b, speed: closing, x: px, y: py });
          if (slide >= MIN_SLIDE_SPEED) slides.push({ a, b, speed: slide, x: px, y: py });
        }
      }
      return { impacts, slides };
    },
  };
}
