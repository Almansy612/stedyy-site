/* Stedy's 3D plate on stedyy.com: the app's own plate (assets/plate/, compiled from the app's
   src/components/plate-logo/plate-scene.ts with its grain and print), lit in the Forge's gold and cream as
   the paywall lights it (paywall-plate.tsx). The hero's plate starts on the phone's Home, rises out of it,
   then turns over like a coin through the paywall's six road plates with the paywall's own motion
   (paywall-motion.ts). site.js decides where it sits on every frame. */
import * as THREE from 'three';
import { createPlateScene, REST } from './plate/plate-scene.js?v=20261202';

const V = '?v=20261210';

// The paywall's light on every design, whatever the theme: halo gold, light cream, shade iron (Forge tokens).
const LIGHT = { halo: '#E3B26F', light: '#F4EDE4', shade: '#2A2420' };

// Each design's rubber, hub and lip, from the app's PlateSkins (theme.ts).
const SKINS = {
  'hephaestus-anvil': { body: '#2A2F35', steel: '#B4BCC3', rim: '#E07F36' },
  'nemean-gold': { body: '#512E34', steel: '#D6A45F', rim: '#D6A45F' },
  'jade-laurel': { body: '#126B50', steel: '#E5B95D', rim: '#E5B95D' },
  'celestial-vault': { body: '#333249', steel: '#BCA697', rim: '#BCA697' },
  'ember-phoenix': { body: '#211D22', steel: '#B97640', rim: '#D19856' },
  'solar-crown': { body: '#9A532F', steel: '#F4CF85', rim: '#F4CF85' },
  'world-serpent': { body: '#194A45', steel: '#CFAD72', rim: '#CFAD72' },
};

// The premium plates the app's paywall turns through, in its order (PAYWALL_PLATES, paywall-plate.tsx): road
// plates, each a different look. Their faces carry 20 KG, printed as the app prints it (plate-weight.ts).
export const HERO_PLATES = ['nemean-gold', 'jade-laurel', 'celestial-vault', 'ember-phoenix', 'solar-crown', 'world-serpent'];

// The paywall's coin turn (paywall-motion.ts): each design faces you HOLD seconds, swaying a little as if it
// hung on a peg, then the plate turns over on its upright axis in TURN seconds and the next design comes
// round. The design changes only while the plate is edge-on, so nothing pops.
const HOLD = 2.8;
const TURN = 1.2;
const CYCLE = HOLD + TURN;
const EDGE = Math.PI / 2 - REST.y;
const easeInOutCubic = (f) => (f < .5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2);
function coinPose(t) {
  const cycle = Math.floor(t / CYCLE);
  const into = t - cycle * CYCLE;
  const turned = into < HOLD ? 0 : Math.PI * easeInOutCubic(Math.min(1, (into - HOLD) / TURN));
  const over = turned >= EDGE;
  return {
    index: cycle + (over ? 1 : 0),
    turning: into >= HOLD,
    spin: .07 * Math.sin(2 * Math.PI * t / 9),
    leanX: over ? turned - Math.PI : turned,
    leanY: .06 * Math.sin(2 * Math.PI * t / 6.5),
  };
}

// Each face is fetched once, whichever plate asks for it first.
const faces = new Map();
function faceImage(design) {
  if (!faces.has(design)) {
    const img = new Image();
    img.decoding = 'async';
    img.src = new URL(`img/plates/${design}.png${V}`, import.meta.url).href;
    faces.set(design, img.decode().then(() => img));
  }
  return faces.get(design);
}

function faceTexture(img, renderer) {
  const texture = new THREE.Texture(img);
  // top row first, the way the app reads its faces (the scene turns the ring's v over to keep them upright)
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.max(1, Math.min(4, renderer.capabilities.getMaxAnisotropy()));
  texture.needsUpdate = true;
  return texture;
}

async function buildPlate(design, renderer) {
  const img = await faceImage(design);
  return createPlateScene({ ...LIGHT, ...SKINS[design], printRelief: .002 }, faceTexture(img, renderer));
}

