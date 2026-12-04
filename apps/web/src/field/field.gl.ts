import { BufferAttribute, BufferGeometry, Camera, Points, Scene, ShaderMaterial, WebGLRenderer } from 'three'
import type { Cloud } from './cloud.ts'

const VERT = `
attribute vec2 aFrom; attribute vec2 aTo; attribute float aSeed;
uniform float uStrike, uMorph, uSize;
varying float vShare, vHit;
float easeOut(float t) { return 1.0 - pow(1.0 - t, 3.0); }
void main() {
  float m = easeOut(clamp(uMorph * 1.5 - aSeed * 0.5, 0.0, 1.0));
  vec2 p = mix(aFrom, aTo, m);
  float s = clamp(uStrike * 1.9 - aTo.x * 0.5 - aSeed * 0.4, 0.0, 1.0);
  float fall = 1.0 - s * s;
  p.y += fall * (1.35 - p.y + aSeed * 0.5);
  vHit = s >= 1.0 ? max(0.0, 1.0 - (uStrike * 1.9 - aTo.x * 0.5 - aSeed * 0.4 - 1.0) * 5.0) : 0.0;
  vShare = p.y;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = uSize * (1.0 + vHit * 1.2);
}`
const FRAG = `
precision mediump float;
varying float vShare, vHit; uniform vec3 uPaid, uCut;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.36, d);
  gl_FragColor = vec4(mix(uPaid, uCut, smoothstep(0.02, 0.6, vShare)), a * (0.62 + vHit * 0.38));
}`

export interface FieldGL {
  show: (c: Cloud, replay: boolean) => void
  resize: (w: number, h: number) => void
  setVisible: (v: boolean) => void
  dispose: () => void
}

/** Draws only while something moves. Positions are already in plot space, so no camera is involved. */
export function createField(canvas: HTMLCanvasElement, paid: number[], cut: number[]): FieldGL {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' })
  let dpr = Math.min(2, window.devicePixelRatio)
  const uniforms = { uStrike: { value: 1.6 }, uMorph: { value: 1 }, uSize: { value: 4 }, uPaid: { value: paid }, uCut: { value: cut } }
  const material = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthTest: false, depthWrite: false })
  const scene = new Scene()
  const camera = new Camera()
  let geometry = new BufferGeometry()
  const points = new Points(geometry, material)
  points.frustumCulled = false
  scene.add(points)

  let raf = 0
  let last = 0
  let slow = 0
  let visible = true
  let current: Cloud | null = null
  let w = 1
  let h = 1
  const STRIKE_MS = 1500
  const MORPH_MS = 850

  const paint = () => renderer.render(scene, camera)
  const sizePoints = () => { uniforms.uSize.value = Math.max(2.4, Math.min(5.5, w / 165)) * dpr }
  const tick = (now: number) => {
    const dt = last ? Math.min(60, now - last) : 16
    last = now
    if (dt > 34 && ++slow === 8 && dpr > 1) {
      dpr = 1
      renderer.setPixelRatio(dpr)
      sizePoints()
    }
    uniforms.uStrike.value = Math.min(1.6, uniforms.uStrike.value + (dt / STRIKE_MS) * 1.6)
    uniforms.uMorph.value = Math.min(1, uniforms.uMorph.value + dt / MORPH_MS)
    paint()
    const moving = uniforms.uStrike.value < 1.6 || uniforms.uMorph.value < 1
    raf = moving && visible ? requestAnimationFrame(tick) : 0
    if (!raf) last = 0
  }
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(tick) }

  return {
    show(c, replay) {
      const from = new Float32Array(c.xy.length)
      const old = current && current.n ? current.xy : c.xy
      const oldN = old.length / 2
      const step = oldN / c.n // spread the old points evenly over the new ones
      for (let i = 0; i < c.n; i++) {
        const j = Math.min(oldN - 1, Math.floor(i * step))
        from[i * 2] = old[j * 2]!
        from[i * 2 + 1] = old[j * 2 + 1]!
      }
      const next = new BufferGeometry()
      next.setAttribute('position', new BufferAttribute(new Float32Array(c.n * 3), 3))
      next.setAttribute('aFrom', new BufferAttribute(from, 2))
      next.setAttribute('aTo', new BufferAttribute(c.xy, 2))
      next.setAttribute('aSeed', new BufferAttribute(c.seed, 1))
      geometry.dispose()
      geometry = next
      points.geometry = next
      uniforms.uMorph.value = current && !replay ? 0 : 1
      if (replay) uniforms.uStrike.value = 0
      current = c
      wake()
    },
    resize(width, height) {
      if (width < 1 || height < 1) return
      w = width
      h = height
      renderer.setPixelRatio(dpr)
      renderer.setSize(w, h, false)
      sizePoints()
      paint()
    },
    setVisible(v) {
      visible = v
      if (v) wake()
      else {
        cancelAnimationFrame(raf)
        raf = 0
        last = 0
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      geometry.dispose()
      material.dispose()
      renderer.dispose()
    },
  }
}
