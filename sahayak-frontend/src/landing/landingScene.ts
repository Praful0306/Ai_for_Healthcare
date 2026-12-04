/* eslint-disable @typescript-eslint/ban-ts-comment -- untyped port of the design's vanilla JS */
// @ts-nocheck
/**
 * Sahayak AI landing page runtime, ported from the HEALTHCARE design
 * (index.html <script type="module">) to npm three + gsap.
 *
 *   initLanding(root, { navigate }) -> cleanup
 *
 * Mount: resets `root` to the pristine design markup, injects the landing CSS, adds the
 * html/body scope classes, builds the WebGL particle scene (DNA helix -> stethoscope ->
 * caduceus), the loader + liquid-glass logo reveal, cursor, marquees, burger menu,
 * ScrollSmoother scroll system and the liquid-glass role tab bar.
 *
 * Cleanup: aborts every listener (AbortController), cancels the rAF loop and timers,
 * reverts all GSAP work (gsap.context: tweens, ScrollTriggers, ScrollSmoother, SplitText),
 * disposes the WebGL renderer/composer/geometries/materials/textures, removes the canvas
 * and the <style>, and restores <html>/<body>. Safe for React StrictMode's
 * init -> cleanup -> init, including a cleanup that lands mid-bootstrap.
 *
 * Changes from the design: the role-login modal and its backend calls are gone; role tabs
 * navigate to /auth?role=<role>, links that pointed at dashboard.html navigate to /auth
 * (react-router, no reload). THREE.Clock (deprecated in three r183) is replaced by a
 * performance.now() clock with the same semantics. Hover sizing of the cursor uses event
 * delegation so it also works on the duplicated marquee links.
 */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { SplitText } from "gsap/SplitText";
import "@fontsource-variable/oswald";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/montserrat";
import landingCss from "./landing.css?inline";
import landingMarkup from "./markup.html?raw";
import { mountLiquidGlassLogoReveal } from "./LiquidGlassLogoReveal";
import { mountLiquidGlassTabBar, type LandingRole } from "./LiquidGlassTabBar";
import { currentTheme, subscribeTheme, toggleTheme } from "@/lib/themeMode";

gsap.registerPlugin(ScrollTrigger, ScrollSmoother, SplitText);

export { landingMarkup };
export type { LandingRole };

export interface InitLandingOptions {
  /** react-router navigate (or any function that changes the route without a reload). */
  navigate: (to: string) => void;
}

/** Delay before leaving for /auth after a role tab tap, so the liquid lens is seen moving. */
const ROLE_NAV_DELAY = 260;

// ── Shaders (verbatim from the design) ───────────────────────────────────────

const vertexShader = /* glsl */ `
  attribute vec3 position2;
  attribute vec3 position3;
  attribute float opacity;
  attribute float scale;

  uniform float uProgress;
  uniform float uTime;
  uniform vec2 uCursor;

  varying float vOpacity;
  varying float vScale;
  varying vec3 vPos;
  varying vec3 vColor;
  varying float vVawe;

  void main() {
    float progress = uProgress * 1.999;
    float f = fract(progress);

    vec3 posA = mix(position, position2, step(1.0, progress));
    vec3 posB = mix(position2, position3, step(1.0, progress));
    vec3 mixed = mix(posA, posB, smoothstep(0.01, 0.99, f));

    float vawe = sin(smoothstep(0.1, 0.95, f) * 3.14);
    vawe = vawe * vawe * vawe;
    vec3 pos = mixed * (1.0 + vawe * 5.0);

    vec4 world = modelMatrix * vec4(pos, 1.0);
    world.xyz += normalize(normal) * vawe * 6.0 * scale;

    float sf = scale * 2.0 - 1.0;
    float off = scale * 10.0;
    float intensity = (0.05 + vawe * 0.2) * sf;
    world.x += sin(uTime * scale + off) * intensity;
    world.y += cos(uTime * scale + off) * intensity;

    vec2 diff = world.xy - uCursor;
    float near = 1.0 - smoothstep(0.0, 4.0, length(diff));
    world.xyz += normalize(vec3(diff, 1.0)) * near * (0.5 + vawe);

    float size = clamp(6.0 * scale, 2.0, 6.0);
    gl_PointSize = 1.45 * (size + (sin(uTime * 5.0 + off) * 0.5 + 0.5) * 1.9 * sf - 1.5 * vawe * sf) + near * 12.0;

    gl_Position = projectionMatrix * viewMatrix * world;

    vOpacity = opacity;
    vScale = scale;
    vPos = world.xyz;
    vColor = color;
    vVawe = vawe;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uIntro;
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorD;
  uniform vec3 uColorM;

  varying float vOpacity;
  varying float vScale;
  varying vec3 vPos;
  varying vec3 vColor;
  varying float vVawe;

  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 perm(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float noise3D(vec3 p) {
    vec3 a = floor(p);
    vec3 d = p - a;
    d = d * d * (3.0 - 2.0 * d);

    vec4 b = a.xxyy + vec4(0.0, 1.0, 0.0, 1.0);
    vec4 k1 = perm(b.xyxy);
    vec4 k2 = perm(k1.xyxy + b.zzww);

    vec4 c = k2 + a.zzzz;
    vec4 k3 = perm(c);
    vec4 k4 = perm(c + 1.0);

    vec4 o1 = fract(k3 * (1.0 / 41.0));
    vec4 o2 = fract(k4 * (1.0 / 41.0));

    vec4 o3 = o2 * d.z + o1 * (1.0 - d.z);
    vec2 o4 = o3.yw * d.x + o3.xz * (1.0 - d.x);

    return o4.y * d.y + o4.x * (1.0 - d.y);
  }

  void main() {
    float strength = smoothstep(0.7, 0.8, 1.0 - 2.0 * distance(gl_PointCoord, vec2(0.5)));
    float pct = clamp(noise3D((vPos + uTime * 0.35) * 0.35) * 1.8 - 0.35, 0.0, 1.0);
    vec3 midCol = uColorM;
    vec3 grad = pct < 0.5
      ? mix(uColorD, midCol, pct * 2.0)
      : mix(midCol, uColorA, (pct - 0.5) * 2.0);
    vec3 color = mix(grad, vColor, 0.15);

    float a = vScale * vOpacity * uIntro;
    a *= (1.0 - smoothstep(1.0, -3.0, vPos.z) * 0.75) * (1.0 - vVawe * 0.3);
    a *= uOpacity * strength;

    gl_FragColor = vec4(color, a);
  }
`;

const grainVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const grainFragmentShader = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform float uSize;
  uniform float uDpr;
  uniform float uIntro;
  uniform float uTime;
  uniform vec3 uBg;

  float random(vec2 st) {
    return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
  }

  void main() {
    vec2 res = uResolution;
    vec2 st = gl_FragCoord.xy / res;
    float aspect = res.y / res.x;
    st.y *= aspect;

    vec2 ipos = floor(st * uSize);
    float dpr2 = uDpr * uDpr;
    float dotVal = (1.0 - smoothstep(0.1, 0.3, length(ipos + 0.5 - st * uSize))) / dpr2;
    dotVal *= random(ipos * (uTime * 0.001 + 1.0));

    vec4 tex = texture2D(tDiffuse, gl_FragCoord.xy / res);
    float tcp = max(tex.r, tex.g);

    vec2 center = vec2(0.5, 0.5 * aspect) * uDpr;
    vec3 grainBg = uBg - dotVal * 0.055 * (dpr2 - length(center - st)) * uIntro;
    vec3 outCol = mix(grainBg, tex.rgb, clamp(tex.a, 0.0, 1.0));

    gl_FragColor = vec4(outCol, 1.0);
  }
`;

// ── Procedural 3D medical particle shapes (verbatim from the design) ─────────

function generateDnaHelixPositions(count) {
  const out = new Float32Array(count * 3);
  const length = 12.5;
  const radius = 2.0;
  const turns = 2.4;
  const rungCount = 22;

  for (let i = 0; i < count; i++) {
    const u = Math.random();
    let x, y, z;
    if (u < 0.68) {
      // Two helical backbone strands
      const strand = Math.random() < 0.5 ? 0 : Math.PI;
      const t = Math.random();
      const angle = t * Math.PI * 2 * turns + strand;
      x = (t - 0.5) * length;
      const tubeR = 0.28 * Math.sqrt(Math.random());
      const tubeA = Math.random() * Math.PI * 2;
      y = Math.sin(angle) * radius + Math.sin(tubeA) * tubeR;
      z = Math.cos(angle) * radius + Math.cos(tubeA) * tubeR;
    } else {
      // Base-pair rungs
      const rIdx = Math.floor(Math.random() * rungCount);
      const t = (rIdx + 0.5) / rungCount;
      const angle = t * Math.PI * 2 * turns;
      const s = (Math.random() - 0.5) * 2.0;
      x = (t - 0.5) * length + (Math.random() - 0.5) * 0.08;
      y = Math.sin(angle) * radius * s + (Math.random() - 0.5) * 0.08;
      z = Math.cos(angle) * radius * s + (Math.random() - 0.5) * 0.08;
    }
    // Slight organic tilt
    const tilt = 0.22;
    const rx = x * Math.cos(tilt) - y * Math.sin(tilt);
    const ry = x * Math.sin(tilt) + y * Math.cos(tilt);
    out[i * 3] = rx;
    out[i * 3 + 1] = ry;
    out[i * 3 + 2] = z;
  }
  return out;
}

function generateMedicalHeartPositions(count) {
  const out = new Float32Array(count * 3);

  const tubeSample = (cx, cy, cz, tx, ty, tz, r) => {
    // Random point inside/on a tube cross-section perpendicular to tangent
    const len = Math.hypot(tx, ty, tz) || 1;
    const nx = tx / len, ny = ty / len, nz = tz / len;
    const ax = Math.abs(nx) < 0.9 ? 1 : 0, ay = Math.abs(nx) < 0.9 ? 0 : 1, az = 0;
    // u = normalize(cross(n, a))
    let ux = ny * az - nz * ay, uy = nz * ax - nx * az, uz = nx * ay - ny * ax;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    // v = cross(n, u)
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    const a = Math.random() * Math.PI * 2;
    const rr = r * (0.55 + 0.45 * Math.sqrt(Math.random()));
    return [
      cx + (ux * Math.cos(a) + vx * Math.sin(a)) * rr,
      cy + (uy * Math.cos(a) + vy * Math.sin(a)) * rr,
      cz + (uz * Math.cos(a) + vz * Math.sin(a)) * rr
    ];
  };

  for (let i = 0; i < count; i++) {
    const u = Math.random();
    let x = 0, y = 0, z = 0;

    if (u < 0.30) {
      // Binaural ear tubes + ear tips (left & right)
      const side = Math.random() < 0.5 ? -1 : 1;
      const t = Math.random(); // 0 = Y-junction (0, 0.8), 1 = ear tip
      if (t > 0.91 && Math.random() < 0.7) {
        // Rounded ear tip olive
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 0.28 * Math.pow(Math.random(), 0.25);
        x = side * 1.35 + r * Math.sin(phi) * Math.cos(theta);
        y = 3.75 + r * Math.cos(phi);
        z = 0.25 + r * Math.sin(phi) * Math.sin(theta);
      } else {
        const px = side * (2.2 * Math.sin(t * Math.PI * 0.72));
        const py = 0.75 + t * 3.0;
        const pz = Math.sin(t * Math.PI) * 0.35;
        [x, y, z] = tubeSample(px, py, pz, side * 1.5, 3.0, 0.2, 0.16);
      }
    } else if (u < 0.66) {
      // Sweeping acoustic tubing loop from Y-junction (0, 0.75) to chestpiece (2.5, -1.6)
      const t = Math.random();
      const mt = 1 - t;
      const p0x = 0, p0y = 0.75, p0z = 0;
      const p1x = -0.3, p1y = -4.2, p1z = -0.5;
      const p2x = -4.0, p2y = -3.8, p2z = 0.6;
      const p3x = 2.4, p3y = -1.65, p3z = 0.4;

      const cx = mt * mt * mt * p0x + 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t * p3x;
      const cy = mt * mt * mt * p0y + 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t * p3y;
      const cz = mt * mt * mt * p0z + 3 * mt * mt * t * p1z + 3 * mt * t * t * p2z + t * t * t * p3z;

      const tx = 3 * mt * mt * (p1x - p0x) + 6 * mt * t * (p2x - p1x) + 3 * t * t * (p3x - p2x);
      const ty = 3 * mt * mt * (p1y - p0y) + 6 * mt * t * (p2y - p1y) + 3 * t * t * (p3y - p2y);
      const tz = 3 * mt * mt * (p1z - p0z) + 6 * mt * t * (p2z - p1z) + 3 * t * t * (p3z - p2z);
      [x, y, z] = tubeSample(cx, cy, cz, tx, ty, tz, 0.22);
    } else {
      // Round diaphragm chestpiece at (2.4, -1.65, 0.4)
      const cx = 2.4, cy = -1.65, cz = 0.4;
      const R = 1.55;
      const ang = Math.random() * Math.PI * 2;
      const part = Math.random();
      if (part < 0.55) {
        // Outer metallic bevel rim
        const rr = R * (0.86 + 0.14 * Math.random());
        x = cx + Math.cos(ang) * rr;
        y = cy + Math.sin(ang) * rr;
        z = cz + (Math.random() - 0.5) * 0.48;
      } else {
        // Diaphragm face + inner bell ring
        const rr = R * 0.85 * Math.pow(Math.random(), 0.45);
        x = cx + Math.cos(ang) * rr;
        y = cy + Math.sin(ang) * rr;
        z = cz + (Math.random() < 0.5 ? 0.2 : -0.2);
      }
    }

    out[i * 3] = x + 0.2;
    out[i * 3 + 1] = y - 0.1;
    out[i * 3 + 2] = z;
  }
  return out;
}

function generateCaduceusPositions(count) {
  const out = new Float32Array(count * 3);
  const height = 10.5;

  for (let i = 0; i < count; i++) {
    const u = Math.random();
    let x = 0, y = 0, z = 0;

    if (u < 0.32) {
      // Central medical staff + top orb
      if (Math.random() < 0.18) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 0.52 * Math.pow(Math.random(), 0.25);
        x = r * Math.sin(phi) * Math.cos(theta);
        y = height * 0.5 - 0.4 + r * Math.cos(phi);
        z = r * Math.sin(phi) * Math.sin(theta);
      } else {
        const t = Math.random();
        y = (t - 0.5) * (height - 0.8);
        const r = (0.14 + 0.08 * t) * Math.sqrt(Math.random());
        const a = Math.random() * Math.PI * 2;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      }
    } else if (u < 0.74) {
      // Twin coiled serpents
      const serpent = Math.random() < 0.5 ? 0 : Math.PI;
      const t = Math.random();
      y = -height * 0.45 + t * (height * 0.78);
      const env = 0.55 + 1.05 * Math.sin(t * Math.PI * 0.92);
      const angle = t * Math.PI * 2 * 3.0 + serpent;
      const bodyR = 0.16 * Math.sqrt(Math.random());
      const bodyA = Math.random() * Math.PI * 2;
      x = Math.cos(angle) * env + Math.cos(bodyA) * bodyR;
      z = Math.sin(angle) * env + Math.sin(bodyA) * bodyR;
    } else {
      // Spread wings near top of staff
      const side = Math.random() < 0.5 ? -1 : 1;
      const span = Math.pow(Math.random(), 0.7);
      const wx = side * (0.4 + span * 3.8);
      const arch = Math.sin(span * Math.PI * 0.85) * 1.45 - span * 0.45;
      const feather = (Math.random() - 0.5) * (1.25 - span * 0.75);
      x = wx;
      y = height * 0.34 + arch + feather;
      z = (Math.random() - 0.5) * 0.45 - span * 0.3;
    }

    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

// ── initLanding ──────────────────────────────────────────────────────────────

export function initLanding(root: HTMLElement, { navigate }: InitLandingOptions): () => void {
  let disposed = false;
  const ac = new AbortController();
  const { signal } = ac;
  const listen = { signal };
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
    return id;
  };

  // Pristine markup every time (StrictMode re-runs init on the same element).
  root.innerHTML = landingMarkup;

  // Scoped stylesheet + html/body scope classes, removed again in cleanup.
  const styleEl = document.createElement("style");
  styleEl.setAttribute("data-sahayak-landing", "");
  styleEl.textContent = landingCss;
  document.head.appendChild(styleEl);
  const htmlEl = document.documentElement;
  const bodyEl = document.body;
  htmlEl.classList.add("sh-landing-html");
  bodyEl.classList.add("sh-landing-body");

  const $ = (sel: string) => root.querySelector(sel);
  const $$ = (sel: string) => Array.from(root.querySelectorAll(sel));

  // Every tween / ScrollTrigger / ScrollSmoother / SplitText goes through this context.
  const ctx = gsap.context(() => {}, root);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = () => window.innerWidth <= 768;
  const isDesktop = () => window.innerWidth >= 1024;

  const mainTitle = $("#main-title");
  const loader = $("#loader");
  const content = $("#content");
  const header = $("#main-header");
  const desc = $("#main-description");
  const heroDetails = $("#hero-details");
  const counterEl = $("#counter");
  const cursorEl = $("#cursor");

  // Title Fitting
  function fitTitle() {
    const container = mainTitle.parentElement;
    const style = getComputedStyle(container);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const availableWidth = container.clientWidth - padX;
    mainTitle.style.display = "inline-block";
    mainTitle.style.setProperty("--fit", "100px");
    const measuredWidth = mainTitle.getBoundingClientRect().width;
    mainTitle.style.display = "";
    if (measuredWidth > 0) {
      const fit = Math.min(100 * availableWidth / measuredWidth, window.innerHeight * 0.26);
      mainTitle.style.setProperty("--fit", `${fit}px`);
    }
  }

  // Three.js Setup
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const renderer = new THREE.WebGLRenderer({ antialias: (window.devicePixelRatio || 1) < 2, alpha: true });
  renderer.setClearColor(0xf5f6f8, 0);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.domElement.className = "webgl-bg";
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(0, 0, reducedMotion ? 12 : 60);

  // Everything that needs .dispose() on cleanup.
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Raycast plane
  const raycaster = new THREE.Raycaster();
  const rayPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(200, 200)),
    track(new THREE.MeshBasicMaterial({ visible: false }))
  );
  rayPlane.position.z = 1;
  scene.add(rayPlane);

  // Mouse / Cursor state
  const Ra = new THREE.Vector2(-0.85, -0.45);
  let Nh = 1;
  let Oh = 28;
  let currentCursorWidth = 28;

  // Glow sprite (desktop only)
  let glowSprite = null;
  if (!isMobile()) {
    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const gctx = glowCanvas.getContext("2d");
    gctx.fillStyle = "#ffffff";
    gctx.beginPath();
    gctx.arc(128, 128, 128, 0, Math.PI * 2);
    gctx.fill();
    const glowTex = track(new THREE.CanvasTexture(glowCanvas));
    const glowMat = track(new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.15,
      depthWrite: false
    }));
    glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.set(0, 0, 1);
    scene.add(glowSprite);
  }

  // Shared particle uniforms
  const sharedUniforms = {
    uOpacity: { value: isMobile() ? 0.5 : 1.0 },
    uProgress: { value: 0 },
    uIntro: { value: reducedMotion ? 1.0 : 0.0 },
    uTime: { value: 0 },
    uCursor: { value: new THREE.Vector2(0, 0) },
    uColorA: { value: new THREE.Color("#0f766e") }, // Deep Clinical Teal
    uColorD: { value: new THREE.Color("#be123c") }, // Rich Rose-Crimson
    uColorM: { value: new THREE.Color("#4338ca") }  // Deep Indigo
  };

  // Background Dust (700 points)
  const dustCount = 700;
  const dustGeo = track(new THREE.BufferGeometry());
  const dustPos = new Float32Array(dustCount * 3);
  const dustNorm = new Float32Array(dustCount * 3);
  const dustOpacity = new Float32Array(dustCount);
  const dustScale = new Float32Array(dustCount);
  const dustColor = new Float32Array(dustCount * 3);
  const palette = [
    new THREE.Color("#0f766e"), // Clinical Teal
    new THREE.Color("#be123c"), // Rose Crimson
    new THREE.Color("#4338ca"), // Deep Indigo
    new THREE.Color("#b45309"), // Warm Amber
    new THREE.Color("#047857"), // Emerald
    new THREE.Color("#1e293b")  // Slate Ink
  ];

  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 20;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 20;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 20;

    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    dustNorm[i * 3] = v.x;
    dustNorm[i * 3 + 1] = v.y;
    dustNorm[i * 3 + 2] = v.z;

    dustOpacity[i] = 1;
    dustScale[i] = Math.random() * 2;

    const c = palette[i % palette.length];
    dustColor[i * 3] = c.r;
    dustColor[i * 3 + 1] = c.g;
    dustColor[i * 3 + 2] = c.b;
  }

  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("position2", new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("position3", new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("normal", new THREE.BufferAttribute(dustNorm, 3));
  dustGeo.setAttribute("opacity", new THREE.BufferAttribute(dustOpacity, 1));
  dustGeo.setAttribute("scale", new THREE.BufferAttribute(dustScale, 1));
  dustGeo.setAttribute("color", new THREE.BufferAttribute(dustColor, 3));

  const dustUniforms = {
    ...sharedUniforms,
    uProgress: { value: 0 }
  };

  const dustMat = track(new THREE.ShaderMaterial({
    uniforms: dustUniforms,
    vertexShader,
    fragmentShader,
    vertexColors: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    depthTest: true,
    transparent: true
  }));

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // Post-processing Grain Pass
  function getGrainSize() {
    const w = window.innerWidth;
    if (w < 540) return 40;
    if (w < 768) return 80;
    if (w < 1020) return 120;
    if (w < 1400) return 200;
    return 300;
  }

  const grainShader = {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(window.innerWidth * dpr, window.innerHeight * dpr) },
      uSize: { value: getGrainSize() },
      uDpr: { value: dpr },
      uIntro: sharedUniforms.uIntro,
      uTime: sharedUniforms.uTime,
      uBg: { value: new THREE.Color("#f5f6f8") }
    },
    vertexShader: grainVertexShader,
    fragmentShader: grainFragmentShader
  };

  const composer = track(new EffectComposer(renderer));
  const renderPass = track(new RenderPass(scene, camera));
  composer.addPass(renderPass);
  const grainPass = track(new ShaderPass(grainShader));
  composer.addPass(grainPass);

  // Light / dark theme: the page colours come from CSS; the WebGL colours are set here.
  const THEME_COLORS = {
    light: {
      bg: "#f5f6f8", a: "#0f766e", d: "#be123c", m: "#4338ca",
      dust: ["#0f766e", "#be123c", "#4338ca", "#b45309", "#047857", "#1e293b"]
    },
    dark: {
      bg: "#0b1120", a: "#5eead4", d: "#fda4af", m: "#a5b4fc",
      dust: ["#2dd4bf", "#fb7185", "#818cf8", "#fbbf24", "#34d399", "#cbd5e1"]
    }
  };
  function applySceneTheme() {
    const c = THEME_COLORS[currentTheme()];
    grainPass.uniforms.uBg.value.set(c.bg);
    sharedUniforms.uColorA.value.set(c.a);
    sharedUniforms.uColorD.value.set(c.d);
    sharedUniforms.uColorM.value.set(c.m);
    const col = new THREE.Color();
    for (let i = 0; i < dustCount; i++) {
      col.set(c.dust[i % c.dust.length]);
      dustColor[i * 3] = col.r;
      dustColor[i * 3 + 1] = col.g;
      dustColor[i * 3 + 2] = col.b;
    }
    dustGeo.attributes.color.needsUpdate = true;
  }
  applySceneTheme();
  const unsubscribeTheme = subscribeTheme(applySceneTheme);

  // Main Cloud
  let cloud = null;
  function updateCloudScale() {
    if (!cloud) return;
    const aspect = window.innerWidth / window.innerHeight;
    const s = Math.min(1, aspect / 1.25, window.innerHeight / 720);
    cloud.scale.set(s, s, s);
  }

  // Marquees
  const marqueeTweens = [];
  function initMarquees() {
    $$(".strip").forEach((strip) => {
      const orig = strip.innerHTML;
      strip.innerHTML = orig + orig + orig + orig;

      const dur = parseFloat(strip.dataset.duration) || 30;
      const rev = strip.dataset.direction === "reverse";
      const fromX = rev ? -25 : 0;
      const toX = rev ? 0 : -25;

      const tw = gsap.fromTo(
        strip,
        { xPercent: fromX },
        {
          xPercent: toX,
          duration: dur,
          repeat: -1,
          ease: "none",
          paused: reducedMotion
        }
      );
      marqueeTweens.push(tw);

      let scaleTween = null;
      strip.addEventListener("mouseenter", () => {
        if (reducedMotion) return;
        ctx.add(() => {
          scaleTween = gsap.to(tw, { timeScale: 0.15, duration: 0.5, ease: "power3.out" });
        });
      }, listen);
      strip.addEventListener("mouseleave", () => {
        if (reducedMotion) return;
        if (scaleTween) scaleTween.reverse();
        else ctx.add(() => gsap.to(tw, { timeScale: 1, duration: 0.5, ease: "power3.out" }));
      }, listen);
    });
  }

  // Menu Dropdown
  let closeMenu = null;
  function initMenu() {
    const hasDropdown = $(".has-dropdown");
    const dropdown = $(".dropdown");
    const items = dropdown.querySelectorAll("li");
    const burger = $(".burger");
    const closeBtn = dropdown.querySelector(".close");

    const menuTl = gsap.timeline({
      paused: true,
      onStart: () => {
        gsap.set(dropdown, { autoAlpha: 1 });
      },
      onReverseComplete: () => {
        gsap.set(dropdown, { autoAlpha: 0 });
      }
    });

    if (isMobile() || window.innerWidth < 1024) {
      menuTl.to(dropdown, { backgroundColor: "rgba(245, 246, 248, 0.94)", duration: 0.3 }, 0);
    }

    menuTl.from(items, {
      duration: 0.5,
      ease: "back",
      autoAlpha: 0,
      y: -50,
      stagger: { amount: 0.2 }
    }, 0);

    let isOpen = false;
    hasDropdown.addEventListener("mouseenter", () => {
      if (window.innerWidth >= 1024) {
        menuTl.play();
      }
    }, listen);
    hasDropdown.addEventListener("mouseleave", () => {
      if (window.innerWidth >= 1024) {
        menuTl.reverse();
      }
    }, listen);

    burger.addEventListener("click", () => {
      if (window.innerWidth < 1024) {
        isOpen = !isOpen;
        if (isOpen) menuTl.play();
        else menuTl.reverse();
      }
    }, listen);

    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      isOpen = false;
      menuTl.reverse();
    }, listen);

    closeMenu = () => {
      isOpen = false;
      menuTl.reverse();
    };
  }

  // Links (delegated, so it covers the duplicated marquee links too):
  //  - "#hash" anchors scroll with the smoother (dropdown ones also close the menu)
  //  - data-nav links (were dashboard.html in the design) go through react-router
  function scrollToHash(hash) {
    const target = hash.length > 1 ? root.querySelector(hash) : null;
    if (!target) return;
    if (smoother) smoother.scrollTo(target, true);
    else target.scrollIntoView({ behavior: "auto" });
  }

  root.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (e.target.closest?.("#landing-theme-toggle")) {
      e.preventDefault();
      toggleTheme();
      return;
    }
    const a = e.target.closest?.("a");
    if (!a || !root.contains(a)) return;
    const nav = a.getAttribute("data-nav");
    if (nav) {
      e.preventDefault();
      navigate(nav);
      return;
    }
    const href = a.getAttribute("href") || "";
    if (href.startsWith("#")) {
      e.preventDefault();
      if (a.closest(".dropdown") && closeMenu) closeMenu();
      scrollToHash(href);
    }
  }, listen);

  // Scroll & Reveal System
  let smoother = null;
  function initScrollSystem() {
    if (!reducedMotion) {
      smoother = ScrollSmoother.create({
        wrapper: $("#smooth-wrapper"),
        content: $("#smooth-content"),
        smooth: 1.5,
        speed: 1,
        smoothTouch: 0.2,
        effects: true
      });
      smoother.scrollTo(0, false);
    }

    const sectionH = window.innerHeight * (isMobile() ? 1.3 : 1.5);

    // Morph uProgress
    gsap.to(sharedUniforms.uProgress, {
      value: 1,
      ease: "linear",
      scrollTrigger: {
        trigger: content,
        scrub: reducedMotion ? true : 1,
        start: "top top",
        end: "+=" + sectionH * 2
      }
    });

    // Dust rotation
    gsap.to(dustPoints.rotation, {
      x: Math.PI * 2,
      y: Math.PI * 2,
      ease: "none",
      scrollTrigger: {
        trigger: document.body,
        start: "top top",
        end: "bottom bottom",
        scrub: reducedMotion ? true : 1
      }
    });

    // Object path
    if (cloud) {
      const m = isMobile() ? 0.5 : 1;
      cloud.position.set(0, 2.45 * m, 0);

      const Ql = gsap.timeline({
        scrollTrigger: {
          trigger: content,
          scrub: reducedMotion ? true : 1,
          start: "top top",
          end: "+=" + (sectionH * 2 * 7 / 6)
        }
      });

      const pathEase = reducedMotion ? "none" : "power3.inOut";
      Ql.to(cloud.position, {
        x: 0,
        y: -1.1 * m,
        z: 0,
        duration: 1,
        ease: pathEase
      }).to(cloud.position, {
        x: 5.3 * m,
        y: -0.4 * m,
        z: 0,
        duration: 1,
        ease: pathEase
      });
    }

    // Text reveals
    $$(".words-splitted").forEach((el) => {
      const split = new SplitText(el, { type: "words,chars" });
      split.words.forEach((w) => {
        w.style.overflow = "hidden";
      });
      split.chars.forEach((c) => {
        c.style.display = "inline-block";
      });

      if (reducedMotion) {
        gsap.set(split.chars, { autoAlpha: 1, y: 0 });
      } else {
        gsap.set(split.chars, { autoAlpha: 0, y: 100 });
        const amount = parseFloat(el.dataset.amount) || 1;
        gsap.to(split.chars, {
          y: 0,
          rotate: 0,
          autoAlpha: 1,
          stagger: { amount: amount / 2 },
          ease: "power3.out",
          scrollTrigger: {
            trigger: el,
            start: isMobile() ? "top 60%" : "top 90%",
            once: true
          }
        });
      }
    });
  }

  // Intro Timeline
  function playIntro() {
    if (reducedMotion) {
      loader.style.display = "none";
      gsap.set([header, content, mainTitle, desc, heroDetails], { autoAlpha: 1, opacity: 1 });
      sharedUniforms.uIntro.value = 1;
      camera.position.z = 12;
      return;
    }

    const loaderSplit = new SplitText(loader.querySelector(".loader-text"), { type: "chars" });
    const titleSplit = new SplitText(mainTitle, { type: "lines,words" });
    titleSplit.lines.forEach((l) => { l.style.overflow = "hidden"; });
    titleSplit.words.forEach((w) => { w.style.display = "inline-block"; });
    const descSplit = new SplitText(desc, { type: "words,chars" });
    descSplit.words.forEach((w) => { w.style.display = "inline-block"; });

    const introTl = gsap.timeline();

    // t = 0: Loader characters drop away
    introTl.to(loaderSplit.chars, {
      y: 200,
      autoAlpha: 0,
      duration: 0.8,
      ease: "back.in",
      stagger: { amount: 0.5 },
      onComplete: () => {
        loader.style.display = "none";
      }
    }, 0);

    // t = 0.5: #content fade in & camera fly in
    introTl.to(content, { autoAlpha: 1, duration: 0.5 }, 0.5);
    introTl.to(camera.position, { z: 12, duration: 3, ease: "power4.out" }, 0.5);

    // t = 1.3: Particles and grain uIntro
    introTl.to(sharedUniforms.uIntro, { value: 1, duration: 3, ease: "power4.out" }, 1.3);

    // t = 1.75: Title words rise
    introTl.from(titleSplit.words, {
      y: 200,
      rotate: 15,
      duration: 1,
      stagger: 0.1,
      ease: "power4.out",
      onStart: () => {
        mainTitle.style.opacity = "1";
      }
    }, 1.75);

    // t = 2.0: Description characters & Header
    introTl.set(desc, { opacity: 1 }, 2.0);
    introTl.from(descSplit.chars, {
      y: 50,
      rotate: 15,
      opacity: 0,
      duration: 0.5,
      stagger: { amount: 0.5 },
      ease: "power4.out"
    }, 2.0);

    introTl.fromTo(
      header,
      { opacity: 0, y: -50 },
      { opacity: 1, y: 0, duration: 1, ease: "power4.out" },
      2.0
    );

    introTl.fromTo(
      heroDetails,
      { opacity: 0, y: 24 },
      { opacity: 1, y: 0, duration: 0.8, ease: "power3.out" },
      2.15
    );
  }

  // Mouse Events
  window.addEventListener("mousemove", (e) => {
    Ra.x = (2 * e.clientX) / window.innerWidth - 1;
    Ra.y = (-2 * e.clientY) / window.innerHeight + 1;
    if (cursorEl) {
      cursorEl.style.left = `${e.clientX}px`;
      cursorEl.style.top = `${e.clientY}px`;
    }
  }, listen);

  // Role tabs: where the design opened its login modal, go to /auth?role=<role>.
  let roleNavTimer = null;
  const disposeTabBar = mountLiquidGlassTabBar($("#nav-liquid-tabs"), {
    signal,
    onSelect: (role) => {
      if (roleNavTimer !== null) {
        clearTimeout(roleNavTimer);
        timers.delete(roleNavTimer);
      }
      roleNavTimer = later(() => navigate(`/auth?role=${encodeURIComponent(role)}`), ROLE_NAV_DELAY);
    }
  });

  // Cursor grows over [data-cursor] elements (delegated mouseenter/mouseleave).
  root.addEventListener("mouseover", (e) => {
    const el = e.target.closest?.("[data-cursor]");
    if (!el || !root.contains(el) || el.contains(e.relatedTarget)) return;
    const raw = parseFloat(el.dataset.cursor) || 28;
    Oh = Math.min(68, Math.max(42, raw * 0.45));
    Nh = 0;
    cursorEl?.classList.add("is-hover");
  }, listen);
  root.addEventListener("mouseout", (e) => {
    const el = e.target.closest?.("[data-cursor]");
    if (!el || !root.contains(el) || el.contains(e.relatedTarget)) return;
    Oh = 28;
    Nh = 1;
    cursorEl?.classList.remove("is-hover");
  }, listen);

  // Resize
  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);

    const newDpr = Math.min(window.devicePixelRatio || 1, 2);
    grainPass.uniforms.uResolution.value.set(w * newDpr, h * newDpr);
    grainPass.uniforms.uSize.value = getGrainSize();
    grainPass.uniforms.uDpr.value = newDpr;

    sharedUniforms.uOpacity.value = isMobile() ? 0.5 : 1.0;
    updateCloudScale();
    fitTitle();
  }, listen);

  // Animation Loop (performance.now() clock: THREE.Clock is deprecated in r183)
  let rafId = 0;
  let lastFrame = performance.now();
  let elapsed = 0;
  const ndcRay = new THREE.Vector2();
  const hitPoint = new THREE.Vector3(0, 0, 1);

  function animate() {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const now = performance.now();
    const rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    elapsed += rawDt;
    const dt = Math.min(rawDt, 0.1);
    const t = elapsed;
    sharedUniforms.uTime.value = t;

    // Camera parallax
    camera.position.x += (Ra.x * 4 - camera.position.x) * Math.min(1, dt * 4);
    camera.position.y += (Ra.y * 4 - camera.position.y) * Math.min(1, dt * 4);
    camera.lookAt(0, 0, 0);

    composer.render();

    // Raycast
    ndcRay.copy(Ra);
    raycaster.setFromCamera(ndcRay, camera);
    const hits = raycaster.intersectObject(rayPlane);
    if (hits.length > 0) {
      hitPoint.copy(hits[0].point);
    }

    // Lerp cursor uniform
    sharedUniforms.uCursor.value.x += (hitPoint.x - sharedUniforms.uCursor.value.x) * Math.min(1, dt * 4);
    sharedUniforms.uCursor.value.y += (hitPoint.y - sharedUniforms.uCursor.value.y) * Math.min(1, dt * 4);

    // Lerp glow sprite
    if (glowSprite) {
      const s = glowSprite.scale.x + (Nh - glowSprite.scale.x) * Math.min(1, dt * 10);
      glowSprite.scale.set(s, s, 1);
      glowSprite.position.x += (hitPoint.x - glowSprite.position.x) * Math.min(1, dt * 6);
      glowSprite.position.y += (hitPoint.y - glowSprite.position.y) * Math.min(1, dt * 6);
    }

    // Lerp cursor dot width
    if (cursorEl && isDesktop()) {
      currentCursorWidth += (Oh - currentCursorWidth) * Math.min(1, dt * 10);
      cursorEl.style.width = `${currentCursorWidth}px`;
    }

    // Cloud idle sway
    if (cloud) {
      cloud.rotation.y = Math.sin(t * 0.5) * 0.15;
      cloud.rotation.z = Math.sin(-t * 0.5) * 0.15;
    }
  }
  animate();

  // Loading Sequence
  let everythingBuilt = false;
  function setProgress(n, onComplete?) {
    ctx.add(() => {
      gsap.to(counterEl, {
        duration: 1,
        innerText: n,
        snap: { innerText: 1 },
        onComplete
      });
    });
  }

  let disposeGlassLogo = null;
  async function bootstrap() {
    if (!reducedMotion) {
      disposeGlassLogo = await mountLiquidGlassLogoReveal($("#loader-glass-logo"), { signal, dark: currentTheme() === "dark" }).catch(() => null);
      if (disposed) return;
    }
    // Make sure the self-hosted variable fonts are in before the title is measured.
    await Promise.all([
      document.fonts.load('700 100px "Oswald Variable"'),
      document.fonts.load('300 16px "Plus Jakarta Sans Variable"'),
      document.fonts.load('900 22px "Montserrat Variable"')
    ]).catch(() => {});
    await document.fonts.ready;
    if (disposed) return;
    fitTitle();

    if (!reducedMotion) {
      setProgress(25);
    }

    const count = isMobile() ? 25000 : 60000;
    const generators = [
      { fn: generateDnaHelixPositions, pct: 50 },
      { fn: generateMedicalHeartPositions, pct: 75 },
      { fn: generateCaduceusPositions, pct: 100 }
    ];

    const positions = [];
    for (const gen of generators) {
      positions.push(gen.fn(count));
      if (!reducedMotion && gen.pct < 100) {
        setProgress(gen.pct);
      }
    }

    // Shuffle position (shape 1) only
    const pos1 = positions[0];
    for (let n = count - 1; n >= 1; n--) {
      const i = Math.floor(Math.random() * (n - 1));
      const n3 = n * 3;
      const i3 = i * 3;
      for (let k = 0; k < 3; k++) {
        const tmp = pos1[n3 + k];
        pos1[n3 + k] = pos1[i3 + k];
        pos1[i3 + k] = tmp;
      }
    }

    const geo = track(new THREE.BufferGeometry());
    const norms = new Float32Array(count * 3);
    const opacities = new Float32Array(count);
    const scales = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      norms[i * 3] = v.x;
      norms[i * 3 + 1] = v.y;
      norms[i * 3 + 2] = v.z;

      opacities[i] = 1;
      scales[i] = Math.random();

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute("position", new THREE.BufferAttribute(pos1, 3));
    geo.setAttribute("position2", new THREE.BufferAttribute(positions[1], 3));
    geo.setAttribute("position3", new THREE.BufferAttribute(positions[2], 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(norms, 3));
    geo.setAttribute("opacity", new THREE.BufferAttribute(opacities, 1));
    geo.setAttribute("scale", new THREE.BufferAttribute(scales, 1));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = track(new THREE.ShaderMaterial({
      uniforms: sharedUniforms,
      vertexShader,
      fragmentShader,
      vertexColors: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      depthTest: true,
      transparent: true
    }));

    cloud = new THREE.Points(geo, mat);
    scene.add(cloud);
    updateCloudScale();

    ctx.add(() => {
      initMarquees();
      initMenu();
      initScrollSystem();
    });
    everythingBuilt = true;

    if (reducedMotion) {
      ctx.add(playIntro);
    } else {
      later(() => {
        setProgress(100, () => {
          if (disposeGlassLogo) disposeGlassLogo();
          if (!disposed) ctx.add(playIntro);
        });
      }, 1600);
    }
  }

  // Failsafe (the design ran this 9 s after window "load"; in the SPA, 9 s after mount)
  later(() => {
    if (!everythingBuilt) return;
    if (parseFloat(getComputedStyle(content).opacity) === 0 || parseFloat(getComputedStyle(header).opacity) === 0) {
      ctx.add(() => gsap.set([header, content, mainTitle, desc, heroDetails], { autoAlpha: 1, opacity: 1 }));
      sharedUniforms.uIntro.value = 1;
    }
  }, 9000);

  bootstrap().catch((err) => {
    if (!disposed) console.error("[landing] bootstrap failed", err);
  });

  // ── Cleanup ────────────────────────────────────────────────────────────────
  return () => {
    unsubscribeTheme();
    if (disposed) return;
    disposed = true;

    ac.abort(); // every listener above + aborts a logo reveal still building its SDF
    cancelAnimationFrame(rafId);
    timers.forEach((id) => clearTimeout(id));
    timers.clear();

    disposeTabBar();
    if (disposeGlassLogo) disposeGlassLogo();

    // Tweens, ScrollTriggers, ScrollSmoother and SplitText (all context-aware).
    ctx.revert();
    if (smoother && ScrollSmoother.get() === smoother) smoother.kill();
    smoother = null;
    marqueeTweens.length = 0;

    // WebGL
    scene.clear();
    disposables.forEach((d) => d.dispose());
    disposables.length = 0;
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();

    // Page chrome
    styleEl.remove();
    htmlEl.classList.remove("sh-landing-html");
    bodyEl.classList.remove("sh-landing-body");
    bodyEl.style.removeProperty("height"); // ScrollSmoother sets it; kill() should already clear it
    window.scrollTo(0, 0);
  };
}
