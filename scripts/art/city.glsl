
// The Forgotten City: towers standing in still water, with the last light behind them.
const float F = 2.2, RISE = -.24;
const vec3 EYE = vec3(0, 6.5, 0);
const vec3 LAMP = vec3(17.6, 6.7, 24.2);
vec3 gP; vec2 gHalf; float gSeed, gKind; // The building nearest to the last point
float gBest, gRoof; // and the height of its walls

bool part(int layer) { return uLayer >= 8 ? layer < 3 || uLayer == 9 : uLayer == layer; }

void keep(float d, vec3 p, vec2 halfSize, float seed, float kind) {
  if (d < gBest) { gBest = d; gP = p; gHalf = halfSize; gSeed = seed; gKind = kind; }
}

/** Kinds: 0 flat with battlements, 1 dome, 2 spire, 3 ruined top, 4 open belfry under a spire. */
void house(vec3 p, vec2 b, float h, float seed, float kind) {
  float tall = h + 7.4 + min(b.x, b.y) * 4.3;
  float reach = box(p - vec3(0, tall * .5, 0), vec3(b.x + 1.5, tall * .5, b.y + 1.5));
  if (reach > 6.) { if (reach < gBest) { gBest = reach; } return; }
  vec3 q = p;
  float taper = 1. - .05 * clamp(p.y / h, 0., 1.);
  q.xz /= taper;
  float d = box(q - vec3(0, h * .5, 0), vec3(b.x, h * .5, b.y));
  // Corner piers and string courses
  vec2 c = abs(q.xz) - b;
  d = min(d, max(box(c, vec2(.42)) - .05, p.y - h * .93));
  float storey = 5.2;
  float k = clamp(round(p.y / storey), 1., floor(h / storey));
  d = min(d, box(q - vec3(0, k * storey, 0), vec3(b.x + .28, .16, b.y + .28)) - .05);
  if (kind < .5) {
    float top = box(q - vec3(0, h + .3, 0), vec3(b.x + .7, .5, b.y + .7));
    vec3 m = q - vec3(0, h + 1.3, 0);
    m.xz = mod(m.xz + .9, 1.8) - .9;
    float teeth = max(box(m, vec3(.5, .7, .5)), box(q.xz, b + .65));
    teeth = max(teeth, -box(q.xz, b + .05));
    d = min(d, min(top, teeth));
  } else if (kind < 1.5) {
    float r = min(b.x, b.y);
    d = min(d, rod(q - vec3(0, h + r * .28, 0), r * .86, r * .34));
    d = min(d, rod(q - vec3(0, h + r * .66, 0), r * .94, r * .06));
    vec3 o = q - vec3(0, h + r * .7, 0);
    o.y *= .84;
    float rib = .035 * r * pow(abs(cos(atan(o.z, o.x) * 8.)), 12.);
    float shell = length(o) - r * .84 - rib;
    float hole = length(o - r * vec3(hash(seed) - .5, .62, -.72)) - r * (.28 + .1 * noise(o * 1.7));
    if (hash(seed + 3.) > .45) shell = max(shell, -hole);
    d = min(d, max(shell, -o.y));
    d = min(d, rod(q - vec3(0, h + r * 1.86, 0), r * .11, r * .24));
    d = min(d, length(q - vec3(0, h + r * 2.2, 0)) - r * .13);
  } else if (kind < 2.5) {
    float r = min(b.x, b.y);
    float y = q.y - h;
    float w = r * 1.08 * (1. - y / (r * 3.6));
    float ang = atan(q.z, q.x);
    float oct = length(q.xz) * cos(mod(ang + .3927, .7854) - .3927);
    d = min(d, max((oct - w) * .93, max(-y, y - r * 3.6)));
    d = min(d, box(q - vec3(0, h + .1, 0), vec3(r * 1.12, .35, r * 1.12)));
  } else if (kind < 3.5) {
    float cut = h * (.8 + .1 * sin(seed * 9.)) - 7. * (noise(p.xz * .23 + seed * 7.) - .42) - 1.6 * noise(p.xz * 1.3 + seed) + p.x * .28 * sin(seed * 5.);
    d = max(d, p.y - cut);
    d = max(d, -box(q - vec3(0, h * .5 + 3., 0), vec3(b.x - .9, h * .5, b.y - .9)));
  } else {
    float r = min(b.x, b.y);
    vec3 o = q - vec3(0, h, 0);
    float room = box(o - vec3(0, 3.1, 0), vec3(r * .96, 3.1, r * .96));
    room = max(room, -arch(vec2(o.x, o.y - .9), r * .52, 2.6));
    room = max(room, -arch(vec2(o.z, o.y - .9), r * .52, 2.6));
    d = min(d, room);
    d = min(d, box(o - vec3(0, 6.5, 0), vec3(r * 1.14, .3, r * 1.14)));
    float y = o.y - 6.8, w = r * (1. - y / (r * 4.2));
    float oct = length(o.xz) * cos(mod(atan(o.z, o.x) + .3927, .7854) - .3927);
    d = min(d, max((oct - w) * .95, max(-y, y - r * 4.2)));
  }
  if (d < gBest) gRoof = h;
  keep(d, q, b, seed, kind);
}

