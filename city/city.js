// A year of work as a city at night: one plot for every day, one tower for every day something was made.
// The taller the tower, the more contributions. Today's plot has a crane on it.
import * as THREE from 'three'

const STEP = 1
const h1 = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

/** days: [{ date, count, week, day }] */
export function makeCity(canvas, days, W, H, rise = 1.55) {
  const WEEKS = days.at(-1).week + 1
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true })
  gl.setPixelRatio(1); gl.setSize(W, H, false); gl.setClearColor(0, 0)
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(19, W / H, 5, 400)
  const top = Math.max(1, ...days.map((d) => d.count)), tall = (c) => (c ? .7 + 7.4 * rise * (Math.log1p(c) / Math.log1p(top)) ** 1.9 : 0)
  const at = (d) => [(d.week - (WEEKS - 1) / 2) * STEP, (d.day - 3) * STEP]

  // ---- the towers: real walls with floors, windows and people still awake
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), parts = []
  for (const [i, d] of days.entries()) {
    const [x, z] = at(d), t = tall(d.count), r = h1(i), q = h1(i + 500), w = .60 + .22 * r, l = .60 + .22 * q
    if (!t) continue
    const add = (px, pz, y, sx, sy, sz, kind = 0) => parts.push({ px, pz, y, sx, sy, sz, kind, id: i + kind * 1000, busy: Math.min(1, d.count / 14) })
    if (t > 3.2) { add(x, z, 0, w, t * .72, l); add(x, z, t * .72, w * .74, t * .22, l * .74); add(x, z, t * .94, w * .42, t * .06, l * .42) }
    else if (t > 1.5 && r > .4) { add(x - .1, z, 0, w * .68, t, l); add(x + .2, z + .05, 0, w * .55, t * .72, l * .8) }
    else add(x, z, 0, w, t, l)
    // water tanks on the roof, as everywhere here
    if (t < 3.2) add(x + .12 * (r - .5) * 2, z - .13, t, .15, .10, .15, 1)
  }
  const mesh = new THREE.InstancedMesh(box, new THREE.ShaderMaterial({
    vertexShader: `attribute vec4 aInfo; varying vec3 vP, vN, vS, vW; varying vec4 vI;
      void main() { vec4 w = instanceMatrix * vec4(position, 1.); vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP = position * vS; vN = normal; vW = w.xyz; vI = aInfo; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vP, vN, vS, vW; varying vec4 vI;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float id = vI.x; vec3 tone = mix(vec3(.30, .34, .40), mix(vec3(.46, .33, .23), vec3(.20, .36, .36), step(.5, h(vec2(id, 4.)))), h(vec2(id, 2.)) * .8);
        float side = abs(vN.x) > .5 ? 1. : 0., up = step(.5, vN.y);
        vec2 q = side > .5 ? vec2(vP.z + vS.z * .5, vP.y) : vec2(vP.x + vS.x * .5, vP.y); float wide = side > .5 ? vS.z : vS.x;
        float grime = .72 + .4 * n(vec2(q.x * 9. + id, q.y * 1.6)) * n(vec2(q.x * 30. + id, q.y * 5.));
        // moon from the left, the glow of the streets from below
        float moon = up > .5 ? .55 : side > .5 ? (vN.x < 0. ? .42 : .10) : .24;
        vec3 c = tone * grime * (moon * vec3(.20, .26, .40) + vec3(1., .52, .20) * .55 * exp(-vW.y * 1.5) * (1. - up));
        if (up < .5 && vI.y < .5) {
          float cols = max(2., floor(wide / .115 + .5)), rows = max(2., floor(vS.y / .135 + .5));
          vec2 g = vec2(q.x / wide * cols, q.y / vS.y * rows), f = fract(g), k = floor(g);
          vec2 aa = fwidth(g) * .8; float pane = smoothstep(.20 - aa.x, .20 + aa.x, f.x) * smoothstep(.80 + aa.x, .80 - aa.x, f.x) * smoothstep(.24 - aa.y, .24 + aa.y, f.y) * smoothstep(.80 + aa.y, .80 - aa.y, f.y);
          float slab = smoothstep(.10, .0, f.y); c *= 1. + slab * .35;
          float r1 = h(k + id * 3.1 + side * 17.), r2 = h(k + id * 1.7 + 5.), lit = step(r1, .14 + .34 * vI.z);
          vec3 lamp = mix(vec3(1., .56, .20), mix(vec3(1., .80, .52), vec3(.52, .82, 1.), step(.86, r2)), step(.45, r2));
          c = mix(c, vec3(.010, .014, .022) + vec3(.03, .05, .09) * f.y, pane); c += lamp * pane * lit * (.35 + 1.9 * r2 * r2) * (.65 + .35 * f.y);
        }
        if (up > .5) { vec2 e = min(vec2(vP.x + vS.x * .5, vP.z + vS.z * .5), vec2(vS.x * .5 - vP.x, vS.z * .5 - vP.z)); c *= mix(1.7, .85, smoothstep(.0, .035, min(e.x, e.y))); }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), parts.length)
  const info = new Float32Array(parts.length * 4), M = new THREE.Matrix4()
  parts.forEach((p, i) => { M.makeScale(p.sx, p.sy, p.sz).setPosition(p.px, p.y, p.pz); mesh.setMatrixAt(i, M); info.set([p.id, p.kind, p.busy, 0], i * 4) })
  mesh.geometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4)); mesh.frustumCulled = false; scene.add(mesh)

  // ---- the ground: streets, pavements, plots nobody has built on yet
  const lit = new Uint8Array(WEEKS * 7 * 4); for (const d of days) { const i = (d.day * WEEKS + d.week) * 4; lit[i] = Math.min(255, tall(d.count) / 12 * 255 + (d.count ? 60 : 0)); lit[i + 1] = 255 }
  const glow = new THREE.DataTexture(lit, WEEKS, 7); glow.magFilter = glow.minFilter = THREE.LinearFilter; glow.needsUpdate = true
  const gx = WEEKS * STEP + 1.6, gz = 7 * STEP + 1.6, uT = { value: 0 }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(gx, gz).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uG: { value: glow }, uT },
    vertexShader: 'varying vec3 w; void main() { w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 w; uniform sampler2D uG; uniform float uT;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 g = w.xz / ${STEP.toFixed(1)} + vec2(${(WEEKS / 2).toFixed(1)}, 3.5), f = abs(fract(g) - .5), k = floor(g); vec2 uv = g / vec2(${WEEKS}., 7.);
        float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.), plot = step(max(f.x, f.y), .435) * inside, m = n(w.xz * 9.) * .6 + n(w.xz * 31.) * .4;
        vec3 c = mix(vec3(.018, .020, .025), vec3(.040, .044, .046), plot) * (.6 + .8 * m);
        float green = plot * step(.55, h(k + 3.)); c = mix(c, vec3(.014, .034, .020) * (.5 + m), green * .85);
        float near = inside * texture2D(uG, uv).r; c += vec3(1., .50, .17) * near * (.10 + .10 * (1. - plot));
        // street lamps at the corners, and cars that never stop (they loop)
        vec2 co = fract(g + .5) - .5; c += vec3(1., .55, .20) * inside * exp(-dot(co, co) * 90.) * .42;
        float lane = floor(g.y + .5), dirn = mod(lane, 2.) * 2. - 1., road = smoothstep(.055, .02, abs(fract(g.y + .5) - .5 - .03 * dirn)) * step(.4, uv.x + 1.);
        float cell = g.x * .5 - dirn * uT * (2. + mod(lane, 3.)), car = step(.72, h(vec2(floor(cell), lane))); float cf = fract(cell);
        c += road * car * step(-.02, uv.x) * step(uv.x, 1.02) * smoothstep(.10, .0, abs(cf - .5)) * mix(vec3(1., .12, .05), vec3(1., .90, .70), step(0., dirn)) * 1.1;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  scene.add(ground)
  const flat = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) })
  const slab = new THREE.Mesh(new THREE.BoxGeometry(gx, 9, gz), [flat(.030, .022, .018), flat(.020, .015, .012), flat(0, 0, 0), flat(0, 0, 0), flat(.042, .031, .025), flat(.02, .015, .012)]); slab.position.y = -4.505; scene.add(slab)

  // ---- today: a tower crane, still working
  const now = days.at(-1), [cx, cz] = at(now), crane = new THREE.Group(), yellow = flat(.75, .42, .05), base = tall(now.count)
  const rod = (x, y, z, sx, sy, sz, m = yellow) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); return o }
  const mast = 7.5; for (const a of [-.07, .07]) for (const b of [-.07, .07]) crane.add(rod(a, mast / 2, b, .025, mast, .025))
  for (let y = .2; y < mast; y += .22) { const o = rod(0, y, .07, .19, .018, .018); o.rotation.z = (Math.round(y / .22) % 2 ? .8 : -.8); crane.add(o); const p = rod(.07, y, 0, .018, .018, .19); p.rotation.x = .8; crane.add(p) }
  const jib = new THREE.Group(); jib.position.y = mast; jib.add(rod(1.0, .06, 0, 3.6, .03, .03), rod(1.0, .22, 0, 3.0, .025, .025), rod(-.75, .02, 0, .35, .22, .2, flat(.12, .12, .12)), rod(2.1, -.75, 0, .012, 1.6, .012, flat(.2, .2, .2)), rod(2.1, -1.58, 0, .26, .12, .16, flat(.35, .33, .30)))
  for (let x = -.4; x < 2.5; x += .2) { const o = rod(x, .14, 0, .02, .2, .02); o.rotation.z = .6 * (Math.round(x / .2) % 2 ? 1 : -1); jib.add(o) }
  crane.add(jib); crane.position.set(cx + .2, base ? 0 : 0, cz + .30); scene.add(crane)

  // ---- red lamps on the tallest roofs and on the crane
  const spots = parts.filter((p) => p.y + p.sy > 5).sort((a, b) => b.y + b.sy - a.y - a.sy).slice(0, 14).map((p) => [p.px, p.y + p.sy + .05, p.pz])
  const red = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...spots.flat(), cx + .2, mast + .35, cz + .3], 3)), new THREE.ShaderMaterial({
    uniforms: { uT, uS: { value: H / 700 } }, transparent: true, depthWrite: false,
    vertexShader: 'uniform float uT, uS; varying float a; void main() { a = .35 + .65 * step(.5, fract(uT * 3. + float(gl_VertexID) * .37)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = 13. * uS; }',
    fragmentShader: 'varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float k = smoothstep(.32, .18, d) + .35 * (1. - d) * (1. - d); gl_FragColor = vec4(1., .16, .08, k * a); }',
  })); scene.add(red)

  return {
    /** u runs from 0 to 1 and ends where it began. */
    draw(u) {
      const a = Math.sin(u * Math.PI * 2); uT.value = u
      jib.rotation.y = 2.4 + .7 * a
      const yaw = .09 * a, up = .11, d = (WEEKS + 3) / (2 * Math.tan(19 * Math.PI / 360) * W / H) * 1.03, k = d * 2 * Math.tan(19 * Math.PI / 360) / H, mid = 175 * k, c = Math.cos(up)
      cam.position.set(Math.sin(yaw) * d * c, Math.sin(up) * d + mid, Math.cos(yaw) * d * c); cam.lookAt(0, mid, 0)
      gl.render(scene, cam)
    },
    canvas,
  }
}
