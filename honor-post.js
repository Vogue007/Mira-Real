// Acabamento da qualidade Alta: a cena vai para uma imagem HDR e volta para a tela com brilho seletivo,
// sombra de contato, distorção da luz ao ver através da cúpula de perto e cor de cinema.
import * as THREE from 'three';
import { PLAZA_Y } from './honor-layout.js?v=1';

export function createPost(renderer) {
  const size = new THREE.Vector2(), cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scene2 = new THREE.Scene(), empty = new THREE.Scene(); quad.frustumCulled = false; scene2.add(quad);
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', shader = (uniforms, fragmentShader, o) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader, depthTest: false, depthWrite: false, ...o });
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const half = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  const down = shader({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 g(vec2 o){ vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(12.)); if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.05, 2.4, l); } return c; } void main(){ gl_FragColor = vec4((g(vec2(-1, -1)) + g(vec2(1, -1)) + g(vec2(-1, 1)) + g(vec2(1, 1))) * .25, 1.); }`);
  const up = shader({ t: { value: null }, px: { value: new THREE.Vector2() } }, 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px; vec3 g(vec2 o){ return texture2D(t, vUv + o * px).rgb; } void main(){ gl_FragColor = vec4((g(vec2(0)) * 4. + (g(vec2(1, 0)) + g(vec2(-1, 0)) + g(vec2(0, 1)) + g(vec2(0, -1))) * 2. + g(vec2(1, 1)) + g(vec2(-1, 1)) + g(vec2(1, -1)) + g(vec2(-1, -1))) / 16. * .8, 1.); }', { blending: THREE.AdditiveBlending, transparent: true });
  const last = shader({ t: { value: main.texture }, d: { value: main.depthTexture }, b: { value: half[0].texture }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Vector4() }, eye: { value: new THREE.Vector3() }, uR: { value: 0 }, uShow: { value: 0 }, uTime: { value: 0 }, px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t, d, b; uniform mat4 inv; uniform vec4 proj; uniform vec3 eye; uniform float uR, uShow, uTime; uniform vec2 px;
    float lin(vec2 u){ float z = texture2D(d, u).r * 2. - 1.; return proj.z / (z + proj.w); } // distância à câmera, em metros
    float h(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main(){ vec2 u = vUv, bent = vec2(0.); float z = lin(u); vec3 ray = vec3((u * 2. - 1.) * proj.xy, -1.), dir = (inv * vec4(ray, 0.)).xyz;
      // Perto da cúpula a imagem atrás dela ondula de leve.
      if (uShow > .01) { vec3 c = vec3(0., ${PLAZA_Y.toFixed(2)}, 0.), o = eye - c; float A = dot(dir, dir), B = dot(o, dir), C = dot(o, o) - uR * uR, D = B * B - A * C; if (D > 0.) { float s = sqrt(D), k = (-B - s) / A; if (k < .05) k = (-B + s) / A; if (k > .05 && k < z) { float near = 1. - smoothstep(1.5, 11., k * sqrt(A)); vec3 p = o + dir * k; bent = vec2(sin(p.y * 5.1 + uTime * 2.1 + p.x * 2.3), sin((p.x + p.z) * 4.3 - uTime * 1.7)) * .0032 * near * uShow; } } }
      vec3 col = texture2D(t, u + bent).rgb;
      // sombra de contato
      float occ = 0., rad = clamp(.55 / z / proj.y * .5, 0., .06), a0 = h(gl_FragCoord.xy) * 6.283; if (z < 60.) { for (int i = 0; i < 8; i++) { float a = a0 + float(i) * 2.4, r = rad * (float(i) + .5) / 8.; vec2 q = vec2(cos(a) * px.x / px.y, sin(a)) * r; float dz = z - lin(u + q); occ += smoothstep(.03, .22, dz) * (1. - smoothstep(.5, 1.3, dz)); } occ *= (1. - smoothstep(35., 60., z)) / 8.; }
      col *= 1. - occ * .55; col += texture2D(b, u).rgb * .085;
      float l = dot(col, vec3(.2126, .7152, .0722)); col = mix(vec3(l), col, 1.06); col *= mix(vec3(.97, 1., 1.05), vec3(1.045, 1., .94), smoothstep(.05, .8, l)); vec2 v = vUv - .5; col *= 1. - dot(v, v) * .26;
      gl_FragColor = vec4(col, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`);
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(scene2, cam2); };
  return {
    target: main,
    draw(scene, cam, overlay, fx, time) {
      renderer.getDrawingBufferSize(size); if (main.width !== size.x || main.height !== size.y) { main.setSize(size.x, size.y); half.forEach((r, i) => r.setSize(Math.max(2, size.x >> i + 1), Math.max(2, size.y >> i + 1))); }
      const auto = renderer.autoClear; renderer.setRenderTarget(main); renderer.autoClear = true; renderer.render(scene, cam); renderer.autoClear = false;
      // Os efeitos de combate desenham depois que a imagem já foi resolvida: uma passada vazia resolve de novo, agora com eles.
      if (overlay && (renderer.setRenderTarget(main), overlay(renderer, cam))) { renderer.setRenderTarget(null); renderer.setRenderTarget(main); renderer.render(empty, cam); }
      let from = main; half.forEach((r, i) => { down.uniforms.t.value = from.texture; down.uniforms.px.value.set(.5 / r.width, .5 / r.height); down.uniforms.first.value = i ? 0 : 1; pass(down, r); from = r; });
      for (let i = half.length - 1; i > 0; i--) { up.uniforms.t.value = half[i].texture; up.uniforms.px.value.set(1 / half[i].width, 1 / half[i].height); pass(up, half[i - 1]); }
      const U = last.uniforms, e = cam.projectionMatrix.elements; U.proj.value.set(1 / e[0], 1 / e[5], e[14], e[10]); U.inv.value.copy(cam.matrixWorld); U.eye.value.copy(cam.position); U.uR.value = fx?.radius || 0; U.uShow.value = fx?.radius ? fx.show : 0; U.uTime.value = time; U.px.value.set(1 / size.x, 1 / size.y); pass(last, null); renderer.autoClear = auto;
    },
    dispose() { main.depthTexture.dispose(); main.dispose(); half.forEach(r => r.dispose()); [down, up, last].forEach(m => m.dispose()); quad.geometry.dispose(); },
  };
}