/** Two tiers of arches carrying a road nobody uses. It has fallen in the middle. */
void aqueduct(vec3 p) {
  float h = 27.;
  float slab = box(p - vec3(0, h * .5, 0), vec3(150., h * .5, 2.6));
  if (slab > 5.) { gBest = min(gBest, slab); return; }
  float x = mod(p.x + 5.5, 11.) - 5.5;
  float d = max(slab, -arch(vec2(x, p.y + 1.), 4., 12.5));
  d = max(d, -arch(vec2(mod(p.x + 2.75, 5.5) - 2.75, p.y - 18.6), 1.8, 3.4));
  d = min(d, box(p - vec3(0, 17.7, 0), vec3(150., .35, 3.1)));
  d = min(d, box(p - vec3(0, h, 0), vec3(150., .4, 3.1)));
  float gap = 20. + 5. * noise(vec2(p.y * .35, 3.)) + 1.8 * noise(p.yz * 1.1) - p.y * .28;
  d = max(d, gap - abs(p.x + 3.));
  keep(d * 1.2, vec3(x, p.y, p.z), vec2(5.5, 2.6), 77., 9.);
}

/** Bushes and small trees that have taken root on the stones. */
void leaves(vec3 p, float r, float seed) {
  float d = length(p * vec3(1., 1.25, 1.)) - r * 1.5;
  if (d > 2.) { if (d < gBest) gBest = d; return; }
  // Boughs, then sprays, then leaves with the air showing between them
  d = length(p * vec3(.82, 1.3, 1.)) - r * (.30 + 1.1 * noise(p * 1.5 / r * .8 + seed));
  d -= .62 * (noise(p * 3.4 + seed) - .5) + .52 * (noise(p * 9.) - .42) + .22 * (noise(p * 21.) - .5);
  keep(d * .42, p, vec2(r), seed, 6.);
}

