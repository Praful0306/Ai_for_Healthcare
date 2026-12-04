/* eslint-disable @typescript-eslint/ban-ts-comment -- untyped port of the design's vanilla JS */
// @ts-nocheck
/**
 * Vanilla WebGL2 Liquid Glass Logo Reveal, ported from the HEALTHCARE design
 * (src/components/LiquidGlassLogoReveal.js).
 * Displays the Sahayak AI Medical Cross + ECG Pulse + Voice Wave emblem during startup.
 *
 * Changes from the design: mounting takes an optional AbortSignal. If the landing is torn
 * down while the SDF is still being built (React StrictMode mounts effects twice in
 * development), the half-built reveal disposes itself instead of leaking a WebGL context.
 * The returned dispose function is idempotent.
 */

export const SAHAYAK_MEDICAL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <!-- Outer Medical Cross + Voice Wave Emblem -->
  <path fill="#ffffff" fill-rule="evenodd" d="M104 26h48c10 0 18 8 18 18v42h42c10 0 18 8 18 18v48c0 10-8 18-18 18h-42v42c0 10-8 18-18 18h-48c-10 0-18-8-18-18v-42H44c-10 0-18-8-18-18v-48c0-10 8-18 18-18h42V44c0-10 8-18 18-18zm-48 92c-4.4 0-8 3.6-8 8s3.6 8 8 8h33l14-28 20 52 16-34 11 10h48c4.4 0 8-3.6 8-8s-3.6-8-8-8h-41l-18-17-15 31-20-52-20 38H56z"/>
  <!-- Voice AI Signal Arcs (Top-Right) -->
  <path fill="#ffffff" d="M188 32c20 4 32 16 36 36l-13 3c-3-14-12-23-26-26l3-13zm5 24c10 3 17 10 20 20l-12 3c-2-6-6-10-11-12l3-11z"/>
