import {
  ACESFilmicToneMapping, AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, EdgesGeometry, Group, LineBasicMaterial, LineSegments,
  Mesh, MeshPhysicalMaterial, NormalBlending, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer,
  type Blending,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

type RGB = [number, number, number]
export interface Palette { stage: RGB; paid: RGB; cut: RGB; accent: RGB; text: RGB }
export type Phase = 'approach' | 'split' | 'settled'
export type Anchor = 'bill' | 'paid' | 'cut'
export interface PrismGL {
  play: () => void
  finish: () => void
  resize: (w: number, h: number) => void
  setVisible: (v: boolean) => void
  look: (x: number, y: number) => void
  /** Where each label belongs, in canvas pixels. */
  anchors: () => Record<Anchor, [number, number]>
  dispose: () => void
}

const clamp = (t: number) => Math.max(0, Math.min(1, t))
const ease = (t: number) => 1 - (1 - clamp(t)) ** 3
const HIT = 0.42

/* A ribbon of light from A to B. Hot core, soft glow, pulses running along it, revealed from A up to uLen. */
const BEAM_V = `uniform vec3 uA, uB; uniform float uW; varying vec2 vUv;
void main(){
  float along = position.x + 0.5;
  vec3 dir = uB - uA;
  vec3 n = normalize(vec3(-dir.y, dir.x, 0.0));
  vec3 p = uA + dir * along + n * position.y * uW * 3.2;
  vUv = vec2(along, position.y * 2.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const BEAM_F = `uniform vec3 uColor; uniform float uLen, uTime, uFlow, uFade, uDark, uOpacity; varying vec2 vUv;
void main(){
  float y = abs(vUv.y);
  float core = smoothstep(mix(0.8, 0.34, uDark), mix(0.5, 0.2, uDark), y); // without glow, light themes need a wider, solid core
  float glow = exp(-y * y * 7.0);
  float pulse = 0.78 + 0.22 * sin((vUv.x * 18.0 - uTime * uFlow) * 1.0);
  float reveal = smoothstep(uLen + 0.001, uLen - 0.035, vUv.x);
  float tail = mix(1.0, smoothstep(1.0, 0.55, vUv.x), uFade);
  float a = (core * 0.95 + glow * 0.55 * uDark) * pulse * reveal * tail * uOpacity;
  vec3 c = mix(uColor, vec3(1.0), core * 0.28 * uDark);
  gl_FragColor = vec4(c * mix(1.0, a, uDark), a);
}`
/* Sparks riding a beam: one point per seed, looping from A to B. */
const SPARK_V = `uniform vec3 uA, uB; uniform float uW, uTime, uSpeed, uLen, uSize, uPx; attribute float aSeed; attribute float aJit; varying float vA;
void main(){
  float s = fract(aSeed + uTime * uSpeed);
  vec3 dir = uB - uA;
  vec3 n = normalize(vec3(-dir.y, dir.x, 0.0));
  vec3 p = uA + dir * s + n * aJit * uW * 0.42;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA = step(s, uLen) * smoothstep(0.0, 0.08, s) * smoothstep(1.0, 0.7, s);
  gl_PointSize = uSize * uPx * (10.0 / -mv.z) * (0.6 + 0.4 * fract(aSeed * 7.13));
  gl_Position = projectionMatrix * mv;
}`
const SPARK_F = `uniform vec3 uColor; uniform float uDark; varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.25 * uDark) * mix(1.0, a, uDark), a);
}`
/* The room: a lit glow behind the glass and a lab floor of fading lines. */
const BACK_F = `uniform vec3 uGlow, uStage; uniform float uDark, uHit; varying vec2 vUv;
void main(){
  float d = length((vUv - vec2(0.5, 0.52)) * vec2(1.6, 1.0));
  float g = exp(-d * d * 16.0) * (0.018 + 0.05 * uHit);
  gl_FragColor = vec4(uStage + uGlow * g * mix(0.5, 1.0, uDark), 1.0);
}`
const FLOOR_F = `uniform vec3 uLine; uniform float uOpacity; varying vec2 vUv;
void main(){
  vec2 d = (vUv - vec2(0.5, 0.56)) * vec2(1.9, 3.4);
  float pool = exp(-dot(d, d) * 12.0);
  gl_FragColor = vec4(uLine, pool * uOpacity);
}`
const PLAIN_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

/**
 * The policy as a prism. The bill enters as one white beam; the wording splits it into what the insurer pays (teal)
 * and what the family pays (coral). Both beams are as wide as their real share of the bill.
 */
export function createPrism(canvas: HTMLCanvasElement, familyShare: number, colours: Palette, ms: number, onPhase: (p: Phase) => void): PrismGL {
  const coarse = matchMedia('(pointer: coarse)').matches
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  let dpr = Math.min(coarse ? 1.5 : 1.75, window.devicePixelRatio)
  renderer.setPixelRatio(dpr)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  const col = (c: RGB) => new Color().setRGB(...c, 'srgb')
  const lum = colours.stage[0] * 0.3 + colours.stage[1] * 0.59 + colours.stage[2] * 0.11
  const dark = lum < 0.45
  const blend: Blending = dark ? AdditiveBlending : NormalBlending
  const stage = col(colours.stage)
  renderer.setClearColor(stage)

  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const env = pmrem.fromScene(room, 0.04).texture
  scene.environment = env
  scene.environmentIntensity = dark ? 0.6 : 1.1
  const camera = new PerspectiveCamera(30, 1, 0.1, 80)

  // the room
  const backGeo = new PlaneGeometry(40, 22)
  const backMat = new ShaderMaterial({ vertexShader: PLAIN_V, fragmentShader: BACK_F, depthWrite: false, toneMapped: false, uniforms: { uGlow: { value: col(colours.accent) }, uStage: { value: stage }, uDark: { value: dark ? 1 : 0 }, uHit: { value: 0 } } })
  const back = new Mesh(backGeo, backMat)
  back.position.z = -6
  scene.add(back)
  const floorGeo = new PlaneGeometry(30, 14)
  const floorMat = new ShaderMaterial({ vertexShader: PLAIN_V, fragmentShader: FLOOR_F, transparent: true, depthWrite: false, uniforms: { uLine: { value: col(colours.accent) }, uOpacity: { value: dark ? 0.06 : 0.05 } } })
  const floor = new Mesh(floorGeo, floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0.4, -2.2, -1)
  scene.add(floor)

  // the prism: an equilateral triangle in the picture plane, 2.8 deep
  const rig = new Group()
  scene.add(rig)
  const glassGeo = new CylinderGeometry(1.7, 1.7, 3, 3, 1)
  glassGeo.rotateX(Math.PI / 2)
  const glassMat = new MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, thickness: 2.2, ior: 1.5, dispersion: 5,
    iridescence: 0.35, iridescenceIOR: 1.25, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.3,
    attenuationColor: col(colours.accent).lerp(new Color(1, 1, 1), 0.5), attenuationDistance: 3.2, specularIntensity: 1,
  })
  const glass = new Mesh(glassGeo, glassMat)
  glass.rotation.z = Math.PI // the cylinder's triangle starts point-down; turn it point-up
  rig.add(glass)
  const edgeGeo = new EdgesGeometry(glassGeo, 30)
  const edgeMat = new LineBasicMaterial({ color: col(colours.accent), transparent: true, opacity: dark ? 0.7 : 0.5, blending: blend, depthWrite: false })
  const edges = new LineSegments(edgeGeo, edgeMat)
  glass.add(edges)

  // the beams: the left face takes the bill, the right face lets out two shares
  const insurer = 1 - familyShare
  const W = 0.34
  const wPaid = Math.max(0.05, W * insurer)
  const wCut = Math.max(0.05, W * familyShare)
  const ribbon = new PlaneGeometry(1, 1, 64, 1)
  const beams: ShaderMaterial[] = []
  const beam = (a: Vector3, b: Vector3, w: number, colour: Color, flow: number, fade: number) => {
    const mat = new ShaderMaterial({
      vertexShader: BEAM_V, fragmentShader: BEAM_F, transparent: true, depthWrite: false, blending: blend, toneMapped: false,
      uniforms: { uA: { value: a }, uB: { value: b }, uW: { value: w }, uColor: { value: colour }, uLen: { value: 1 }, uTime: { value: 0 }, uFlow: { value: flow }, uFade: { value: fade }, uDark: { value: dark ? 1 : 0 }, uOpacity: { value: 1 } },
    })
    const m = new Mesh(ribbon, mat)
    m.frustumCulled = false
    rig.add(m)
    beams.push(mat)
    return mat
  }
  const white = dark ? new Color(1, 0.97, 0.92) : col(colours.text)
  const inA = new Vector3(-9, -0.55, 0)
  const inB = new Vector3(-0.78, 0.05, 0)
  const outPaidA = new Vector3(0.78, 0.22, 0)
  const outPaidB = new Vector3(9, 2.6, -1)
  const outCutA = new Vector3(0.76, -0.12, 0)
  const outCutB = new Vector3(9, -2.4, -1)
  const bIn = beam(inA, inB, W, white, 4, 0)
  const bPaid = beam(outPaidA, outPaidB, wPaid, col(colours.paid), 5, 1)
  const bCut = beam(outCutA, outCutB, wCut, col(colours.cut), 5, 1)

  // sparks: the share of the bill decides how many ride each beam
  const sparks: ShaderMaterial[] = []
  const pointGeos: BufferGeometry[] = []
  const spark = (a: Vector3, b: Vector3, w: number, colour: Color, n: number, speed: number) => {
    const g = new BufferGeometry()
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n)
    const jit = new Float32Array(n)
    for (let i = 0; i < n; i++) { seed[i] = Math.random(); jit[i] = Math.random() * 2 - 1 }
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 1))
    g.setAttribute('aJit', new BufferAttribute(jit, 1))
    const mat = new ShaderMaterial({
      vertexShader: SPARK_V, fragmentShader: SPARK_F, transparent: true, depthWrite: false, blending: blend, toneMapped: false,
      uniforms: { uA: { value: a }, uB: { value: b }, uW: { value: w }, uTime: { value: 0 }, uSpeed: { value: speed }, uLen: { value: 1 }, uSize: { value: dark ? 7 : 6 }, uPx: { value: dpr }, uColor: { value: colour }, uDark: { value: dark ? 1 : 0 } },
    })
    const p = new Points(g, mat)
    p.frustumCulled = false
    rig.add(p)
    sparks.push(mat)
    pointGeos.push(g)
    return mat
  }
  const total = coarse ? 70 : 140
  const sIn = spark(inA, inB, W, white, Math.round(total * 0.6), 0.16)
  const sPaid = spark(outPaidA, outPaidB, wPaid, col(colours.paid), Math.max(6, Math.round(total * insurer)), 0.12)
  const sCut = spark(outCutA, outCutB, wCut, col(colours.cut), Math.max(6, Math.round(total * familyShare)), 0.12)

  const composer = new EffectComposer(renderer)
  composer.setPixelRatio(dpr)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new Vector2(256, 256), dark ? 0.6 : 0.15, 0.5, dark ? 0.72 : 0.9)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  let w = 1, h = 1, t = 1, playing = false, visible = true, raf = 0, last = 0, slow = 0, clock = 0
  let lx = 0, ly = 0, cx = 0, cy = 0
  let phase: Phase = 'settled'
  const v = new Vector3()

  const pose = () => {
    const inLen = ease(t / HIT)
    const outLen = ease((t - HIT) / (1 - HIT))
    bIn.uniforms['uLen']!.value = sIn.uniforms['uLen']!.value = inLen
    bPaid.uniforms['uLen']!.value = sPaid.uniforms['uLen']!.value = outLen
    bCut.uniforms['uLen']!.value = sCut.uniforms['uLen']!.value = outLen
    const hit = t >= HIT ? Math.exp(-(t - HIT) * 9) : 0
    backMat.uniforms['uHit']!.value = hit + (t >= HIT ? 0.35 : 0)
    bloom.strength = (dark ? 0.6 : 0.15) + hit * (dark ? 0.55 : 0.15)
    edgeMat.opacity = (dark ? 0.6 : 0.45) + hit * 0.4
    rig.rotation.y = -0.12 + cx * 0.16
    rig.rotation.x = 0.06 - cy * 0.08
    glass.rotation.y = 0.55 + Math.sin(clock * 0.00035) * 0.1 // an end and a side both face the camera
    rig.position.y = Math.sin(clock * 0.0006) * 0.06
    const now: Phase = t < HIT ? 'approach' : t < 1 ? 'split' : 'settled'
    if (now !== phase) { phase = now; onPhase(now) }
  }
  const paint = () => {
    const s = clock / 1000
    for (const m of beams) m.uniforms['uTime']!.value = s
    for (const m of sparks) m.uniforms['uTime']!.value = s
    pose()
    composer.render()
  }
  const frameMs = coarse ? 32 : 0 // phones draw at 30 frames a second
  const tick = (now: number) => {
    raf = visible ? requestAnimationFrame(tick) : 0
    if (!raf) { last = 0; return }
    if (last && now - last < frameMs) return
    const dt = last ? Math.min(50, now - last) : 16
    last = now
    clock += dt
    if (dt > (coarse ? 45 : 30) && ++slow === 10 && dpr > 1) {
      dpr = 1
      renderer.setPixelRatio(1)
      composer.setPixelRatio(1)
      for (const m of sparks) m.uniforms['uPx']!.value = 1
    }
    if (playing) {
      t = Math.min(1, t + dt / ms)
      if (t === 1) playing = false
    }
    const f = Math.min(1, dt / 220)
    cx += (lx - cx) * f
    cy += (ly - cy) * f
    paint()
  }
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(tick) }
  const toPx = (p: Vector3): [number, number] => {
    v.copy(p).applyMatrix4(rig.matrixWorld).project(camera)
    return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h]
  }

  return {
    play() { t = 0; playing = true; wake() },
    finish() { t = 1; playing = false; wake() },
    resize(width, height) {
      if (width < 1 || height < 1) return
      w = width
      h = height
      renderer.setSize(w, h, false)
      composer.setSize(w, h)
      bloom.resolution.set(w / 2, h / 2)
      camera.aspect = w / h
      const narrow = camera.aspect < 1.05
      const wide = camera.aspect > 1.35
      camera.position.set(0, 0.45, narrow ? 17 : wide ? 14.5 : 11.5)
      camera.lookAt(narrow ? 0.4 : 0.6, 0.05, 0)
      if (wide) camera.setViewOffset(w, h, -w * 0.27, 0, w, h)
      else camera.clearViewOffset()
      camera.updateProjectionMatrix()
      rig.updateMatrixWorld()
      paint()
    },
    setVisible(on) {
      visible = on
      if (on) wake()
      else { cancelAnimationFrame(raf); raf = 0; last = 0 }
    },
    look(x, y) { lx = x; ly = y; wake() },
    anchors() {
      rig.updateMatrixWorld()
      return {
        // just off each beam, inside the frame: the bill above the white beam, the shares above and below theirs
        bill: toPx(new Vector3(-1.6, -2.15, 0.4)),
        paid: toPx(new Vector3(3.4, 1.55, -0.3)),
        cut: toPx(new Vector3(3.4, -1.45, -0.3)),
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      for (const x of [backGeo, backMat, floorGeo, floorMat, glassGeo, glassMat, edgeGeo, edgeMat, ribbon, ...beams, ...sparks, ...pointGeos]) x.dispose()
      env.dispose()
      room.dispose()
      pmrem.dispose()
      bloom.dispose()
      composer.dispose()
      renderer.dispose()
    },
  }
}