function makeRenderer(canvas, extra = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, ...extra });
  // as in the app: the studio's reflections roll off softly instead of clipping to flat white
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

// Puts the plate's square view (`view` CSS px wide) with its centre at (cx, cy) on a canvas w × h. The camera
// stays square on the plate, exactly as in the app; the canvas is a window onto that larger view.
function place(camera, w, h, cx, cy, view) {
  camera.aspect = 1;
  camera.setViewOffset(view, view, view / 2 - cx, view / 2 - cy, w, h);
  camera.updateProjectionMatrix();
}

/* The hero plate: one canvas over the whole stage. set() places it from screen numbers:
   cx, cy (its centre) and view (its square view's width) in CSS pixels; spin (on its axle) and tip
   (tipped back) in radians; free 0..1, how far it has left the phone. */
export async function createHero(stage, { reduceMotion }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'plate-gl';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = makeRenderer(canvas, { powerPreference: 'high-performance' });
  // every design is made before the plate shows, so a turn never waits on one (as on the paywall)
  const plates = await Promise.all(HERO_PLATES.map((design) => buildPlate(design, renderer)));
  stage.querySelector('.rig').after(canvas);

  let w = 1;
  let h = 1;
  function resize() {
    w = stage.clientWidth;
    h = stage.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
  }
  resize();

  let state = null;
  let clock = 0; // seconds the coin has been turning
  let coin = coinPose(0);
  const lean = { x: 0, y: 0 };
  let aim = { x: 0, y: 0 };
  function draw() {
    if (!state) return;
    const plate = plates[coin.index % plates.length];
    place(plate.camera, w, h, state.cx, state.cy, state.view);
    plate.pose({
      spin: state.spin + coin.spin * state.free,
      leanX: coin.leanX + lean.x * state.free,
      leanY: state.tip + (coin.leanY + lean.y) * state.free,
    });
    renderer.render(plate.scene, plate.camera);
  }

  // Out of the phone it turns over like a coin and leans toward the cursor. A turn under way always
  // finishes, so scrolling back never stops it edge-on.
  let visible = true;
  let raf = 0;
  let last = 0;
  const turns = () => !reduceMotion && state && (state.free > .999 || coin.turning);
  const alive = () => visible && !document.hidden && !reduceMotion && state && (state.free > .02 || coin.turning);
  function tick(t) {
    raf = 0;
    const dt = last ? Math.min((t - last) / 1000, .05) : 0;
    last = t;
    if (turns()) {
      clock += dt;
      coin = coinPose(clock);
    }
    lean.x += (aim.x - lean.x) * .07;
    lean.y += (aim.y - lean.y) * .07;
    draw();
    if (alive()) raf = requestAnimationFrame(tick);
    else last = 0;
  }
  const kick = () => { if (!raf && alive()) raf = requestAnimationFrame(tick); };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; kick(); }).observe(stage);
  document.addEventListener('visibilitychange', kick);
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    aim = { x: (e.clientX / w - .5) * .4, y: (e.clientY / h - .5) * .3 };
  });
  stage.addEventListener('pointerleave', () => { aim = { x: 0, y: 0 }; });

  return {
    set(next) { state = next; draw(); kick(); },
    resize() { resize(); draw(); },
  };
}

/* Still plates (Free and Premium): drawn once each by a small renderer, copied into 2D canvases, then the
   renderer lets go of its WebGL context. Each target: { canvas, design, pose: { spin, leanX, leanY } }. */
export async function paintStills(targets) {
  const renderer = makeRenderer(document.createElement('canvas'), { preserveDrawingBuffer: true });
  const dpr = Math.min(devicePixelRatio || 1, 2);
  try {
    for (const t of targets) {
      const px = Math.max(1, Math.round(t.canvas.clientWidth * dpr));
      renderer.setPixelRatio(1);
      renderer.setSize(px, px, false);
      const plate = await buildPlate(t.design, renderer);
      place(plate.camera, px, px, px / 2, px / 2, px);
      plate.pose(t.pose);
      renderer.render(plate.scene, plate.camera);
      t.canvas.width = px;
      t.canvas.height = px;
      t.canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
      plate.dispose();
    }
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
