/**
 * VoiceOrb: the landing page's signature object.
 * A porcelain sphere whose surface ripples like a voice waveform, ringed by
 * "village" particles; warm saffron pulses travel the ring (a visit reaching care).
 * Raw three.js for full control: one renderer, paused when offscreen or hidden,
 * DPR capped, disposed on unmount. Static CSS fallback without WebGL.
 */
import { useEffect, useRef, useState } from "react"
import * as THREE from "three"

const NOISE = /* glsl */ `
// Ashima 3D simplex noise (MIT)
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`

const VERT = /* glsl */ `
uniform float uTime;
uniform float uVoice;   // 0..1 speech energy
uniform float uCalm;    // 0..1 settles the surface on scroll
varying vec3 vNormal;
varying vec3 vView;
varying float vDisp;
${NOISE}
float field(vec3 p){
  float n = snoise(p * 1.05 + vec3(0.0, uTime * 0.18, uTime * 0.09)) * 0.032;
  // a speech wave travelling around the equator
  float lat = asin(clamp(p.y, -1.0, 1.0));
  float wave = sin(atan(p.z, p.x) * 6.0 - uTime * 3.2) * exp(-lat * lat * 7.0);
  wave += sin(atan(p.z, p.x) * 11.0 + uTime * 4.7) * exp(-lat * lat * 14.0) * 0.5;
  return (n + wave * 0.03 * uVoice) * (1.0 - uCalm * 0.7);
}
void main(){
  vec3 p = normalize(position);
  float d = field(p);
  vec3 displaced = p * (1.0 + d);
  // recompute normal by finite differences on the sphere
  vec3 t = normalize(cross(p, vec3(0.0, 1.0, 0.0)) + 1e-4);
  vec3 b = normalize(cross(p, t));
  float e = 0.012;
  vec3 pt = normalize(p + t * e); vec3 pb = normalize(p + b * e);
  vec3 dt = pt * (1.0 + field(pt)) - displaced;
  vec3 db = pb * (1.0 + field(pb)) - displaced;
  vec3 n = normalize(cross(dt, db));
  if (dot(n, p) < 0.0) n = -n;
  vNormal = normalize(normalMatrix * n);
  vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
  vView = normalize(-mv.xyz);
  vDisp = d;
  gl_Position = projectionMatrix * mv;
}
`

const FRAG = /* glsl */ `
uniform vec3 uCare;
uniform vec3 uCareDeep;
uniform vec3 uSaffron;
uniform vec3 uPorcelain;
uniform float uTime;
varying vec3 vNormal;
varying vec3 vView;
varying float vDisp;
void main(){
  vec3 n = normalize(vNormal);
  float fres = pow(1.0 - max(dot(n, vView), 0.0), 2.4);
  vec3 L1 = normalize(vec3(-0.5, 0.8, 0.6));
  vec3 L2 = normalize(vec3(0.7, -0.3, 0.5));
  float diff = max(dot(n, L1), 0.0);
  float back = max(dot(n, L2), 0.0);
  // body: porcelain at the top fading into care teal below (light from above)
  float h = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 body = mix(uCare, uPorcelain, smoothstep(0.08, 0.92, h * 0.65 + diff * 0.55));
  body = mix(body, uCareDeep, smoothstep(0.45, 0.0, h) * 0.22);
  // ripples read as fine shading, not lumps
  body *= 1.0 + vDisp * 1.6;
  vec3 col = body;
  // warm bounce light from below-right (the saffron accent)
  col += uSaffron * pow(back, 3.0) * 0.22;
  // glassy rim: teal → saffron
  float band = 0.5 + 0.5 * sin(n.x * 2.0 + n.y * 1.5 + uTime * 0.35);
  col = mix(col, mix(vec3(0.85, 1.0, 0.97), uSaffron, band * 0.6), fres * 0.55);
  // two speculars: a broad sheen and a sharp hotspot
  vec3 H = normalize(L1 + vView);
  float sp = max(dot(n, H), 0.0);
  col += vec3(1.0) * (pow(sp, 18.0) * 0.18 + pow(sp, 120.0) * 0.7);
  gl_FragColor = vec4(col, 1.0);
}
`

const RING_VERT = /* glsl */ `
uniform float uTime;
uniform float uPixel;
attribute float aSeed;
attribute float aSize;
varying float vPulse;
varying float vAlpha;
void main(){
  float ang = position.x + uTime * (0.05 + aSeed * 0.04);
  float r = position.y;
  vec3 p = vec3(cos(ang) * r, position.z, sin(ang) * r);
  // pulses: a few bright packets running around the ring
  float ph = fract(ang / 6.28318 - uTime * 0.12);
  vPulse = smoothstep(0.035, 0.0, abs(ph - 0.25)) + smoothstep(0.03, 0.0, abs(ph - 0.72));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (aSize + vPulse * 3.5) * uPixel * (3.2 / -mv.z);
  vAlpha = 0.45 + aSeed * 0.4;
  gl_Position = projectionMatrix * mv;
}
`
const RING_FRAG = /* glsl */ `
uniform vec3 uCare;
uniform vec3 uSaffron;
varying float vPulse;
varying float vAlpha;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.1, d);
  vec3 col = mix(uCare, uSaffron, clamp(vPulse, 0.0, 1.0));
  gl_FragColor = vec4(col, a * (vAlpha + vPulse));
}
`

export interface VoiceOrbHandle {
  setVoice: (v: number) => void
}

