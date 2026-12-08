/* Stedy's badge in 3D for stedyy.com: the app's pill badge, its painting on a brass body.
   The app draws the body in Skia as 26 flat slices (src/components/badge-frame-geometry.ts: rim C, a capsule
   110 deep on the painting's 1000 × 400 plane, whose edge rounds out and then tucks back toward the rear, in
   six brass shades that run across the face). three.js needs a solid, so the same numbers make one here: the
   same profile swept round the same capsule, the same brass as the metal's colour, the painting on its front.
   Written for the site (the app has no three.js badge); if the app's rim changes, change the numbers here.
   Units are the painting's until the model is scaled. */
import * as THREE from 'three';

const DEPTH = 110; // BADGE_FRAME_DEPTH
const FRONT_RADIUS = 186; // the front lip, flush with the painting's own printed rim (974 × 374)
const BULGE = 16;
const TUCK = 16;
const HALF_LINE = 300; // the capsule's centre line runs from x 200 to 800 at y 200
// The brass shades and where they fall, across the face's plane from (0, 40) to (980, 320) (badge-rim.tsx).
const BRASS = ['#885124', '#efc17d', '#b88043', '#9b632d', '#e6ac59', '#78451e'];
const STOPS = [0, 0.15, 0.40, 0.61, 0.82, 1];
const SHADE_FROM = new THREE.Vector2(0, 40);
const SHADE_TO = new THREE.Vector2(980, 320);

// How it rests in the app: tipped back 18° and turned 16°, so its lower edge and one side show.
export const BADGE_REST = { pitch: 18, yaw: 16 };

// The body's radius from its front lip (t 0) to its back (t 1): FRAME_SLICES' formula.
const radiusAt = (t) => FRONT_RADIUS + BULGE * Math.sin(Math.PI * Math.min(1, t * 1.15)) - TUCK * t * t;

// The lens the plate is seen through (plate-scene.js), so a badge beside a plate looks photographed with it.
const CAMERA_FOV = 22;
const CAMERA_DISTANCE = 10;
const VIEW = 2 * CAMERA_DISTANCE * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
// The square view is this many badge widths across, leaving room for the body's edge as it turns.
export const BADGE_VIEW = 1.2;
const SCALE = VIEW / (1000 * BADGE_VIEW);

const ARC = 28; // segments to each rounded end
const LINE = 14; // segments along each straight side, so the brass shades have vertices to sit on
const ROWS = 32; // steps from the front lip to the back

// The capsule's outline as a loop, anticlockwise seen from the front: where each point's circle is centred
// (cx) and which way is out (nx, ny). A point of radius r sits at (cx + r·nx, r·ny).
function outline() {
  const loop = [];
  for (let i = 0; i < ARC; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / ARC;
    loop.push([HALF_LINE, Math.cos(a), Math.sin(a)]);
  }
  for (let i = 0; i < LINE; i++) loop.push([HALF_LINE - (2 * HALF_LINE * i) / LINE, 0, 1]);
  for (let i = 0; i < ARC; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / ARC;
    loop.push([-HALF_LINE, Math.cos(a), Math.sin(a)]);
  }
  for (let i = 0; i < LINE; i++) loop.push([-HALF_LINE + (2 * HALF_LINE * i) / LINE, 0, -1]);
  return loop;
}

// The brass shade at a point of the body, by where it falls on the face's plane (the app's gradient,
// blended in sRGB as Skia blends it), as the linear colour three.js wants.
const stops = BRASS.map((hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace));
const span = SHADE_TO.clone().sub(SHADE_FROM);
function brassAt(x, y, out) {
  // model x, y (centre 0, 0, y up) back to the painting's (left 0, top 0, y down)
  const along = ((x + 500 - SHADE_FROM.x) * span.x + (200 - y - SHADE_FROM.y) * span.y) / span.lengthSq();
  const g = Math.min(1, Math.max(0, along));
  let i = 1;
  while (i < STOPS.length - 1 && g > STOPS[i]) i++;
  const f = (g - STOPS[i - 1]) / (STOPS[i] - STOPS[i - 1]);
  // setStyle above read the hex numbers as they are (no conversion), so this blend is in sRGB
  return out.copy(stops[i - 1]).lerp(stops[i], f).convertSRGBToLinear();
}

