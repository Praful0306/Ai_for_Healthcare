import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const VERTEX_SHADER = `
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
  varying float vWave;

  void main() {
    float progress = uProgress * 1.999;
    float f = fract(progress);

    vec3 posA = mix(position, position2, step(1.0, progress));
    vec3 posB = mix(position2, position3, step(1.0, progress));
    vec3 mixed = mix(posA, posB, smoothstep(0.01, 0.99, f));

    float wave = sin(smoothstep(0.1, 0.95, f) * 3.14);
    wave = wave * wave * wave;
    vec3 pos = mixed * (1.0 + wave * 4.5);

    vec4 world = modelMatrix * vec4(pos, 1.0);
    world.xyz += normalize(normal) * wave * 5.0 * scale;

    float sf = scale * 2.0 - 1.0;
    float off = scale * 10.0;
    float intensity = (0.05 + wave * 0.2) * sf;
    world.x += sin(uTime * scale + off) * intensity;
    world.y += cos(uTime * scale + off) * intensity;

    vec2 diff = world.xy - uCursor;
    float near = 1.0 - smoothstep(0.0, 4.0, length(diff));
    world.xyz += normalize(vec3(diff, 1.0)) * near * (0.5 + wave);

    float size = clamp(6.0 * scale, 2.0, 6.0);
    gl_PointSize = 1.4 * (size + (sin(uTime * 5.0 + off) * 0.5 + 0.5) * 1.8 * sf - 1.4 * wave * sf) + near * 10.0;

    gl_Position = projectionMatrix * viewMatrix * world;

    vOpacity = opacity;
    vScale = scale;
    vPos = world.xyz;
    vColor = color;
    vWave = wave;
  }
`;

const FRAGMENT_SHADER = `
  uniform float uIntro;
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorD;

  varying float vOpacity;
  varying float vScale;
  varying vec3 vPos;
  varying vec3 vColor;
  varying float vWave;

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
    vec3 midCol = vec3(0.055, 0.569, 0.522);
    vec3 grad = pct < 0.5
      ? mix(uColorD, midCol, pct * 2.0)
      : mix(midCol, uColorA, (pct - 0.5) * 2.0);
    vec3 color = mix(grad, vColor, 0.15);

    float a = vScale * vOpacity * uIntro;
    a *= (1.0 - smoothstep(1.0, -3.0, vPos.z) * 0.75) * (1.0 - vWave * 0.3);
    a *= uOpacity * strength;
    gl_FragColor = vec4(color, a);
  }
`;

function generateDnaHelixPositions(count: number): Float32Array {
  const out = new Float32Array(count * 3);
  const length = 12.5;
  const radius = 2.0;
  const turns = 2.4;
  const rungCount = 22;

  for (let i = 0; i < count; i++) {
    let x: number;
    let y: number;
    let z: number;
    if (Math.random() < 0.68) {
      const strand = Math.random() < 0.5 ? 0 : Math.PI;
      const t = Math.random();
      const angle = t * Math.PI * 2 * turns + strand;
      x = (t - 0.5) * length;
      const tubeR = 0.28 * Math.sqrt(Math.random());
      const tubeA = Math.random() * Math.PI * 2;
      y = Math.sin(angle) * radius + Math.sin(tubeA) * tubeR;
      z = Math.cos(angle) * radius + Math.cos(tubeA) * tubeR;
    } else {
      const rIdx = Math.floor(Math.random() * rungCount);
      const t = (rIdx + 0.5) / rungCount;
      const angle = t * Math.PI * 2 * turns;
      const s = (Math.random() - 0.5) * 2.0;
      x = (t - 0.5) * length + (Math.random() - 0.5) * 0.08;
      y = Math.sin(angle) * radius * s + (Math.random() - 0.5) * 0.08;
      z = Math.cos(angle) * radius * s + (Math.random() - 0.5) * 0.08;
    }
    const tilt = 0.22;
    out[i * 3] = x * Math.cos(tilt) - y * Math.sin(tilt);
    out[i * 3 + 1] = x * Math.sin(tilt) + y * Math.cos(tilt);
    out[i * 3 + 2] = z;
  }
  return out;
}

