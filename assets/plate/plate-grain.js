import * as THREE from 'three';
const SIZE = 128;
let grainPixels;
const METAL_WIDTH = 16;
const METAL_HEIGHT = 256;
let metalPixels;
function castRubberPixels() {
    let seed = 87317;
    const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    // Overlapping rounded grains leave shallow valleys between them. Wrap every
    // footprint that crosses an edge so the mold pattern repeats continuously.
    const heights = new Float32Array(SIZE * SIZE);
    for (let grain = 0; grain < 1000; grain++) {
        const cx = random() * SIZE;
        const cy = random() * SIZE;
        const rx = 2 + random() * 4;
        const ry = rx * (0.7 + random() * 0.6);
        const height = 0.55 + random() * 0.45;
        for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
            const dy = (y - cy) / ry;
            const row = ((y + SIZE) % SIZE) * SIZE;
            for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
                const dx = (x - cx) / rx;
                const dome = Math.max(0, 1 - dx * dx - dy * dy);
                const at = row + (x + SIZE) % SIZE;
                heights[at] = Math.max(heights[at], height * dome * dome);
            }
        }
    }
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    for (let i = 0; i < heights.length; i++) {
        // A little tooth on top of the pebbles. The linear gray also modulates
        // the skin color slightly, so the grain still reads under frontal light.
        const value = Math.round(188 + 58 * heights[i] + 9 * random());
        const at = i * 4;
        pixels[at] = pixels[at + 1] = pixels[at + 2] = value;
        pixels[at + 3] = 255;
    }
    return pixels;
}
function machiningPixels() {
    const pixels = new Uint8Array(METAL_WIDTH * METAL_HEIGHT * 4);
    const turn = Math.PI * 2;
    for (let y = 0; y < METAL_HEIGHT; y++) {
        // UV.y covers 0.4 plate radii. Fifty tool passes have a pitch of 0.008R.
        const v = turn * (y + 0.5) / METAL_HEIGHT;
        const phase = 50 * v + 0.45 * Math.sin(7 * v);
        const depth = 14 + 16 * (0.5 + 0.5 * Math.cos(9 * v)) ** 4;
        for (let x = 0; x < METAL_WIDTH; x++) {
            const angle = turn * (x + 0.5) / METAL_WIDTH;
            const groove = 0.5 + 0.5 * Math.cos(phase + 0.22 * Math.sin(angle + v));
            const value = Math.round(251 - depth * groove ** 3);
            const at = (y * METAL_WIDTH + x) * 4;
            pixels[at] = pixels[at + 1] = pixels[at + 2] = value;
            pixels[at + 3] = 255;
        }
    }
    return pixels;
}
function repeatingGrain(pixels, width, height) {
    const grain = new THREE.DataTexture(pixels, width, height);
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.magFilter = THREE.LinearFilter;
    grain.minFilter = THREE.LinearMipmapLinearFilter;
    grain.generateMipmaps = true;
    grain.needsUpdate = true;
    return grain;
}
export function createRubberGrain() {
    grainPixels ??= castRubberPixels();
    return repeatingGrain(grainPixels, SIZE, SIZE);
}
export function createMachiningGrain() {
    metalPixels ??= machiningPixels();
    return repeatingGrain(metalPixels, METAL_WIDTH, METAL_HEIGHT);
}
