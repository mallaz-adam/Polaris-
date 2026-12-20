
// Eternal Night: a lake in the far north. One cabin is awake.
const float F = 2.2, RISE = -.33;
const vec3 EYE = vec3(0, 5.2, 0);
const vec3 MOON = vec3(1.43, .70 - RISE, F);
float gBest, gKind, gSeed; vec3 gP;

bool part(int layer) { return uLayer >= 8 ? layer < 3 || uLayer == 9 : uLayer == layer; }
void keep(float d, vec3 p, float kind, float seed) { if (d < gBest) { gBest = d; gP = p; gKind = kind; gSeed = seed; } }

float ridge(vec2 p) {
  float s = 0., a = .55, w = 1.;
  for (int i = 0; i < 7; i++) {
    float n = 1. - abs(2. * noise(p) - 1.);
    n *= n * w; s += n * a; w = clamp(n * 1.7, 0., 1.);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= .5;
  }
  return s;
}
float peak(vec2 p, vec2 at, float r) { return exp(-dot(p - at, p - at) / (r * r)); }
float mountains(vec2 p) {
  float m = 78. * peak(p, vec2(-250, 440), 120.) + 62. * peak(p, vec2(-118, 520), 78.) + 50. * peak(p, vec2(-390, 420), 110.)
    + 92. * peak(p, vec2(262, 450), 118.) + 48. * peak(p, vec2(120, 560), 80.) + 60. * peak(p, vec2(400, 430), 120.) + 22. * peak(p, vec2(0, 620), 160.);
  return 1.5 * m * (.36 + 1.15 * ridge(p * .0105 + 2.)) - 5.;
}
float hills(vec2 p) {
  float open = smoothstep(14., 92., abs(p.x + 4. + 8. * sin(p.y * .03)));
  return open * (7. + 15. * smoothstep(90., 190., p.y)) * (.55 + .8 * noise(p * .022 + 4.)) - 2.2 + 1.4 * noise(p * .12);
}
float shore(vec2 p) {
  float l = smoothstep(-8.5, -22., p.x + 2.6 * noise(p * .16) + (p.y - 34.) * .10);
  float r = smoothstep(10.5, 22., p.x - 2.4 * noise(p * .17 + 6.) - (p.y - 34.) * .10);
  float back = smoothstep(62., 46., p.y);
  return -1.2 + (l * 4.4 + r * 3.7) * back * smoothstep(15., 25., p.y) + .5 * noise(p * .5);
}

/** A spruce: whorls of drooping boughs around a trunk, shorter and shorter toward the top. */
float spruce(vec3 p, float h, float seed, bool fine) {
  float r = length(p.xz), t = p.y / h;
  if (t < -.05 || t > 1.08 || r > h * .30) return max(max(-p.y, p.y - h), r - h * .24) + .4;
  float turns = atan(p.z, p.x);
  float whorls = fine ? 15. : 9.;
  float sag = t * whorls + r / h * 4.6;
  float bough = 1. - fract(sag);
  float way = noise(vec2(turns * 2.2 + floor(sag) * 5.3, floor(sag) + seed));
  float wide = h * .205 * pow(max(1. - t, 0.), .86) * (.34 + .74 * way) * (.46 + .62 * bough) + .02 * h * (1. - t);
  wide *= smoothstep(.03, .12, t);
  float d = r - wide;
  if (fine) d += .34 * (noise(p * vec3(4.2, 7., 4.2) + seed) - .5) + .16 * (noise(p * vec3(12., 17., 12.)) - .5);
  return min(d * .38, rod(p - vec3(0, h * .45, 0), h * .012 + .05, h * .45));
}

