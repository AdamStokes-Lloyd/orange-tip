// The crawl of a caterpillar that lives by night: up the tall grass to feed in
// the dark, out of the beetle's reach, and hidden at the foot of it before the
// birds are up. The same shape as the daytime rules in simulation.ts, so the
// rest of the game can play either. No Three.js and no page.

import { findPlantSpecies, type HabitatConfig, type SpeciesConfig } from '../data/species';
import { createBeetle } from './beetle';
import { planBurrow, type Burrow } from './burrow';
import { planClimb, UPRIGHT_AT, type Climb } from './climb';
import type { CollisionContact } from './collision';
import { crawl, createInitialCaterpillar, createInitialStats, keepClear, moult } from './larva';
import { createNightClock } from './night';
import {
  MUNCH_DURATION,
  PUPATION_CHRYSALIS,
  PUPATION_CLIMB_END,
  PUPATION_DURATION,
  type CaterpillarState,
  type GameEvent,
  type GamePhase,
  type GameSimulation,
  type SimInput,
} from './simulation';
import {
  growStems,
  HEAD_LENGTH,
  placeOnStem,
  STEM_RADIUS,
  swayStems,
  type GrassStem,
  type Grip,
  type Point,
} from './stems';
import { createSwoop } from './swoop';
import { createWorldLayout } from './worldLayout';

/** How it is holding itself, for the drawing. */
export interface Posture {
  /** Its hold on a stem, if it has one. */
  grip: Grip | null;
  /** The way its back faces. */
  normal: Point;
  /** Curling up in the air: 0 not at all, 1 into a ring. */
  curl: number;
  /** How far it has rolled over as it falls (radians). */
  tumble: number;
  /** Lying on its side in a ring: 1, and 0 once it is back on its feet. */
  lying: number;
}

export type Footing = 'ground' | 'mount' | 'stem' | 'turn' | 'dismount' | 'fall' | 'ring';

/** This close to the middle of a tuft it is among the leaves at the foot. */
export const FOOT_RADIUS = 1.1;
/** This high up a stem, or lower, it is still among them. */
export const HIDE_HEIGHT = 1.25;
const LATCH_SLACK = 0.25;
const REGRIP_WAIT = 0.7;
/** A leaf this far above or below the head can be eaten. */
const LEAF_REACH = 0.42;
/** It slackens beside a leaf on the way up. */
const LEAF_PACE = 0.4;
/** How far round the stem from a leaf it stops to eat it. */
const LEAF_BESIDE = 1.05;
const PUSH = 0.25;
const BODY_LENGTH = 1.89;
/** How far it reaches out as it swings round, at full scale 1. */
const TURN_REACH = 0.34;
const TURN_OUT = 0.3;
const TURN_TIME = 0.75;
/** Far enough round the stem to pass its own tail. */
const TURN_ANGLE = 1.9;
const GRAVITY = 11;
const DRIFT = 1;
/** It comes down no farther than this from its stem, so always among the leaves. */
const LAND_WITHIN = 0.8;
const CURL_TIME = 0.16;
/** It lies still at least this long, and until Hide is let go or the stick is pushed. */
const RING_TIME = 0.75;
const UNCURL_TIME = 0.45;
const GRACE_DURATION = 2.4;
const WRONG_PLANT_COOLDOWN = 4;
const STILL_SPEED = 0.08;
/** Hidden for this long with the light coming, it goes to sleep. */
const DROP_OFF = 0.6;
const PUPATION_SHRINK = 0.62;

