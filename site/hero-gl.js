/* hero-gl.js — 放学后的教室：实时渲染的治愈风 3D 场景。
 *
 * WebGL2 光线步进（SDF）渲染一张课桌：木桌、玻璃弹珠（带彩色焦散）、
 * 蜡笔、铅笔、橡皮、一张小孩的蜡笔画，背景是黑板、红色横幅和绿墙裙。
 * 窗格阳光用 gobo 投影，桌面落满窗棂的影子。渲染结果再经 Kuwahara
 * 油画滤镜 + 蜡笔笔触 + 纸纹，得到「小学油画棒」的质感。
 *
 * frame = f(t, pointer, scroll)：没有任何未播种的随机数。
 * WebGL2 不可用时回退到 assets/hero.png。
 */
(function () {
  'use strict';

  var W = 560;
  var H = 315;
  var MAX_W = 960;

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

  /* ------------------------------------------------------------------ *
   * scene pass
   * ------------------------------------------------------------------ */

  var FS_SCENE = [
    '#version 300 es',
    'precision highp float;',
    '',
    'uniform float uTime;',
    'uniform vec2 uPointer;',
    'uniform float uScroll;',
    'uniform sampler2D uChalk;',
    'uniform sampler2D uPaper;',
    '',
    'out vec4 outColor;',
    '',
    'const vec3 SUN = vec3(-0.7795, 0.5197, -0.3498);',
    'const vec3 FILL = vec3(0.3501, 0.3001, -0.8868);',
    'const vec3 M1 = vec3(-0.52, 0.150, -0.28);',
    'const vec3 M2 = vec3(-0.14, 0.120, 0.02);',
    'const vec3 M3 = vec3(-0.86, 0.105, 0.06);',
    'const float R1 = 0.150;',
    'const float R2 = 0.120;',
    'const float R3 = 0.105;',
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
    '  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),',
    '             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);',
    '}',
    'float fbm(vec2 p){',
    '  float s = 0.0;',
    '  float a = 0.5;',
    '  for (int i = 0; i < 4; i++){',
    '    s += a * vnoise(p);',
    '    p = p * 2.03 + 17.1;',
    '    a *= 0.5;',
    '  }',
    '  return s;',
    '}',
    'mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }',
    '',
    'float sdBox(vec3 p, vec3 b){',
    '  vec3 q = abs(p) - b;',
    '  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);',
    '}',
    'float sdCapsule(vec3 p, vec3 a, vec3 b, float r){',
    '  vec3 pa = p - a;',
    '  vec3 ba = b - a;',
    '  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);',
    '  return length(pa - ba * h) - r;',
    '}',
    'vec2 opU(vec2 a, vec2 b){ return a.x < b.x ? a : b; }',
    '',
    '/* 桌上的东西（会投影）；墙和地面只参与主光线 */',
    'vec2 mapSolid(vec3 p){',
    '  vec2 res = vec2(sdBox(p - vec3(0.0, -0.04, 0.0), vec3(1.25, 0.04, 0.62)), 1.0);',
    '  vec3 l = p - vec3(0.0, -0.395, 0.0);',
    '  l.xz = abs(l.xz) - vec2(1.13, 0.50);',
    '  res = opU(res, vec2(sdBox(l, vec3(0.035, 0.355, 0.035)), 1.0));',
    '  vec3 pp = p - vec3(0.32, 0.004, 0.00);',
    '  pp.xz = rot(0.20) * pp.xz;',
    '  res = opU(res, vec2(sdBox(pp, vec3(0.36, 0.003, 0.26)), 2.0));',
    '  res = opU(res, vec2(length(p - M1) - R1, 3.0));',
    '  res = opU(res, vec2(length(p - M2) - R2, 4.0));',
    '  res = opU(res, vec2(length(p - M3) - R3, 5.0));',
    '  res = opU(res, vec2(sdCapsule(p, vec3(-0.95, 0.045, -0.42), vec3(-0.55, 0.045, -0.50), 0.045), 6.0));',
    '  res = opU(res, vec2(sdCapsule(p, vec3(0.62, 0.045, -0.52), vec3(1.02, 0.045, -0.42), 0.045), 7.0));',
    '  res = opU(res, vec2(sdCapsule(p, vec3(0.70, 0.045, 0.40), vec3(1.06, 0.045, 0.24), 0.045), 8.0));',
    '  res = opU(res, vec2(sdCapsule(p, vec3(-0.20, 0.045, -0.52), vec3(0.22, 0.045, -0.46), 0.045), 9.0));',
    '  res = opU(res, vec2(sdCapsule(p, vec3(0.30, 0.020, -0.20), vec3(0.86, 0.020, -0.02), 0.020), 10.0));',
    '  vec3 e = p - vec3(0.86, 0.042, 0.20);',
    '  e.xz = rot(-0.35) * e.xz;',
    '  res = opU(res, vec2(sdBox(e, vec3(0.10, 0.042, 0.05)) - 0.008, 11.0));',
    '  return res;',
    '}',
    '',
    'vec2 map(vec3 p){',
    '  vec2 res = mapSolid(p);',
    '  res = opU(res, vec2(p.y + 0.75, 12.0));',
    '  res = opU(res, vec2(1.7 - p.z, 13.0));',
    '  res = opU(res, vec2(p.x + 2.6, 14.0));',
    '  res = opU(res, vec2(2.6 - p.x, 14.0));',
    '  return res;',
    '}',
    '',
    'vec3 calcNormal(vec3 p){',
    '  vec2 e = vec2(0.0012, 0.0);',
    '  return normalize(vec3(',
    '    map(p + e.xyy).x - map(p - e.xyy).x,',
    '    map(p + e.yxy).x - map(p - e.yxy).x,',
    '    map(p + e.yyx).x - map(p - e.yyx).x',
    '  ));',
    '}',
    '',
    'float shadow(vec3 ro, vec3 rd){',
    '  float res = 1.0;',
    '  float t = 0.02;',
    '  for (int i = 0; i < 44; i++){',
    '    float h = mapSolid(ro + rd * t).x;',
    '    res = min(res, 9.0 * h / t);',
    '    t += clamp(h, 0.012, 0.22);',
    '    if (res < 0.004 || t > 4.0) break;',
    '  }',
    '  return clamp(res, 0.0, 1.0);',
    '}',
    '',
    'float ao(vec3 p, vec3 n){',
    '  float o = 0.0;',
    '  float s = 1.0;',
    '  for (int i = 0; i < 5; i++){',
    '    float h = 0.015 + 0.10 * float(i) / 4.0;',
    '    o += (h - mapSolid(p + n * h).x) * s;',
    '    s *= 0.72;',
    '  }',
    '  return clamp(1.0 - 1.7 * o, 0.0, 1.0);',
    '}',
    '',
    '/* 窗格：把点沿阳光方向投到与光垂直的平面上，再套一层窗棂 */',
    'float gobo(vec3 p){',
    '  vec3 u = vec3(0.409, 0.0, -0.912);',
    '  vec3 v = vec3(-0.474, -0.854, -0.213);',
    '  vec2 q = vec2(dot(p, u), dot(p, v)) - vec2(-0.95, -0.65);',
    '  vec2 w = vec2(1.7, 1.05);',
    '  vec2 a = smoothstep(w, w - 0.12, abs(q));',
    '  vec2 per = vec2(0.8, 0.6);',
    '  vec2 t = abs(fract(q / per + 0.5) - 0.5) * per;',
    '  vec2 m = smoothstep(0.025, 0.085, t);',
    '  return a.x * a.y * m.x * m.y;',
    '}',
    '',
    'vec4 chalkTex(vec2 uv){ return texture(uChalk, vec2(0.004 + uv.x * 0.992, 0.276 + uv.y * 0.719)); }',
    'vec4 bannerTex(vec2 uv){ return texture(uChalk, vec2(0.004 + uv.x * 0.992, 0.005 + uv.y * 0.262)); }',
    '',
    'vec3 woodCol(vec2 uv){',
    '  float g = fbm(vec2(uv.x * 1.4, uv.y * 20.0));',
    '  float ring = sin(uv.y * 42.0 + g * 7.0);',
    '  vec3 a = vec3(0.84, 0.62, 0.39);',
    '  vec3 b = vec3(0.67, 0.44, 0.25);',
    '  return mix(a, b, clamp(0.5 + 0.30 * ring + (g - 0.5) * 0.7, 0.0, 1.0));',
    '}',
    '',
    'vec3 terrazzo(vec2 uv){',
    '  vec2 c = floor(uv * 13.0);',
    '  float h = hash21(c);',
    '  vec3 base = vec3(0.80, 0.74, 0.63);',
    '  vec3 chip = h > 0.72 ? vec3(0.60, 0.53, 0.46) : (h > 0.38 ? vec3(0.90, 0.86, 0.77) : base);',
    '  return mix(base, chip, 0.65) * (0.93 + 0.14 * vnoise(uv * 38.0));',
    '}',
    '',
    'vec3 wallCol(vec3 p){',
    '  vec3 cream = vec3(0.95, 0.89, 0.77);',
    '  vec3 dado = vec3(0.45, 0.62, 0.52);',
    '  vec3 col = p.y < 0.22 ? dado : cream;',
    '  col *= 0.95 + 0.10 * fbm(p.xy * 3.0);',
    '  vec2 d2 = vec2(abs(p.x) - 1.45, abs(p.y - 0.79) - 0.45);',
    '  float outside = max(d2.x, d2.y);',
    '  if (outside < 0.0){',
    '    vec2 uv = vec2((p.x + 1.45) / 2.9, (p.y - 0.34) / 0.90);',
    '    vec4 ch = chalkTex(uv);',
    '    vec3 board = vec3(0.15, 0.27, 0.23) * (0.85 + 0.35 * fbm(p.xy * 7.0));',
    '    col = mix(board, vec3(0.97, 0.96, 0.91), ch.a * 0.92);',
    '  } else if (outside < 0.05){',
    '    col = vec3(0.64, 0.44, 0.25) * (0.85 + 0.3 * vnoise(p.xy * vec2(6.0, 40.0)));',
    '  }',
    '  vec2 b2 = vec2(abs(p.x) - 1.0, abs(p.y - 1.46) - 0.15);',
    '  if (max(b2.x, b2.y) < 0.0){',
    '    vec2 uv = vec2((p.x + 1.0) / 2.0, (p.y - 1.31) / 0.30);',
    '    col = bannerTex(uv).rgb;',
    '  }',
    '  return col;',
    '}',
    '',
    'vec3 paperCol(vec3 p){',
    '  vec3 q = p - vec3(0.32, 0.004, 0.00);',
    '  q.xz = rot(0.20) * q.xz;',
    '  vec2 uv = vec2(0.5 + q.x / 0.72, 0.5 + q.z / 0.52);',
    '  vec4 t = texture(uPaper, clamp(uv, 0.004, 0.996));',
    '  return mix(vec3(0.98, 0.96, 0.91), t.rgb, t.a);',
    '}',
    '',
    'vec3 crayonCol(vec3 p, float mat){',
    '  vec3 a = mat < 6.5 ? vec3(-0.95, 0.045, -0.42) : (mat < 7.5 ? vec3(0.62, 0.045, -0.52) : (mat < 8.5 ? vec3(0.70, 0.045, 0.40) : vec3(-0.20, 0.045, -0.52)));',
    '  vec3 b = mat < 6.5 ? vec3(-0.55, 0.045, -0.50) : (mat < 7.5 ? vec3(1.02, 0.045, -0.42) : (mat < 8.5 ? vec3(1.06, 0.045, 0.24) : vec3(0.22, 0.045, -0.46)));',
    '  vec3 wax = mat < 6.5 ? vec3(0.89, 0.27, 0.23) : (mat < 7.5 ? vec3(0.98, 0.77, 0.21) : (mat < 8.5 ? vec3(0.37, 0.69, 0.39) : vec3(0.26, 0.51, 0.81)));',
    '  float h = clamp(dot(p - a, b - a) / dot(b - a, b - a), 0.0, 1.0);',
    '  vec3 wrap = mix(wax, vec3(1.0), 0.58) * (0.92 + 0.08 * vnoise(p.xz * 90.0));',
    '  float band = smoothstep(0.28, 0.32, h) * smoothstep(0.74, 0.70, h);',
    '  vec3 col = mix(wax, wrap, band);',
    '  col = mix(col, wax * 0.70, smoothstep(0.42, 0.44, h) * smoothstep(0.50, 0.48, h));',
    '  return col;',
    '}',
    '',
    'vec3 pencilCol(vec3 p){',
    '  vec3 a = vec3(0.30, 0.020, -0.20);',
    '  vec3 b = vec3(0.86, 0.020, -0.02);',
    '  float h = clamp(dot(p - a, b - a) / dot(b - a, b - a), 0.0, 1.0);',
    '  if (h < 0.07) return vec3(0.94, 0.56, 0.56);',
    '  if (h < 0.13) return vec3(0.80, 0.80, 0.78);',
    '  if (h > 0.965) return vec3(0.22, 0.22, 0.24);',
    '  if (h > 0.90) return vec3(0.91, 0.77, 0.57);',
    '  return vec3(0.97, 0.79, 0.23);',
    '}',
    '',
    'vec3 eraserCol(vec3 p){',
    '  vec3 q = p - vec3(0.86, 0.042, 0.20);',
    '  q.xz = rot(-0.35) * q.xz;',
    '  vec3 col = vec3(0.97, 0.96, 0.94);',
    '  if (q.x > 0.01 && q.x < 0.05) col = vec3(0.30, 0.53, 0.79);',
    '  return col;',
    '}',
    '',
    'vec3 albedo(vec3 p, float mat){',
    '  if (mat < 1.5) return woodCol(p.xz);',
    '  if (mat < 2.5) return paperCol(p);',
    '  if (mat < 5.5) return vec3(0.9);',
    '  if (mat < 9.5) return crayonCol(p, mat);',
    '  if (mat < 10.5) return pencilCol(p);',
    '  if (mat < 11.5) return eraserCol(p);',
    '  if (mat < 12.5) return terrazzo(p.xz);',
    '  if (mat < 13.5) return wallCol(p);',
    '  return vec3(0.94, 0.88, 0.76);',
    '}',
    '',
    '/* 弹珠把阳光聚成一粒彩色光斑 */',
    'vec3 caustic(vec3 p){',
    '  vec3 c = vec3(0.0);',
    '  vec3 ms[3] = vec3[3](M1, M2, M3);',
    '  vec3 cs[3] = vec3[3](vec3(0.10, 0.40, 1.0), vec3(1.0, 0.55, 0.12), vec3(0.22, 0.92, 0.40));',
    '  float rs[3] = float[3](R1, R2, R3);',
    '  for (int i = 0; i < 3; i++){',
    '    vec3 m = ms[i];',
    '    float r = rs[i];',
    '    vec3 sp = m - SUN * (m.y / SUN.y);',
    '    vec2 d = p.xz - sp.xz;',
    '    vec2 dir = normalize(sp.xz - m.xz + vec2(1e-4));',
    '    d -= dir * r * 0.30;',
    '    c += cs[i] * (exp(-dot(d, d) / (r * r * 0.45)) + 0.9 * exp(-dot(d, d) / (r * r * 0.07)));',
    '  }',
    '  return c;',
    '}',
    '',
    'vec3 shadeGlass(vec3 p, vec3 n, vec3 rd, float mat){',
    '  vec3 c = mat < 3.5 ? M1 : (mat < 4.5 ? M2 : M3);',
    '  float r = mat < 3.5 ? R1 : (mat < 4.5 ? R2 : R3);',
    '  vec3 ca = pow(mat < 3.5 ? vec3(0.14, 0.42, 0.86) : (mat < 4.5 ? vec3(0.95, 0.52, 0.14) : vec3(0.20, 0.66, 0.42)), vec3(2.2));',
    '  vec3 cb = pow(mat < 3.5 ? vec3(0.52, 0.80, 0.97) : (mat < 4.5 ? vec3(1.0, 0.86, 0.52) : vec3(0.78, 0.97, 0.74)), vec3(2.2));',
    '  vec3 q = (p - c) / r;',
    '  float sw = sin(q.x * 2.6 + q.y * 3.4 + sin(q.z * 4.0 + q.x * 1.6) * 1.2);',
    '  vec3 tint = mix(ca, cb, 0.5 + 0.36 * sw);',
    '  float fres = pow(1.0 - max(dot(-rd, n), 0.0), 2.5);',
    '  float ndl = max(dot(n, SUN), 0.0);',
    '  vec3 col = tint * (0.34 + 0.66 * ndl);',
    '  col += tint * pow(max(dot(n, -SUN), 0.0), 2.0) * 0.45;',
    '  col += tint * 0.22 * smoothstep(0.95, 0.15, length(q.xy));',
    '  col = mix(col, vec3(0.62, 0.42, 0.25) * tint, 0.16);',
    '  col *= 1.0 - 0.32 * fres;',
    '  vec3 rr = reflect(rd, n);',
    '  float win = smoothstep(0.80, 0.99, dot(rr, normalize(vec3(-0.78, 0.52, -0.34))));',
    '  col += vec3(1.0, 0.95, 0.85) * win * 0.70;',
    '  col += vec3(1.0, 0.97, 0.90) * pow(max(dot(rr, SUN), 0.0), 90.0) * 2.4;',
    '  return col;',
    '}',
    '',
    'vec3 dust(vec2 fc){',
    '  vec2 g = fc / 26.0;',
    '  vec2 cell = floor(g);',
    '  float h = hash21(cell + 9.1);',
    '  if (h < 0.88) return vec3(0.0);',
    '  vec2 f = fract(g);',
    '  float y = fract(hash21(cell + 1.3) + uTime * (0.010 + h * 0.022));',
    '  vec2 pos = vec2(0.5 + 0.34 * sin(uTime * 0.35 + h * 40.0), 1.0 - y);',
    '  float d = length(f - pos);',
    '  float b = smoothstep(0.12, 0.0, d) * (0.45 + 0.55 * sin(uTime * 1.1 + h * 60.0));',
    '  return vec3(1.0, 0.93, 0.78) * max(b, 0.0) * 0.50;',
    '}',
    '',
    'void main(){',
    '  vec2 fc = gl_FragCoord.xy;',
    '  vec2 uv = (fc - vec2(280.0, 157.5)) / 157.5;',
    '',
    '  float sx = uPointer.x * 0.26;',
    '  float sy = uPointer.y * 0.09;',
    '  vec3 ro = vec3(0.05 + sx, 1.00 + sy, -2.00 + uScroll * 0.50);',
    '  vec3 ta = vec3(0.02 + sx * 0.25, 0.48 + sy * 0.30, 0.50);',
    '  vec3 fwd = normalize(ta - ro);',
    '  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));',
    '  vec3 up = cross(fwd, right);',
    '  vec3 rd = normalize(uv.x * right + uv.y * up + 2.5 * fwd);',
    '',
    '  float t = 0.05;',
    '  float mat = -1.0;',
    '  for (int i = 0; i < 120; i++){',
    '    vec3 p = ro + rd * t;',
    '    vec2 h = map(p);',
    '    if (h.x < 0.0006 * (1.0 + t)){ mat = h.y; break; }',
    '    t += h.x * 0.92;',
    '    if (t > 22.0) break;',
    '  }',
    '',
    '  vec3 col = vec3(0.95, 0.89, 0.76);',
    '  if (mat > 0.0){',
    '    vec3 p = ro + rd * t;',
    '    vec3 n = calcNormal(p);',
    '    if (mat > 2.5 && mat < 5.5){',
    '      col = shadeGlass(p, n, rd, mat);',
    '    } else {',
    '      vec3 alb = pow(albedo(p, mat), vec3(2.2));',
    '      float g = gobo(p);',
    '      float sh = g > 0.01 ? shadow(p + n * 0.006, SUN) : 0.0;',
    '      float occ = ao(p, n);',
    '      float ndl = max(dot(n, SUN), 0.0);',
    '      vec3 sunC = vec3(1.0, 0.86, 0.66) * 1.75;',
    '      vec3 amb = mix(vec3(0.30, 0.25, 0.20), vec3(0.56, 0.53, 0.48), 0.5 + 0.5 * n.y) * 0.85;',
    '      vec3 fil = vec3(1.0, 0.92, 0.80) * 0.38 * max(dot(n, FILL), 0.0);',
    '      col = alb * (sunC * ndl * sh + (amb + fil) * occ);',
    '      if (mat < 2.5) col += caustic(p) * sunC * 1.15 * g;',
    '      vec3 hv = normalize(SUN - rd);',
    '      col += sunC * sh * pow(max(dot(n, hv), 0.0), 36.0) * 0.12;',
    '    }',
    '    col = pow(max(col, 0.0), vec3(0.4545));',
    '    float fog = 1.0 - exp(-max(t - 2.0, 0.0) * 0.05);',
    '    col = mix(col, vec3(0.96, 0.89, 0.76), fog * 0.45);',
    '  }',
    '',
    '  col += dust(fc);',
    '  col += vec3(1.0, 0.86, 0.62) * 0.10 * smoothstep(1.3, 0.0, length(uv - vec2(-0.9, 0.9)));',
    '  outColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  /* ------------------------------------------------------------------ *
   * post pass: Kuwahara 油画 + 蜡笔笔触 + 纸纹
   * ------------------------------------------------------------------ */

  var FS_POST = [
    '#version 300 es',
    'precision highp float;',
    '',
    'uniform sampler2D uScene;',
    'uniform vec2 uSceneSize;',
    'uniform vec2 uOut;',
    'uniform int uR;',
    '',
    'out vec4 outColor;',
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
    '  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),',
    '             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);',
    '}',
    '',
    'vec3 kuwahara(vec2 uv){',
    '  vec3 best = vec3(0.0);',
    '  float bestV = 1e9;',
    '  float n = float((uR + 1) * (uR + 1));',
    '  for (int k = 0; k < 4; k++){',
    '    vec2 o = vec2((k == 0 || k == 2) ? -1.0 : 1.0, (k < 2) ? -1.0 : 1.0);',
    '    vec3 m = vec3(0.0);',
    '    vec3 s = vec3(0.0);',
    '    for (int i = 0; i <= uR; i++){',
    '      for (int j = 0; j <= uR; j++){',
    '        vec3 c = texture(uScene, uv + vec2(float(i), float(j)) * o / uSceneSize).rgb;',
    '        m += c;',
    '        s += c * c;',
    '      }',
    '    }',
    '    m /= n;',
    '    s /= n;',
    '    float v = s.r + s.g + s.b - dot(m, m);',
    '    if (v < bestV){ bestV = v; best = m; }',
    '  }',
    '  return best;',
    '}',
    '',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / uOut;',
    '  vec3 col = kuwahara(uv);',
    '',
    '  vec2 p = gl_FragCoord.xy;',
    '  float stroke = vnoise(vec2(p.x * 0.17 + p.y * 0.06, p.y * 0.85));',
    '  float stroke2 = vnoise(p * 0.33 + 31.7);',
    '  col *= 0.925 + 0.095 * stroke + 0.05 * stroke2;',
    '',
    '  float grain = hash21(floor(p * 0.5) + 3.3);',
    '  col *= 0.965 + 0.07 * grain;',
    '',
    '  col = pow(max(col, 0.0), vec3(0.94, 0.97, 1.03));',
    '  col = mix(col, col * vec3(1.05, 1.0, 0.93), 0.7);',
    '',
    '  vec2 q = uv - 0.5;',
    '  col *= 1.0 - 0.30 * dot(q, q);',
    '  outColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  /* ------------------------------------------------------------------ *
   * 手绘贴图：黑板粉笔字 + 横幅，桌上的蜡笔画
   * ------------------------------------------------------------------ */

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  var HAND = '"Kaiti SC","STKaiti","KaiTi","楷体","LXGW WenKai","FangSong",serif';

  function crayonLine(g, r, x1, y1, x2, y2, color, w) {
    g.strokeStyle = color;
    g.lineCap = 'round';
    var len = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
    var n = Math.max(3, Math.round(len / 7));
    for (var pass = 0; pass < 3; pass++) {
      g.globalAlpha = 0.40 + r() * 0.32;
      g.lineWidth = w * (0.55 + r() * 0.5);
      g.beginPath();
      g.moveTo(x1 + (r() - 0.5) * 3, y1 + (r() - 0.5) * 3);
      for (var i = 1; i <= n; i++) {
        var k = i / n;
        g.lineTo(
          x1 + (x2 - x1) * k + (r() - 0.5) * 3.5,
          y1 + (y2 - y1) * k + (r() - 0.5) * 3.5
        );
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  function crayonFill(g, r, x, y, w, h, color, gap) {
    for (var yy = y; yy < y + h; yy += gap) {
      crayonLine(g, r, x + (r() - 0.5) * 4, yy, x + w + (r() - 0.5) * 4, yy + (r() - 0.5) * 3, color, gap * 0.95);
    }
  }

  function crayonDisc(g, r, cx, cy, rad, color) {
    g.strokeStyle = color;
    g.lineCap = 'round';
    for (var i = 0; i < 26; i++) {
      var a = (i / 26) * Math.PI * 2;
      var rr = rad * (0.55 + r() * 0.5);
      g.globalAlpha = 0.35 + r() * 0.35;
      g.lineWidth = 5 + r() * 4;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * rr * 0.2, cy + Math.sin(a) * rr * 0.2);
      g.lineTo(cx + Math.cos(a + 0.5) * rr, cy + Math.sin(a + 0.5) * rr);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  function drawChalk() {
    var c = document.createElement('canvas');
    c.width = 1024;
    c.height = 454;
    var g = c.getContext('2d');
    var r = rng(20261214);
    if (!g) return c;

    /* --- 黑板：孟浩然《春晓》，竖排（画布 0..331 行） --- */
    g.clearRect(0, 0, 1024, 454);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '64px ' + HAND;
    g.fillText('春 晓', 512, 54);

    var poem = ['春眠不觉晓', '处处闻啼鸟', '夜来风雨声', '花落知多少'];
    g.font = '44px ' + HAND;
    for (var i = 0; i < poem.length; i++) {
      var cx = 512 + (1.5 - i) * 76;
      for (var j = 0; j < 5; j++) {
        g.fillText(poem[i].charAt(j), cx + (r() - 0.5) * 3, 116 + j * 44 + (r() - 0.5) * 3);
      }
    }

    /* 粉笔太阳 */
    g.strokeStyle = '#ffffff';
    g.lineCap = 'round';
    g.lineWidth = 5;
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(168, 186, 42, 0, Math.PI * 2);
    g.stroke();
    for (var k = 0; k < 10; k++) {
      var a = (k / 10) * Math.PI * 2;
      g.beginPath();
      g.moveTo(168 + Math.cos(a) * 56, 186 + Math.sin(a) * 56);
      g.lineTo(168 + Math.cos(a) * 78, 186 + Math.sin(a) * 78);
      g.stroke();
    }
    /* 粉笔小花 */
    for (var f = 0; f < 3; f++) {
      var fx = 826 + f * 50;
      var fy = 256 - f * 14;
      g.beginPath();
      g.moveTo(fx, fy);
      g.lineTo(fx + (r() - 0.5) * 6, fy + 54);
      g.stroke();
      for (var p = 0; p < 5; p++) {
        var pa = (p / 5) * Math.PI * 2;
        g.beginPath();
        g.arc(fx + Math.cos(pa) * 12, fy + Math.sin(pa) * 12, 8, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.globalAlpha = 1;

    /* 粉笔的颗粒感 */
    g.globalCompositeOperation = 'destination-out';
    for (var n = 0; n < 5200; n++) {
      g.globalAlpha = 0.35 + r() * 0.65;
      g.fillRect(r() * 1024, r() * 331, 1 + r() * 2.4, 1 + r() * 1.8);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;

    /* --- 横幅：好好学习 天天向上（画布 331..454 行） --- */
    g.fillStyle = '#c23b32';
    g.fillRect(0, 331, 1024, 123);
    g.fillStyle = '#f4c542';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '70px ' + HAND;
    g.fillText('好好学习', 262, 394);
    g.fillText('天天向上', 762, 394);
    g.beginPath();
    for (var s = 0; s < 10; s++) {
      var sa = -Math.PI / 2 + (s * Math.PI) / 5;
      var sr = s % 2 === 0 ? 32 : 14;
      g.lineTo(512 + Math.cos(sa) * sr, 392 + Math.sin(sa) * sr);
    }
    g.closePath();
    g.fill();
    g.fillStyle = '#a32d26';
    g.fillRect(0, 331, 1024, 4);
    g.fillRect(0, 450, 1024, 4);

    return c;
  }

  function drawPaper() {
    var c = document.createElement('canvas');
    c.width = 512;
    c.height = 364;
    var g = c.getContext('2d');
    var r = rng(770123);
    if (!g) return c;

    crayonFill(g, r, 16, 14, 480, 96, '#8cc6ea', 9);
    crayonDisc(g, r, 92, 74, 38, '#f6c23c');
    for (var i = 0; i < 10; i++) {
      var a = (i / 10) * Math.PI * 2;
      crayonLine(g, r, 92 + Math.cos(a) * 50, 74 + Math.sin(a) * 50, 92 + Math.cos(a) * 74, 74 + Math.sin(a) * 74, '#f6c23c', 6);
    }
    crayonFill(g, r, 8, 262, 496, 92, '#7db86a', 9);

    /* 小房子 */
    crayonLine(g, r, 196, 262, 196, 168, '#c25a3c', 7);
    crayonLine(g, r, 196, 168, 330, 168, '#c25a3c', 7);
    crayonLine(g, r, 330, 168, 330, 262, '#c25a3c', 7);
    crayonLine(g, r, 196, 168, 263, 104, '#c25a3c', 7);
    crayonLine(g, r, 263, 104, 330, 168, '#c25a3c', 7);
    crayonFill(g, r, 200, 172, 126, 86, '#f3d9a4', 10);
    crayonLine(g, r, 243, 262, 243, 208, '#3f76b8', 7);
    crayonLine(g, r, 243, 208, 283, 208, '#3f76b8', 7);
    crayonLine(g, r, 283, 208, 283, 262, '#3f76b8', 7);
    crayonFill(g, r, 247, 212, 32, 46, '#3f76b8', 8);

    /* 小树 */
    crayonLine(g, r, 418, 262, 418, 178, '#8a5a34', 9);
    crayonDisc(g, r, 418, 146, 56, '#4f9d55');
    crayonDisc(g, r, 392, 170, 34, '#63b062');
    crayonDisc(g, r, 446, 168, 32, '#4f9d55');

    /* 花 */
    var fl = [[70, 250, '#e8647c'], [136, 244, '#f2a23c'], [462, 256, '#e8647c']];
    for (var f = 0; f < fl.length; f++) {
      crayonLine(g, r, fl[f][0], fl[f][1], fl[f][0] + (r() - 0.5) * 6, fl[f][1] + 34, '#3f8a48', 5);
      crayonDisc(g, r, fl[f][0], fl[f][1], 13, fl[f][2]);
    }

    /* 天空里的小云 */
    crayonLine(g, r, 300, 60, 384, 60, '#ffffff', 12);
    crayonLine(g, r, 318, 46, 368, 46, '#ffffff', 10);

    return c;
  }

  function texFromCanvas(c) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  /* ------------------------------------------------------------------ *
   * pipeline
   * ------------------------------------------------------------------ */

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
  var postProg = program(FS_POST);
  if (!sceneProg || !postProg) return;

  var uTime = gl.getUniformLocation(sceneProg, 'uTime');
  var uPointer = gl.getUniformLocation(sceneProg, 'uPointer');
  var uScroll = gl.getUniformLocation(sceneProg, 'uScroll');
  var uChalk = gl.getUniformLocation(sceneProg, 'uChalk');
  var uPaper = gl.getUniformLocation(sceneProg, 'uPaper');
  var uScene = gl.getUniformLocation(postProg, 'uScene');
  var uSceneSize = gl.getUniformLocation(postProg, 'uSceneSize');
  var uOut = gl.getUniformLocation(postProg, 'uOut');
  var uR = gl.getUniformLocation(postProg, 'uR');

  var texChalk = texFromCanvas(drawChalk());
  var texPaper = texFromCanvas(drawPaper());

  var sceneTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, sceneTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  var fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    console.error('hero-gl: framebuffer incomplete');
    return;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function resize() {
    var cssW = body.offsetWidth;
    if (!cssW) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var w = Math.max(320, Math.min(MAX_W, Math.round(cssW * dpr)));
    var h = Math.round((w * 9) / 16);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = cssW + 'px';
      canvas.style.height = (cssW * 9) / 16 + 'px';
    }
  }

  var radius = 2;

  function draw(t, px, py, sp) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, W, H);
    gl.useProgram(sceneProg);
    gl.uniform1f(uTime, t);
    gl.uniform2f(uPointer, px, py);
    gl.uniform1f(uScroll, sp);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texChalk);
    gl.uniform1i(uChalk, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texPaper);
    gl.uniform1i(uPaper, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(postProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(uScene, 0);
    gl.uniform2f(uSceneSize, W, H);
    gl.uniform2f(uOut, canvas.width, canvas.height);
    gl.uniform1i(uR, radius);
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
  draw(5.2, 0, 0, 0);

  if (reduce) return;

  var FPS = 24;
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
    draw(ft, px, py, sp);
    if (out) out.textContent = 't = ' + ft.toFixed(2) + 's';

    // 设备跟不上时先降帧率，再降油画滤镜半径
    if (lastDraw) {
      var dt = now - lastDraw;
      slow = dt > 70 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 12) {
        if (FPS === 24) FPS = 12;
        else if (radius > 0) radius -= 1;
        slow = 0;
      }
    }
    lastDraw = now;
  }

  raf = requestAnimationFrame(tick);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf) {
      t0 = performance.now() - (lastFrame / FPS) * 1000;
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
