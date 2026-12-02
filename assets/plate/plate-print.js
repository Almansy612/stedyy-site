import * as THREE from 'three';
export function createPlatePrint(face, printRelief) {
    const material = new THREE.MeshStandardMaterial({
        map: face,
        transparent: true,
        roughness: 0.3,
        envMapIntensity: 0.6,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
    });
    if (printRelief === undefined) {
        material.bumpMap = face;
        material.bumpScale = 1.2;
        return material;
    }
    // The alpha silhouette sets the height of the stamp. A little extra height from the ink
    // separates touching colours, for example the three tongues of Hestia's flame.
    material.normalMap = face;
    material.normalScale.setScalar(1.55);
    material.metalness = 0.28;
    material.roughness = 0.34;
    material.onBeforeCompile = (shader) => {
        shader.uniforms.bevelWidth = { value: printRelief * 2.5 };
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `
        #include <common>
        uniform float bevelWidth;
        float stampHeight(vec4 ink) {
          return ink.a * (0.7 + 0.3 * dot(ink.rgb, vec3(0.2126, 0.7152, 0.0722)));
        }
      `)
            .replace('#include <map_fragment>', `
        #include <map_fragment>
        // Filter over the bevel at close range and the pixel footprint at grazing angles.
        vec2 footprint = max(fwidth(vMapUv), vec2(bevelWidth));
        vec2 dx = vec2(footprint.x, 0.0);
        vec2 dy = vec2(0.0, footprint.y);
        vec2 offset = vec2(bevelWidth, 0.0);
        vec4 left  = textureGrad(map, vMapUv - offset.xy, dx, dy);
        vec4 right = textureGrad(map, vMapUv + offset.xy, dx, dy);
        vec4 down  = textureGrad(map, vMapUv - offset.yx, dx, dy);
        vec4 up    = textureGrad(map, vMapUv + offset.yx, dx, dy);
        vec2 slope = vec2(stampHeight(right) - stampHeight(left), stampHeight(up) - stampHeight(down));

        // The immediate surround takes a little contact shadow from the raised edge.
        float contact = 0.28 * max(max(left.a, right.a), max(down.a, up.a));
        float inkAlpha = diffuseColor.a;
        diffuseColor.a += (1.0 - inkAlpha) * contact;
      `)
            .replace('#include <normal_fragment_maps>', 'normal = normalize(tbn * vec3(-slope * normalScale, 1.0));')
            .replace('#include <colorspace_fragment>', `
        #include <colorspace_fragment>
        gl_FragColor.rgb *= inkAlpha / max(diffuseColor.a, 0.0001);
      `);
    };
    return material;
}