function bodyGeometry() {
  const loop = outline();
  const n = loop.length;
  const position = [];
  const normal = [];
  const color = [];
  const index = [];
  const tint = new THREE.Color();
  const push = (x, y, z, nx, ny, nz) => {
    position.push(x, y, z);
    const length = Math.hypot(nx, ny, nz);
    normal.push(nx / length, ny / length, nz / length);
    brassAt(x, y, tint);
    color.push(tint.r, tint.g, tint.b);
  };

  // The wall: every outline point at every step back. Its normal leans forward where the radius is still
  // growing (the lip catches the light) and back where it tucks in.
  for (let row = 0; row <= ROWS; row++) {
    const t = row / ROWS;
    const r = radiusAt(t);
    const step = 0.5 / ROWS;
    const slope = (radiusAt(Math.min(1, t + step)) - radiusAt(Math.max(0, t - step))) / (Math.min(1, t + step) - Math.max(0, t - step));
    const z = DEPTH / 2 - DEPTH * t;
    for (const [cx, nx, ny] of loop) push(cx + r * nx, r * ny, z, DEPTH * nx, DEPTH * ny, slope);
  }
  for (let row = 0; row < ROWS; row++) {
    for (let i = 0; i < n; i++) {
      const a = row * n + i;
      const b = row * n + ((i + 1) % n);
      const c = a + n;
      const d = b + n;
      index.push(a, c, b, b, c, d);
    }
  }

  // The front, under the painting, and the plain brass back.
  for (const [t, facing] of [[0, 1], [1, -1]]) {
    const r = radiusAt(t);
    const z = facing * DEPTH / 2;
    const centre = position.length / 3;
    push(0, 0, z, 0, 0, facing);
    for (const [cx, nx, ny] of loop) push(cx + r * nx, r * ny, z, 0, 0, facing);
    for (let i = 0; i < n; i++) {
      const a = centre + 1 + i;
      const b = centre + 1 + ((i + 1) % n);
      if (facing > 0) index.push(centre, a, b);
      else index.push(centre, b, a);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  return geometry;
}

/* One badge: `art` is its painting as a texture (1000 × 400, see-through outside the pill), `studio` the
   plate's reflection map (a plate scene's scene.environment), so brass and plate mirror the same room, and
   `light` the colour of the lights (the Forge's cream). pose() takes the app's angles in degrees. */
export function createBadgeScene({ art, studio, light }) {
  const scene = new THREE.Scene();
  scene.environment = studio;

  // Polished metal has no colour of its own to light: what shows is the studio it mirrors and the glint of
  // these two lamps, one high on the left and a softer one low on the right.
  const key = new THREE.DirectionalLight(light, 1.6);
  key.position.set(-3, 4.5, 6);
  const fill = new THREE.DirectionalLight(light, 0.55);
  fill.position.set(4, -2, 5);
  scene.add(key, fill);

  const brass = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 1, roughness: 0.3, envMapIntensity: 1.7,
  });
  // The painting carries its own light, as in the app, where it is a plain picture: it glows in its own
  // colours, untouched by the tone curve, and over it lies a clear coat that takes a soft sheen from the
  // studio as the badge turns (the app's shine).
  const print = new THREE.MeshStandardMaterial({
    map: art, color: 0x000000, emissive: 0xffffff, emissiveMap: art,
    roughness: 0.32, metalness: 0, envMapIntensity: 2.2,
    transparent: true, depthWrite: false, toneMapped: false,
  });

  const body = new THREE.Mesh(bodyGeometry(), brass);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1000, 400), print);
  face.position.z = DEPTH / 2 + 0.6;
  const model = new THREE.Group();
  model.add(body, face);
  model.scale.setScalar(SCALE);
  const root = new THREE.Group();
  root.rotation.order = 'YXZ'; // tipped first, then turned, as the app's frameProjection does
  root.add(model);
  scene.add(root);

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
  camera.position.set(0, 0, CAMERA_DISTANCE);

  return {
    scene,
    camera,
    // pitch tips the face up (its lower edge shows), yaw turns it to the right (its left side shows)
    pose({ pitch, yaw, roll = 0 }) {
      root.rotation.set(-THREE.MathUtils.degToRad(pitch), THREE.MathUtils.degToRad(yaw), THREE.MathUtils.degToRad(roll));
    },
    dispose() {
      body.geometry.dispose();
      face.geometry.dispose();
      brass.dispose();
      print.dispose();
      art.dispose();
    },
  };
}
