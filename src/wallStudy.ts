// A close look at the actual game rigs while the coastal level is in development.
import {
  DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, PlaneGeometry,
  Scene, ShadowMaterial, WebGLRenderer,
} from 'three';
import { createAssetManager } from './assets/assetManager';
import { createButterflyVisual } from './butterfly';
import type { StudyModels } from './data/levels';
import { createStrideAnimator, isStrideRig } from './stride';

type Models = StudyModels;
type Subject = keyof Models;

export function openWallStudy(parent: HTMLElement, models: Models, back: () => void) {
  const panel = document.createElement('div');
  panel.className = 'overlay';
  panel.innerHTML = `
    <section class="journal-card study" role="dialog" aria-modal="true" aria-label="Wall Brown" data-scrollable="true">
      <div class="guide-header">
        <div><p class="eyebrow">Field Journal · Up close</p><h2>Wall Brown</h2></div>
        <button class="icon-btn" type="button" aria-label="Back to the journal">×</button>
      </div>
      <div class="study-buttons" role="group" aria-label="Specimen">
        <button type="button" data-subject="male">Male</button>
        <button type="button" data-subject="female">Female</button>
        <button type="button" data-subject="caterpillar">Caterpillar</button>
      </div>
      <canvas width="840" height="560" aria-label="Wall Brown model"></canvas>
      <div class="study-buttons" role="group" aria-label="Pose"></div>
      <p class="journal-note" aria-live="polite">Loading the models…</p>
    </section>`;
  parent.append(panel);
  const close = panel.querySelector('button')!;
  close.onclick = back;
  close.focus();
  const canvas = panel.querySelector('canvas')!;
  const buttons = panel.querySelectorAll<HTMLButtonElement>('[data-subject]');
  const actions = panel.querySelectorAll('.study-buttons')[1];
  const note = panel.querySelector('p.journal-note')!;
  const assets = createAssetManager();
  let dispose: (() => void) | undefined;
  buttons.forEach(b => b.disabled = true);

  async function show() {
    await assets.loadManifest(new Set(Object.values(models)));
    // The adults are marked to come after everything else. Here there is nothing else.
    await assets.loadLater();
    if (!panel.isConnected) return;
    const body = assets.instantiate(models.caterpillar);
    if (!body || !isStrideRig(body) || !assets.hasCustomModel(models.male) ||
        !assets.hasCustomModel(models.female)) throw new Error('Missing Wall Brown model');
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.shadowMap.enabled = true;
    const scene = new Scene();
    const camera = new OrthographicCamera(-1.2, 1.2, 0.8, -0.8, 0.1, 12);
    const sun = new DirectionalLight(0xffedcb, 2.1);
    sun.position.set(-3, 6, -2);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 5;
    const floor = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: 0.21 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor, sun, new HemisphereLight(0xfffaf0, 0xe7e6d3, 1.8), body);
    const adults = {
      male: createButterflyVisual(scene, assets, models.male, 'male', 0, 'wall'),
      female: createButterflyVisual(scene, assets, models.female, 'female', 0, 'wall'),
    };
    const stride = createStrideAnimator(body);
    body.position.z = -0.92;
    let subject: Subject = 'male';
    let action = 0;
    let time = 0;
    let travel = 0;
    let last = performance.now();
    let azimuth = 0, altitude = 1.34, zoom = 1, height = 0.2, depth = 0;
    const pose = { x: 0, y: 0, z: 0, yaw: 0, turnRate: 0, bank: 0, soar: 0, rest: 1,
      climb: 0, spread: 1, shut: 0 };

    const select = (next: Subject) => {
      const wasLarva = subject === 'caterpillar';
      if (wasLarva) action = 0;
      subject = next;
      const larva = subject === 'caterpillar';
      if (wasLarva !== larva) {
        azimuth = larva ? -1.39 : 0;
        altitude = larva ? 0.34 : 1.34;
        height = 0.2;
        depth = pose.y = 0;
        zoom = 1;
      }
      if (subject !== 'caterpillar') {
        // Show the same pose immediately when comparing the two sexes.
        pose.rest = action === 2 ? 0 : 1;
        pose.shut = action === 1 ? 1 : 0;
        adults[subject].update(2, time, pose);
      }
      body.visible = larva;
      adults.male.root.visible = subject === 'male';
      adults.female.root.visible = subject === 'female';
      canvas.classList.toggle('grass', larva);
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.subject === subject)));
      const labels = larva ? ['Crawl', 'Feed', 'Hide'] : ['Bask', 'Fold wings', 'Fly'];
      actions.replaceChildren(...labels.map((label, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.onclick = () => {
          action = i;
          for (const b of actions.children) b.setAttribute('aria-pressed', String(button === b));
          note.textContent = larva
            ? 'Look for the pale line along its flank and the fine hairs that catch the light.'
            : action === 1
              ? 'Follow the little rings round the hindwing. The larger eye sits on the wing behind it.'
              : subject === 'male'
                ? 'The broad dark streak across each forewing is made of scent scales.'
                : 'Compare her forewings with his. The female has fine lines where he has a broad streak.';
        };
        return button;
      }));
      (actions.children[larva ? 0 : action] as HTMLButtonElement).click();
    };
    buttons.forEach(b => {
      b.disabled = false;
      b.onclick = () => select(b.dataset.subject as Subject);
    });
    select('male');

    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt;
      const larva = subject === 'caterpillar';
      const closed = !larva && action === 1;
      const flying = !larva && action === 2;
      const ease = 1 - Math.exp(-6 * dt);
      if (subject === 'caterpillar') {
        const step = action === 0 ? dt * 0.35 : 0;
        travel += step;
        stride.bend(1, -Math.atan(0.33 * Math.cos(3 * travel)), (distance, point) => {
          point.set(0.11 * Math.sin(3 * (distance - travel)), 0, distance);
        }, null, 0);
        stride.animate(dt, step, 1, action === 2 ? 1 : 0,
          action === 1 ? time % 1 : null);
      } else {
        pose.rest = flying ? 0 : 1;
        pose.shut = closed ? 1 : 0;
        pose.y += ((flying ? 0.57 : 0) - pose.y) * ease;
        adults[subject].update(dt, time, pose);
      }
      // Move around the animal as it settles, so the two wing surfaces take turns.
      azimuth += ((larva ? -1.39 : closed ? -1.5 : flying ? -0.48 : 0) - azimuth) * ease;
      altitude += ((larva ? 0.34 : closed ? 0.18 : flying ? 0.8 : 1.34) - altitude) * ease;
      height += ((larva ? 0.2 : closed ? 0.66 : flying ? 0.86 : 0.2) - height) * ease;
      depth += ((closed ? 0.29 : 0) - depth) * ease;
      zoom += ((closed ? 1.06 : flying ? 0.84 : 1) - zoom) * ease;
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      camera.position.set(4 * Math.cos(altitude) * Math.sin(azimuth),
        height + 4 * Math.sin(altitude), depth + 4 * Math.cos(altitude) * Math.cos(azimuth));
      camera.lookAt(0, height, depth);
      renderer.render(scene, camera);
    }
    frame(last);
    renderer.setAnimationLoop(frame);
    dispose = () => {
      renderer.setAnimationLoop(null);
      stride.dispose();
      sun.shadow.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }

  void show().catch(error => {
    console.warn('[Journal] Wall Brown preview unavailable.', error);
    note.textContent = 'The models could not be shown. Close this page and try again.';
  });
  return () => {
    dispose?.();
    panel.remove();
  };
}
