// What everything in the fen shares: the air it stands in, how wet it is, and how
// high the water has come. One set of numbers drives the sky, the water, the ground
// and every plant, so a shower or a flood passes over all of them at once.

import { Color, type Texture, Vector3 } from 'three';

export const fenAir = {
  uAirTime: { value: 0 },
  /** Towards the sun, one unit long, and how strongly it shines past the clouds. */
  uSun: { value: new Vector3(-0.72, 0.5, -0.48) },
  uSunLight: { value: new Color(1, 1, 1) },
  uHaze: { value: new Color(1, 1, 1) },
  /** The colour of the light on the sky and its mirror: white by day, deep blue by night. */
  uNight: { value: new Color(1, 1, 1) },
  uCloud: { value: 0 },
  uRain: { value: 0 },
  /** How wet the plants are after a shower. */
  uWet: { value: 0 },
  uBow: { value: 0 },
  /** The height of a flood, or below nothing while there is none. */
  uFlood: { value: -1 },
  /** The painted sky, and how high the land stands in it all the way round. */
  uPicture: { value: null as Texture | null },
  uRidge: { value: null as Texture | null },
  /** How far each spot is from open water, and how tall the reeds stand on the bank there. */
  uPools: { value: null as Texture | null },
};

/** The map of the pools covers this much ground, in world units, with the start in the middle. */
export const POOL_SPAN = 124;
/** The still water lies this far below the ground. */
export const WATER_LEVEL = -0.07;
/** The flood stands this deep in midwinter: over the chrysalis, and well under the camera. */
export const FLOOD = 1.5;