void map(vec3 p) {
  gBest = 1e4; gKind = 0.; gSeed = 0.; gP = p;
  if (part(0) && p.z > 190.) keep((p.y - mountains(p.xz)) * .42, p, 0., 0.);
  if (part(0) && p.z <= 190.) gBest = min(gBest, 192. - p.z);
  if (part(1) && p.z > 66. && p.z < 205.) {
    float ground = hills(p.xz);
    keep((p.y - ground) * .6, p, 1., 0.);
    if (p.y - ground < 12.) {
      vec2 cell = floor(p.xz / 4.4);
      vec2 at = (cell + .5 + .42 * (vec2(hash(cell), hash(cell + 7.7)) - .5)) * 4.4;
      float base = hills(at), seed = hash(cell + 3.3);
      vec2 edge = 2.2 - abs(p.xz - (cell + .5) * 4.4);
      gBest = min(gBest, max(min(edge.x, edge.y), 0.) + .35);
      if (base > .5 && seed > .16) keep(spruce(p - vec3(at.x, base - .4, at.y), 4.2 + 4.2 * seed, seed * 40., false), p, 2., seed);
    }
  } else if (part(1)) gBest = min(gBest, p.z <= 66. ? 67. - p.z : 1e4);
  if (part(2)) {
    float ground = shore(p.xz);
    keep((p.y - ground) * .6, p, 1., 1.);
    for (int i = min(0, uLayer); i < 15; i++) {
      float n = float(i), side = i < 8 ? -1. : 1.;
      float k = i < 8 ? n : n - 8.;
      vec2 at = side < 0. ? vec2(-14.5 - k * 2.75 - 2. * hash(n), 31. + 15. * hash(n + 4.)) : vec2(25.5 + k * 2.5 + 1.5 * hash(n), 36. + 11. * hash(n + 4.));
      float h = side < 0. ? 7.5 + 9. * hash(n + 11.) : 8. + 6. * hash(n + 11.);
      keep(spruce(p - vec3(at.x, shore(at) - .3, at.y), h, n * 3.7, true), p, 2., hash(n));
    }
    // The cabin, its chimney, and a jetty to the water
    vec3 q = p - vec3(20.8, 1.7, 33.);
    q.xz = turn(.42) * q.xz;
    float walls = box(q - vec3(0, 1.3, 0), vec3(2.5, 1.5, 1.9)) - .04 * abs(sin(q.y * 9.));
    float gable = max(box(q - vec3(0, 3.1, 0), vec3(2.42, 1.4, 1.85)), dot(vec2(abs(q.x), q.y - 4.7), normalize(vec2(1., 1.45))));
    float roof = abs(dot(vec2(abs(q.x), q.y - 4.95), normalize(vec2(1., 1.45)))) - .13;
    roof = max(roof, max(box(q.xz, vec2(3.25, 2.5)), 2.1 - q.y));
    keep(min(walls, gable), q, 3., 0.);
    keep(roof, q, 4., 0.);
    keep(box(q - vec3(1.3, 4.7, .5), vec3(.32, 1.2, .32)), q, 4., 1.);
    vec3 j = p - vec3(14.2, .62, 30.);
    j.xz = turn(.16) * j.xz;
    float deck = box(j, vec3(4.2, .08, .62));
    vec3 post = j; post.x = mod(j.x + 1., 2.) - 1.; post.z = abs(j.z) - .58;
    deck = min(deck, max(rod(post + vec3(0, .5, 0), .09, .9), abs(j.x) - 4.3));
    keep(deck, j, 5., 0.);
    vec3 lamp = j - vec3(-4., .9, .55);
    keep(min(rod(lamp, .05, .9), box(lamp - vec3(0, 1., 0), vec3(.16, .2, .16))), lamp, 6., 0.);
  }
  if (part(3)) { // Beside us: two old spruces and the rocks they stand on
    keep(spruce(p - vec3(-12.9, -3.2, 16.5), 12.2, 4., true), p, 2., .2);
    keep(spruce(p - vec3(-17.2, -3., 21.), 20., 14., true), p, 2., .5);
    keep(spruce(p - vec3(16.0, -4.2, 18.4), 9.4, 24., true), p, 2., .3);
    float rock = length((p - vec3(-9.6, -1.6, 13.4)) * vec3(.62, 1., .8)) - 2.3 - 1.1 * (noise(p * .9) - .5) - .3 * noise(p * 3.);
    rock = min(rock, length((p - vec3(10.9, -1.9, 13.6)) * vec3(.6, 1., .8)) - 2.2 - 1.2 * (noise(p * .8 + 5.) - .5) - .3 * noise(p * 3.));
    keep(rock * .6, p, 7., 0.);
  }
}
float dist(vec3 p) { map(p); return gBest; }
float march(vec3 ro, vec3 rd, float from, float to, int steps) {
  float t = from;
  for (int i = min(0, uLayer); i < steps; i++) {
    float d = dist(ro + rd * t);
    if (d < .0006 * t) return t;
    t += d * .85;
    if (t > to || (rd.y > 0. && ro.y + rd.y * t > 190.)) break;
  }
  return -1.;
}