interface Props {
  className?: string
  /** 0..1 scroll progress through the hero: calms and lifts the orb */
  progressRef?: React.MutableRefObject<number>
  /** 0..1 speech energy driven from outside (e.g. typing transcript) */
  voiceRef?: React.MutableRefObject<number>
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas")
    return !!(c.getContext("webgl2") || c.getContext("webgl"))
  } catch {
    return false
  }
}

export default function VoiceOrb({ className, progressRef, voiceRef }: Props) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    if (!hasWebGL()) {
      setFallback(true)
      return
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    renderer.setClearColor(0x000000, 0)
    mount.appendChild(renderer.domElement)
    renderer.domElement.style.width = "100%"
    renderer.domElement.style.height = "100%"
    renderer.domElement.setAttribute("aria-hidden", "true")

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50)
    camera.position.set(0, 0, 6.2)

    const colors = {
      uCare: { value: new THREE.Color("#14998A") },
      uCareDeep: { value: new THREE.Color("#0B645C") },
      uSaffron: { value: new THREE.Color("#FB7A45") },
      uPorcelain: { value: new THREE.Color("#FFFFFF") },
    }

    const orbUniforms = {
      uTime: { value: 0 },
      uVoice: { value: 0.6 },
      uCalm: { value: 0 },
      ...colors,
    }
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 96),
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: orbUniforms }),
    )
    const group = new THREE.Group()
    group.add(orb)
    scene.add(group)

    // village ring
    const COUNT = 900
    const pos = new Float32Array(COUNT * 3)
    const seed = new Float32Array(COUNT)
    const size = new Float32Array(COUNT)
    for (let i = 0; i < COUNT; i++) {
      const s = Math.sin(i * 91.17) * 43758.5453
      const rnd = s - Math.floor(s)
      const s2 = Math.sin(i * 12.9898 + 4.1) * 43758.5453
      const rnd2 = s2 - Math.floor(s2)
      pos[i * 3] = (i / COUNT) * Math.PI * 2 + rnd * 0.4 // angle
      pos[i * 3 + 1] = 1.5 + (rnd2 - 0.5) * 0.14 + (i % 3) * 0.035 // radius
      pos[i * 3 + 2] = (rnd - 0.5) * 0.04 // height
      seed[i] = rnd2
      size[i] = 1.6 + rnd * 1.8
    }
    const ringGeo = new THREE.BufferGeometry()
    ringGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3))
    ringGeo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1))
    ringGeo.setAttribute("aSize", new THREE.BufferAttribute(size, 1))
    const ringUniforms = {
      uTime: { value: 0 },
      uPixel: { value: renderer.getPixelRatio() },
      uCare: colors.uCare,
      uSaffron: colors.uSaffron,
    }
    const ring = new THREE.Points(
      ringGeo,
      new THREE.ShaderMaterial({
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        uniforms: ringUniforms,
        transparent: true,
        depthWrite: false,
      }),
    )
    ring.rotation.x = 0.42
    ring.rotation.z = -0.18
    group.add(ring)

    // sizing
    const resize = () => {
      const w = mount.clientWidth || 1
      const h = mount.clientHeight || 1
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(mount)

    // pointer tilt (lerped)
    const target = { x: 0, y: 0 }
    const onPointer = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth - 0.5) * 2
      target.y = (e.clientY / window.innerHeight - 0.5) * 2
    }
    window.addEventListener("pointermove", onPointer, { passive: true })

    // run only when visible
    let visible = true
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting }, { threshold: 0 })
    io.observe(mount)

    const clock = new THREE.Clock()
    let raf = 0
    let t = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      if (!visible || document.hidden) return
      const dt = Math.min(clock.getDelta(), 0.05)
      t += reduced ? 0 : dt
      const prog = progressRef?.current ?? 0
      // speech energy: external driver, else an organic "talking" envelope
      const talk = 0.45 + 0.35 * Math.max(0, Math.sin(t * 2.1) * Math.sin(t * 0.7 + 1.3)) + 0.2 * Math.sin(t * 5.3) ** 2
      const voice = voiceRef ? voiceRef.current : talk
      orbUniforms.uVoice.value += ((reduced ? 0.3 : voice) - orbUniforms.uVoice.value) * 0.08
      orbUniforms.uCalm.value += (prog - orbUniforms.uCalm.value) * 0.1
      orbUniforms.uTime.value = t
      ringUniforms.uTime.value = t
      group.rotation.y += ((target.x * 0.35 + t * 0.06) - group.rotation.y) * 0.04
      group.rotation.x += ((target.y * 0.18) - group.rotation.x) * 0.04
      group.position.y = Math.sin(t * 0.8) * 0.04 + prog * 0.35
      const s = 1 - prog * 0.18
      group.scale.setScalar(s)
      renderer.render(scene, camera)
    }
    tick()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener("pointermove", onPointer)
      orb.geometry.dispose()
      ;(orb.material as THREE.Material).dispose()
      ringGeo.dispose()
      ;(ring.material as THREE.Material).dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [progressRef, voiceRef])

  return (
    <div ref={mountRef} className={className}>
      {fallback && (
        <div
          className="h-full w-full rounded-full"
          style={{
            background:
              "radial-gradient(circle at 35% 30%, #FFFFFF 0%, #D3F4EC 35%, #14998A 75%, #0B645C 100%)",
            boxShadow: "0 40px 120px -30px rgba(11,124,113,0.45)",
          }}
        />
      )}
    </div>
  )
}