function generateStethoscopePositions(count: number): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random();
    let x = 0;
    let y = 0;
    let z = 0;
    if (u < 0.3) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const t = Math.random();
      x = side * (2.2 * Math.sin(t * Math.PI * 0.72)) + (Math.random() - 0.5) * 0.22;
      y = 0.75 + t * 3.0 + (Math.random() - 0.5) * 0.22;
      z = Math.sin(t * Math.PI) * 0.35 + (Math.random() - 0.5) * 0.22;
    } else if (u < 0.66) {
      const t = Math.random();
      const mt = 1 - t;
      x = mt * mt * mt * 0 + 3 * mt * mt * t * -0.3 + 3 * mt * t * t * -4.0 + t * t * t * 2.4 + (Math.random() - 0.5) * 0.28;
      y = mt * mt * mt * 0.75 + 3 * mt * mt * t * -4.2 + 3 * mt * t * t * -3.8 + t * t * t * -1.65 + (Math.random() - 0.5) * 0.28;
      z = mt * mt * mt * 0 + 3 * mt * mt * t * -0.5 + 3 * mt * t * t * 0.6 + t * t * t * 0.4 + (Math.random() - 0.5) * 0.28;
    } else {
      const ang = Math.random() * Math.PI * 2;
      const rr = 1.55 * (Math.random() < 0.5 ? 0.85 + 0.15 * Math.random() : 0.82 * Math.sqrt(Math.random()));
      x = 2.4 + Math.cos(ang) * rr;
      y = -1.65 + Math.sin(ang) * rr;
      z = 0.4 + (Math.random() - 0.5) * 0.4;
    }
    out[i * 3] = x + 0.2;
    out[i * 3 + 1] = y - 0.1;
    out[i * 3 + 2] = z;
  }
  return out;
}

