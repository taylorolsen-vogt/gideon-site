// The orb moves like the apps' orb: the water inside pushes, pulls, rises, falls and curls,
// while the orb itself stays put. This is the apps' water shader (WaterOrbShaders.metal,
// orbDistort) rewritten for the browser, with the same numbers, measured in CSS pixels the way
// the apps measure in points.
//
// The still picture stays underneath and only hides once the first moving frame is drawn, so
// anything that stops this (no WebGL, the picture can't be read, motion turned off on the
// device) leaves the sharp still orb in place.

const ORB_VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const ORB_FRAGMENT = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uCanvas;   // canvas size in device pixels
uniform float uDpr;     // device pixels per CSS pixel
uniform float uSize;    // orb size in CSS pixels
uniform float uTime;

vec2 orbDistort(vec2 position, vec2 center, float radius, float time, float strength) {
  vec2 delta = position - center;
  float dist = length(delta);
  if (dist > radius || radius <= 0.0001) return position;

  float r = dist / radius;
  float interior = 1.0 - smoothstep(0.84, 1.0, r);
  vec2 dir = dist > 0.0001 ? delta / dist : vec2(0.0);
  vec2 tangent = vec2(-dir.y, dir.x);
  float angle = atan(dir.y, dir.x);
  float core = 1.0 - r;

  float pressure = (sin(angle * 2.0 + time * 0.82 + r * 3.2)
                  + cos(angle * 3.0 - time * 0.66 - r * 2.4)) * 0.5;
  vec2 radialFlow = dir * pressure * core * 0.40;

  float spinSpeed = 0.85 + 0.16 * sin(time * 0.20);
  vec2 spinFlow = tangent * spinSpeed * core * 0.98;

  float verticalPhase = sin(delta.x * 0.022 + time * 0.88) * cos(delta.y * 0.018 - time * 0.52);
  vec2 verticalBias = vec2(0.0, -1.0) * verticalPhase * core * 0.38;

  vec2 p1 = delta * 0.020 + vec2(time * 0.26, time * 0.18);
  vec2 p2 = delta * 0.038 - vec2(time * 0.17, time * 0.29);
  vec2 p3 = delta * 0.064 + vec2(-time * 0.11, time * 0.13);
  vec2 warp = vec2(
      sin(p1.x + cos(p1.y * 1.2)) * 0.52
    + sin(p2.x * 1.4 - p2.y * 0.9 + time * 0.35) * 0.30
    + sin(p3.x * 1.9 + p3.y * 0.6) * 0.18,
      cos(p1.y - sin(p1.x * 1.1)) * 0.52
    + cos(p2.y * 1.3 + p2.x * 0.7 - time * 0.31) * 0.30
    + cos(p3.y * 1.8 - p3.x * 0.5) * 0.18
  );

  float curl = sin(time * 0.42 + angle * 1.6 + r * 4.2);
  vec2 curlFlow = tangent * curl * core * 0.26;

  vec2 flow = radialFlow + spinFlow + verticalBias + warp * 0.55 + curlFlow;
  vec2 offset = flow * strength * interior;
  return position - offset;
}

void main() {
  // Top-left origin in CSS pixels, like the apps' view coordinates.
  vec2 pos = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y) / uDpr;
  vec2 center = vec2(uSize * 0.5);
  vec2 src = orbDistort(pos, center, uSize * 0.49, uTime, uSize * 0.0235);
  vec4 color = texture2D(uTex, clamp(src / uSize, 0.0, 1.0));
  // The apps clip the orb to a circle; a one-pixel soft edge keeps it smooth.
  float edge = 1.0 - smoothstep(uSize * 0.5 - 1.0, uSize * 0.5, length(pos - center));
  gl_FragColor = color * edge;
}
`;

function startOrb(orb) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const still = orb.querySelector("img");
  if (!still) return;

  const canvas = document.createElement("canvas");
  canvas.className = "orb-live";
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return;

  function compile(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  const vs = compile(gl.VERTEX_SHADER, ORB_VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, ORB_FRAGMENT);
  if (!vs || !fs) return;
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = {
    canvas: gl.getUniformLocation(program, "uCanvas"),
    dpr: gl.getUniformLocation(program, "uDpr"),
    size: gl.getUniformLocation(program, "uSize"),
    time: gl.getUniformLocation(program, "uTime"),
  };

  let size = 0, dpr = 1, ready = false, visible = true, frame = 0;
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  function resize() {
    size = orb.getBoundingClientRect().width;
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function draw(now) {
    frame = 0;
    if (!ready || !visible || document.hidden) return;
    // Same clock as the apps: seconds, kept small for precision, sped up by 1.78.
    const time = ((now / 1000) % 1000) * 1.78;
    gl.uniform2f(u.canvas, canvas.width, canvas.height);
    gl.uniform1f(u.dpr, dpr);
    gl.uniform1f(u.size, size);
    gl.uniform1f(u.time, time);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!orb.classList.contains("live")) orb.classList.add("live");
    frame = requestAnimationFrame(draw);
  }

  function play() {
    if (!frame && ready && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function load() {
    // Reuse the responsive image each time the browser picks a new size.
    if (gl.isContextLost()) return;
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, still);
    } catch {
      ready = false;
      orb.classList.remove("live");
      return;
    }
    if (!canvas.parentNode) orb.appendChild(canvas);
    resize();
    ready = true;
    play();
  }

  canvas.addEventListener("webglcontextlost", () => {
    ready = false;
    orb.classList.remove("live");
  });
  still.addEventListener("load", load);
  if (still.complete && still.naturalWidth) load();

  new ResizeObserver(() => { if (ready) resize(); }).observe(orb);
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    play();
  }).observe(orb);
  document.addEventListener("visibilitychange", play);
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".orb").forEach(startOrb);
});