/** Curtains of light, gathered along their folds and combed upward. Returned as color and strength. */
vec4 aurora(vec2 s) {
  vec4 sum = vec4(0);
  for (int k = min(0, uLayer); k < 3; k++) {
    float n = float(k);
    float x = s.x * (1. + .22 * n) + n * 3.1;
    float foot = .30 + .13 * n + .16 * sin(x * 1.7 + n * 2.) + .13 * (noise(vec2(x * 1.9, n * 5.)) - .5) + .05 * sin(x * 5.1 + n);
    float up = s.y - foot;
    float rays = .40 + .60 * noise(vec2(x * 15., n * 9.)) * (.6 + .7 * noise(vec2(x * 46., n)));
    float band = smoothstep(.12, .62, noise(vec2(x * .95 + 1.3, n * 4. + .5)) + .16 * smoothstep(.5, 1.1, abs(s.x)));
    float height = .34 + .34 * noise(vec2(x * 1.4, n + 20.));
    float body = smoothstep(-.035, .05, up) * exp(-max(up, 0.) / height * 2.1);
    float v = body * rays * band * (.95 - .2 * n);
    vec3 tint = mix(vec3(.30, .95, .62), vec3(.20, .62, .78), smoothstep(0., .34, up));
    tint = mix(tint, vec3(.52, .36, .80), smoothstep(.2, .72, up));
    sum += vec4(tint * v, v);
  }
  return sum;
}

vec3 sky(vec3 rd, bool stars) {
  vec2 s = rd.xy / max(.15, rd.z) * F;
  vec3 c;
  float moon = length(s - MOON.xy);
  if (uTone == 0) {
    c = mix(vec3(.115, .205, .235), vec3(.036, .078, .125), smoothstep(0., .8, s.y));
    c = mix(c, vec3(.014, .026, .058), smoothstep(.55, 1.5, s.y));
    // The Milky Way leans across the lake
    float across = dot(s - vec2(-.15, .9), normalize(vec2(.62, -.78)));
    float along = dot(s, normalize(vec2(.78, .62)));
    float cloud = fbm(vec2(along * 2.2, across * 3.4) + 3.);
    float way = exp(-across * across * 13.) * (.35 + 1.1 * cloud);
    float dust = smoothstep(.45, .78, fbm(vec2(along * 3.1 + 8., across * 8.))) * exp(-across * across * 60.);
    c += vec3(.105, .125, .175) * way * (1. - .75 * dust) * smoothstep(.0, .5, s.y);
    c += vec3(.16, .20, .23) * exp(-moon * 3.4) + vec3(.28, .30, .30) * exp(-moon * 11.);
    if (stars) {
      for (int k = 0; k < 3; k++) {
        float size = 90. + 70. * float(k);
        vec2 g = s * size, i = floor(g);
        float h = hash(i + float(k) * 31.);
        float bright = step(1. - .020 - .05 * way, h) * fract(h * 917.);
        vec2 at = i + .5 + .5 * (vec2(hash(i + 3.1), hash(i + 5.7)) - .5);
        c += mix(vec3(.75, .85, 1.), vec3(1., .88, .72), fract(h * 331.)) * bright * bright * smoothstep(.42, .0, length(g - at)) * smoothstep(.02, .4, s.y) * (.9 - .2 * float(k));
      }
      float face = smoothstep(.0625, .059, moon);
      float seas = .80 + .32 * fbm((s - MOON.xy) * 34. + 4.);
      c = mix(c, vec3(.94, .93, .86) * seas, face);
    }
    if (uPass == 2) { vec4 a = aurora(s); c += a.rgb * .62; }
  } else {
    c = mix(vec3(.905, .875, .81), vec3(.80, .81, .785), smoothstep(0., 1.4, s.y));
    float veil = fbm(vec2(s.x * 1.2 + 3., s.y * 3.));
    c = mix(c, vec3(.74, .76, .745), smoothstep(.45, .85, veil) * .42);
    c += vec3(.07, .06, .04) * exp(-moon * 4.);
    if (stars) c = mix(c, vec3(.975, .955, .90), smoothstep(.0625, .059, moon));
    if (uPass == 2) { vec4 a = aurora(s); c = mix(c, vec3(.56, .68, .62), clamp(a.a * .5, 0., 1.)); }
  }
  return c;
}

vec3 through(vec3 c, vec3 ro, vec3 rd, float t) {
  vec3 p = ro + rd * t;
  float low = exp(-max(p.y, 0.) / 17.);
  float amount = 1. - exp(-t * (.0012 + .0046 * low));
  vec3 air = uTone == 0 ? mix(vec3(.085, .165, .195), vec3(.14, .20, .22), exp(-length(rd.xy / rd.z * F - MOON.xy) * 1.2)) : vec3(.87, .85, .795);
  return mix(c, air, clamp(amount, 0., 1.));
}