function generateCaduceusPositions(count: number): Float32Array {
  const out = new Float32Array(count * 3);
  const height = 10.5;
  for (let i = 0; i < count; i++) {
    const u = Math.random();
    let x = 0;
    let y = 0;
    let z = 0;
    if (u < 0.32) {
      const t = Math.random();
      y = (t - 0.5) * (height - 0.8);
      const r = (0.14 + 0.08 * t) * Math.sqrt(Math.random());
      const a = Math.random() * Math.PI * 2;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    } else if (u < 0.74) {
      const serpent = Math.random() < 0.5 ? 0 : Math.PI;
      const t = Math.random();
      y = -height * 0.45 + t * (height * 0.78);
      const env = 0.55 + 1.05 * Math.sin(t * Math.PI * 0.92);
      const angle = t * Math.PI * 2 * 3.0 + serpent;
      x = Math.cos(angle) * env + (Math.random() - 0.5) * 0.2;
      z = Math.sin(angle) * env + (Math.random() - 0.5) * 0.2;
    } else {
      const side = Math.random() < 0.5 ? -1 : 1;
      const span = Math.pow(Math.random(), 0.7);
      x = side * (0.4 + span * 3.8);
      y = height * 0.34 + Math.sin(span * Math.PI * 0.85) * 1.45 - span * 0.45 + (Math.random() - 0.5) * (1.2 - span * 0.7);
      z = (Math.random() - 0.5) * 0.45 - span * 0.3;
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

export interface ParticleSceneCanvasProps {
  ready: boolean;
  tone?: "light" | "dark";
}

export function ParticleSceneCanvas({ ready, tone = "light" }: ParticleSceneCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isMobile = window.innerWidth <= 768;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: (window.devicePixelRatio || 1) < 2,
        alpha: true,
      });
    } catch {
      setFallback(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setClearColor(tone === "dark" ? 0x09090d : 0xf5f6f8, 0);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.domElement.className = "h-full w-full block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      1000,
    );
    camera.position.set(0, 0, reducedMotion ? 12 : 42);

    const sharedUniforms = {
      uOpacity: { value: isMobile ? 0.55 : 0.95 },
      uProgress: { value: 0 },
      uIntro: { value: reducedMotion ? 1.0 : 0.0 },
      uTime: { value: 0 },
      uCursor: { value: new THREE.Vector2(0, 0) },
      uColorA: { value: new THREE.Color(tone === "dark" ? "#22D3EE" : "#0891B2") },
      uColorD: { value: new THREE.Color("#F59E0B") },
    };

    const count = isMobile ? 16000 : 38000;
    const pos1 = generateDnaHelixPositions(count);
    const pos2 = generateStethoscopePositions(count);
    const pos3 = generateCaduceusPositions(count);

    const geo = new THREE.BufferGeometry();
    const norms = new Float32Array(count * 3);
    const opacities = new Float32Array(count);
    const scales = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color("#22D3EE"),
      new THREE.Color("#14B8A6"),
      new THREE.Color("#F59E0B"),
      new THREE.Color("#10B981"),
      new THREE.Color("#38BDF8"),
    ];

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
    geo.setAttribute("position2", new THREE.BufferAttribute(pos2, 3));
    geo.setAttribute("position3", new THREE.BufferAttribute(pos3, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(norms, 3));
    geo.setAttribute("opacity", new THREE.BufferAttribute(opacities, 1));
    geo.setAttribute("scale", new THREE.BufferAttribute(scales, 1));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.ShaderMaterial({
      uniforms: sharedUniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      vertexColors: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      depthTest: true,
      transparent: true,
    });

    const cloud = new THREE.Points(geo, mat);
    cloud.position.set(0, 1.8, 0);
    const aspect = window.innerWidth / window.innerHeight;
    const s = Math.min(1, aspect / 1.25, window.innerHeight / 720);
    cloud.scale.set(s, s, s);
    scene.add(cloud);

    const grainPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uIntro: sharedUniforms.uIntro,
        uTime: sharedUniforms.uTime,
        uBg: { value: new THREE.Color(tone === "dark" ? "#09090d" : "#f5f6f8") },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uIntro;
        uniform float uTime;
        uniform vec3 uBg;
        varying vec2 vUv;
        float random(vec2 st) { return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123); }
        void main() {
          vec4 tex = texture2D(tDiffuse, vUv);
          float grain = (random(vUv * 400.0 + uTime * 0.01) - 0.5) * 0.03 * uIntro;
          vec3 col = mix(uBg + grain, tex.rgb, clamp(tex.a, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(grainPass);

    const mouse = new THREE.Vector2(0, 0);
    const raycaster = new THREE.Raycaster();
    const rayPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    rayPlane.position.z = 1;
    scene.add(rayPlane);

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = (2 * e.clientX) / window.innerWidth - 1;
      mouse.y = (-2 * e.clientY) / window.innerHeight + 1;
    };
    window.addEventListener("mousemove", onMouseMove, { passive: true });

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      const nextS = Math.min(1, w / h / 1.25, h / 720);
      cloud.scale.set(nextS, nextS, nextS);
    };
    window.addEventListener("resize", onResize);

    if (ready && !reducedMotion) {
      gsap.to(camera.position, { z: 12, duration: 2.2, ease: "power4.out" });
      gsap.to(sharedUniforms.uIntro, { value: 1, duration: 2.2, ease: "power4.out" });
    } else {
      camera.position.z = 12;
      sharedUniforms.uIntro.value = 1;
    }

    const scrollCtx = gsap.context(() => {
      gsap.to(sharedUniforms.uProgress, {
        value: 1,
        ease: "none",
        scrollTrigger: {
          trigger: document.body,
          start: "top top",
          end: "bottom bottom",
          scrub: reducedMotion ? true : 1,
        },
      });
      gsap.to(cloud.position, {
        y: -0.6,
        x: 3.2,
        ease: "power2.inOut",
        scrollTrigger: {
          trigger: document.body,
          start: "top top",
          end: "bottom bottom",
          scrub: reducedMotion ? true : 1,
        },
      });
    });

    const clock = new THREE.Clock();
    const hitPoint = new THREE.Vector3(0, 0, 1);
    let raf = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.elapsedTime;
      sharedUniforms.uTime.value = t;

      if (!reducedMotion) {
        camera.position.x += (mouse.x * 2.5 - camera.position.x) * Math.min(1, dt * 4);
        camera.position.y += (mouse.y * 2.5 - camera.position.y) * Math.min(1, dt * 4);
        camera.lookAt(0, 0, 0);
        cloud.rotation.y = Math.sin(t * 0.45) * 0.15;
        cloud.rotation.z = Math.sin(-t * 0.45) * 0.15;
      }

      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObject(rayPlane);
      if (hits[0]) hitPoint.copy(hits[0].point);
      sharedUniforms.uCursor.value.x += (hitPoint.x - sharedUniforms.uCursor.value.x) * Math.min(1, dt * 5);
      sharedUniforms.uCursor.value.y += (hitPoint.y - sharedUniforms.uCursor.value.y) * Math.min(1, dt * 5);

      composer.render();
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      scrollCtx.revert();
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("resize", onResize);
      geo.dispose();
      mat.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [ready, tone]);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_70%_30%,rgba(15,118,110,0.16),transparent_45%),radial-gradient(circle_at_25%_75%,rgba(245,158,11,0.12),transparent_45%)]"
      />
    );
  }

  return <div ref={containerRef} aria-hidden="true" className="fixed inset-0 -z-10 pointer-events-none" />;
}