export function createNightSimulation(
  species: SpeciesConfig,
  habitat: HabitatConfig,
  seed: number,
): GameSimulation {
  const rules = species.night!;
  let layout = createWorldLayout(species, habitat, seed);
  let stems = growStems(layout, rules);
  let phase: GamePhase = 'title';
  let pupationTimer = 0;
  let burrow: Burrow | null = null;
  const clock = createNightClock(rules);
  const beetle = createBeetle(species.predator, layout);
  const bird = createSwoop();
  const stats = createInitialStats();
  const posture: Posture = {
    grip: null,
    normal: { x: 0, y: 1, z: 0 },
    curl: 0,
    tumble: 0,
    lying: 0,
  };
  const caterpillar: CaterpillarState = { ...createInitialCaterpillar(species), posture };

  let time = 0;
  let footing: Footing = 'ground';
  let path: Climb | null = null;
  let travelled = 0;
  let stemIndex = 0;
  let grip: Grip = { stem: 0, height: 0, side: 0, out: STEM_RADIUS };
  /** Up the stem (1) or head-first down it (-1). */
  let heading: 1 | -1 = 1;
  /** The side it climbed up, and goes back to once it has turned round. */
  let homeSide = 0;
  let sinceTurn = 0;
  let turnFrom = { height: 0, side: 0, round: 1 };
  let modeTime = 0;
  let fallSpeed = 0;
  let fallTime = 1;
  /** Where it let go, and where it will land. */
  let fallFrom = { x: 0, z: 0 };
  let fallTo = { x: 0, z: 0 };
  /** Whether it let go by choice, and was not knocked off. */
  let dropped = false;
  /** Whether the stick has been at rest since it landed. */
  let rested = false;
  let regrip = 0;
  let wrongPlantTimer = 0;
  let lastWrongPlantId: string | null = null;
  let activeContacts: CollisionContact[] = [];
  let eating: { stem: number; leaf: number } | null = null;
  let caughtBy: 'beetle' | 'bird' | null = null;
  const at: Point = { x: 0, y: 0, z: 0 };

  function resetState(newSeed: number) {
    layout = createWorldLayout(species, habitat, newSeed);
    stems = growStems(layout, rules);
    phase = 'playing';
    pupationTimer = time = modeTime = regrip = wrongPlantTimer = sinceTurn = 0;
    footing = 'ground';
    path = null;
    eating = null;
    caughtBy = null;
    lastWrongPlantId = null;
    activeContacts = [];
    clock.reset();
    beetle.reset(layout);
    bird.reset();
    Object.assign(caterpillar, createInitialCaterpillar(species));
    Object.assign(posture, { grip: null, curl: 0, tumble: 0, lying: 0 });
    setNormal(0, 1, 0);
    Object.assign(stats, createInitialStats());
  }

  function step(rawDt: number, input: SimInput): GameEvent[] {
    const dt = Math.max(0, Math.min(0.05, rawDt));
    const events: GameEvent[] = [];
    time += dt;
    swayStems(stems, dt, time, posture.grip && { grip: posture.grip, scale: caterpillar.bodyScale });

    if (phase === 'title' || phase === 'complete' || phase === 'caught') {
      activeContacts = [];
      // Knocked off by the last strike, it still has to land.
      if (footing === 'fall') {
        modeTime += dt;
        fall(dt);
      } else holdOn();
      if (phase !== 'complete') beetle.roam(dt);
      birdFliesOff(dt);
      return events;
    }
    if (phase === 'pupating') {
      clock.step(dt);
      beetle.roam(dt);
      pupate(dt, events);
      return events;
    }

    stats.elapsedSeconds += dt;
    regrip = Math.max(0, regrip - dt);
    wrongPlantTimer = Math.max(0, wrongPlantTimer - dt);
    caterpillar.graceTimer = Math.max(0, caterpillar.graceTimer - dt);

    const change = clock.step(dt);
    if (change) events.push({ type: change });
    if (change === 'sunrise') beetle.giveUp();
    if (change === 'nightfall') {
      beetle.wait(7);
      bird.reset();
      // A whole day's rest puts one wound right.
      caterpillar.vitality = Math.min(caterpillar.maxVitality, caterpillar.vitality + 1);
    }
    if (clock.part === 'asleep') {
      caterpillar.speed = 0;
      caterpillar.isHiding = caterpillar.isHidden = caterpillar.inShelter = true;
      stopEating();
      holdOn();
      birdFliesOff(dt);
      return events;
    }

    move(dt, input, events);
    shelter(dt, input);
    feed(dt, events);
    if (phase === 'ready_to_pupate') lookForMoss(events);
    if (phase === 'playing' || phase === 'ready_to_pupate') danger(dt, events);
    return events;
  }

  // ---- getting about ----

  function move(dt: number, input: SimInput, events: GameEvent[]) {
    modeTime += dt;
    caterpillar.isHiding = input.hideHeld;
    switch (footing) {
      case 'ground':
        activeContacts = crawl(dt, caterpillar, input, species, layout);
        if (!input.hideHeld && regrip <= 0) tryToClimb(input, events);
        return;
      case 'mount':
      case 'dismount':
        followPath(dt, input.hideHeld);
        return;
      case 'stem':
        climbStem(dt, input.climb ?? 0, input.hideHeld, events);
        return;
      case 'turn':
        swingRound();
        return;
      case 'fall':
        fall(dt);
        if (caterpillar.y === 0) events.push({ type: 'landed' });
        return;
      case 'ring':
        lie(input);
    }
  }

  function enter(next: Footing) {
    footing = next;
    modeTime = 0;
  }

  /** Pushing into the foot of a tuft takes hold of its tall stem. */
  function tryToClimb(input: SimInput, events: GameEvent[]) {
    const push = Math.hypot(input.wishX, input.wishZ);
    if (push < PUSH) return;
    // With nothing to eat up there, a stem only holds it up. It may still have to get out of reach.
    const { state } = beetle.state;
    const chased = state === 'warning' || state === 'strike';
    for (let i = 0; i < stems.length; i++) {
      const dx = stems[i].x - caterpillar.x;
      const dz = stems[i].z - caterpillar.z;
      const gap = Math.hypot(dx, dz);
      if (gap > 0.12 + caterpillar.bodyRadius + LATCH_SLACK) continue;
      const bare = phase === 'ready_to_pupate' || stems[i].leaves.every((leaf) => leaf.bitesLeft === 0);
      if (bare && !chased) continue;
      if ((dx * input.wishX + dz * input.wishZ) / (gap * push || 1) < 0.5) continue;
      stemIndex = i;
      path = planClimb(
        { x: stems[i].x, z: stems[i].z, solidRadius: STEM_RADIUS },
        caterpillar,
        UPRIGHT_AT,
        false,
      );
      travelled = 0;
      heading = 1;
      homeSide = path.side;
      activeContacts = [];
      enter('mount');
      events.push({ type: 'climbing' });
      return;
    }
  }

  /** The curve between the ground and the upright stem, either way along it. */
  function followPath(dt: number, holding: boolean) {
    const pace = holding ? 0 : rules.climbSpeed;
    caterpillar.speed = pace;
    travelled += pace * dt;
    const { length, side } = path!;
    const down = footing === 'dismount';
    const along = Math.min(length, travelled);
    path!.at(down ? length - along : along, caterpillar);
    if (down) caterpillar.yaw += Math.PI;
    // The back turns from the sky to the outside of the stem as the path steepens.
    const steep = Math.sqrt(Math.min(1, caterpillar.y / UPRIGHT_AT));
    posture.grip = null;
    setNormal(Math.cos(side) * steep, 1 - steep, Math.sin(side) * steep);
    if (travelled < length) return;
    if (down) {
      caterpillar.y = 0;
      caterpillar.yaw = wrap(caterpillar.yaw);
      setNormal(0, 1, 0);
      regrip = REGRIP_WAIT;
      enter('ground');
      return;
    }
    grip = { stem: stemIndex, height: UPRIGHT_AT, side, out: STEM_RADIUS };
    sinceTurn = Infinity;
    enter('stem');
    holdOn();
  }

  function climbStem(dt: number, climb: number, hideHeld: boolean, events: GameEvent[]) {
    const stem = stems[stemIndex];
    if (hideHeld) {
      caterpillar.speed = 0;
      if (grip.height > HIDE_HEIGHT) {
        letGo(true);
        events.push({ type: 'let_go' });
      } else holdOn();
      return;
    }
    const push = Math.abs(climb) > PUSH ? climb : 0;
    if (push !== 0 && Math.sign(push) !== heading) {
      if (heading === 1) homeSide = grip.side;
      turnFrom = {
        height: grip.height,
        side: grip.side,
        round: wrap(grip.side - homeSide) > 0.2 ? -1 : 1,
      };
      enter('turn');
      return;
    }
    const beside = heading === 1 && phase === 'playing' ? leafInReach() : null;
    const goal = Math.abs(push) * rules.climbSpeed * (beside === null ? 1 : LEAF_PACE);
    caterpillar.speed += (goal - caterpillar.speed) * (1 - Math.exp(-14 * dt));
    const moved = caterpillar.speed * dt;
    // It does not go on past a leaf until there is nothing left of it.
    const top =
      beside === null
        ? stem.height - HEAD_LENGTH
        : Math.max(grip.height, stem.leaves[beside].height + LEAF_REACH * 0.5);
    if (heading === 1 && grip.height + moved > top) {
      grip.height = top;
      caterpillar.speed = 0;
    } else grip.height += heading * moved;
    sinceTurn += moved;
    if (beside !== null) homeSide = shoulderTo(stem.leaves[beside].side);
    // Once its tail has come round after it, it winds back to the side it knows,
    // or to where it can reach the leaf.
    if (sinceTurn > BODY_LENGTH * caterpillar.bodyScale) {
      const wind = 2.4 * moved + (beside === null ? 0 : 2.4 * dt);
      grip.side += wrap(homeSide - grip.side) * (1 - Math.exp(-wind));
    }
    if (heading === -1 && grip.height <= UPRIGHT_AT) stepOff();
    else holdOn();
  }

  /** The nearer of the two places from which a leaf on this side is just past its shoulder. */
  function shoulderTo(leafSide: number) {
    return leafSide + (wrap(grip.side - leafSide) < 0 ? -LEAF_BESIDE : LEAF_BESIDE);
  }

  /** The way up the stem, planned from the ground, and then walked backwards. */
  function stepOff() {
    const stem = stems[stemIndex];
    const { side } = grip;
    const out = 1.2;
    path = planClimb(
      { x: stem.x, z: stem.z, solidRadius: STEM_RADIUS },
      {
        x: stem.x + Math.cos(side) * out,
        z: stem.z + Math.sin(side) * out,
        yaw: Math.atan2(-Math.cos(side), Math.sin(side)),
      },
      UPRIGHT_AT,
      false,
    );
    travelled = 0;
    enter('dismount');
  }

  /** It reaches out, swings round and takes hold again pointing the other way. */
  function swingRound() {
    const t = Math.min(1, modeTime / TURN_TIME);
    const scale = caterpillar.bodyScale;
    const arch = Math.sin(Math.PI * t);
    const eased = smooth(t);
    // It takes hold again a little farther back, but never lower than the foot of the stem.
    const full = TURN_REACH * scale;
    const reach = heading === 1 ? full : Math.max(0, Math.min(full, turnFrom.height - 0.5));
    const back = heading === 1 ? Math.min(0.5 * full, turnFrom.height - UPRIGHT_AT) : 0.5 * reach;
    grip.height = turnFrom.height + heading * (reach * arch - back * eased);
    grip.side = turnFrom.side + turnFrom.round * TURN_ANGLE * eased;
    grip.out = STEM_RADIUS + TURN_OUT * scale * arch;
    caterpillar.speed = 1;
    if (t >= 1) {
      grip.out = STEM_RADIUS;
      heading = heading === 1 ? -1 : 1;
      sinceTurn = 0;
      enter('stem');
    }
    holdOn();
  }

  /** Puts the head where the moving stem now is. */
  function holdOn() {
    if (footing !== 'stem' && footing !== 'turn') return;
    placeOnStem(stems[stemIndex], grip, at, posture.normal);
    caterpillar.x = at.x;
    caterpillar.y = at.y;
    caterpillar.z = at.z;
    // Facing the stem on the way up, and out from it on the way down.
    const inward = Math.atan2(-Math.cos(grip.side), Math.sin(grip.side));
    caterpillar.yaw = heading === 1 ? inward : wrap(inward + Math.PI);
    posture.grip = grip;
  }

  function letGo(byChoice: boolean) {
    stopEating();
    posture.grip = null;
    dropped = byChoice;
    fallSpeed = 0;
    fallTime = Math.max(0.2, Math.sqrt((2 * caterpillar.y) / GRAVITY));
    // The stem may be leaning well out over the open ground.
    const stem = stems[stemIndex];
    const outX = caterpillar.x + Math.cos(grip.side) * DRIFT * fallTime - stem.x;
    const outZ = caterpillar.z + Math.sin(grip.side) * DRIFT * fallTime - stem.z;
    const back = Math.min(1, LAND_WITHIN / (Math.hypot(outX, outZ) || 1));
    fallFrom = { x: caterpillar.x, z: caterpillar.z };
    fallTo = { x: stem.x + outX * back, z: stem.z + outZ * back };
    enter('fall');
  }

  function fall(dt: number) {
    fallSpeed += GRAVITY * dt;
    caterpillar.y -= fallSpeed * dt;
    const across = Math.min(1, modeTime / fallTime);
    caterpillar.x = fallFrom.x + (fallTo.x - fallFrom.x) * across;
    caterpillar.z = fallFrom.z + (fallTo.z - fallFrom.z) * across;
    caterpillar.speed = 0;
    posture.curl = Math.min(1, modeTime / CURL_TIME);
    // Whole turns only, so that it always comes down flat on its side.
    const turns = Math.max(1, Math.round(fallTime * 1.6));
    posture.tumble = Math.PI * 2 * turns * Math.min(1, modeTime / fallTime);
    if (caterpillar.y > 0) return;
    caterpillar.y = 0;
    keepClear(caterpillar, layout);
    posture.curl = posture.tumble = 0;
    posture.lying = 1;
    setNormal(0, 1, 0);
    rested = false;
    enter('ring');
  }

  function lie(input: SimInput) {
    caterpillar.speed = 0;
    const pushing = Math.hypot(input.wishX, input.wishZ) >= PUSH;
    if (!pushing) rested = true;
    if (posture.lying === 1) {
      // A new push of the stick gets it up as well as letting go of Hide does.
      if (modeTime < RING_TIME || (input.hideHeld && !(rested && pushing))) return;
      modeTime = 0;
    }
    posture.lying = Math.max(0, 0.999 - modeTime / UNCURL_TIME);
    if (posture.lying > 0) return;
    regrip = 0.2;
    enter('ground');
  }

  function setNormal(x: number, y: number, z: number) {
    const long = Math.hypot(x, y, z) || 1;
    posture.normal.x = x / long;
    posture.normal.y = y / long;
    posture.normal.z = z / long;
  }

  // ---- hiding and eating ----

  const amongLeaves = () =>
    footing === 'mount' ||
    footing === 'dismount' ||
    (footing === 'stem' && grip.height <= HIDE_HEIGHT) ||
    ((footing === 'ground' || footing === 'ring') &&
      stems.some(
        (stem) => Math.hypot(stem.x - caterpillar.x, stem.z - caterpillar.z) <= FOOT_RADIUS,
      ));

  function shelter(dt: number, input: SimInput) {
    caterpillar.inShelter = amongLeaves();
    // Curled up where it chose to drop, it needs no more hiding than that.
    caterpillar.isHidden =
      caterpillar.inShelter && (input.hideHeld || (footing === 'ring' && dropped));
    caterpillar.hiddenDuration = caterpillar.isHidden ? caterpillar.hiddenDuration + dt : 0;
    caterpillar.isBlending =
      !caterpillar.isHidden &&
      (footing === 'ring' ||
        (footing === 'ground' && input.hideHeld && caterpillar.speed < STILL_SPEED));
    const hunted = beetle.state.state === 'warning' || beetle.state.state === 'strike';
    if (caterpillar.hiddenDuration > DROP_OFF && clock.dawning && !hunted) {
      clock.sleep();
    }
  }

  function leafInReach(): number | null {
    if (footing !== 'stem') return null;
    let best: number | null = null;
    let bestGap = LEAF_REACH;
    stems[stemIndex].leaves.forEach((leaf, i) => {
      const gap = Math.abs(leaf.height - grip.height);
      if (leaf.bitesLeft > 0 && gap <= bestGap) {
        best = i;
        bestGap = gap;
      }
    });
    return best;
  }

  function stopEating() {
    eating = null;
    caterpillar.isMunching = false;
    caterpillar.munchProgress = 0;
    caterpillar.munchTargetId = null;
  }

  function feed(dt: number, events: GameEvent[]) {
    caterpillar.onEatenPlant =
      ((footing === 'stem' || footing === 'turn' || footing === 'mount') &&
        stems[stemIndex].leaves.every((leaf) => leaf.bitesLeft === 0)) ||
      (footing === 'ground' &&
        layout.plants.some(
          (plant) =>
            plant.isHost &&
            plant.bitesRemaining === 0 &&
            Math.hypot(plant.x - caterpillar.x, plant.z - caterpillar.z) <= plant.radius,
        ));
    if (phase !== 'playing') return stopEating();
    // A leaf once begun is finished, even if the next one is as near.
    const { leaves, plantId } = stems[stemIndex];
    const begun = footing === 'stem' && eating?.stem === stemIndex ? leaves[eating.leaf] : null;
    const keeps =
      begun && begun.bitesLeft > 0 && Math.abs(begun.height - grip.height) <= LEAF_REACH;
    const index = keeps ? eating!.leaf : leafInReach();
    if (index === null) {
      stopEating();
      tasteWrongPlant(events);
      return;
    }
    if (!keeps) caterpillar.munchProgress = 0;
    eating = { stem: stemIndex, leaf: index };
    const plant = layout.plants.find(({ id }) => id === plantId)!;
    caterpillar.munchTargetId = plant.id;
    caterpillar.isMunching = true;
    caterpillar.munchProgress += dt / MUNCH_DURATION;
    if (caterpillar.munchProgress < 1 - 1e-9) return;

    caterpillar.munchProgress = 0;
    leaves[index].bitesLeft -= 1;
    plant.bitesRemaining = Math.max(0, plant.bitesRemaining - 1);
    stats.hostBitesTaken += 1;
    caterpillar.growth = Math.min(
      100,
      caterpillar.growth + findPlantSpecies(species, plant.kind).nutrition,
    );
    events.push({
      type: 'munch',
      plantId: plant.id,
      plantKind: plant.kind,
      growth: caterpillar.growth,
    });
    if (plant.bitesRemaining === 0) {
      stats.plantsFinished += 1;
      events.push({ type: 'plant_finished', plantId: plant.id, plantKind: plant.kind });
    }
    if (leaves[index].bitesLeft === 0) stopEating();
    for (const instar of moult(caterpillar, species)) {
      events.push({ type: 'instar_up', instar, note: species.instarNotes[instar - 1] });
    }
    if (caterpillar.growth >= 100) {
      phase = 'ready_to_pupate';
      stopEating();
      events.push({ type: 'pupation_ready' });
    }
  }

  function tasteWrongPlant(events: GameEvent[]) {
    if (footing !== 'ground' || caterpillar.isHiding) return;
    const plant = layout.plants.find(
      (one) =>
        !one.isHost && Math.hypot(one.x - caterpillar.x, one.z - caterpillar.z) <= one.radius,
    );
    if (!plant || (wrongPlantTimer > 0 && lastWrongPlantId === plant.id)) return;
    wrongPlantTimer = WRONG_PLANT_COOLDOWN;
    lastWrongPlantId = plant.id;
    stats.wrongPlantsTouched += 1;
    events.push({
      type: 'wrong_plant',
      plantId: plant.id,
      plantKind: plant.kind,
      note: findPlantSpecies(species, plant.kind).fieldNote,
    });
  }

  // ---- the moss ----

  function lookForMoss(events: GameEvent[]) {
    const stem = layout.pupationStem;
    if (footing !== 'ground') return;
    if (Math.hypot(caterpillar.x - stem.x, caterpillar.z - stem.z) > stem.radius) return;
    phase = 'pupating';
    pupationTimer = 0;
    burrow = planBurrow(stem, caterpillar);
    stem.side = burrow.side;
    stem.turn = burrow.turn;
    caterpillar.speed = 0;
    // A hit just before must not leave it blinking on the way in.
    caterpillar.graceTimer = 0;
    caterpillar.isHiding = caterpillar.isHidden = caterpillar.isBlending = false;
    caterpillar.hiddenDuration = 0;
    activeContacts = [];
    beetle.giveUp();
    bird.reset();
    // Morning comes as it sheds its last skin.
    clock.breakDay(PUPATION_DURATION * 0.92);
    events.push({ type: 'pupating_started' });
  }

  function pupate(dt: number, events: GameEvent[]) {
    pupationTimer = Math.min(PUPATION_DURATION, pupationTimer + dt);
    const progress = pupationTimer / PUPATION_DURATION;
    const walked = Math.min(1, progress / PUPATION_CLIMB_END);
    burrow!.at(burrow!.length * (1.5 * walked - 0.5 * walked ** 3), caterpillar);
    const drawnIn = smooth(
      (progress - PUPATION_CLIMB_END) / (PUPATION_CHRYSALIS - PUPATION_CLIMB_END),
    );
    caterpillar.bodyScale =
      species.instarScales[caterpillar.instar - 1] * (1 - PUPATION_SHRINK * drawnIn);
    caterpillar.speed = progress < PUPATION_CLIMB_END ? 0.55 : 0;
    if (pupationTimer < PUPATION_DURATION) return;
    phase = 'complete';
    events.push({ type: 'pupation_complete' });
  }

  // ---- danger ----

  function danger(dt: number, events: GameEvent[]) {
    if (clock.part === 'day') {
      beetle.roam(dt);
      // A bird cannot follow what drops out from under it.
      const dropping = footing === 'fall' && dropped;
      const seen = !caterpillar.isHidden && !dropping && caterpillar.graceTimer <= 0;
      bird.step(dt, caterpillar, seen, (outcome) => {
        if (outcome === 'noticed') events.push({ type: 'bird_seen' });
        else if (outcome === 'dodged') {
          stats.strikesDodged += 1;
          events.push({ type: 'bird_missed' });
        } else hurt('bird', events);
      });
      return;
    }
    beetle.hunt(dt, caterpillar, (outcome) => {
      if (outcome === 'noticed') events.push({ type: 'predator_warning' });
      else if (outcome === 'struck') events.push({ type: 'predator_strike' });
      else if (outcome === 'dodged') {
        stats.strikesDodged += 1;
        events.push({ type: 'predator_dodged' });
      } else hurt('beetle', events);
    });
  }

  /** One that has struck, or lost sight of its prey, is still seen to leave. */
  function birdFliesOff(dt: number) {
    if (bird.state.state !== 'away') bird.step(dt, caterpillar, false, () => {});
  }

  function hurt(by: 'beetle' | 'bird', events: GameEvent[]) {
    caterpillar.vitality = Math.max(0, caterpillar.vitality - 1);
    caterpillar.graceTimer = GRACE_DURATION;
    stats.hitsTaken += 1;
    // Knocked off its stem, it does what it always does.
    if (footing === 'stem' || footing === 'turn') letGo(false);
    events.push({ type: 'player_hit', vitalityRemaining: caterpillar.vitality });
    if (caterpillar.vitality > 0) return;
    caughtBy = by;
    phase = 'caught';
    caterpillar.speed = 0;
    caterpillar.graceTimer = 0;
    stopEating();
    events.push({ type: 'game_over' });
  }

  return {
    species,
    habitat,
    get layout() {
      return layout;
    },
    get phase() {
      return phase;
    },
    caterpillar,
    predator: beetle.state,
    get plants() {
      return layout.plants;
    },
    get shelters() {
      return layout.shelters;
    },
    get pupationStem() {
      return layout.pupationStem;
    },
    get colliders() {
      return layout.colliders;
    },
    get activeContacts() {
      return activeContacts;
    },
    get pupationProgress() {
      return Math.min(1, pupationTimer / PUPATION_DURATION);
    },
    stats,
    fen: null,
    winter: null,
    night: {
      clock,
      bird: bird.state,
      get stems(): readonly GrassStem[] {
        return stems;
      },
      get footing() {
        return footing;
      },
      get height() {
        return posture.grip ? grip.height : caterpillar.y;
      },
      get eating() {
        return eating;
      },
      get caughtBy() {
        return caughtBy;
      },
    },
    start() {
      if (phase === 'title') phase = 'playing';
    },
    reset(newSeed?: number) {
      resetState(newSeed ?? Date.now());
    },
    step,
  };
}

function smooth(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
