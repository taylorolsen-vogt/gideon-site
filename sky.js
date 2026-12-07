// The light side's sky: soft golden-hour clouds, the same as the apps' light mode (SkyBackdrop and
// WaterOrbShaders.metal, rewritten for the browser). Each cloud forms somewhere, drifts its own way while the
// wind slowly turns, then dissolves and comes back as another kind: a puff, a towering cumulus, a flat layer,
// a thin wisp, or a cluster of small puffs. Lavender in the shade, a little gold where the low sun reaches.
//
// Kept cheap: it draws at a fraction of the screen's pixels (the clouds are soft), 20 times a second, only
// while it's on screen and the tab is visible. With reduced motion turned on it draws one still sky. Without
// WebGL the plain page colour stays, which is how the page looked before.

const SKY_VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const SKY_FRAGMENT = `
precision highp float;
uniform vec2 uCanvas;   // canvas size in device pixels
uniform vec2 uSize;     // sky size in CSS pixels
uniform float uTime;

float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm4(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise3(p); p = p * 2.07 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return v; }
float fbm3(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * noise3(p); p = p * 2.07 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return v; }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float h1(float n) { return fract(sin(n) * 43758.5453); }

// Kinds: 0 puff, 1 towering cumulus, 2 flat stratocumulus, 3 cirrus wisp, 4 cluster of small puffs.
float cloudKind(vec3 p, float seed, int kind, float life, float time) {
  float stretch = kind == 2 ? mix(2.0, 2.8, h1(seed * 7.1 + 1.0)) : kind == 1 ? mix(0.9, 1.2, h1(seed * 7.1 + 1.0))
                : mix(0.8, 1.45, h1(seed * 7.1 + 1.0));
  vec3 q = p / vec3(stretch, 1.0, 1.0);
  float d = 10.0;
  int lumps = kind == 4 ? 10 : 8;
  for (int k = 0; k < 10; k++) {
    if (k >= lumps) break;
    float fk = float(k);
    float x = (h1(seed * 13.7 + fk * 1.31) * 2.0 - 1.0) * 0.95;
    float r = mix(0.22, 0.52, h1(seed * 5.3 + fk * 2.17)) * (1.0 - 0.45 * abs(x));
    float rise = kind == 1 ? 0.75 : kind == 2 ? 0.08 : 0.25;
    float y = -0.3 + r + h1(seed * 3.9 + fk * 0.77) * rise * (1.0 - abs(x));
    if (kind == 2) { r *= 0.62; y = -0.3 + r + h1(seed * 3.9 + fk * 0.77) * 0.08; }
    if (kind == 4) { r *= 0.5; y = -0.3 + r + h1(seed * 3.9 + fk * 0.77) * 0.35; x *= 1.25; }
    float z = (h1(seed * 9.1 + fk * 3.03) * 2.0 - 1.0) * 0.25;
    d = smin(d, length(q - vec3(x, y, z)) - r, kind == 4 ? 0.05 : 0.18);
  }
  vec3 w = q + vec3(time * 0.03, 0.0, 0.0) + seed * 11.3;
  d += (fbm4(w * 3.0) - 0.5) * 0.45 + (fbm4(w * 7.5) - 0.5) * 0.22;
  d += (1.0 - life) * 0.6;
  float dens = smoothstep(0.12, -0.16, d);
  float base = -0.34 + (noise3(vec3(q.x * 4.0, 0.0, q.z * 4.0) + seed) - 0.5) * 0.1;
  return dens * smoothstep(base - 0.08, base + 0.14, q.y);
}

float cirrus(vec2 q, float seed, float len, float time) {
  float tilt = (h1(seed * 5.3) - 0.5) * 0.3;
  q.y -= q.x * tilt + sin(q.x * 0.008 + seed) * 12.0;
  float along = q.x / (len * 0.5);
  float ends = smoothstep(1.0, 0.3, abs(along));
  float thick = mix(10.0, 26.0, h1(seed * 9.9)) * (0.5 + 0.5 * ends);
  vec3 s = vec3(q.x * 0.006, q.y * 0.07 + fbm3(vec3(q.x * 0.01, seed, 0.0)) * 1.6, seed);
  float strands = fbm4(s + vec3(time * 0.01, 0.0, 0.0));
  float a = q.y / thick, b = q.y / (thick * 2.4);
  float bodyD = exp(-a * a) + exp(-b * b) * 0.45;
  return clamp(bodyD * ends * smoothstep(0.35, 0.75, strands), 0.0, 1.0);
}

void main() {
  // Top-left origin in CSS pixels, as the apps measure in points.
  vec2 pt = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y) / uCanvas * uSize;
  float time = uTime;
  vec3 col = vec3(0.972, 0.972, 0.982);
  vec3 sun = normalize(vec3(-0.85, 0.38, -0.4));
  float windAngle = sin(time * 0.0061 + 1.1) * 2.4;

  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float period = 60.0 + 70.0 * h1(fi * 3.3 + 0.5);
    float tt = time + h1(fi * 7.7 + 0.2) * period;
    float n = floor(tt / period);
    float age = (tt - n * period) / period;
    float seed = fi * 13.1 + n * 7.37;
    int kind = int(floor(h1(seed * 1.7) * 5.0));
    float life = smoothstep(0.0, 0.22, age) * (1.0 - smoothstep(0.68, 1.0, age));
    if (life <= 0.0) continue;

    float ang = windAngle + (h1(seed * 2.9) - 0.5) * 1.2;
    float speed = mix(2.0, 7.5, h1(seed * 6.1));
    vec2 vel = vec2(cos(ang), sin(ang) * 0.3) * speed;
    vec2 start = vec2(h1(seed * 2.3) * uSize.x, (0.06 + 0.88 * h1(seed * 4.1)) * uSize.y);
    vec2 pos = start + vel * (age - 0.5) * period;

    if (kind == 3) {
      float len = mix(260.0, 480.0, h1(seed * 3.1));
      vec2 q = pt - pos;
      if (abs(q.x) > len * 0.6 || abs(q.y) > 90.0) continue;
      float d = cirrus(q, seed, len, time);
      vec3 tint = mix(vec3(0.84, 0.82, 0.92), vec3(1.0, 0.95, 0.88), 0.6);
      col = mix(col, tint, d * 0.8 * life);
      continue;
    }

    float r = h1(seed * 8.3);
    float scale = kind == 1 ? mix(1.6, 2.3, r) : kind == 2 ? mix(1.1, 1.6, r) : kind == 4 ? mix(0.9, 1.2, r) : mix(0.8, 1.3, r);
    float unit = 100.0 * scale;
    vec2 q = vec2(pt.x - pos.x, -(pt.y - pos.y)) / unit;
    float reachX = kind == 2 ? 3.0 : 2.0;
    if (abs(q.x) > reachX || abs(q.y) > 1.4) continue;
    float T = 1.0; vec3 acc = vec3(0.0);
    float dz = 2.0 / 28.0;
    for (int k = 0; k < 28; k++) {
      vec3 p = vec3(q, -1.0 + dz * (float(k) + 0.5));
      float d = cloudKind(p, seed, kind, life, time);
      if (d > 0.01) {
        float l = 0.0;
        for (int j = 1; j <= 3; j++) l += cloudKind(p + sun * 0.14 * float(j), seed, kind, life, time);
        float beer = exp(-l * 1.3);
        float powder = 1.0 - exp(-d * 4.0);
        vec3 shade = mix(vec3(0.80, 0.79, 0.89), vec3(0.90, 0.89, 0.95), clamp(q.y + 0.4, 0.0, 1.0));
        vec3 lit = mix(shade, vec3(1.0, 0.955, 0.9), beer * mix(0.55, 1.0, powder));
        float a = 1.0 - exp(-d * dz * 7.0);
        acc += T * a * lit; T *= 1.0 - a;
        if (T < 0.02) break;
      }
    }
    col = acc + T * col;
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

function startSky(canvas) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return;

  function compile(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  const vs = compile(gl.VERTEX_SHADER, SKY_VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, SKY_FRAGMENT);
  if (!vs || !fs) return;
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const u = {
    canvas: gl.getUniformLocation(program, "uCanvas"),
    size: gl.getUniformLocation(program, "uSize"),
    time: gl.getUniformLocation(program, "uTime"),
  };

  // Half a pixel per CSS pixel: the clouds are soft, so it looks the same for a quarter of the work.
  const SCALE = 0.5;
  let width = 0, height = 0;
  function resize() {
    const r = canvas.getBoundingClientRect();
    width = r.width; height = r.height;
    canvas.width = Math.max(1, Math.round(width * SCALE));
    canvas.height = Math.max(1, Math.round(height * SCALE));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  const start = performance.now() - 20000;               // 20 s in, so clouds are already about
  function draw(now) {
    gl.uniform2f(u.canvas, canvas.width, canvas.height);
    gl.uniform2f(u.size, width, height);
    gl.uniform1f(u.time, ((now - start) / 1000) % 100000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    canvas.classList.add("live");
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let visible = true, frame = 0, last = 0;
  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || still.matches) return;
    if (now - last >= 50) { last = now; draw(now); }       // 20 frames a second
    frame = requestAnimationFrame(tick);
  }
  function play() {
    if (still.matches) { draw(performance.now()); return; }
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }

  resize();
  play();
  new ResizeObserver(() => { resize(); if (still.matches) draw(performance.now()); }).observe(canvas);
  new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; play(); }).observe(canvas);
  document.addEventListener("visibilitychange", play);
  still.addEventListener("change", play);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(frame); frame = 0; canvas.classList.remove("live"); });
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("canvas.sky").forEach(startSky);
});