void map(vec3 p) {
  gBest = 1e4; gSeed = 0.; gKind = 8.; gP = p; gHalf = vec2(1);
  float wear = .10 * (noise(p * 1.1) - .5) + .05 * (noise(p * 3.7) - .5);
  if (uLayer == 3 || uLayer >= 8) { // Beside us: a small quay with its lamp, and a boat nobody has untied
    vec3 q = p - vec3(19.6, 0, 25.);
    float quay = box(q - vec3(0, .9, 0), vec3(5.4, 1.75, 3.));
    quay = min(quay, box(q - vec3(0, 2.72, 0), vec3(5.65, .16, 3.22)) - .05);
    for (int i = min(0, uLayer); i < 3; i++) quay = min(quay, box(q - vec3(-5.9 - .62 * float(i), 1.45 - .62 * float(i), -.9), vec3(.42, .62, 1.5)));
    quay += .10 * (noise(q * 1.7) - .5);
    keep(quay, q, vec2(5.4, 3.), 9.1, 9.);
    q = p - LAMP;
    float post = rod(q + vec3(0, 1.9, 0), .095, 1.5);
    post = min(post, rod(q + vec3(0, 3.4, 0), .19, .16));
    post = min(post, rod(q + vec3(0, .56, 0), .26, .05));
    post = min(post, box(q, vec3(.27, .42, .27)));
    post = min(post, max(length(q.xz) - (.92 - q.y) * .72, max(.42 - q.y, q.y - .95)));
    keep(post, q, vec2(.27), 6., 7.);
    leaves(p - vec3(23.2, 3.5, 24.), 1.05, 5.);
    leaves(p - vec3(16.4, 1.0, 21.8), .62, 2.);

    q = p - vec3(-19.4, .12, 31.);
    q.xz = turn(-.34) * q.xz;
    q.xy = turn(.02) * q.xy;
    float l = abs(q.x) / 3.5, side = 1.02 * sqrt(max(0., 1. - l * l * l)), top = .62 + .62 * l * l * l;
    float hull = max(max(abs(q.z) - side * (.62 + .46 * clamp(q.y, -.4, 1.)), q.y - top), max(-q.y - .5, abs(q.x) - 3.5));
    float inside = max(abs(q.z) - side * (.62 + .46 * clamp(q.y, -.4, 1.)) + .11, .02 - q.y);
    hull = max(hull, -inside);
    hull = min(hull, max(box(vec3(abs(q.x) - 1.2, q.y - .42, q.z), vec3(.22, .05, .9)), abs(q.z) - side * .8));
    keep(hull * .7, q, vec2(1), 3., 10.);
    vec3 o = q - vec3(2.75, 2.15, 0);
    float mast = min(rod(o + vec3(0, .95, 0), .05, 1.2), box(o, vec3(.17, .24, .17)));
    mast = min(mast, max(length(o.xz) - (.56 - o.y) * .7, max(.24 - o.y, o.y - .58)));
    keep(mast, o * vec3(1.5, 1.7, 1.5), vec2(.27), 6., 7.);
  }
  if (part(2)) {
    house(p - vec3(-57., -3., 79.), vec2(7., 6.5), 21., 1.7, 1.);
    house(p - vec3(-66., -3., 101.), vec2(4.4, 4.4), 37., 12.3, 4.);
    house(p - vec3(-44.2, -3., 73.), vec2(4.6, 5.), 14., 2.2, 3.);
    house(p - vec3(-45.4, -3., 88.), vec2(3.1, 3.1), 26., 22.6, 4.);
    house(p - vec3(-33.6, -3., 80.), vec2(4.2, 4.2), 10.5, 7.4, 0.);
    house(p - vec3(59., -3., 80.), vec2(5.6, 5.6), 30., 25.1, 3.);
    house(p - vec3(68.5, -3., 96.), vec2(5., 5.), 36., 8.8, 2.);
    house(p - vec3(53.5, -3., 97.), vec2(6.6, 6.), 27., 5.4, 1.);
    house(p - vec3(40.6, -3., 76.), vec2(3.1, 3.1), 20.5, 3.1, 4.);
    house(p - vec3(48.4, -3., 72.), vec2(4.4, 4.), 10.5, 6.2, 0.);
    house(p - vec3(33.8, -3., 86.), vec2(4., 4.4), 13., 14.2, 3.);
    leaves(p - vec3(-46.8, 10.9, 70.4), 1.7, 11.);
    leaves(p - vec3(-33.4, 9.4, 78.), 2.3, 6.);
    leaves(p - vec3(-50., 1.0, 70.), 2.1, 7.);
    leaves(p - vec3(48.8, 9.2, 70.4), 2.6, 4.);
    leaves(p - vec3(55.4, 1.0, 73.), 2.3, 9.);
    leaves(p - vec3(33.6, 8.4, 82.6), 2.1, 2.5);
  }
  if (part(1)) {
    aqueduct((p - vec3(0, -2., 126.)) / 1.32);
    for (int i = 0; i < 14; i++) {
      float n = float(i), side = i % 2 == 0 ? -1. : 1.;
      vec3 at = vec3(side * (40. + n * 8.2 + 9. * hash(n)), -3., 146. + 34. * hash(n + 20.));
      float s = 4. + 2.6 * hash(n + 40.);
      house(p - at, vec2(s, s * (.8 + .4 * hash(n + 9.))), 26. + 27. * hash(n + 60.) + n * .9, n + 30.5, floor(hash(n + 80.) * 4.99));
    }
  }
  if (part(0)) {
    // The citadel, far up the water
    vec3 q = p - vec3(6., -3., 236.);
    house(q, vec2(19., 19.), 46., 50.2, 1.);
    house(q - vec3(-29., 0, 4.), vec2(6.5, 6.5), 58., 51.3, 2.);
    house(q - vec3(29., 0, 4.), vec2(6.5, 6.5), 52., 52.4, 4.);
    house(q - vec3(-50., 0, 10.), vec2(13., 9.), 33., 53.1, 3.);
    house(q - vec3(52., 0, 12.), vec2(12., 9.), 36., 54.9, 0.);
    for (int i = 0; i < 18; i++) {
      float n = float(i), side = i % 2 == 0 ? -1. : 1.;
      vec3 at = vec3(side * (74. + n * 9. + 9. * hash(n + 100.)), -3., 205. + 60. * hash(n + 120.));
      float s = 6. + 5. * hash(n + 140.);
      house(p - at, vec2(s, s), 34. + 46. * hash(n + 160.) , n + 101.5, floor(hash(n + 180.) * 4.99));
    }
  }
  gBest += wear;
}

