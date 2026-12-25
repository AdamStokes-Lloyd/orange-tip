import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/** The parts of a model by name, from the list at the front of the file. */
function parts(file) {
  const bytes = readFileSync(`public/models/${file}.glb`);
  const list = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
  return { list, named: new Map(list.nodes.map((node) => [node.name, node])) };
}

function triangles(list) {
  return list.meshes
    .flatMap((mesh) => mesh.primitives)
    .reduce((sum, part) => sum + list.accessors[part.indices].count / 3, 0);
}

it('marks where the butterfly rests, and has a frond for the caterpillar', () => {
  const parsley = parts('milk-parsley').named;
  for (const name of ['MilkParsley', 'ParsleyFrond', 'Sedge']) expect(parsley.has(name)).toBe(true);
  expect(parsley.get('Bloom').translation[1]).toBeCloseTo(2.3, 3);
  expect(parts('ragged-robin').named.get('Bloom').translation[1]).toBeCloseTo(1.75, 3);
});

// The game bends every leg by these names, and the plain stand-in has none of them.
it('gives the stretch-spider a hip, a knee and a toe for each of its eight legs', () => {
  const { list, named } = parts('stretch-spider');
  for (const hand of ['L', 'R']) {
    for (const row of [1, 2, 3, 4]) {
      const [hip, knee, toe] = ['Leg', 'Knee', 'Toe'].map((part) => named.get(part + hand + row));
      expect(list.nodes[hip.children[0]]).toBe(knee);
      expect(list.nodes[knee.children[0]]).toBe(toe);
      // The left legs are on the left, as the spider sees it.
      expect(Math.sign(hip.translation[0])).toBe(hand === 'L' ? -1 : 1);
    }
  }
  expect(list.meshes).toHaveLength(1);
  expect(triangles(list)).toBeLessThan(3000);
});