</svg>`;

const TEX = 512;
const BOX = 0.74;

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2 uCenter;
uniform float uTile;
uniform sampler2D uSdf;
uniform float uTexSize;
uniform float uBoxFrac;

uniform float uPlateScale;
uniform float uShapeN;
uniform float uOptics;
uniform float uPlateAlpha;
uniform float uLogoHalf;
uniform float uBlur;
uniform float uFrost;
uniform float uDome;
uniform float uDrop;
uniform float uRim;
uniform float uHalo;
uniform float uBare;
uniform float uReach;
uniform float uCornerPull;
uniform float uStreak;
uniform float uWiden;
uniform float uSlab;
uniform float uEtaSpread;
uniform float uFocus;
uniform float uFocusK;
uniform float uFocusSplit;
uniform float uRimLine;
uniform float uCornerOn;
uniform float uDissolve;
uniform float uGlow;
uniform float uFaceDisp;
uniform float uVivid;
uniform float uDisp;
uniform float uDouble;
uniform float uBevelW;
uniform float uSpec;
uniform float uSheen;
uniform float uSweep;
uniform float uLightAng;
uniform vec3 uBg;
uniform vec3 uPlateCol;
uniform vec3 uLogoCol;

float px;

vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }

vec4 logoAt(vec2 q, float blur, float aa) {
  float L = uLogoHalf;
  float k = 0.5 * uBoxFrac / L;
  vec2 uv = vec2(0.5 + q.x * k, 0.5 - q.y * k);
  float d = texture(uSdf, uv).r / k;
  float w = 0.75 * aa + blur;
  float a = 1.0 - smoothstep(-w, w, d);
  return vec4(uLogoCol, a);
}

float shape(vec2 p, float scale, float n, out vec2 nOut, out float g, out vec2 dg) {
  vec2 pp = p / scale;
  vec2 a = max(abs(pp), vec2(1e-6));
  g = pow(pow(a.x, n) + pow(a.y, n), 1.0 / n);
  dg = sign(pp) * pow(a, vec2(n - 1.0)) * pow(max(g, 1e-6), 1.0 - n);
  float dgl = max(length(dg), 1e-6);
  nOut = dg / dgl;
  return (g - 1.0) / dgl * scale;
}

float contourRadius(vec2 p, float scale, float n) {
  vec2 a = max(abs(p / scale), vec2(1e-4));
  vec2 a1 = pow(a, vec2(n - 1.0));
  vec2 a2 = pow(a, vec2(n - 2.0));
  float k = (n - 1.0) * (a2.x * a1.y * a1.y + a2.y * a1.x * a1.x) / pow(max(dot(a1, a1), 1e-30), 1.5);
  return scale / max(k, 1e-3);
}

vec2 refractSample(float x, float bwF, float eta, float R, vec2 dirOut, vec2 p, float dome, float offMul) {
  float u = clamp(1.0 - x, 0.0, 0.995);
  float th = asin(u), thr = asin(u / eta);
  float z = uSlab + bwF * sqrt(1.0 - u * u);
  float off = offMul * z * tan(th - thr);
  off = off / (1.0 + off / (6.0 * R));
  return p - (dirOut * off + p * dome) * uOptics;
}

float bump(float x, float c, float w) { float d = (x - c) / w; return exp(-0.5 * d * d); }
vec3 spectrum(float x) {
  return vec3(bump(x, 0.34, 0.2) + 0.08 * bump(x, 0.93, 0.05), bump(x, 0.58, 0.1), bump(x, 0.8, 0.11));
}

void main() {
  px = 2.0 / uTile;
  vec2 p = (gl_FragCoord.xy - uCenter) * px;

  vec4 lg = logoAt(p, uBlur, px);
  vec3 plain = mix(uBg, lg.rgb, lg.a * uBare);

  vec2 nOut, dg; float g;
  float sd = shape(p, uPlateScale, uShapeN, nOut, g, dg);
  float s = -sd;
  float bw = max(uBevelW, 0.004) * uPlateScale;
  float x = clamp(s / bw, 0.0, 1.0);
  float R = contourRadius(p, uPlateScale, uShapeN);
  vec2 pq = p * p;
  float diag = 4.0 * pq.x * pq.y / max((pq.x + pq.y) * (pq.x + pq.y), 1e-6);
  float dome = uDome * (1.0 - min(g * g, 1.0));
  vec2 dirOut = normalize(mix(nOut, p / max(length(p), 1e-4), 0.2));
  float cornerness = max(smoothstep(0.1, 0.9, 4.0 * nOut.x * nOut.x * nOut.y * nOut.y), smoothstep(0.15, 0.75, diag));
  float offMul = 1.0 + 0.4 * max(uCornerPull - 1.0, 0.0) * cornerness * uCornerOn;
  vec2 focus = sign(p) * (pow(0.5, 1.0 / uShapeN) - uFocus * 0.70710678) * uPlateScale;
  float focusW = cornerness * uOptics * uCornerOn;
  float bwF = max(uReach, 0.004) * (1.0 + uWiden * cornerness * uCornerOn);
  float xf = clamp(s / bwF, 0.0, 1.0);
  vec2 qc = refractSample(xf, bwF, 1.5, R, dirOut, p, dome, offMul);
  float foot = max(max(length(dFdx(qc)), length(dFdy(qc))), 0.25 * px);

  vec3 bg = uBg;
  float outside = max(sd, 0.0);
  vec3 haloCol = vec3(0.18, 0.83, 0.75);
  bg = mix(bg, haloCol, clamp(uHalo * (0.24 * exp(-outside / (0.025 * uPlateScale)) + 0.06 * exp(-outside / (0.12 * uPlateScale))), 0.0, 1.0) * step(0.0, sd));

  vec3 col = bg;
  float soft = px + uBlur * 0.8 + 0.06 * uDissolve * uPlateScale;
  if (sd < soft) {
    float y1 = 1.0 - x;
    const float K = 2.6;
    float base1 = max(1.0 - pow(y1, K), 1e-4);
    float db = min(pow(y1, K - 1.0) * pow(base1, 1.0 / K - 1.0), 25.0);
    vec2 gDome = -uDome * 2.0 * g * dg * step(g, 1.0);
    vec2 grad = -db * nOut + gDome;

    vec3 back = uPlateCol;
    float rblur = uBlur + 0.05 * length(qc - p) + min(uGlow * uOptics * (1.0 - xf) * foot / px, 0.04);

    float cornerW = smoothstep(0.1, 0.9, 4.0 * nOut.x * nOut.x * nOut.y * nOut.y);
    float streak = 0.35 * uStreak * bw * mix(0.15, 1.0, cornerW) * pow(1.0 - xf, 1.5) * uOptics;
    vec2 tangent = vec2(-nOut.y, nOut.x);
    vec3 acc = vec3(0.0), wsum = vec3(0.0);
    for (int i = 0; i < 16; i++) {
      float lam = (float(i) + 0.5) / 16.0;
      float c = uDisp * (1.0 - 2.0 * lam);
      vec2 along = tangent * (streak * 2.0 * (fract(float(i) * 0.618034 + 0.31) - 0.5));
      float cf = uDisp * (1.0 - 2.0 * lam) * (lam > 0.5 ? 1.0 : 0.5);
      vec2 sp = refractSample(xf, bwF, 1.5 + uEtaSpread * c, R, dirOut, p + along, dome, offMul);
      vec2 focusL = focus - sign(p) * (0.70710678 * uFocusSplit * c * uPlateScale);
      float wFocus = pow(1.0 - xf, uFocusK) * smoothstep(0.0, uRimLine * (1.0 + 0.6 * c), xf);
      sp = mix(sp, mix(p + along, focusL, wFocus), focusW);
      float faceOnly = smoothstep(0.7, 1.0, xf) * uOptics;
      sp *= 1.0 + uFaceDisp * cf * faceOnly;
      vec4 l = logoAt(sp, rblur + 0.12 * streak + uFaceDisp * 0.5 * max(c, 0.0) * faceOnly, foot);
      vec3 w = spectrum(lam);
      acc += mix(back, l.rgb, l.a) * w;
      wsum += w;
    }
    vec3 trans = acc / wsum;
    float tl = dot(trans, vec3(0.2126, 0.7152, 0.0722));
    trans = clamp(tl + (trans - tl) * (1.0 + uVivid * uOptics), 0.0, 1.0);
    trans = mix(trans, back + vec3(0.06), uFrost * 0.35);

    float glassAmt = pow(1.0 - uDissolve, 1.5);
    float lit = uSpec * glassAmt;
    vec3 rimCol = vec3(0.80, 0.92, 0.96);

    vec3 Nl = normalize(vec3(-grad, 1.0));
    float edge = 1.0 - Nl.z;
    vec2 ldir = rot(normalize(vec2(-0.62, 0.78)), uLightAng);
    float side = dot(nOut, ldir);
    float fres = pow(edge, 1.5);
    vec3 rim = rimCol * fres * (0.35 + 0.65 * max(side, -side * 0.8)) * uRim * 0.65;
    vec3 Hv = normalize(normalize(vec3(-0.45, 0.6, 0.66)) + vec3(0.0, 0.0, 1.0));
    float spc = pow(max(dot(Nl, Hv), 0.0), 140.0) * 0.8 * smoothstep(0.0, 0.25, y1);
    vec3 glass = trans * (1.0 - 0.25 * fres) + (rim + vec3(spc)) * lit;
    glass = mix(glass, rimCol, uDrop * 0.4 * uSpec * (1.0 - smoothstep(0.0, 0.1 * uPlateScale, s)));

    float sweepD = dot(p / uPlateScale, normalize(vec2(0.8, 0.6))) - uSweep;
    float sheen = uSheen * glassAmt * exp(-sweepD * sweepD / 0.03) * (0.55 + 0.45 * (1.0 - x));
    glass = mix(glass, vec3(1.0), sheen * 0.24);

    float cov = clamp(0.5 - sd / soft, 0.0, 1.0);
    col = mix(bg, glass, cov);
  }

  outColor = vec4(mix(plain, col, uPlateAlpha), 1.0);
}`;