float dist(vec3 p) { map(p); return gBest; }

float march(vec3 ro, vec3 rd, float from, float to, int steps) {
  float t = from;
  for (int i = 0; i < steps; i++) {
    float d = dist(ro + rd * t);
    if (d < .0007 * t) return t;
    t += d * .66;
    if (t > to) break;
  }
  return -1.;
}

vec3 sky(vec3 rd) {
  float y = rd.y / max(.2, rd.z) * F;
  float x = rd.x / max(.2, rd.z) * F;
  float glow = (.62 * exp(-pow(abs(x + .02) / 1.1, 2.)) + .44 * exp(-pow(abs(x) / 2.6, 2.))) ;
  float cloud = fbm(vec2(x * 1.1 + 4., y * 3.6 + x * .5));
  float wisps = smoothstep(.42, .82, cloud) * smoothstep(-.05, .5, y);
  vec3 c;
  if (uTone == 0) {
    c = mix(vec3(.34, .345, .31), vec3(.10, .205, .225), smoothstep(-.05, .6, y));
    c = mix(c, vec3(.026, .066, .105), smoothstep(.4, 1.35, y));
    c += vec3(1.02, .50, .17) * glow * exp(-max(y, 0.) * 3.5);
    c += vec3(.46, .17, .16) * glow * exp(-max(y - .04, 0.) * 1.25) * .74;
    c = mix(c, c * 1.3 + vec3(.10, .065, .045) * (glow + .22), wisps * .55);
  } else {
    c = mix(vec3(.93, .875, .78), vec3(.83, .815, .76), smoothstep(0., 1.2, y));
    c += vec3(.07, .045, .0) * glow * exp(-max(y, 0.) * 3.);
    c = mix(c, vec3(.77, .755, .70), wisps * .5);
  }
  return c;
}

/** Air: the farther, the more a thing takes the color of the light behind it. Low air is thicker. */
vec3 through(vec3 c, vec3 ro, vec3 rd, float t) {
  vec3 p = ro + rd * t;
  float low = exp(-max(p.y, 0.) / 26.);
  float amount = 1. - exp(-t * (.0021 + .0062 * low));
  vec3 air = sky(normalize(vec3(rd.x, max(rd.y * .5, .0) + .012, rd.z)));
  if (uTone == 0) air = mix(air, vec3(.13, .185, .185), .42);
  return mix(c, air, clamp(amount, 0., 1.));
}

vec4 windows(vec3 n) {
  // Their place on the wall: across, up, and whether someone still lives there
  if (gKind > 5.5 || gP.y < 5.2) return vec4(0);
  bool side = abs(n.x) > abs(n.z);
  float u = side ? gP.z : gP.x, wide = side ? gHalf.y : gHalf.x;
  float count = max(1., floor(wide * 2. / 2.7));
  float cell = (wide * 2. - 1.6) / count;
  float i = floor((u + wide - .8) / cell);
  if (i < 0. || i >= count || abs(n.y) > .4) return vec4(0);
  float storey = 5.2, j = floor(gP.y / storey);
  vec2 q = vec2(u + wide - .8 - (i + .5) * cell, gP.y - j * storey - 1.35);
  float w = min(.58, cell * .27);
  float d = arch(q, w, 1.75);
  float id = hash(vec3(i + (side ? 20. : 0.) + (n.x + n.z > 0. ? 50. : 0.), j, gSeed));
  if (j * storey + 4.4 > gRoof || fract(id * 7.7) > (gSeed > 50. ? .46 : .84)) return vec4(0); // Some were never made, or were walled up
  return vec4(d, id, q.y, q.x / w);
}