vec3 shade(vec3 ro, vec3 rd, float t, bool rough, out vec4 lit) {
  vec3 p = ro + rd * t, n = vec3(0);
  float e = .0011 * t + .004;
  for (int i = min(0, uLayer); i < 4; i++) {
    vec3 k = .5773 * (2. * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.);
    n += k * dist(p + k * e);
  }
  n = normalize(n);
  float ao = 1.;
  if (!rough && t < 190.) { ao = 0.; for (int i = 1; i < 5; i++) { float h = float(i) * .34; ao += clamp(dist(p + n * h) / h * 1.5, 0., 1.) * .25; } }
  map(p);
  vec3 q = gP; float kind = gKind, seed = gSeed;
  vec3 toMoon = normalize(MOON);
  // Behind us the sky itself gives light. Snow keeps it; trees swallow it.
  float above = .5 + .5 * n.y, moon = clamp(dot(n, normalize(toMoon + vec3(-.1, .55, -1.35))), 0., 1.);
  float behind = pow(clamp(1. + dot(n, rd), 0., 1.), 2.) * clamp(dot(n, toMoon) + .35, 0., 1.);
  vec3 c = vec3(.05); float snow = 0.;
  lit = vec4(0);
  if (kind < .5) {
    float steep = n.y + .30 * (fbm(p.xz * .06) - .5);
    snow = smoothstep(.44, .64, steep + p.y * .0012 - .06);
    c = mix(vec3(.16, .17, .19) * (.6 + .8 * fbm(p * .09)), vec3(.80, .86, .95), snow);
    float shadow = march(p + n * 2., normalize(toMoon + vec3(-.1, .55, -1.35)), 3., 110., 26);
    if (shadow > 0.) moon *= .25;
  } else if (kind < 1.5) {
    snow = smoothstep(.55, .82, n.y + .25 * (noise(p.xz * 1.4) - .5)) * smoothstep(.1, 1., p.y);
    c = mix(vec3(.11, .105, .095) * (.6 + .7 * noise(p * 3.)), vec3(.70, .78, .88), snow);
  } else if (kind < 2.5) {
    snow = smoothstep(.50, .86, n.y + .42 * (noise(p * (seed > 0. && t < 60. ? 3.6 : 1.4)) - .5));
    c = mix(vec3(.045, .078, .066) * (.65 + .7 * noise(p * 5.)), vec3(.60, .70, .80), snow * .62);
  } else if (kind < 3.5) {
    c = vec3(.20, .135, .085) * (.65 + .5 * noise(vec3(q.x * .8, q.y * 14., q.z * .8)));
    vec2 w = vec2(abs(q.x) - 1.25, q.y - 1.45);
    float pane = q.z < -1.6 ? box(w, vec2(.46, .56)) : box(vec2(q.z, w.y), vec2(.5, .56));
    if (pane < 0. && abs(n.y) < .5) {
      vec2 m = q.z < -1.6 ? w : vec2(q.z, w.y);
      float bars = max(smoothstep(.07, .03, abs(m.x)), smoothstep(.07, .03, abs(m.y)));
      lit = vec4(1, .5, 1. - .85 * bars, 1);
      c = vec3(1.02, .46, .13) * (1. - .8 * bars) * (.8 + .3 * noise(m * 5.));
      if (uTone == 1) c = vec3(.72, .42, .14) * (1. - .6 * bars);
    } else c += (uTone == 0 ? vec3(.30, .15, .05) : vec3(0)) * exp(-max(pane, 0.) * 3.4);
  } else if (kind < 4.5) {
    snow = seed < .5 ? smoothstep(.3, .6, n.y) : smoothstep(.8, .9, n.y);
    c = mix(vec3(.10, .085, .07), vec3(.74, .82, .92), snow);
  } else if (kind < 5.5) c = mix(vec3(.16, .13, .10), vec3(.6, .68, .78), smoothstep(.8, .95, n.y) * .55 * noise(p * 3.));
  else if (kind < 6.5) { c = vec3(.06); if (q.y > .8) { lit = vec4(1, .9, 1, 1); c = uTone == 0 ? vec3(1.06, .50, .16) : vec3(.72, .42, .14); } }
  else { snow = smoothstep(.45, .75, n.y + .3 * (noise(p * 2.) - .5)); c = mix(vec3(.10, .11, .12) * (.5 + fbm(p * 1.2)), vec3(.62, .70, .80), snow); }
  if (lit.x < .5) {
    if (uTone == 0) {
      vec3 light = vec3(.13, .255, .285) * above * 1.05 + vec3(.46, .56, .64) * moon * .98;
      c = c * light * mix(.45, 1., ao);
      c += vec3(.22, .28, .32) * behind * .30 * (kind < .5 ? .4 : 1.);
      // The cabin warms the snow in front of it
      float near = length(p - vec3(19.4, 2., 30.4));
      if (uLayer != 0) c += (.12 + snow) * vec3(.62, .31, .10) * exp(-near * .42) * (.4 + .6 * clamp(dot(n, normalize(vec3(19.4, 3., 31.) - p)), 0., 1.));
    } else {
      float ink = dot(c * (above * .75 + moon * .6) * mix(.4, 1., ao), vec3(.3, .45, .25));
      c = mix(vec3(.19, .215, .22), vec3(.93, .915, .865), smoothstep(.0, .62, ink * 1.12));
    }
  }
  return c;
}

