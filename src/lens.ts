// Turns one frozen moment into a photograph. The scene is drawn once more,
// square and close, then everything nearer or further than the subject falls out
// of focus. This runs only when the shutter is pressed, so play never pays for it.

import {
  DepthTexture,
  LinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  UnsignedIntType,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

/** Pixels along each side of a finished photo. */
export const PHOTO_SIZE = 1080;
/** Drawn larger first, so that grass and antennae come out smooth. */
const OVERSAMPLE = 1.5;

export interface Lens {
  /**
   * `focus` is how far away the subject is, and `depth` how far in front of and
   * behind it stays sharp, both in world units.
   */
  take(scene: Scene, camera: PerspectiveCamera, focus: number, depth: number): Promise<Blob>;
}

export function createLens(renderer: WebGLRenderer): Lens {
  return {
    take(scene, camera, focus, depth) {
      const size = Math.round(PHOTO_SIZE * OVERSAMPLE);
      const sharp = new WebGLRenderTarget(size, size, {
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        colorSpace: SRGBColorSpace,
        // The colours arrive ready for the screen, so nothing may convert them again.
        internalFormat: 'RGBA8',
        depthTexture: new DepthTexture(size, size, UnsignedIntType),
      });
      sharp.depthTexture!.minFilter = sharp.depthTexture!.magFilter = NearestFilter;
      // Three only colours a picture for the screen when it draws to the screen or
      // to a headset. Saying this is a headset reuses every shader that play has
      // already built. Without it, each would be built again and freeze the phone.
      Object.assign(sharp, { isXRRenderTarget: true });

      const developed = new WebGLRenderTarget(PHOTO_SIZE, PHOTO_SIZE, { depthBuffer: false });
      const film = createFilm();
      film.uniforms.tColour.value = sharp.texture;
      film.uniforms.tDepth.value = sharp.depthTexture;
      film.uniforms.clip.value.set(camera.near, camera.far);
      film.uniforms.focus.value = focus;
      film.uniforms.depth.value = depth;

      const before = renderer.getRenderTarget();
      const pixels = new Uint8Array(PHOTO_SIZE * PHOTO_SIZE * 4);
      try {
        renderer.setRenderTarget(sharp);
        renderer.render(scene, camera);
        renderer.setRenderTarget(developed);
        renderer.render(film.scene, film.camera);
        renderer.readRenderTargetPixels(developed, 0, 0, PHOTO_SIZE, PHOTO_SIZE, pixels);
      } finally {
        renderer.setRenderTarget(before);
        sharp.depthTexture!.dispose();
        sharp.dispose();
        developed.dispose();
        film.dispose();
      }
      return print(pixels);
    },
  };
}

/** The graphics card counts rows from the bottom, and a picture from the top. */
function print(pixels: Uint8Array): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_SIZE;
  const paint = canvas.getContext('2d');
  if (!paint) return Promise.reject(new Error('Could not print the photo'));
  const image = paint.createImageData(PHOTO_SIZE, PHOTO_SIZE);
  const row = PHOTO_SIZE * 4;
  for (let y = 0; y < PHOTO_SIZE; y++) {
    const from = (PHOTO_SIZE - 1 - y) * row;
    image.data.set(pixels.subarray(from, from + row), y * row);
  }
  paint.putImageData(image, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not print the photo'))),
      'image/jpeg',
      0.88,
    );
  });
}

function createFilm() {
  const uniforms = {
    tColour: { value: null as WebGLRenderTarget['texture'] | null },
    tDepth: { value: null as DepthTexture | null },
    clip: { value: new Vector2() },
    focus: { value: 1 },
    depth: { value: 0.5 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tColour;
      uniform highp sampler2D tDepth;
      uniform vec2 clip;
      uniform float focus;
      uniform float depth;
      varying vec2 vUv;

      const int SAMPLES = 128;
      // The widest blur, as a share of the photo's width.
      const float WIDEST = 0.024;

      float distanceAt(vec2 at) {
        float z = texture2D(tDepth, at).x;
        return clip.x * clip.y / (clip.y - z * (clip.y - clip.x));
      }
      // How blurred something is at this distance, from 0 to 1. Like a real close-up
      // lens, it falls away faster in front of the subject than behind it.
      float blurAt(float away) {
        float out_ = max(0.0, abs(away - focus) - depth);
        return clamp(out_ / away * 1.5, 0.0, 1.0);
      }
      vec3 light(vec2 at) {
        return pow(texture2D(tColour, at).rgb, vec3(2.2));
      }

      void main() {
        float here = distanceAt(vUv);
        float own = blurAt(here);
        // What is here or behind, and what spreads over it from in front.
        vec4 back = vec4(light(vUv), 1.0);
        vec4 front = vec4(0.0);
        // A different turn for each pixel, or the pattern of samples shows as stripes.
        float spin = 6.28318 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        for (int i = 0; i < SAMPLES; i++) {
          float r = sqrt((float(i) + 0.5) / float(SAMPLES));
          float turn = float(i) * 2.39996 + spin;
          vec2 at = vUv + vec2(cos(turn), sin(turn)) * r * WIDEST;
          float away = distanceAt(at);
          bool nearer = away < here * 0.96;
          float weight = smoothstep(r - 0.12, r + 0.02, nearer ? blurAt(away) : own);
          vec4 sampled = vec4(light(at), 1.0) * weight;
          if (nearer) front += sampled;
          else back += sampled;
        }
        vec3 colour = back.rgb / back.a;
        if (front.a > 0.0) {
          colour = mix(colour, front.rgb / front.a, min(1.0, 1.3 * front.a / float(SAMPLES)));
        }
        colour = pow(colour, vec3(1.0 / 2.2));
        float corner = length(vUv - 0.5);
        colour *= 1.0 - 0.34 * smoothstep(0.36, 0.76, corner);
        gl_FragColor = vec4(colour, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const geometry = new PlaneGeometry(2, 2);
  const sheet = new Mesh(geometry, material);
  sheet.frustumCulled = false;
  const scene = new Scene();
  scene.add(sheet);
  return {
    scene,
    camera: new OrthographicCamera(),
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