vec3 shade(vec3 ro, vec3 rd, float t, bool rough, out vec4 lit) {
  vec3 p = ro + rd * t;
  vec2 e = vec2(.0009 * t + .004, 0);
  vec3 n = vec3(0);
  for (int i = min(0, uLayer); i < 4; i++) { // Four corners of a small pyramid
    vec3 k = .5773 * (2. * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.);
    n += k * dist(p + k * e.x);
  }
  n = normalize(n);
  float ao = 1.;
  if (!rough) { ao = 0.; for (int i = 1; i < 5; i++) { float h = float(i) * .42; ao += clamp(dist(p + n * h) / h, 0., 1.) * .25; } }
  map(p);
  vec4 win = windows(n);
  vec3 local = gP; float seed = gSeed, kind = gKind;
  bool walls = abs(n.y) < .5;
  float u = abs(n.x) > abs(n.z) ? local.z : local.x;
  // Stone: courses, single blocks, streaks of rain, moss where water rests
  float course = local.y / .62;
  vec2 block = vec2(u / 1.25 + .5 * mod(floor(course), 2.), course);
  float tone = .78 + .3 * hash(floor(block) + seed) ;
  vec2 f = abs(fract(block) - .5);
  float joint = smoothstep(.5, .455, f.x) * smoothstep(.5, .41, f.y);
  float far = smoothstep(40., 120., t);
  tone = mix(tone * mix(.72, 1., joint), .92, walls ? far : 1.);
  float stain = fbm(vec2(u * .9 + seed, local.y * .12)) ;
  float age = fbm(p * .55 + seed);
  vec3 stone = mix(vec3(.36, .33, .28), vec3(.50, .45, .37), age) * tone * (.6 + .8 * stain);
  if (kind > .5 && kind < 2.5 && local.y > 0. && !walls) stone = mix(stone, vec3(.24, .33, .30), .7);
  float moss = smoothstep(.42, .7, fbm(p * vec3(.8, .35, .8) + 9.) + .34 * max(n.y, 0.) - .012 * p.y + .05);
  stone = mix(stone, vec3(.115, .155, .085) * (.7 + noise(p * 5.)), moss * .82);
  bool leafy = kind > 5.5 && kind < 6.5;
  if (leafy) { stone = mix(vec3(.10, .15, .075), vec3(.27, .30, .12), noise(p * 4.3)) * (.6 + .7 * noise(p * 11.)); moss = 1.; }
  if (kind > 6.5 && kind < 7.5) stone = vec3(.07, .06, .05);
  if (kind > 9.5) { stone = vec3(.25, .17, .105) * (.55 + .7 * noise(vec3(local.x * .7, local.y * 9., local.z * 3.))) * mix(.55, 1., smoothstep(.0, .12, abs(fract(local.y * 4.) - .5))); moss = 0.; }

  lit = vec4(0);
  float emit = 0.;
  if (win.x != 0.) {
    float frame = smoothstep(.2, .12, abs(win.x - .06));
    stone = mix(stone, stone * 1.35, frame * (1. - far));
    if (win.x < 0.) {
      stone *= .10 + .12 * smoothstep(0., -.25, win.x) * 0.;
      ao *= .7;
      float bars = max(smoothstep(.10, .05, abs(win.w)), smoothstep(.06, .03, abs(win.z - 1.15)));
      emit = (1. - .85 * bars * (1. - far)) * smoothstep(0., -.07, win.x) * (.72 + .28 * smoothstep(2.4, .2, win.z));
      lit = vec4(1, win.y, emit, 1);
    }
  }
  if (kind > 6.5 && kind < 7.5 && box(local.xz, vec2(.3)) < .02 && abs(local.y) < .40) {
    float bar = max(smoothstep(.21, .24, min(abs(local.x), abs(local.z))), smoothstep(.05, .02, min(abs(local.x), abs(local.z))));
    emit = 1. - .9 * bar; lit = vec4(1, .999, emit, 1);
  }

  // Two lights: what is left of the day, low behind the city, and the cool open sky above us
  vec3 toGlow = normalize(vec3(-p.x * .9, 16., 190. - p.z * .2));
  float open = clamp(.55 + .45 * n.y, 0., 1.);
  float front = clamp(dot(n, normalize(vec3(.45 * sign(-p.x), .62, -.64))), 0., 1.);
  float back = clamp(dot(n, toGlow), 0., 1.);
  float rim = pow(clamp(1. + dot(n, rd), 0., 1.), 3.);
  vec3 c;
  if (uTone == 0) {
    c = stone * (vec3(.24, .43, .47) * open * .9 + vec3(.34, .50, .52) * front * 1.05) * ao;
    c += stone * vec3(2.9, 1.42, .56) * back * 1.25 * mix(ao, 1., .4);
    c += vec3(.55, .30, .13) * rim * .3 * back;
    if (leafy) c += vec3(.20, .15, .04) * back * .5;
    if (uLayer == 3) {
      vec3 to = LAMP - p; float r = length(to);
      c += stone * vec3(3.4, 1.75, .62) * (.25 + .75 * clamp(dot(n, to / r), 0., 1.)) / (1. + r * r * .55);
      to = vec3(-16.8, 2.3, 30.1) - p; r = length(to);
      c += stone * vec3(3.4, 1.75, .62) * (.25 + .75 * clamp(dot(n, to / r), 0., 1.)) / (1. + r * r * 1.1);
    }
  } else {
    // On paper the same city is a wash of ink
    float ink = dot(stone * (vec3(.75) * open + front * .55 + back * .9) * ao, vec3(.36, .42, .22));
    c = mix(vec3(.27, .245, .205), vec3(.86, .79, .67), smoothstep(.0, .62, ink * 1.25));
    c = mix(c, c * vec3(.86, .95, .84), moss * .5);
  }
  float damp = smoothstep(2.2, 0., p.y);
  c *= 1. - .42 * damp;
  return c;
}