float ripple(vec2 p) { return noise(vec2(p.x * .22, p.y * .9)) * .6 + noise(vec2(p.x * .7 + 3., p.y * 2.4)) * .26 + noise(vec2(p.x * 2., p.y * 6.)) * .09; }

void main() {
  vec2 at = (uOrigin.xy + vec2(gl_FragCoord.x - .5, gl_FragCoord.y - .5) + uJitter) / uScale;
  vec2 q = vec2(at.x - 900., 500. - at.y) / 500.;
  vec3 rd = normalize(vec3(q.x, q.y - RISE, F));
  if (uLayer == 7) { // The curtains alone
    vec4 a = aurora(q - vec2(0, RISE));
    float most = max(max(a.r, a.g), max(a.b, .001));
    color = vec4(a.rgb / most, clamp(most * .86, 0., 1.));
    return;
  }
  if (uLayer == 8) {
    vec3 c = sky(rd, true);
    if (rd.y < -.0005) {
      float t = -EYE.y / rd.y;
      vec3 p = EYE + rd * t;
      vec2 e = vec2(.06 + t * .003, 0);
      vec2 slope = vec2(ripple(p.xz + e.xy) - ripple(p.xz - e.xy), ripple(p.xz + e.yx) - ripple(p.xz - e.yx)) / (2. * e.x);
      float calm = 1. / (1. + t * .02);
      vec3 n = normalize(vec3(-slope.x * .018 * calm, 1., -slope.y * .040 * calm));
      vec3 r = reflect(rd, n); r.y = abs(r.y);
      vec3 mirror = sky(r, false);
      vec4 lit;
      float hit = march(p + vec3(0, .03, 0), r, .3, 900., 200);
      if (hit > 0.) { mirror = shade(p, r, hit, true, lit); if (lit.x < .5) mirror = through(mirror, p, r, hit + t); }
      else {
        vec2 s = r.xy / r.z * F - MOON.xy; // A long path of moonlight
        mirror += (uTone == 0 ? vec3(.62, .64, .60) : vec3(.07, .06, .04)) * exp(-abs(s.x) * 9.) * exp(-abs(s.y) * 2.6);
      }
      float fresnel = .22 + .78 * pow(1. - max(dot(-rd, n), 0.), 3.);
      c = mix(uTone == 0 ? vec3(.010, .026, .040) : vec3(.70, .71, .68), mirror, fresnel * .88);
      c = mix(c, through(c, EYE, rd, t), .5);
    }
    color = vec4(pow(clamp(c, 0., 1.), vec3(uTone == 0 ? .84 : 1.)), 1);
    return;
  }
  float t = march(EYE, rd, 3., 900., 420);
  if (t < 0. || (rd.y < 0. && t > -EYE.y / rd.y)) { color = vec4(0); return; }
  vec4 lit;
  vec3 c = shade(EYE, rd, t, false, lit);
  if (uPass == 1) { color = lit.x > .5 ? vec4(lit.z, lit.y, t / 900., 1) : vec4(0, 0, 0, 1); return; }
  if (lit.x < .5) c = through(c, EYE, rd, t);
  color = vec4(pow(clamp(c, 0., 1.), vec3(uTone == 0 ? .84 : 1.)), 1);
}