/** A colour from the page's own scale, as a shader's numbers. */
export function ink(hex: number): string {
  const { r, g, b } = new Color(hex);
  return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`;
}

/** Soft patches and dice, for every shader of the fen. */
export const FEN_NOISE = `
float fenDice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float fenSoft(vec2 p) {
  return 0.5 + 0.27 * sin(p.x + 1.7 * sin(p.y * 0.8 + 1.0)) + 0.23 * sin(1.3 * p.y - 0.7 * p.x + 1.3 * sin(p.x * 0.9));
}`;

/** The edge of the water, uneven, and always just outside the round pool that the rules know. */
export const FEN_SHORE = `
uniform sampler2D uPools;
vec2 fenPool(vec2 p) {
  vec2 pool = texture2D(uPools, p / ${POOL_SPAN.toFixed(1)} + 0.5).rg;
  pool.x += 0.055 * sin(p.x * 2.3 + 1.6 * sin(p.y * 1.9)) + 0.035 * sin(p.y * 6.1 + 2.0 * sin(p.x * 4.3)) + 0.012 * sin(p.x * 23.0 + 3.0 * sin(p.y * 17.0));
  return pool;
}`;

/**
 * The ground of the fen: peat with holes in it where the water is, darker and
 * mossier towards the bank, and shining once it is wet. Goes on before followSeasons.
 */
export const FEN_FLOOR = `
  vec2 fenPoolHere = fenPool(vFloor);
  float fenLand = fenPoolHere.x;
  if (fenLand < 0.0 && uFlood < 0.0) discard;
  float fenBank = smoothstep(0.0, 0.7, fenLand);
  float fenLow = fenSoft(vFloor * 3.1) * fenSoft(vFloor * vec2(7.3, 6.1) + 5.0);
  diffuseColor.rgb *= mix(vec3(0.34, 0.33, 0.27), vec3(1.0), fenBank);
  // Bright moss along the water's edge.
  float fenMoss = smoothstep(0.1, 0.3, fenLand) * (1.0 - smoothstep(0.35, 0.95, fenLand));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.02, 1.42, 0.62) + vec3(0.004, 0.016, 0.0), fenMoss * 0.75);
  if (fenLand < 0.0) diffuseColor.rgb *= 0.55;
  // Far off, the painted tiles would show as rows. Drifts of green and straw lie over them instead.
  float fenFar = smoothstep(12.0, 42.0, distance(vFloorAt, cameraPosition));
  float fenDrift = fenSoft(vFloor * 0.19) * 0.65 + fenSoft(vFloor.yx * 0.57 + 4.0) * 0.35;
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(${ink(0x55692f)}, ${ink(0x94904f)}, smoothstep(0.3, 0.8, fenDrift)), fenFar * 0.72);
  float fenSoak = uWet * (0.6 + 0.4 * smoothstep(0.35, 0.1, fenLow));
  diffuseColor.rgb *= 1.0 - 0.42 * fenSoak;
  float fenPuddle = uWet * smoothstep(0.09, 0.03, fenLow) * fenBank * (1.0 - step(0.0, uFlood));
  if (fenPuddle > 0.01) {
    vec3 fenRay = vFloorAt - cameraPosition;
    float fenAway = length(fenRay);
    fenRay /= fenAway;
    float fenFacing = 1.0 - clamp(-fenRay.y, 0.0, 1.0);
    vec3 fenSeen = fenMirror(vec3(fenRay.x, abs(fenRay.y) + 0.02, fenRay.z), 2.0);
    // Laid over the lit ground, which has the haze put on afterwards.
    float fenShine = fenPuddle * (0.05 + 0.42 * fenFacing * fenFacing * fenFacing) * smoothstep(34.0, 12.0, fenAway);
    diffuseColor.rgb *= 1.0 - fenShine;
    totalEmissiveRadiance += fenSeen * fenShine;
    totalEmissiveRadiance += uSunLight * fenPuddle * 0.6 * pow(max(dot(reflect(fenRay, vec3(0.0, 1.0, 0.0)), uSun), 0.0), 90.0);
  }`;

/**
 * Stands in for the seasons of the other places. The green turns to straw and not
 * to rust, what is under water is dimmed by it, and what is wet shines.
 */
export const FEN_SURFACE = `
  {
    vec3 fenAt = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec3 fenEye = normalize(vViewPosition);
    vec3 fenUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    vec3 fenSun = (viewMatrix * vec4(uSun, 0.0)).xyz;
    if (uAutumn + uCold + uSnow > 0.001) {
      float fenLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
      float fenPatch = 0.5 + 0.3 * sin(fenAt.x * 1.7 + 1.4 * sin(fenAt.z * 1.3)) + 0.2 * sin(fenAt.z * 5.3 - fenAt.x * 3.8);
      diffuseColor.rgb = mix(diffuseColor.rgb, fenLum * mix(vec3(1.9, 1.36, 0.62), vec3(1.7, 1.06, 0.42), fenPatch), uAutumn * 0.86);
      diffuseColor.rgb = mix(diffuseColor.rgb, fenLum * vec3(1.12, 1.06, 0.98), uCold * 0.5);
      // A dusting on the tops, and none where the water is.
      float fenFrost = uSnow * 0.44 * smoothstep(0.15, 0.9, abs(dot(normal, fenUp))) * smoothstep(0.0, 0.25, fenAt.y - uFlood)
        * smoothstep(0.5, 0.95, fenPatch + 0.35 * uSnow);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.76), fenFrost);
    }
    float fenBelow = uFlood - fenAt.y;
    if (uFlood > 0.0 && fenBelow > 0.0) {
      // The longer the way through the water, the more of its own colour is seen.
      float fenWay = fenBelow / max(dot(fenEye, fenUp), 0.16);
      float fenMurk = 1.0 - exp(-0.3 * fenWay);
      diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.8, 0.98, 0.95), ${ink(0x5a7a76)}, fenMurk);
      vec2 fenNet = fenAt.xz * 2.4 + 0.5 * vec2(sin(uAirTime * 0.7 + fenAt.z * 2.0), cos(uAirTime * 0.6 + fenAt.x * 2.3));
      float fenLine = 1.0 - abs(sin(fenNet.x + 1.3 * sin(fenNet.y * 1.2 + uAirTime * 0.5)) * 0.6 + sin(fenNet.y * 1.4 - uAirTime * 0.4) * 0.4);
      totalEmissiveRadiance += diffuseColor.rgb * uSunLight * 1.5 * pow(max(fenLine, 0.0), 5.0) * exp(-0.9 * fenBelow);
    } else {
#ifndef FEN_FLOOR
      // A low sun comes through the leaves on the side away from it.
      float fenThrough = pow(max(-dot(fenEye, fenSun), 0.0), 3.0);
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.05, 1.0, 0.6) * uSunLight * fenThrough * 0.55;
      if (uWet > 0.001) {
        diffuseColor.rgb *= 1.0 - 0.2 * uWet;
        float fenGleam = pow(max(dot(reflect(-fenSun, normal), fenEye), 0.0), 18.0);
        totalEmissiveRadiance += uWet * (uSunLight * vec3(1.0, 0.9, 0.7) * fenGleam * 0.22 + uHaze * uNight * 0.05);
      }
#endif
    }
  }`;

export const FEN_AIR = `
uniform float uAirTime, uCloud, uRain, uWet, uBow, uFlood;
uniform vec3 uSun, uSunLight, uHaze, uNight;`;