float ripple(vec2 p) {
  float s = 0.;
  s += noise(vec2(p.x * .35, p.y * 1.1)) * .6;
  s += noise(vec2(p.x * .9 + 3., p.y * 2.7)) * .3;
  s += noise(vec2(p.x * 2.3, p.y * 6.)) * .12;
  return s;
}

/** The last pass over the picture: deeper shadows, clearer color. */
vec4 finish(vec3 c) {
  if (uTone == 1) return vec4(clamp(pow(clamp(c, 0., 1.), vec3(1.5)) * 1.12, 0., 1.), 1);
  c = pow(clamp(c, 0., 1.), vec3(.84));
  c = mix(vec3(dot(c, vec3(.3, .56, .14))), c, 1.26);
  return vec4(clamp(mix(c, c * c * (3. - 2. * c), .38) * 1.06, 0., 1.), 1);
}

void main() {
  vec2 at = (uOrigin.xy + vec2(gl_FragCoord.x - .5, gl_FragCoord.y - .5) + uJitter) / uScale;
  vec2 q = vec2(at.x - 900., 500. - at.y) / 500.;
  vec3 rd = normalize(vec3(q.x, q.y - RISE, F));
  if (uLayer == 8) { // Sky and water: everything that lies behind the city
    vec3 c = sky(rd);
    if (rd.y < -.0005) {
      float t = -EYE.y / rd.y;
      vec3 p = EYE + rd * t;
      float calm = 1. / (1. + t * .012);
      vec2 e = vec2(.06 + t * .002, 0);
      vec2 slope = vec2(ripple(p.xz + e.xy) - ripple(p.xz - e.xy), ripple(p.xz + e.yx) - ripple(p.xz - e.yx)) / (2. * e.x);
      vec3 n = normalize(vec3(-slope.x * .030 * calm, 1., -slope.y * .052 * calm));
      vec3 r = reflect(rd, n);
      r.y = abs(r.y);
      vec3 mirror = sky(r);
      float hit = -1.;
      // Only what stands in the city is mirrored
      hit = march(p + vec3(0, .02, 0), r, .3, 420., 130);
      vec4 lit;
      if (hit > 0.) {
        mirror = shade(p, r, hit, true, lit);
        mirror = through(mirror, p, r, hit + t * .6);
        if (uTone == 0 && lit.x > .5 && lit.y > .80) mirror += vec3(1., .56, .2) * lit.z * .75;
      }
      float fresnel = .16 + .84 * pow(1. - max(dot(-rd, n), 0.), 3.);
      vec3 deep = uTone == 0 ? vec3(.018, .048, .054) : vec3(.66, .64, .56);
      c = mix(deep, mirror, clamp(fresnel * (uTone == 0 ? .86 : .8), 0., 1.));
      c = mix(c, through(c, EYE, rd, t), .55);
    }
    color = finish(c);
    return;
  }
  float t = march(EYE, rd, 3., 420., 360);
  if (t < 0. || (rd.y < 0. && t > -EYE.y / rd.y)) { color = vec4(0); return; }
  vec4 lit;
  vec3 c = shade(EYE, rd, t, false, lit);
  if (uPass == 1) { // Where the windows are, and which one is which
    color = lit.x > .5 ? vec4(lit.z, lit.y, t / 420., 1) : vec4(0, 0, 0, 1);
    return;
  }
  c = through(c, EYE, rd, t);
  color = finish(c);
}