function svgToUrl(text) {
  const svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  svg.setAttribute("width", String(TEX));
  svg.setAttribute("height", String(TEX));
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
}

function edt1d(grid, offset, stride, f, v, z, INF) {
  v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[offset];
  for (let q = 1, k = 0, s = 0; q < TEX; q++) {
    f[q] = grid[offset + q * stride];
    const q2 = q * q;
    do {
      const r = v[k];
      s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < TEX; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k];
    const qr = q - r;
    grid[offset + q * stride] = f[r] + qr * qr;
  }
}

function buildSdfFromSvg(svgText) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = TEX;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      const pad = TEX * (1 - BOX) * 0.5;
      ctx.drawImage(img, pad, pad, TEX * BOX, TEX * BOX);
      const data = ctx.getImageData(0, 0, TEX, TEX).data;
      const n = TEX * TEX;
      const INF = 1e20;
      const outer = new Float64Array(n);
      const inner = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const a = data[i * 4 + 3] / 255;
        if (a >= 1) { outer[i] = 0; inner[i] = INF; }
        else if (a <= 0) { outer[i] = INF; inner[i] = 0; }
        else {
          const dd = 0.5 - a;
          outer[i] = dd > 0 ? dd * dd : 0;
          inner[i] = dd < 0 ? dd * dd : 0;
        }
      }
      const f = new Float64Array(TEX);
      const z = new Float64Array(TEX + 1);
      const v = new Uint16Array(TEX);
      for (let x = 0; x < TEX; x++) edt1d(outer, x, TEX, f, v, z, INF);
      for (let y = 0; y < TEX; y++) edt1d(outer, y * TEX, 1, f, v, z, INF);
      for (let x = 0; x < TEX; x++) edt1d(inner, x, TEX, f, v, z, INF);
      for (let y = 0; y < TEX; y++) edt1d(inner, y * TEX, 1, f, v, z, INF);
      const sdf = new Float32Array(n);
      for (let i = 0; i < n; i++) sdf[i] = (Math.sqrt(outer[i]) - Math.sqrt(inner[i])) / TEX;
      resolve(sdf);
    };
    img.onerror = reject;
    img.src = svgToUrl(svgText);
  });
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smoother = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
function spring(t, response) {
  if (t <= 0) return 0;
  const w = (2 * Math.PI) / response;
  return 1 - Math.exp(-w * t) * (1 + w * t);
}

