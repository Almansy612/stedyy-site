import * as THREE from 'three';
import { createMachiningGrain, createRubberGrain } from './plate-grain.js';
import { createPlatePrint } from './plate-print.js';
const FACE_HEIGHT = 0.043;
const TRIM_START = 0.884;
const TRIM_END = 0.995;
const BODY = [
    [0.27, 0.063, 0.50], [0.281, 0.070, 0.70], [0.293, 0.071], [0.305, 0.064],
    [0.32, 0.049, 0.72], [0.335, FACE_HEIGHT, 0.80], [0.36, FACE_HEIGHT],
    [0.785, FACE_HEIGHT], [0.818, FACE_HEIGHT, 0.74], [0.835, 0.041, 0.51],
    [0.849, 0.046, 0.64], [0.865, 0.068], [TRIM_START, 0.088, 0.84],
    [0.895, 0.097], [0.909, 0.101], [0.946, 0.103], [0.961, 0.101],
    [0.976, 0.093], [0.988, 0.077], [TRIM_END, 0.057, 0.72],
    [1, 0.040], [1, 0.018],
];
const HUB = [
    [0.111, 0.078, 0.46], [0.116, 0.092, 0.75], [0.129, 0.103],
    [0.144, 0.108], [0.155, 0.107], [0.164, 0.101, 0.77], [0.175, 0.100],
    [0.235, 0.096], [0.249, 0.091], [0.263, 0.080], [0.272, 0.063, 0.64],
];
// At rest the plate is tipped a little, so a sliver of its rim shows and it reads as solid. Exported for
// the paywall's coin turn, which swaps designs when the plate is edge-on (REST.y + leanX = ±π/2).
export const REST = { x: THREE.MathUtils.degToRad(10), y: THREE.MathUtils.degToRad(-14) };
// The plate's radius in scene units: with the camera below, it fills about 82% of its view.
const RADIUS = 1.59;
// The camera: a narrow lens looking straight at the plate.
const CAMERA_FOV = 22;
const CAMERA_DISTANCE = 10;
// Where stations of the resting plate fall in its square view, as fractions of the view from its left
// and top (0 to 1): each station swept round the axle, tipped by REST and seen through the camera.
// Turning on its axle doesn't change it. Layout that places the plate by a set gap (Home's hero,
// 2026-11-30) uses this, worked out from the geometry, not measured on a screenshot.
function restOutline(stations) {
    const tip = new THREE.Euler(REST.x, REST.y, 0);
    const reach = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
    const point = new THREE.Vector3();
    let left = 1;
    let top = 1;
    let right = 0;
    let bottom = 0;
    for (const [radius, height] of stations) {
        for (let degree = 0; degree < 360; degree += 2) {
            const angle = THREE.MathUtils.degToRad(degree);
            // The model's axle points at the camera (model.rotation.x below), so a station's circle lies
            // across the view, a positive height towards the camera.
            point.set(radius * Math.cos(angle), radius * Math.sin(angle), height).multiplyScalar(RADIUS).applyEuler(tip);
            const scale = 1 / ((CAMERA_DISTANCE - point.z) * reach);
            const x = (1 + point.x * scale) / 2;
            const y = (1 - point.y * scale) / 2;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
        }
    }
    return { left, top, right, bottom };
}
// The whole plate: every station of the body, front and back.
export const PLATE_REST_OUTLINE = restOutline(BODY.flatMap(([radius, height]) => [[radius, height], [radius, -height]]));
// The plate's lit rim, the front of its trim: what the eye takes for the plate on a dark hero. The
// tip shows a sliver of the dark side wall above it and to its right, so the whole outline sits a
// little off the rim's centre; Home centres the plate by this (Abdallah, 2026-11-30: "it should be
// accurately centered with equal spacing").
export const PLATE_REST_FACE = restOutline(BODY.filter(([radius]) => radius >= TRIM_START && radius <= TRIM_END));
// The profile as one closed loop (hole wall down, back face out, rim up, front face in), so the normals
// face outward.
function lathe(half) {
    const points = [new THREE.Vector2(half[0][0], half[0][1])];
    for (const [radius, height] of half)
        points.push(new THREE.Vector2(radius, -height));
    for (let i = half.length - 1; i >= 0; i--)
        points.push(new THREE.Vector2(half[i][0], half[i][1]));
    const geometry = new THREE.LatheGeometry(points, 96);
    const uv = geometry.getAttribute('uv');
    const tints = new Float32Array(uv.count * 3);
    // Space the grain by distance along the metal/rubber, including the sidewall.
    // The stock lathe UVs would stretch one row across the whole recessed face.
    const distances = [0];
    for (let i = 1; i < points.length; i++) {
        distances.push(distances[i - 1] + points[i].distanceTo(points[i - 1]));
    }
    for (let i = 0; i < uv.count; i++) {
        const row = i % points.length;
        const station = row === 0 ? 0 : Math.min(row - 1, points.length - 1 - row);
        tints.fill(half[station][2] ?? 1, i * 3, i * 3 + 3);
        uv.setXY(i, uv.getX(i) * 10, distances[row] / 0.4);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(tints, 3));
    return geometry;
}
// Wrap the metal lip over the shoulder. The exposed bumper edge is rubber.
function paintRim(geometry) {
    const { points } = geometry.parameters;
    const metal = points.map(({ x: radius }) => radius >= TRIM_START && radius <= TRIM_END);
    const index = geometry.getIndex();
    const body = [];
    const rim = [];
    // Each six-index lathe quad joins adjacent stations in a meridian.
    for (let i = 0; i < index.count; i += 6) {
        const row = index.getX(i) % points.length;
        const group = metal[row] && metal[row + 1] ? rim : body;
        for (let j = 0; j < 6; j++)
            group.push(index.getX(i + j));
    }
    geometry.setIndex([...body, ...rim]);
    geometry.clearGroups();
    geometry.addGroup(0, body.length, 0);
    geometry.addGroup(body.length, rim.length, 1);
}
// The ring the face is printed on. The app reads the face image top row first, the opposite way to a
// ring's v, so v is turned over to keep the artwork upright.
function faceRing() {
    const ring = new THREE.RingGeometry(0.335, 0.815, 96);
    const uv = ring.getAttribute('uv');
    for (let i = 0; i < uv.count; i++)
        uv.setY(i, 1 - uv.getY(i));
    return ring;
}
// Where the plate's face looks at rest: its axle, tipped and turned by REST, as Home, the paywall and the
// share card show it.
const FACING = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(REST.x, REST.y, 0));
// The camera's mirror image in that axle (the camera looks down the z axis at the plate).
const MIRROR = FACING.clone().multiplyScalar(2 * FACING.z).sub(new THREE.Vector3(0, 0, 1)).normalize();
// Even light from the front (2026-11-20; Abdallah: "i want it even from infront of the plate were it can
// be fully lit"): two rings of white lights in front of the plate, like a photographer's ring light. One
// ring circles where the face looks, so every curve of the rim is lit alike all round. The other circles
// the camera's mirror image: a glossy rim shows a light brightest on the side nearest the camera, and
// from there the gloss is centred on the hub instead. They replace a key light from the upper left, which
// lit one side of the rim more than the other. Each ring: its centre, how far out its lights sit (degrees),
// and the light of the whole ring on the face. Soft, since the studio below gives most of the light.
const RINGS = [
    { around: MIRROR, spread: 35, strength: 0.3 },
    { around: FACING, spread: 45, strength: 0.3 },
];
// Six to a ring is as even as eight; four leaves the rounded shoulder of the rim patchy.
const LIGHTS_PER_RING = 6;
function addRing(scene, color, { around, spread, strength }) {
    const side = new THREE.Vector3().crossVectors(around, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(side, around).normalize();
    const out = THREE.MathUtils.degToRad(spread);
    for (let i = 0; i < LIGHTS_PER_RING; i++) {
        const turn = (i / LIGHTS_PER_RING) * Math.PI * 2;
        // Each light comes in at an angle, so it's a little stronger to light the face as one ring would.
        const light = new THREE.DirectionalLight(color, strength / LIGHTS_PER_RING / Math.cos(out));
        light.position
            .copy(around)
            .multiplyScalar(Math.cos(out))
            .addScaledVector(side, Math.sin(out) * Math.cos(turn))
            .addScaledVector(up, Math.sin(out) * Math.sin(turn))
            .multiplyScalar(5);
        scene.add(light);
    }
}
// The studio the metal reflects (2026-11-20), built from plain pixels. Polished metal looks real only
// when it mirrors something. three.js normally renders that reflection map on the GPU into half-float
// pictures, which come out black on the iPhone; built here pixel by pixel in three.js's ready-made layout
// instead, it's an ordinary 8-bit picture like the face, which the phone draws. The front stays evenly
// lit. Two broad studio panels reflected in the chamfers give the turned metal a sweep from light to
// dark as it tips, with the hero's greyed tones at the sides and its dark tone behind.
const STUDIO = {
    front: 0.45, // the light straight ahead, as a share of the theme's light colour
    dimFrom: 35, // degrees off the face's axle where it starts to dim, a little...
    dim: 0.3, // ...by this much at 95 degrees
    ring: 0.9, // the brighter ring: its strength,
    ringAt: 58, // its angle off the axle (degrees)
    ringWidth: 14, // and its softness (degrees)
};
// The two long softboxes sit on either side of the lens. Their reflections
// travel across the brass as the plate tilts under a finger.
const PANEL_AXIS = new THREE.Vector3(1, -1, 0).projectOnPlane(FACING).normalize();
// The layout ("cube UV", from three.js's cube_uv_reflection_fragment), for a cube 16 pixels a face: seven
// levels side by side, each three faces wide and two high, every face with a one-pixel border. Level 0 is
// sharp; the others are blurred by these angles (radians), as three.js's PMREMGenerator blurs them for
// rougher surfaces. three.js works the sizes out from the picture's height (64: four times the cube).
const CUBE = 16;
const BLURS = [0, 0.125, 0.215, 0.35, 0.446, 0.526, 0.582];
const MAP_WIDTH = 3 * Math.max(CUBE, 7 * 16);
const MAP_HEIGHT = 4 * CUBE;
function smoothstep(from, to, x) {
    const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
    return t * t * (3 - 2 * t);
}
// The direction a cube face's pixel looks along, for a and b from -1 to 1 across the face: the inverse of
// three.js's getUV.
function faceDirection(face, a, b, out) {
    switch (face) {
        case 0:
            return out.set(1, b, a);
        case 1:
            return out.set(-a, 1, -b);
        case 2:
            return out.set(-a, b, 1);
        case 3:
            return out.set(-1, b, -a);
        case 4:
            return out.set(-a, -1, b);
        default:
            return out.set(a, b, -1);
    }
}
function studioMap(colors) {
    const light = new THREE.Color(colors.light);
    const sides = new THREE.Color(colors.halo).multiplyScalar(0.6).lerp(new THREE.Color(0.32, 0.32, 0.32), 0.6);
    const back = new THREE.Color(colors.shade);
    const pixels = new Uint8Array(MAP_WIDTH * MAP_HEIGHT * 4);
    const direction = new THREE.Vector3();
    const color = new THREE.Color();
    BLURS.forEach((blur, level) => {
        // Blurring widens the ring and the fades by the blur's angle.
        const spread = THREE.MathUtils.radToDeg(blur);
        const ringWidth = Math.hypot(STUDIO.ringWidth, spread);
        const panelWidth = Math.hypot(0.12, blur);
        for (let face = 0; face < 6; face++) {
            for (let y = 0; y < CUBE; y++) {
                for (let x = 0; x < CUBE; x++) {
                    // Pixel centres, past the one-pixel border: a little beyond ±1 at the edges.
                    const a = (2 * (x - 0.5)) / (CUBE - 2) - 1;
                    const b = (2 * (y - 0.5)) / (CUBE - 2) - 1;
                    const angle = THREE.MathUtils.radToDeg(faceDirection(face, a, b, direction).normalize().angleTo(FACING));
                    const panelDistance = Math.abs(direction.dot(PANEL_AXIS)) - 0.46;
                    const panels = (0.12 / panelWidth) * Math.exp(-(panelDistance ** 2) / (2 * panelWidth ** 2));
                    const brightness = STUDIO.front * (1 - STUDIO.dim * smoothstep(STUDIO.dimFrom, 95, angle)) +
                        STUDIO.ring * (STUDIO.ringWidth / ringWidth) * Math.exp(-((angle - STUDIO.ringAt) ** 2) / (2 * ringWidth ** 2)) +
                        (panels * 0.78 - 0.20) * (1 - smoothstep(50, 90, angle));
                    color
                        .copy(light)
                        .multiplyScalar(brightness)
                        .lerp(sides, smoothstep(95 - spread, 135 + spread, angle))
                        .lerp(back, smoothstep(135, 180, angle))
                        .convertLinearToSRGB();
                    const at = (((face < 3 ? 0 : CUBE) + y) * MAP_WIDTH + level * 3 * CUBE + (face % 3) * CUBE + x) * 4;
                    pixels[at] = Math.round(Math.min(1, color.r) * 255);
                    pixels[at + 1] = Math.round(Math.min(1, color.g) * 255);
                    pixels[at + 2] = Math.round(Math.min(1, color.b) * 255);
                    pixels[at + 3] = 255;
                }
            }
        }
    });
    const map = new THREE.DataTexture(pixels, MAP_WIDTH, MAP_HEIGHT);
    map.mapping = THREE.CubeUVReflectionMapping;
    // Stored as sRGB for finer steps in the dark tones; the GPU turns it back into light as it reads it.
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearFilter;
    map.generateMipmaps = false;
    map.needsUpdate = true;
    return map;
}
export function createPlateScene(colors, face) {
    const scene = new THREE.Scene();
    const studio = studioMap(colors);
    scene.environment = studio;
    // Light, not glare (D-095): the studio, a soft fill in the hero's own lighter tone from where the face
    // looks and its deepest from behind (a white fill greyed the rubber), and the front rings' white light.
    // The weak light from behind that traced the rim is gone: it lit one edge only.
    const fill = new THREE.HemisphereLight(colors.halo, colors.shade, 0.3);
    fill.position.copy(FACING);
    scene.add(fill);
    for (const ring of RINGS)
        addRing(scene, colors.light, ring);
    const grain = createRubberGrain();
    const machining = createMachiningGrain();
    const bodyColor = new THREE.Color(colors.body);
    // On light rubber the relief alone picks out each pebble. Dark pigments
    // also need a little diffuse variation for the grain to read at Home size.
    const paleRubber = Math.min(bodyColor.r, bodyColor.g, bodyColor.b) > 0.5;
    const rubber = new THREE.MeshPhysicalMaterial({
        color: bodyColor,
        vertexColors: true,
        map: paleRubber ? null : grain,
        bumpMap: grain,
        bumpScale: paleRubber ? 1.25 : 3.6,
        roughness: 0.69,
        clearcoat: 0.16,
        clearcoatRoughness: 0.48,
        sheen: 0.12,
        sheenColor: new THREE.Color(colors.halo),
        sheenRoughness: 0.6,
        envMapIntensity: 0.55, // rubber, so the studio shows only as a soft sheen
    });
    const metalFinish = (color, metalness) => new THREE.MeshStandardMaterial({
        color, metalness, roughness: 0.27, vertexColors: true,
        map: machining, roughnessMap: machining, envMap: studio, envMapIntensity: 1.45,
    });
    const steel = metalFinish(colors.steel, 0.9);
    const trim = colors.rim ? metalFinish(colors.rim, 1) : null;
    const print = createPlatePrint(face, colors.printRelief);
    const model = new THREE.Group();
    const body = lathe(BODY);
    if (trim)
        paintRim(body);
    model.add(new THREE.Mesh(body, trim ? [rubber, trim] : rubber), new THREE.Mesh(lathe(HUB), steel));
    const ring = new THREE.Mesh(faceRing(), print);
    ring.rotation.x = -Math.PI / 2; // flat on the front face
    ring.position.y = FACE_HEIGHT + 0.0006;
    model.add(ring);
    model.rotation.x = Math.PI / 2; // the axle points at the camera, so the face looks at you
    const spinner = new THREE.Group(); // turns the plate on its own axle
    spinner.add(model);
    const root = new THREE.Group(); // how it's tipped
    root.add(spinner);
    root.scale.setScalar(RADIUS);
    scene.add(root);
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
    camera.position.set(0, 0, CAMERA_DISTANCE);
    return {
        scene,
        camera,
        pose({ spin, leanX, leanY }) {
            root.rotation.set(REST.x + leanY, REST.y + leanX, 0);
            spinner.rotation.z = spin;
        },
        dispose() {
            scene.traverse((object) => {
                if (object instanceof THREE.Mesh)
                    object.geometry.dispose();
            });
            rubber.dispose();
            steel.dispose();
            trim?.dispose();
            print.dispose();
            grain.dispose();
            machining.dispose();
            face.dispose();
            studio.dispose();
        },
    };
}
