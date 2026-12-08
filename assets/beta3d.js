/* The waitlist page's live pieces (stedyy.com/beta, D-180): the app's own plates and badges in 3D around the
   words. Plates are the app's plate (assets/plate/, as on the home page) in three more of its designs; badges
   are the app's pill badges on their brass body (assets/badge/badge-scene.js). Each piece has a place on the
   page, an empty square (.beta-piece) that shows a still picture of it from the first moment. beta.js loads
   this file once the page has drawn, unless Reduce Motion or Data Saver is on; then the stills stay.
   One canvas lies over the whole page area and every piece is drawn into it at its square, so there is one
   WebGL context however many pieces show. It is still while nothing is near the screen or the tab is hidden. */
import * as THREE from 'three';
import { createPlateScene } from './plate/plate-scene.js?v=20261202';
import { BADGE_REST, createBadgeScene } from './badge/badge-scene.js?v=20261208b';

const V = '?v=20261208b';
// A piece's square view is this many times as wide as its place on the page (.beta-piece::before in beta.css).
const VIEW = 1.2;

// The paywall's light on every piece, as on the home page: halo gold, light cream, shade iron (Forge tokens).
const LIGHT = { halo: '#E3B26F', light: '#F4EDE4', shade: '#2A2420' };

// Each plate's rubber, hub and lip, from the app's PlateSkins (theme.ts). Their faces are the app's own
// (assets/img/plates/<name>-face.webp), with 20 KG printed where the app prints it; the Argo carries
// FOUNDING CREW · MMXXVI there instead.
const PLATES = {
  argo: { body: '#1B1C1F', steel: '#D8DCE1', rim: '#E6E8EC' }, // the founding crew's, platinum on black (D-172)
  'nemean-gold': { body: '#512E34', steel: '#D6A45F', rim: '#D6A45F' }, // the Road of Hercules' legend plate
  'world-serpent': { body: '#194A45', steel: '#CFAD72', rim: '#CFAD72' }, // the Road of Thor's
};

// At the app's rest a plate turns its face to the left (REST.y is -14°), toward the words from the right side of
// the page. The plate on the left side turns the other way by this much, so both face the words.
const TURN_IN = { 'nemean-gold': THREE.MathUtils.degToRad(28) };

// The two legends' badges (special-hercules and special-thor in the app's badge-artwork.ts). Each turns its
// face toward the middle of the page: Hercules sits on the left, Thor on the right.
const BADGES = {
  hercules: { art: 'special-hercules', yaw: BADGE_REST.yaw },
  thor: { art: 'special-thor', yaw: -BADGE_REST.yaw },
};

const TURN = Math.PI * 2;
// Calm: a piece sways a few degrees over about ten seconds and drifts a few pixels, never more.
const FLOAT = 3; // px
// How far a piece leans toward the mouse: this many radians when the cursor is REACH px away, at most.
const LEAN = 0.14;
const REACH = 700;

function image(path) {
  const img = new Image();
  img.decoding = 'async';
  img.src = new URL(path + V, import.meta.url).href;
  return img.decode().then(() => img);
}

function texture(img, renderer, flipY) {
  const map = new THREE.Texture(img);
  map.flipY = flipY;
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = Math.max(1, Math.min(4, renderer.capabilities.getMaxAnisotropy()));
  map.needsUpdate = true;
  return map;
}

// Every piece answers move(t, lean, life): its pose at t seconds, leaning lean.x and lean.y radians toward the
// mouse. life runs 0 to 1 as the sway eases in, so at 0 a piece stands exactly as its still picture shows it.
async function plate(name, renderer, seed) {
  // top row first, the way the app reads its faces (the scene turns the ring's v over to keep them upright)
  const face = texture(await image(`img/plates/${name}-face.webp`), renderer, false);
  const scene = createPlateScene({ ...LIGHT, ...PLATES[name], printRelief: 0.002 }, face);
  const turn = TURN_IN[name] ?? 0;
  return {
    ...scene,
    studio: scene.scene.environment,
    move(t, lean, life) {
      scene.pose({
        // the paywall's sway (paywall-motion.ts), as if it hung on a peg
        spin: life * 0.07 * Math.sin(TURN * t / 9 + seed),
        leanX: turn + life * 0.06 * Math.sin(TURN * t / 11.5 + seed * 2) + lean.x,
        leanY: life * 0.05 * Math.sin(TURN * t / 6.5 + seed * 3) + lean.y,
      });
    },
  };
}

