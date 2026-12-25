// The Milk-parsley of the flight. Nobody eats it there, so each plant is one mesh
// with its three low fronds in place. The low ones that she does not want are still
// in bud, with sedge grown up all round them.

import { type BufferGeometry, type Group, Matrix4, Mesh, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HOST_FRUIT_STEMS, hostFruitLocalTip } from './floraBite';

export const PARSLEY_FROND = 'ParsleyFrond';

/** The sedge is only for the low plants of the flight, so it never stays in the model itself. */
export function takeSedge(model: Group): Mesh | null {
  const sedge = model.getObjectByName('Sedge');
  sedge?.removeFromParent();
  return sedge instanceof Mesh ? sedge : null;
}

/** Leaves only what always stands: no sedge, and none of the fronds that get eaten. */
export function barePlant(model: Group) {
  takeSedge(model);
  model.getObjectByName(PARSLEY_FROND)?.removeFromParent();
}

/** Null if the model has other parts than expected, and is best left as it is. */
export function wholeParsley(model: Group, sedge: Mesh | null, low: boolean): BufferGeometry | null {
  const plant = model.getObjectByName('MilkParsley');
  const frond = model.getObjectByName(PARSLEY_FROND);
  if (!(plant instanceof Mesh) || !(frond instanceof Mesh)) return null;
  const parts: BufferGeometry[] = [low ? inBud(plant.geometry) : plant.geometry.clone()];
  const up = new Vector3(0, 1, 0);
  HOST_FRUIT_STEMS.forEach((_, i) => {
    const { x, y, z } = hostFruitLocalTip(i);
    const along = new Vector3(x, y, z);
    const length = along.length();
    along.normalize();
    const side = new Vector3().crossVectors(up, along).normalize();
    const down = new Vector3().crossVectors(side, along);
    const place = new Matrix4().makeBasis(side, along, down).scale(new Vector3(1, length, 1));
    parts.push(frond.geometry.clone().applyMatrix4(place));
  });
  if (low && sedge) parts.push(sedge.geometry.clone());
  const whole = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return whole;
}

/** Turns whatever is white on the plant to a pale green. */
export function inBud(flowering: BufferGeometry): BufferGeometry {
  const plant = flowering.clone();
  const ink = plant.getAttribute('color');
  for (let i = 0; ink && i < ink.count; i++) {
    if (ink.getZ(i) > 0.3) ink.setXYZ(i, ink.getX(i) * 0.27, ink.getY(i) * 0.4, ink.getZ(i) * 0.11);
  }
  return plant;
}