export async function mountLiquidGlassLogoReveal(
  container: HTMLElement | null,
  { signal, dark = false }: { signal?: AbortSignal; dark?: boolean } = {}
): Promise<() => void> {
  if (!container || signal?.aborted) return () => {};
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:100%;height:100%;display:block";
  container.appendChild(canvas);

  const gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: false });
  if (!gl) {
    canvas.remove();
    return () => {};
  }

  let raf = 0;
  let stopped = false;
  const dispose = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.remove();
  };
  signal?.addEventListener("abort", dispose, { once: true });

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const U = {};
  const nUniforms = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < nUniforms; i++) {
    const info = gl.getActiveUniform(prog, i);
    U[info.name] = gl.getUniformLocation(prog, info.name);
  }

  let sdf;
  try {
    sdf = await buildSdfFromSvg(SAHAYAK_MEDICAL_SVG);
  } catch (err) {
    dispose();
    throw err;
  }
  if (stopped) return dispose;
  const sdfTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, sdfTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, TEX, TEX, 0, gl.RED, gl.FLOAT, sdf);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(U.uSdf, 0);

  const start = performance.now();

  const frame = (now) => {
    if (stopped) return;
    const T = ((now - start) / 1000) * 1.35;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, container.clientWidth);
    const ch = Math.max(1, container.clientHeight);
    const w = Math.round(cw * dpr);
    const h = Math.round(ch * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);

    const grow = spring(T + 0.01, 0.42);
    const morph = spring(T - 0.34, 0.4);
    const drop = 1 - smooth(0.05, 1, morph);
    const appear = smooth(0, 0.08, T);
    const zoomIn = 0.25 * spring(T, 0.7) + 0.75 * smoother(0, 1.9, T);
    const exit = spring(T - 2.1, 0.95);
    const release = spring(T - 2.15, 0.65);
    const view = (1 + 0.6 * (1 - zoomIn)) * mix(1, 0.92, exit);
    const bandW = mix(0.22, 0.4, drop);
    const plateScale = mix(0.2, 1, grow) * (1 + 0.05 * spring(T - 0.3, 2.2)) * (1 + 0.14 * release);

    const vals = {
      uCenter: [w / 2, h / 2],
      uTile: Math.min(220, Math.min(cw, ch) / 1.3) * dpr,
      uTexSize: TEX,
      uBoxFrac: BOX,
      uPlateScale: plateScale,
      uShapeN: mix(2, 5, morph),
      uOptics: 1 - smooth(0.55, 1, release),
      uPlateAlpha: appear * (1 - smooth(0.45, 1, release)),
      uLogoHalf: 0.72 * view,
      uBlur: 0.05 * (1 - smooth(0.3, 0.95, grow)),
      uFrost: 1 - smooth(0.5, 0.95, grow),
      uDome: 0.15 * (1 - smooth(0.4, 0.95, grow)),
      uDrop: drop,
      uRim: 1 + 0.8 * drop,
      uHalo: 0.5 + 0.5 * drop,
      uBare: smooth(1.85, 2.1, T),
      uReach: bandW * plateScale,
      uCornerPull: 1.4,
      uStreak: 1.2,
      uWiden: 1.2,
      uSlab: 0.3 * 0.75,
      uEtaSpread: 0.06,
      uFocus: 0.4,
      uFocusK: 1.0,
      uFocusSplit: 0.056 * 0.45,
      uRimLine: 0.09,
      uCornerOn: smooth(0.35, 1, morph),
      uDissolve: release,
      uGlow: 0.012 * 0.45,
      uFaceDisp: 0.012 * 0.9,
      uVivid: 0.85,
      uDisp: 0.9,
      uDouble: 1,
      uBevelW: bandW * (1 - release),
      uSpec: 1,
      uSheen: 1,
      uSweep: mix(-1.6, 1.6, smoother(0.7, 2.0, T)),
      uLightAng: 0.9 * smoother(0.4, 2.5, T)
    };

    gl.uniform2fv(U.uCenter, vals.uCenter);
    for (const [k, v] of Object.entries(vals)) {
      if (k !== "uCenter" && U[k]) gl.uniform1f(U[k], v);
    }
    if (dark) {
      gl.uniform3f(U.uBg, 0.043, 0.067, 0.125);      // #0b1120 Night Ink
      gl.uniform3f(U.uPlateCol, 0.118, 0.161, 0.231); // #1e293b Slate Plate
      gl.uniform3f(U.uLogoCol, 0.176, 0.831, 0.749);  // #2dd4bf Bright Teal
    } else {
      gl.uniform3f(U.uBg, 0.961, 0.965, 0.973);      // #f5f6f8 Light Porcelain
      gl.uniform3f(U.uPlateCol, 1.0, 1.0, 1.0);      // #ffffff White Plate
      gl.uniform3f(U.uLogoCol, 0.059, 0.463, 0.431); // #0f766e Clinical Teal
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (T < 3.4) raf = requestAnimationFrame(frame);
  };

  raf = requestAnimationFrame(frame);
  return dispose;
}