async function badge(name, renderer, seed, studio) {
  const { art, yaw } = BADGES[name];
  const scene = createBadgeScene({ art: texture(await image(`img/badges/${art}.webp`), renderer, true), studio, light: LIGHT.light });
  const degrees = THREE.MathUtils.radToDeg;
  return {
    ...scene,
    move(t, lean, life) {
      scene.pose({
        pitch: BADGE_REST.pitch + life * 2.5 * Math.sin(TURN * t / 8.3 + seed) - degrees(lean.y),
        yaw: yaw + life * 5 * Math.sin(TURN * t / 11 + seed * 2) + degrees(lean.x),
        roll: life * 0.8 * Math.sin(TURN * t / 13 + seed * 3),
      });
    },
  };
}

// Puts a piece's square view (`view` CSS px wide) with its centre at (cx, cy) on a canvas w × h, as plate3d.js
// does: the camera stays square on the piece and the canvas is a window onto that larger view.
function place(camera, w, h, cx, cy, view) {
  camera.aspect = 1;
  camera.setViewOffset(view, view, view / 2 - cx, view / 2 - cy, w, h);
  camera.updateProjectionMatrix();
}

// The still pictures (img/beta/<piece>.webp, shown before the live pieces and instead of them) come from here:
// one piece alone at rest, as the live one stands before it sways, `size` px square on a clear background, as a
// PNG data URL. To make them again, on the page with ?calm (so the live pieces don't start), in the console:
//   (await import('/assets/beta3d.js?v=…')).still('argo', 1200)
// then scale each down to its file (600 px for the badges and road plates, 320 for the Argo) and save as WebP.
export async function still(name, size) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  const studio = createPlateScene({ ...LIGHT, ...PLATES.argo }, new THREE.Texture()).scene.environment;
  const piece = name in PLATES ? await plate(name, renderer, 0) : await badge(name, renderer, 0, studio);
  piece.move(0, { x: 0, y: 0 }, 0);
  piece.camera.aspect = 1;
  piece.camera.updateProjectionMatrix();
  renderer.render(piece.scene, piece.camera);
  const url = renderer.domElement.toDataURL('image/png');
  renderer.dispose();
  return url;
}

