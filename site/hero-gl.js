/* hero-gl.js — live 3D pixel diorama for the hero screen.
 *
 * WebGL2 raymarch at 320×180 (native pixel canvas), colours snapped to the
 * Night-16 palette with Bayer 8×8 ordered dithering, then blitted to the
 * visible canvas at an integer scale. frame = f(t, pointer, scroll).
 * Falls back to assets/hero.png when WebGL2 is unavailable.
 */
(function () {
  'use strict';

  var W = 320;
  var H = 180;
  var FPS = 24;

  var canvas = document.getElementById('hero-gl');
  var body = document.getElementById('hero-screen');
  var out = document.getElementById('hero-t');
  if (!canvas || !body) return;

  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    gl = null;
  }
  if (!gl) return;

  var VS = [
    '#version 300 es',
    'void main(){',
    '  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));',
    '  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FS_SCENE = [
    '#version 300 es',
    'precision highp float;',
    '',
    'uniform float uTime;',
    'uniform vec2 uPointer;',
    'uniform float uScroll;',
    'uniform float uBeat;',
    '',
    'out vec4 outColor;',
    '',
    'const vec3 PAL[16] = vec3[16](',
    '  vec3(0.043, 0.063, 0.149), vec3(0.075, 0.102, 0.227), vec3(0.110, 0.157, 0.329),',
    '  vec3(0.165, 0.227, 0.431), vec3(0.239, 0.322, 0.561), vec3(0.353, 0.447, 0.690),',
    '  vec3(0.541, 0.612, 0.796),',
    '  vec3(0.039, 0.059, 0.118), vec3(0.063, 0.102, 0.188), vec3(0.086, 0.133, 0.247),',
    '  vec3(0.114, 0.173, 0.302),',
    '  vec3(0.949, 0.914, 0.788), vec3(1.000, 0.914, 0.639), vec3(0.788, 0.847, 1.000),',
    '  vec3(1.000, 0.420, 0.616), vec3(1.000, 0.722, 0.420)',
    ');',
    '',
    'const vec3 MOON = vec3(0.4006, 0.2123, 0.8913);',
    'const vec2 ISLE = vec2(-1.6, 0.0);',
    '',
    'float hash21(vec2 p){',
    '  p = fract(p * vec2(123.34, 456.21));',
    '  p += dot(p, p + 45.32);',
    '  return fract(p.x * p.y);',
    '}',
    'float vnoise(vec2 p){',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float a = hash21(i);',
    '  float b = hash21(i + vec2(1.0, 0.0));',
    '  float c = hash21(i + vec2(0.0, 1.0));',
    '  float d = hash21(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',
    'float fbm(vec2 p){',
    '  float s = 0.0;',
    '  float a = 0.5;',
    '  for (int i = 0; i < 3; i++){',
    '    s += a * vnoise(p);',
    '    p = p * 2.03 + 17.1;',
    '    a *= 0.5;',
    '  }',
    '  return s;',
    '}',
    'float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }',
    'float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }',
    'float bayer8(vec2 a){ return bayer4(0.5 * a) * 0.25 + bayer2(a); }',
    '',
    'float terrainH(vec2 p){',
    '  float far = smoothstep(4.0, 28.0, p.y);',
    '  float m = smoothstep(0.22, 0.72, fbm(p * vec2(0.10, 0.15) + vec2(1.7, 4.2)));',
    '  float h = far * (0.3 + m * 6.5) - 0.8;',
    '  vec2 d = p - ISLE;',
    '  h += 1.3 * exp(-dot(d, d) / 1.5);',
    '  return h;',
    '}',
    '',
    'float sdCapsule(vec3 p, vec3 a, vec3 b, float r){',
    '  vec3 pa = p - a;',
    '  vec3 ba = b - a;',
    '  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);',
    '  return length(pa - ba * h) - r;',
    '}',
    'float sdBox(vec3 p, vec3 b){',
    '  vec3 q = abs(p) - b;',
    '  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);',
    '}',
    'float sdFigure(vec3 q, out int mat){',
    '  float body = sdCapsule(q, vec3(0.0, 0.16, 0.0), vec3(0.0, 0.40, 0.0), 0.085);',
    '  float head = length(q - vec3(0.0, 0.56, 0.0)) - 0.078;',
    '  float legs = sdCapsule(q, vec3(-0.045, 0.0, 0.0), vec3(-0.03, 0.18, 0.0), 0.036);',
    '  legs = min(legs, sdCapsule(q, vec3(0.045, 0.0, 0.0), vec3(0.03, 0.18, 0.0), 0.036));',
    '  float pole = sdCapsule(q, vec3(-0.20, 0.0, 0.0), vec3(-0.20, 1.05, 0.0), 0.013);',
    '  vec3 fq = q - vec3(-0.39, 0.90, 0.0);',
    '  float fx = clamp(0.19 - fq.x, 0.0, 0.38);',
    '  float w = fx / 0.38;',
    '  fq.y += sin(fx * 16.0 - uTime * 3.4) * 0.04 * w;',
    '  fq.z += cos(fx * 12.0 - uTime * 2.7) * 0.035 * w;',
    '  float flag = sdBox(fq, vec3(0.19, 0.10, 0.014));',
    '  vec3 sq = q - vec3(-0.19, 0.44, 0.0);',
    '  float sx = clamp(0.17 - sq.x, 0.0, 0.34);',
    '  float w2 = sx / 0.34;',
    '  sq.y += sin(sx * 18.0 - uTime * 4.2) * 0.03 * w2 + 0.02 * w2;',
    '  sq.z += cos(sx * 14.0 - uTime * 3.6) * 0.03 * w2;',
    '  float scarf = sdBox(sq, vec3(0.17, 0.024, 0.014));',
    '  mat = 0;',
    '  float d = min(min(body, head), min(legs, pole));',
    '  if (flag < d){ d = flag; mat = 1; }',
    '  if (scarf < d){ d = scarf; mat = 2; }',
    '  return d;',
    '}',
    'bool marchFigure(vec3 ro, vec3 rd, float tmax, float baseY, out float tHit, out int mat){',
    '  vec3 c = vec3(ISLE.x - 0.1, baseY + 0.55, ISLE.y);',
    '  vec3 oc = ro - c;',
    '  float b = dot(oc, rd);',
    '  float cc = dot(oc, oc) - 1.25 * 1.25;',
    '  float disc = b * b - cc;',
    '  tHit = 0.0;',
    '  mat = 0;',
    '  if (disc < 0.0) return false;',
    '  float sq = sqrt(disc);',
    '  float t0 = max(-b - sq, 0.0);',
    '  float t1 = min(-b + sq, tmax);',
    '  if (t1 <= t0) return false;',
    '  float t = t0;',
    '  for (int i = 0; i < 56; i++){',
    '    vec3 q = ro + rd * t - vec3(ISLE.x, baseY, ISLE.y);',
    '    int m;',
    '    float d = sdFigure(q, m);',
    '    if (d < 0.002){ tHit = t; mat = m; return true; }',
    '    t += max(d * 0.75, 0.004);',
    '    if (t > t1) break;',
    '  }',
    '  return false;',
    '}',
    'vec3 figNormal(vec3 q){',
    '  int m;',
    '  float e = 0.004;',
    '  float d = sdFigure(q, m);',
    '  return normalize(vec3(',
    '    sdFigure(q + vec3(e, 0.0, 0.0), m) - d,',
    '    sdFigure(q + vec3(0.0, e, 0.0), m) - d,',
    '    sdFigure(q + vec3(0.0, 0.0, e), m) - d',
    '  ));',
    '}',
    '',
    'vec3 skyRamp(float e){',
    '  float pos = clamp(3.9 * pow(1.0 - clamp(e, 0.0, 1.0), 2.4), 0.0, 5.999);',
    '  int i = int(floor(pos));',
    '  return mix(PAL[i], PAL[i + 1], pos - float(i));',
    '}',
    'vec3 skyColor(vec3 rd){',
    '  float ang = acos(clamp(dot(rd, MOON), -1.0, 1.0));',
    '  if (ang < 0.060){',
    '    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), MOON));',
    '    vec3 my = cross(MOON, mx);',
    '    vec2 mp = vec2(dot(rd, mx), dot(rd, my)) / 0.060;',
    '    vec3 c = PAL[11];',
    '    if (length(mp - vec2(-0.31, -0.23)) < 0.17) c = PAL[13];',
    '    else if (length(mp - vec2(0.24, 0.16)) < 0.17) c = PAL[13];',
    '    else if (length(mp - vec2(-0.06, 0.40)) < 0.10) c = PAL[13];',
    '    return c;',
    '  }',
    '  vec3 col = skyRamp(rd.y);',
    '  if (ang < 0.26){',
    '    float k = 1.0 - ang / 0.26;',
    '    col += vec3(0.70, 0.64, 0.40) * k * k * (0.34 + 0.18 * uBeat);',
    '  }',
    '  if (rd.y > 0.0){',
    '    vec2 sp = vec2(atan(rd.x, rd.z), rd.y) * vec2(64.0, 96.0);',
    '    vec2 cell = floor(sp);',
    '    float h = hash21(cell);',
    '    if (h > 0.90){',
    '      vec2 o = (vec2(hash21(cell + 3.1), hash21(cell + 7.7)) - 0.5) * 0.6;',
    '      vec2 f = fract(sp) - 0.5 - o;',
    '      float tw = 0.5 + 0.5 * sin(uTime * 2.3 + h * 90.0);',
    '      float s = smoothstep(0.24, 0.04, length(f));',
    '      col += vec3(0.5, 0.55, 0.7) * s * (0.25 + 0.75 * tw) * smoothstep(0.03, 0.3, rd.y);',
    '    }',
    '  }',
    '  return col;',
    '}',
    '',
    'vec3 shadeWater(vec3 p, vec3 rd, float t){',
    '  vec2 w = p.xz;',
    '  float r1 = vnoise(w * vec2(1.5, 3.0) + vec2(uTime * 0.30, uTime * 0.10));',
    '  float r2 = vnoise(w * vec2(3.3, 6.6) - vec2(uTime * 0.45, 0.0));',
    '  float rip = r1 + 0.5 * r2;',
    '  vec3 n = normalize(vec3((rip - 0.75) * 0.20, 1.0, (rip - 0.75) * 0.30));',
    '  vec3 r = reflect(rd, n);',
    '  r.y = abs(r.y) + 0.02;',
    '  r = normalize(r);',
    '  vec3 refl = skyColor(r);',
    '  float fres = pow(1.0 - clamp(dot(-rd, n), 0.0, 1.0), 3.0);',
    '  vec3 col = mix(PAL[8], refl, clamp(0.22 + 0.78 * fres, 0.0, 1.0));',
    '  float fog = 1.0 - exp(-t * 0.028);',
    '  return mix(col, skyRamp(0.02), fog);',
    '}',
    'vec3 shadeTerrain(vec3 p, vec3 rd, float t){',
    '  vec2 e = vec2(0.08, 0.0);',
    '  float h = terrainH(p.xz);',
    '  vec3 n = normalize(vec3(h - terrainH(p.xz - e.xy), 0.08, h - terrainH(p.xz - e.y)));',
    '  float lit = clamp(dot(n, MOON) * 0.6 + 0.4, 0.0, 1.0);',
    '  vec3 base = mix(PAL[8], PAL[10], clamp(p.y / 4.5, 0.0, 1.0));',
    '  vec3 col = base * (0.4 + lit);',
    '  col += PAL[12] * pow(lit, 10.0) * 0.10;',
    '  float fog = 1.0 - exp(-t * 0.030);',
    '  return mix(col, skyRamp(0.03), fog);',
    '}',
    'vec3 dust(vec2 fc){',
    '  vec2 g = fc / 10.0;',
    '  vec2 cell = floor(g);',
    '  float h = hash21(cell + 9.1);',
    '  if (h < 0.84) return vec3(0.0);',
    '  vec2 f = fract(g);',
    '  float y = fract(hash21(cell + 1.3) + uTime * (0.015 + h * 0.03));',
    '  vec2 pos = vec2(0.5 + 0.32 * sin(uTime * 0.6 + h * 40.0), 1.0 - y);',
    '  float d = length(f - pos);',
    '  float b = smoothstep(0.20, 0.0, d) * (0.45 + 0.55 * sin(uTime * 1.7 + h * 60.0));',
    '  return vec3(0.55, 0.50, 0.36) * max(b, 0.0) * 0.55;',
    '}',
    'vec3 quantize(vec3 c, float d){',
    '  vec3 q = c + (d - 0.5) * 0.06;',
    '  vec3 best = PAL[0];',
    '  float bd = 1e9;',
    '  for (int i = 0; i < 16; i++){',
    '    vec3 df = q - PAL[i];',
    '    float dist = dot(df, df);',
    '    if (dist < bd){ bd = dist; best = PAL[i]; }',
    '  }',
    '  return best;',
    '}',
    '',
    'void main(){',
    '  vec2 fc = gl_FragCoord.xy;',
    '  vec2 uv = (fc - vec2(160.0, 90.0)) / 180.0;',
    '',
    '  float sx = sin(uTime * 0.07) * 0.8 + uPointer.x * 1.5;',
    '  float sy = uPointer.y * 0.3 + uScroll * 0.6;',
    '  vec3 ro = vec3(ISLE.x + 0.9 + sx, 1.3 + sy, ISLE.y - 7.4 + uScroll * 1.4);',
    '  vec3 ta = vec3(ISLE.x + 0.9 + sx * 0.2, 0.95 + sy * 0.4, ISLE.y + 14.0);',
    '  vec3 fwd = normalize(ta - ro);',
    '  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));',
    '  vec3 up = cross(fwd, right);',
    '  vec3 rd = normalize(uv.x * right + uv.y * up + 1.5 * fwd);',
    '',
    '  bool hit = false;',
    '  float t = 0.05;',
    '  for (int i = 0; i < 80; i++){',
    '    vec3 p = ro + rd * t;',
    '    float d = p.y - max(terrainH(p.xz), 0.0);',
    '    if (d < 0.0015 * (1.0 + t)){ hit = true; break; }',
    '    t += max(0.06, d * 0.55);',
    '    if (t > 70.0) break;',
    '    if (rd.y > 0.0 && p.y > 6.5) break;',
    '  }',
    '',
    '  float baseY = terrainH(ISLE);',
    '  float tf;',
    '  int mat;',
    '  vec3 col;',
    '  if (marchFigure(ro, rd, hit ? t : 70.0, baseY, tf, mat)){',
    '    vec3 q = ro + rd * tf - vec3(ISLE.x, baseY, ISLE.y);',
    '    vec3 n = figNormal(q);',
    '    float lit = clamp(dot(n, MOON) * 0.5 + 0.5, 0.0, 1.0);',
    '    if (mat == 1){',
    '      float fx = clamp(0.19 - (q.x + 0.39), 0.0, 0.38) / 0.38;',
    '      col = mix(PAL[14], PAL[15], fx) * (0.7 + 0.3 * lit);',
    '    } else if (mat == 2){',
    '      col = PAL[14] * (0.75 + 0.25 * lit);',
    '    } else {',
    '      col = mix(PAL[7], PAL[10], lit * lit);',
    '    }',
    '  } else if (hit){',
    '    vec3 p = ro + rd * t;',
    '    if (terrainH(p.xz) < 0.0) col = shadeWater(p, rd, t);',
    '    else col = shadeTerrain(p, rd, t);',
    '  } else {',
    '    col = skyColor(rd);',
    '  }',
    '',
    '  col += dust(fc);',
    '  outColor = vec4(quantize(col, bayer8(fc)), 1.0);',
    '}'
  ].join('\n');

  var FS_BLIT = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D uTex;',
    'uniform vec2 uOut;',
    'out vec4 outColor;',
    'void main(){',
    '  vec2 texSize = vec2(320.0, 180.0);',
    '  vec2 pixel = gl_FragCoord.xy * texSize / uOut;',
    '  vec2 seam = floor(pixel + 0.5);',
    '  vec2 dudv = texSize / uOut;',
    '  pixel = seam + clamp((pixel - seam) / dudv, -0.5, 0.5);',
    '  outColor = texture(uTex, pixel / texSize);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('hero-gl shader: ' + gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function program(fsSrc) {
    var vs = compile(gl.VERTEX_SHADER, VS);
    var fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('hero-gl link: ' + gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  var sceneProg = program(FS_SCENE);
  var blitProg = program(FS_BLIT);
  if (!sceneProg || !blitProg) return;

  var uTime = gl.getUniformLocation(sceneProg, 'uTime');
  var uPointer = gl.getUniformLocation(sceneProg, 'uPointer');
  var uScroll = gl.getUniformLocation(sceneProg, 'uScroll');
  var uBeat = gl.getUniformLocation(sceneProg, 'uBeat');
  var uTex = gl.getUniformLocation(blitProg, 'uTex');
  var uOut = gl.getUniformLocation(blitProg, 'uOut');

  var tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  var fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    console.error('hero-gl: framebuffer incomplete');
    return;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  /* Buffer is 1:1 with device pixels so the browser never rescales it; the
   * sharp-bilinear blit keeps the 320×180 grid crisp at any size. */
  function resize() {
    var cssW = body.offsetWidth;
    if (!cssW) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var guard = 0;
    while (guard++ < 24 && Math.abs(cssW * dpr - Math.round(cssW * dpr)) > 0.01) cssW--;
    var w = Math.max(W, Math.round(cssW * dpr));
    var h = Math.round((w * 9) / 16);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = cssW + 'px';
      canvas.style.height = h / dpr + 'px';
    }
  }

  function draw(t, px, py, sp, beat) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, W, H);
    gl.useProgram(sceneProg);
    gl.uniform1f(uTime, t);
    gl.uniform2f(uPointer, px, py);
    gl.uniform1f(uScroll, sp);
    gl.uniform1f(uBeat, beat);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(blitProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(uTex, 0);
    gl.uniform2f(uOut, canvas.width, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  var tx = 0;
  var ty = 0;
  var px = 0;
  var py = 0;
  var tsp = 0;
  var sp = 0;

  window.addEventListener(
    'pointermove',
    function (e) {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
    },
    { passive: true }
  );

  function onScroll() {
    tsp = clamp(window.scrollY / Math.max(1, window.innerHeight), 0, 1);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  body.classList.add('gl');
  canvas.setAttribute('data-gl', 'on');
  resize();
  draw(5.2, 0, 0, 0, 0.2);

  if (reduce) return;

  var t0 = performance.now();
  var lastFrame = -1;
  var lastPx = 9;
  var lastSp = 9;
  var lastDraw = 0;
  var slow = 0;
  var raf = 0;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    var t = (now - t0) / 1000;
    var frame = Math.floor(t * FPS);
    px += (tx - px) * 0.08;
    py += (ty - py) * 0.08;
    sp += (tsp - sp) * 0.1;
    if (frame === lastFrame && Math.abs(px - lastPx) < 0.0008 && Math.abs(sp - lastSp) < 0.0008) {
      return;
    }
    lastFrame = frame;
    lastPx = px;
    lastSp = sp;
    var ft = frame / FPS;
    resize();
    draw(ft, px, py, sp, 1 - ((ft % 0.6) / 0.6));
    if (out) out.textContent = 't = ' + ft.toFixed(2) + 's';

    // drop to 12 fps when the device cannot keep up
    if (lastDraw) {
      var dt = now - lastDraw;
      slow = dt > 70 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 12 && FPS === 24) FPS = 12;
    }
    lastDraw = now;
  }

  raf = requestAnimationFrame(tick);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf) {
      t0 = performance.now() - lastFrame / FPS * 1000;
      raf = requestAnimationFrame(tick);
    }
  });

  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    body.classList.remove('gl');
    canvas.removeAttribute('data-gl');
  });
})();
