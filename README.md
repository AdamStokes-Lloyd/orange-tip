# Orange-tip

A small open-source 3D game about the life of an orange-tip, a butterfly you can see across the UK in spring (*Anthocharis cardamines*).

This first step is a phone-friendly prototype: you play as the caterpillar and crawl along the ground. Plants, eating, birds, hiding, pupation, sound, and menus come later. They are not in this version.

The code is meant to be read. It uses [Vite](https://vitejs.dev/), TypeScript, and [three.js](https://threejs.org/).

## Run it on your computer

You need [Node.js](https://nodejs.org/), which includes npm.

```bash
npm install
npm run dev
```

Vite prints a local address, usually http://localhost:5173/. Open that in a browser.

On a computer, crawl with the **W A S D** keys or the arrow keys.

## Try it on your phone

The phone and the computer need to be on the same Wi-Fi.

```bash
npm run dev -- --host
```

Vite prints a **Network** address as well as the local one. It looks like `http://192.168.x.x:5173/`. Type that network address into Chrome on the phone.

Touch the **left half** of the screen and slide your thumb. A thumbstick appears under your finger. Slide it to crawl and steer. Let go to stop.

## Build a copy you can host

```bash
npm run build
```

That writes a `dist` folder of plain HTML, CSS, and JavaScript. Upload the folder to any static web host.

Paths in the build are relative (`base: './'` in `vite.config.ts`), so the site still works if it lives in a subfolder, for example `example.com/games/orange-tip/`, or if the files are served as a plain static folder.

To check the build on your own machine:

```bash
npm run preview -- --host
```

## What each file does

- `index.html` — the page. A full-screen canvas, plus the title and the phone viewport settings.
- `src/style.css` — makes the page fill the screen, styles the thumbstick, and stops the phone scrolling or zooming when you touch it.
- `src/main.ts` — starts everything and runs the loop: read the controls, move the caterpillar, update the camera, draw.
- `src/world.ts` — the grass, the warm sunlight, and the soft haze.
- `src/caterpillar.ts` — builds the caterpillar from simple shapes. The head moves, and the rest of the body follows the path the head has walked.
- `src/followCamera.ts` — the camera. It sits low behind the caterpillar and catches up smoothly.
- `src/input.ts` — the thumbstick and the keyboard.
- `vite.config.ts` — settings for Vite. `base: './'` keeps the built file paths relative.
- `LICENSE` — the MIT licence. Copyright Adam Stokes-Lloyd. You can use this code in your own projects.

## Controls

- **Phone:** put a thumb on the left half of the screen, then slide. The caterpillar crawls that way relative to the camera.
- **Computer:** W A S D, or the arrow keys. W / up crawls away from the camera, A / left and D / right steer.