export async function start() {
  const stage = document.querySelector('.beta');
  const canvas = document.createElement('canvas');
  canvas.className = 'beta-gl';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  // as in the app: the studio's reflections roll off softly instead of clipping to flat white
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;

  // Only the pieces whose places show on this screen are built (a place hidden by the layout has no size); one
  // that gets a place later, when a phone turns sideways or a window grows, is built then. Plates come first:
  // the badges' brass mirrors the same studio as the plates. Each piece gets its own slow rhythm.
  const places = [...stage.querySelectorAll('.beta-piece')];
  const pieces = [];
  const started = new Set();
  let studio = null;
  let seed = 0;
  // Only pieces within a screen of the window are drawn (the watcher below says which).
  const watcher = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const piece = pieces.find((p) => p.el === entry.target);
      if (piece) piece.near = entry.isIntersecting;
    }
    kick();
  }, { rootMargin: '100% 0px' });
  async function build() {
    const fresh = places.filter((el) => el.offsetWidth > 0 && !started.has(el));
    if (!fresh.length) return false;
    for (const el of fresh) started.add(el);
    const of = (table) => fresh.filter((el) => el.dataset.piece in table);
    const made = await Promise.all(of(PLATES).map(async (el) => ({ el, ...(await plate(el.dataset.piece, renderer, (seed += 1.7))) })));
    // without a plate on screen, a bare one lends its studio
    studio ??= made[0]?.studio ?? createPlateScene({ ...LIGHT, ...PLATES.argo }, new THREE.Texture()).scene.environment;
    made.push(...await Promise.all(of(BADGES).map(async (el) => ({ el, ...(await badge(el.dataset.piece, renderer, (seed += 1.3), studio)) }))));
    // shaders are built off the main thread where the browser can, so the page never stalls on them; elsewhere
    // they are built at the first frame
    if (renderer.extensions.has('KHR_parallel_shader_compile')) {
      await Promise.all(made.map((piece) => renderer.compileAsync(piece.scene, piece.camera)));
    }
    for (const piece of made) {
      pieces.push({ ...piece, near: true, lean: { x: 0, y: 0 }, cx: 0, cy: 0, view: 0 });
      watcher.observe(piece.el);
    }
    return true;
  }
  await build();

  let w = 1;
  let h = 1;
  function measure() {
    const box = stage.getBoundingClientRect();
    w = Math.max(1, Math.round(box.width));
    h = Math.max(1, Math.round(box.height));
    // sharp on dense screens, up to 2 device pixels a point; less on a very large page, to spare its memory
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(8e6 / (w * h)), 4096 / h);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    for (const piece of pieces) {
      const at = piece.el.getBoundingClientRect();
      piece.view = at.width * VIEW;
      piece.cx = at.left - box.left + at.width / 2;
      piece.cy = at.top - box.top + at.height / 2;
    }
  }

  let clock = 0; // seconds the pieces have been moving
  let life = 0;
  function draw() {
    renderer.clear();
    for (const piece of pieces) {
      if (!piece.near || !piece.view) continue;
      piece.move(clock, piece.lean, life);
      place(piece.camera, w, h, piece.cx, piece.cy + life * FLOAT * Math.sin(TURN * clock / 7.3 + piece.cx), piece.view);
      renderer.render(piece.scene, piece.camera);
    }
  }

  // The mouse, where there is one: each piece leans a little toward it from where it sits.
  let mouse = null;
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse = null; });

  let moving = false; // the stills have gone and the pieces may sway
  let lost = false;
  let raf = 0;
  let last = 0;
  const alive = () => moving && !lost && !document.hidden && pieces.some((piece) => piece.near);
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    clock += dt;
    life = Math.min(1, life + dt / 1.6);
    const box = mouse && stage.getBoundingClientRect();
    const ease = 1 - Math.exp(-dt * 3.5);
    for (const piece of pieces) {
      const aim = { x: 0, y: 0 };
      if (mouse) {
        aim.x = LEAN * Math.max(-1, Math.min(1, (mouse.x - box.left - piece.cx) / REACH));
        aim.y = LEAN * Math.max(-1, Math.min(1, (mouse.y - box.top - piece.cy) / REACH));
      }
      piece.lean.x += (aim.x - piece.lean.x) * ease;
      piece.lean.y += (aim.y - piece.lean.y) * ease;
    }
    draw();
    if (alive()) raf = requestAnimationFrame(tick);
    else last = 0;
  }
  const kick = () => { if (!raf && alive()) raf = requestAnimationFrame(tick); };

  // A piece's still picture hides once its live piece is moving over it (.is-drawn in beta.css).
  const drawn = (on) => { for (const piece of pieces) piece.el.classList.toggle('is-drawn', on); };

  // The entrance (the lines rise into place) has to finish first, or the squares are measured mid-rise.
  await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {})));
  stage.append(canvas);
  measure();
  draw();

  // With no piece near the window, or with the tab hidden, nothing runs.
  document.addEventListener('visibilitychange', kick);
  new ResizeObserver(() => {
    measure();
    draw();
    build()
      .then((more) => { if (more && !lost) { measure(); draw(); if (moving) drawn(true); kick(); } })
      .catch((err) => console.warn('Stedy: a 3D piece could not start, so its picture stays.', err));
  }).observe(stage);

  // If the browser takes the context away, the stills come back; if it returns it, the pieces do.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; stage.classList.remove('is-live'); drawn(false); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; measure(); draw(); stage.classList.add('is-live'); drawn(moving); kick(); });

  // The live pieces fade in over their stills, standing exactly as the stills show them; then the stills go
  // and the sway eases in.
  requestAnimationFrame(() => {
    stage.classList.add('is-live');
    setTimeout(() => {
      if (lost) return;
      drawn(true);
      moving = true;
      kick();
    }, 700);
  });
}
