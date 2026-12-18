// The living globe of Veyra, and its flat atlas twin. Plain three.js: one sphere (or
// plane) with a custom shader that reads a region-id texture, so every region can be
// tinted, outlined and highlighted on the GPU without any region geometry.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeLocator, type GameMap } from '../../shared/mapgen.ts';
import type { Unit } from '../../shared/engine.ts';
import { latLonToVec, noisePerm } from '../../shared/rng.ts';
import { paintBase } from './paint.ts';

export interface Arrow { kind: 'move' | 'support' | 'convoy' | 'hold'; from: number; to: number; via?: number; color: string; failed?: boolean; faint?: boolean }
export interface NationColor { id: number; color: string; name?: string; status?: string }

const baseCache = new Map<string, { rgba: Uint8Array; dist: Float32Array }>();
const S = 64; // state texture side: 4096 regions max

const vert = /* glsl */ `
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPosW;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosW = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
// The fragment shader rebuilds the exact region under every pixel instead of trusting the
// 2048x1024 id raster: it warps the point with the same Perlin noise as shared/mapgen.ts and
// picks the nearest Voronoi seed among the raster's 3x3 neighbourhood. Borders become
// distance fields, so they stay crisp and one pixel wide at any zoom.
const frag = /* glsl */ `
  precision highp float; precision highp int;
  out highp vec4 fragColor;
  uniform sampler2D uId; uniform sampler2D uBase; uniform sampler2D uState; uniform sampler2D uHi; uniform sampler2D uInfo;
  uniform highp sampler2D uSeeds; uniform sampler2D uPerm; uniform sampler2D uDist;
  uniform vec2 uSize; uniform vec3 uSun; uniform float uFlat; uniform float uTime; uniform float uDetail; uniform float uAnyHi;
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPosW;

  const vec3 G[16] = vec3[16](vec3(1,1,0), vec3(-1,1,0), vec3(1,-1,0), vec3(-1,-1,0), vec3(1,0,1), vec3(-1,0,1), vec3(1,0,-1), vec3(-1,0,-1),
    vec3(0,1,1), vec3(0,-1,1), vec3(0,1,-1), vec3(0,-1,-1), vec3(1,1,0), vec3(0,-1,1), vec3(-1,1,0), vec3(0,-1,-1));
  int P(int t, int i) { return int(texelFetch(uPerm, ivec2(i, t), 0).r * 255.0 + 0.5); }
  float gr(int h, vec3 p) { return dot(G[h & 15], p); }
  float noise3(int t, vec3 p) {
    vec3 F = floor(p); vec3 f = p - F;
    ivec3 I = ivec3(F) & 255;
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    int A = P(t, I.x) + I.y, AA = P(t, A) + I.z, AB = P(t, A + 1) + I.z;
    int B = P(t, I.x + 1) + I.y, BA = P(t, B) + I.z, BB = P(t, B + 1) + I.z;
    return mix(
      mix(mix(gr(P(t, AA), f), gr(P(t, BA), f - vec3(1, 0, 0)), u.x), mix(gr(P(t, AB), f - vec3(0, 1, 0)), gr(P(t, BB), f - vec3(1, 1, 0)), u.x), u.y),
      mix(mix(gr(P(t, AA + 1), f - vec3(0, 0, 1)), gr(P(t, BA + 1), f - vec3(1, 0, 1)), u.x), mix(gr(P(t, AB + 1), f - vec3(0, 1, 1)), gr(P(t, BB + 1), f - vec3(1, 1, 1)), u.x), u.y),
      u.z);
  }
  vec3 warp(vec3 v) {
    const float W1 = 0.055, F1 = 3.2, W2 = 0.018, F2 = 11.0;
    vec3 w = v + vec3(
      W1 * noise3(0, v * F1) + W2 * noise3(0, v * F2 + vec3(7, 0, 0)),
      W1 * noise3(1, v * F1) + W2 * noise3(1, v * F2 + vec3(0, 7, 0)),
      W1 * noise3(2, v * F1) + W2 * noise3(2, v * F2 + vec3(0, 0, 7)));
    return normalize(w);
  }
  int rawId(ivec2 t) { vec4 c = texelFetch(uId, t, 0); return int(c.r * 255.0 + 0.5) + int(c.g * 255.0 + 0.5) * 256; }
  vec3 seedOf(int id) { return texelFetch(uSeeds, ivec2(id - (id / ${S}) * ${S}, id / ${S}), 0).xyz; }
  vec4 fetch(sampler2D t, int id) { return texelFetch(t, ivec2(id - (id / ${S}) * ${S}, id / ${S}), 0); }
  float kindOf(vec4 info) { return info.r < 0.1 ? 0.0 : info.r < 0.6 ? 1.0 : 2.0; } // sea, land, ice
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }

  void main() {
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    float lat = (0.5 - uv.y) * 3.14159265, lon = uv.x * 6.2831853 - 3.14159265;
    vec3 v = vec3(cos(lat) * cos(lon), sin(lat), -cos(lat) * sin(lon));
    vec3 p = warp(v);
    ivec2 isz = ivec2(uSize);
    ivec2 tc = ivec2(floor(uv * uSize));
    // nearest and second-nearest seed among the neighbourhood's candidates
    int id = -1, id2 = -1; float d1 = 1e9, d2 = 1e9; vec3 s1 = vec3(0), s2 = vec3(0);
    for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
      ivec2 t = ivec2((tc.x + dx + isz.x) % isz.x, clamp(tc.y + dy, 0, isz.y - 1));
      int c = rawId(t);
      if (c == id || c == id2) continue;
      vec3 s = seedOf(c); vec3 dd = p - s; float d = dot(dd, dd);
      if (d < d1) { id2 = id; d2 = d1; s2 = s1; id = c; d1 = d; s1 = s; }
      else if (d < d2) { id2 = c; d2 = d; s2 = s; }
    }
    // distance (in warped sphere units) to the bisector between the two regions
    float e = id2 < 0 ? 1.0 : (d2 - d1) / (2.0 * length(s1 - s2));
    // pixel size in the same units, from the (continuous) warped position: fwidth(e) itself
    // jumps where the candidate pair changes and would paint specks along texel edges
    float fw = max(max(length(dFdx(p)), length(dFdy(p))), 1e-7);

    vec4 st = fetch(uState, id), hi = fetch(uHi, id), info = fetch(uInfo, id);
    // state alpha: 0 unowned, ~0.78 the player's own nation, 1 any other nation
    float owned = step(0.1, st.a), mine = owned * step(st.a, 0.9);
    float k1 = kindOf(info);
    // base paint: mipmapped when zoomed out; when magnified, bilinear over texels of the
    // same kind only, so sea colour never bleeds over a coast (and vice versa)
    vec3 base;
    float texelsPerPx = max(fwidth(uv.x) * uSize.x, fwidth(uv.y) * uSize.y);
    if (texelsPerPx > 0.9) base = texture(uBase, uv).rgb;
    else {
      vec2 f = uv * uSize - 0.5; ivec2 i0 = ivec2(floor(f)); vec2 fr = fract(f);
      vec3 acc = vec3(0); float wsum = 0.0;
      for (int k = 0; k < 4; k++) {
        ivec2 o = ivec2(k & 1, k >> 1);
        ivec2 t = ivec2((i0.x + o.x + isz.x) % isz.x, clamp(i0.y + o.y, 0, isz.y - 1));
        float w = (o.x == 1 ? fr.x : 1.0 - fr.x) * (o.y == 1 ? fr.y : 1.0 - fr.y);
        w *= kindOf(fetch(uInfo, rawId(t))) == k1 ? 1.0 : 0.0005;
        acc += texelFetch(uBase, t, 0).rgb * w; wsum += w;
      }
      base = acc / wsum;
      // fine paper grain so close-ups never look smeared
      float g = vnoise(uv * uSize * 6.0) * 0.6 + vnoise(uv * uSize * 17.0) * 0.4;
      base *= 0.965 + 0.07 * g;
    }
    vec3 col = base;
    if (k1 == 0.0) {
      // shallow-water wash and contour lines echoing the coast, anti-aliased at any zoom
      float stretch = 1.0 / max(0.15, cos(lat));
      float dd = texture(uDist, uv).r / sqrt(stretch);
      float fd = max(fwidth(dd), 1e-4);
      // the shoal band hugging the coast, paler still, as on a printed chart
      col = mix(col, vec3(0.86, 0.925, 0.945), 0.45 * (1.0 - smoothstep(0.0, 2.8, dd)));
      // depth contours in a thin sounding-blue ink: the first two close-set, the third further out
      vec3 sounding = vec3(0.20, 0.38, 0.48);
      for (int k = 0; k < 3; k++) {
        float c = k == 0 ? 3.0 : k == 1 ? 6.8 : 12.5;
        float a = 1.0 - smoothstep(0.34 - fd, 0.34 + fd, abs(dd - c));
        col = mix(col, sounding, (k == 2 ? 0.22 : 0.3) * a * clamp(0.9 / fd, 0.0, 1.0));
      }
    }
    if (owned > 0.5) col = mix(col, col * st.rgb * 1.45, mine > 0.5 ? 0.74 : 0.6);

    // borders as anti-aliased lines of constant on-screen width
    float epx = e / fw; // distance to the border in screen pixels
    if (id2 >= 0) {
      vec4 info2 = fetch(uInfo, id2); vec4 st2 = fetch(uState, id2);
      float k2 = kindOf(info2);
      bool coast = (k1 == 0.0) != (k2 == 0.0);
      float owned2 = step(0.1, st2.a);
      bool anyOwned = owned > 0.5 || owned2 > 0.5;
      bool nationEdge = k1 > 0.5 && k2 > 0.5 && anyOwned && (owned != owned2 || distance(st.rgb, st2.rgb) > 0.01);
      // the player's own frontier (land or coast): a bold line in their colour with a light inner glow
      bool myEdge = mine > 0.5 && (owned2 < 0.5 || st2.a > 0.9 || k2 == 0.0);
      vec3 ink = vec3(0.10, 0.11, 0.12);
      if (myEdge) {
        // the player's own frontier: a bold rule in their colour, a paper gap that breathes
        // softly, and a hairline inside it, like the double rule round a chart inset
        float c = 1.0 - smoothstep(1.9, 2.8, epx);
        float gap = (1.0 - smoothstep(2.8, 5.2, epx)) * (1.0 - c);
        float hair = 1.0 - smoothstep(0.45, 1.0, abs(epx - 5.6));
        float breathe = 0.5 + 0.2 * sin(uTime * 2.2);
        col = mix(col, vec3(1.0, 0.99, 0.95), breathe * gap);
        col = mix(col, st.rgb * 0.4, 0.7 * hair);
        col = mix(col, st.rgb * 0.38, 0.96 * c);
      } else if (nationEdge) {
        vec3 nc = (owned > 0.5 ? st.rgb : st2.rgb) * 0.45;
        float c = 1.0 - smoothstep(1.0, 1.9, epx);
        col = mix(col, nc, 0.92 * c);
      } else if (coast) {
        // the inked coastline
        float c = 1.0 - smoothstep(0.45, 1.35, epx);
        col = mix(col, ink, 0.9 * c);
      } else if (k1 > 0.5 && k2 > 0.5) {
        float c = 1.0 - smoothstep(0.0, 0.85, epx);
        col = mix(col, vec3(0.30, 0.25, 0.17), (0.22 + 0.16 * uDetail) * c);
      } else if (k1 == 0.0 && k2 == 0.0) {
        // sea limits as a pecked line, like maritime boundaries on a chart. The dash runs
        // along the shared edge in screen pixels and is symmetric, so both sides agree.
        vec3 tng = cross(s1 + s2, s1 - s2);
        float along = dot(p, tng / max(length(tng), 1e-6)) / fw;
        float dash = step(0.22, abs(fract(along / 9.0) - 0.5));
        float c = 1.0 - smoothstep(0.0, 0.85, epx);
        col = mix(col, vec3(0.16, 0.32, 0.42), (0.07 + 0.27 * uDetail) * c * dash);
      }
    }
    // highlights: legal targets pulse, selection glows
    float pulse = 0.5 + 0.5 * sin(uTime * 4.0);
    // chart magenta (#a3226b) marks what needs the player now; oxblood (#8c2f2b) marks danger
    vec3 magenta = vec3(0.639, 0.133, 0.42);
    if (uAnyHi > 0.5 && hi.r < 0.5 && hi.g < 0.5) col = mix(col * 0.9, vec3(0.95, 0.955, 0.945), 0.32);
    if (hi.r > 0.5) col = mix(mix(col, vec3(0.965, 0.898, 0.933), 0.42 + 0.1 * pulse), magenta, 0.06);
    if (hi.g > 0.5) col = mix(col, vec3(1.0, 0.985, 0.99), 0.38);
    if (hi.b > 0.5) col = mix(col, vec3(1.0), 0.16);
    if (hi.a > 0.5 && hi.a < 0.9) col = mix(col, vec3(0.549, 0.184, 0.169), 0.35);
    // a magenta rule round the selected region and round each legal target
    if (id2 >= 0 && (hi.r > 0.5 || hi.g > 0.5)) {
      vec4 h2 = fetch(uHi, id2);
      bool edgeSel = hi.g > 0.5 && h2.g < 0.5;
      bool edgeTgt = hi.r > 0.5 && h2.r < 0.5 && h2.g < 0.5;
      float w = edgeSel ? 2.6 : 1.6;
      float c = (edgeSel || edgeTgt) ? 1.0 - smoothstep(w - 0.8, w, epx) : 0.0;
      col = mix(col, magenta, (edgeSel ? 0.95 : 0.6 + 0.3 * pulse) * c);
    }
    // light: soft terminator, never fully dark
    if (uFlat < 0.5) {
      float d = dot(normalize(vNormalW), normalize(uSun));
      float l = smoothstep(-0.35, 0.45, d);
      col *= mix(0.74, 1.03, l);
      col += vec3(0.02, 0.015, 0.0) * smoothstep(0.2, 1.0, d);
    }
    fragColor = vec4(col, 1.0);
  }`;

const atmoVert = /* glsl */ `
  varying vec3 vN; varying vec3 vV;
  void main() { vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
// No glow round the globe: a graduated ring instead, like the latitude scale on a chart's edge.
// e falls to 0 at the shell's silhouette; e / fwidth(e) is roughly twice the distance in pixels.
const atmoFrag = /* glsl */ `
  varying vec3 vN; varying vec3 vV; uniform vec3 uColor;
  void main() {
    float e = abs(dot(vN, vV));
    float px = e / max(fwidth(e), 1e-5);
    float outer = 1.0 - smoothstep(1.0, 2.2, px);
    float inner = 1.0 - smoothstep(0.7, 1.8, abs(px - 10.0));
    float t = atan(vN.y, vN.x) * 36.0 / 3.14159265;
    float ft = min(fwidth(t), 0.5);
    float bar = smoothstep(0.5 - ft, 0.5 + ft, abs(fract(t) - 0.5) * 2.0) * (1.0 - smoothstep(9.0, 10.0, px));
    float a = max(max(outer, inner), bar * 0.88);
    gl_FragColor = vec4(uColor, a);
  }`;

export class GlobeView {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  globe: THREE.Mesh;
  plane: THREE.Mesh;
  atmo: THREE.Mesh;
  unitGroup = new THREE.Group();
  arrowGroup = new THREE.Group();
  markerGroup = new THREE.Group();
  labels: HTMLCanvasElement;
  flat = false;
  W: number; H: number;
  private stateData = new Uint8Array(S * S * 4);
  private hiData = new Uint8Array(S * S * 4);
  private stateTex: THREE.DataTexture;
  private hiTex: THREE.DataTexture;
  private mat: THREE.ShaderMaterial;
  private raf = 0;
  private t0 = performance.now();
  private units: Unit[] = [];
  private colors = new Map<number, string>();
  private arrows: Arrow[] = [];
  private hover: number | null = null;
  private dragFrom: number | null = null;
  private downAt: { x: number; y: number } | null = null;
  private anim: { from: Map<Unit, THREE.Vector3>; t0: number; ms: number } | null = null;
  private fly: { from: THREE.Vector3; to: THREE.Vector3; t0: number } | null = null;
  private ro: ResizeObserver;
  private labelDirty = true;
  private lastCam = new THREE.Vector3();
  showLabels = true;
  private locate: (x: number, y: number, z: number) => number;

  onHover: (region: number | null, x: number, y: number) => void = () => {};
  onClick: (region: number, e: PointerEvent) => void = () => {};
  /** return true when a drag may start from this region */
  canDragFrom: (region: number) => boolean = () => false;
  onDrag: (from: number, to: number) => void = () => {};

  constructor(public el: HTMLElement, public map: GameMap, public raster: Uint16Array, W: number, H: number, opts: { interactive?: boolean; autoRotate?: boolean } = {}) {
    this.W = W; this.H = H;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    el.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = 'globe-canvas';
    this.labels = document.createElement('canvas');
    this.labels.className = 'globe-labels';
    el.appendChild(this.labels);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
    this.camera.position.set(0, 1.0, 4.1);

    // textures
    const idData = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) { idData[i * 4] = raster[i] & 255; idData[i * 4 + 1] = raster[i] >> 8; idData[i * 4 + 3] = 255; }
    const idTex = new THREE.DataTexture(idData, W, H, THREE.RGBAFormat);
    idTex.magFilter = idTex.minFilter = THREE.NearestFilter; idTex.wrapS = THREE.RepeatWrapping; idTex.needsUpdate = true;
    let painted = baseCache.get(map.version);
    if (!painted) { painted = paintBase(map, raster, W, H); baseCache.set(map.version, painted); }
    const baseTex = new THREE.DataTexture(painted.rgba, W, H, THREE.RGBAFormat);
    // distance from land, in raster pixels, as a filterable half-float texture for smooth sea contours
    const half = new Uint16Array(W * H);
    for (let i = 0; i < W * H; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(painted.dist[i], 200));
    const distTex = new THREE.DataTexture(half, W, H, THREE.RedFormat, THREE.HalfFloatType);
    distTex.magFilter = distTex.minFilter = THREE.LinearFilter; distTex.wrapS = THREE.RepeatWrapping; distTex.needsUpdate = true;
    baseTex.magFilter = THREE.LinearFilter; baseTex.minFilter = THREE.LinearMipmapLinearFilter; baseTex.generateMipmaps = true;
    baseTex.wrapS = THREE.RepeatWrapping; baseTex.anisotropy = 8; baseTex.needsUpdate = true;
    const info = new Uint8Array(S * S * 4);
    map.regions.forEach((r, i) => { info[i * 4] = r.type === 'land' ? 128 : r.type === 'ice' ? 255 : 0; info[i * 4 + 1] = r.holding ? 255 : 0; });
    const mk = (d: Uint8Array) => { const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.stateTex = mk(this.stateData); this.hiTex = mk(this.hiData);
    // Voronoi seeds and the warp-noise permutations, so the shader can rebuild exact borders
    const seedData = new Float32Array(S * S * 4);
    for (let i = 0; i < map.seeds.length / 3; i++) { seedData[i * 4] = map.seeds[i * 3]; seedData[i * 4 + 1] = map.seeds[i * 3 + 1]; seedData[i * 4 + 2] = map.seeds[i * 3 + 2]; }
    const seedTex = new THREE.DataTexture(seedData, S, S, THREE.RGBAFormat, THREE.FloatType);
    seedTex.magFilter = seedTex.minFilter = THREE.NearestFilter; seedTex.needsUpdate = true;
    const permData = new Uint8Array(512 * 3);
    [11, 12, 13].forEach((k, row) => permData.set(noisePerm(map.seed + k), row * 512));
    const permTex = new THREE.DataTexture(permData, 512, 3, THREE.RedFormat);
    permTex.magFilter = permTex.minFilter = THREE.NearestFilter; permTex.needsUpdate = true;
    this.locate = makeLocator(map.seeds, map.seed);
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: vert, fragmentShader: frag,
      uniforms: {
        uId: { value: idTex }, uBase: { value: baseTex }, uState: { value: this.stateTex }, uHi: { value: this.hiTex }, uInfo: { value: mk(info) },
        uSize: { value: new THREE.Vector2(W, H) }, uDist: { value: distTex }, uSeeds: { value: seedTex }, uPerm: { value: permTex }, uSun: { value: new THREE.Vector3(1, 0.3, 0.6) }, uFlat: { value: 0 }, uTime: { value: 0 },
        uDetail: { value: 1 }, uAnyHi: { value: 0 },
      },
    });
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96), this.mat);
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), this.mat);
    this.plane.visible = false;
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(1.045, 128, 64), new THREE.ShaderMaterial({
      vertexShader: atmoVert, fragmentShader: atmoFrag, uniforms: { uColor: { value: new THREE.Color('#1a1c1e') } },
      transparent: true, side: THREE.BackSide, depthWrite: false,
    }));
    this.scene.add(this.globe, this.plane, this.atmo, this.unitGroup, this.arrowGroup, this.markerGroup);
    this.scene.add(new THREE.AmbientLight('#fff4e0', 1.5));
    const sun = new THREE.DirectionalLight('#fff1d6', 1.6); sun.position.set(2, 3, 4); this.scene.add(sun);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1.45;
    this.controls.maxDistance = 6;
    this.controls.rotateSpeed = 0.5;
    this.controls.autoRotate = !!opts.autoRotate;
    this.controls.autoRotateSpeed = 0.35;
    if (opts.interactive === false) { this.controls.enableZoom = false; }

    this.buildMarkers();
    // canvas lettering only uses a web font once it has loaded: ask for the chart faces, then redraw
    document.fonts?.load?.('700 11px "Archivo Variable"').then(() => document.fonts.load('italic 500 13px "Bodoni Moda Variable"'))
      .then(() => { this.labelDirty = true; }, () => {});
    this.bindPointer(opts.interactive !== false);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    this.loop();
  }

  // ---------- coordinates ----------
  pos(region: number, lift = 0): THREE.Vector3 {
    const r = this.map.regions[region];
    return this.posLL(r.lat, r.lon, lift);
  }
  posLL(lat: number, lon: number, lift = 0): THREE.Vector3 {
    if (this.flat) return new THREE.Vector3((lon / 180) * 2, (lat / 90) * 1, lift * 0.6);
    const v = latLonToVec(lat, lon);
    return new THREE.Vector3(v[0], v[1], v[2]).multiplyScalar(1 + lift);
  }
  normal(p: THREE.Vector3) { return this.flat ? new THREE.Vector3(0, 0, 1) : p.clone().normalize(); }
  screenOf(region: number): { x: number; y: number; visible: boolean } {
    const p = this.pos(region, 0.01);
    const n = this.normal(p);
    const camDir = this.camera.position.clone().sub(p).normalize();
    const visible = this.flat || n.dot(camDir) > 0.1;
    const s = p.clone().project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: ((s.x + 1) / 2) * rect.width, y: ((1 - s.y) / 2) * rect.height, visible };
  }

  // ---------- world state ----------
  /** The player's own nation, drawn with a bold frontier, marked tokens and a name pill. */
  mine = -1;
  setMine(id: number) { this.mine = id; if (this.lastWorld) this.setWorld(...this.lastWorld); }
  private lastWorld: [number[], NationColor[], Unit[]] | null = null;
  private owner: number[] = [];
  private nations: NationColor[] = [];
  setWorld(owner: number[], nations: NationColor[], units: Unit[]) {
    this.lastWorld = [owner, nations, units];
    this.owner = owner; this.nations = nations; this._nationCentres = null; this.labelDirty = true;
    this.colors = new Map(nations.map((n) => [n.id, n.color]));
    this.stateData.fill(0);
    owner.forEach((o, i) => {
      if (o <= 0) return;
      const c = new THREE.Color(this.colors.get(o) || '#888888');
      this.stateData[i * 4] = c.r * 255; this.stateData[i * 4 + 1] = c.g * 255; this.stateData[i * 4 + 2] = c.b * 255; this.stateData[i * 4 + 3] = o === this.mine ? 200 : 255;
    });
    this.stateTex.needsUpdate = true;
    this.units = units;
    this.anim = null;
    this.buildUnits();
  }
  setHighlights(targets: number[], selected: number | null, danger: number[] = []) {
    this.hiData.fill(0);
    for (const t of targets) this.hiData[t * 4] = 255;
    for (const d of danger) this.hiData[d * 4 + 3] = 160;
    if (selected !== null) this.hiData[selected * 4 + 1] = 255;
    if (this.hover !== null) {
      const o = this.owner[this.hover];
      if (o > 0) this.owner.forEach((x, i) => { if (x === o) this.hiData[i * 4 + 2] = 255; });
      else this.hiData[this.hover * 4 + 2] = 255;
    }
    this.hiTex.needsUpdate = true;
    this.mat.uniforms.uAnyHi.value = targets.length ? 1 : 0;
    this.lastHi = { targets, selected, danger };
  }
  private lastHi = { targets: [] as number[], selected: null as number | null, danger: [] as number[] };
  setArrows(arrows: Arrow[]) { this.arrows = arrows; this.buildArrows(); }
  setFlat(flat: boolean) {
    if (flat === this.flat) return;
    this.flat = flat; this._nationCentres = null;
    this.globe.visible = this.atmo.visible = !flat;
    this.plane.visible = flat;
    this.mat.uniforms.uFlat.value = flat ? 1 : 0;
    this.controls.autoRotate = false;
    if (flat) {
      this.controls.enableRotate = false; this.controls.enablePan = true; this.controls.screenSpacePanning = true;
      this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
      this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
      this.controls.minDistance = 0.4; this.controls.maxDistance = 6;
      this.controls.target.set(0, 0, 0); this.camera.position.set(0, 0, 3.4);
    } else {
      this.controls.enableRotate = true; this.controls.enablePan = false;
      this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
      this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
      this.controls.minDistance = 1.45; this.controls.maxDistance = 6;
      this.controls.target.set(0, 0, 0); this.camera.position.set(0, 0.9, 3.4);
    }
    this.controls.update();
    this.buildMarkers(); this.buildUnits(); this.buildArrows();
  }
  flyTo(region: number, dist?: number) {
    const r = this.map.regions[region];
    if (this.flat) {
      const p = this.posLL(r.lat, r.lon);
      const z = dist ?? Math.min(this.camera.position.z, 1.6);
      this.fly = { from: this.controls.target.clone(), to: p, t0: performance.now() };
      this.flyZ = z;
      return;
    }
    const d = dist ?? Math.min(this.camera.position.length(), 2.3);
    const to = this.posLL(r.lat, r.lon).normalize().multiplyScalar(d);
    this.fly = { from: this.camera.position.clone(), to, t0: performance.now() };
  }
  private flyZ = 1.6;
  setAutoRotate(v: boolean) { this.controls.autoRotate = v; }

  /** Animate units from `before` positions to the current set (replay). */
  animateFrom(before: Unit[], ms = 1600) {
    const from = new Map<Unit, THREE.Vector3>();
    const pool = before.slice();
    for (const u of this.units) {
      let i = pool.findIndex((b) => b.nation === u.nation && b.type === u.type && b.region === u.region);
      if (i < 0) i = pool.findIndex((b) => b.nation === u.nation && b.type === u.type && this.map.regions[b.region].adj.includes(u.region));
      if (i >= 0) { from.set(u, this.pos(pool[i].region, 0.004)); pool.splice(i, 1); }
    }
    this.anim = { from, t0: performance.now(), ms };
  }

  // ---------- meshes ----------
  private geo = {
    legion: (() => { const g = new THREE.CylinderGeometry(0.011, 0.013, 0.007, 20); g.translate(0, 0.0035, 0); return g; })(),
    legionTop: (() => { const g = new THREE.CylinderGeometry(0.005, 0.006, 0.008, 16); g.translate(0, 0.011, 0); return g; })(),
    hull: (() => { const s = new THREE.Shape(); s.moveTo(-0.016, 0); s.lineTo(0.016, 0); s.lineTo(0.011, -0.006); s.lineTo(-0.011, -0.006); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false }); g.translate(0, 0.006, -0.004); return g; })(),
    sail: (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.009, 0); s.lineTo(0, 0.016); s.closePath();
      const g = new THREE.ShapeGeometry(s); g.translate(-0.003, 0.007, 0); return g; })(),
    tower: (() => { const g = new THREE.CylinderGeometry(0.006, 0.008, 0.012, 6); g.translate(0, 0.006, 0); return g; })(),
    ring: new THREE.RingGeometry(0.0075, 0.0105, 24),
    // the chart's town symbol: a paper disc, an ink ring and a centre point, in one mesh
    holding: (() => {
      const part = (g: THREE.BufferGeometry, c: number) => {
        const n = g.getAttribute('position').count;
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(c), 3));
        return g;
      };
      return mergeGeometries([
        part(new THREE.CircleGeometry(0.0098, 32), 1),
        part(new THREE.RingGeometry(0.0079, 0.0108, 32), 0.1),
        part(new THREE.CircleGeometry(0.0029, 16), 0.1),
      ]);
    })(),
  };
  private holdingMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private mats = new Map<string, THREE.Material>();
  private matFor(color: string, kind: 'solid' | 'flat' = 'solid') {
    const k = color + kind;
    // the renderer writes linear values straight out, as the globe shader does, so take the hex
    // as-is: an arrow then prints in the same magenta or nation colour as the rest of the chart
    const c = new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace);
    if (!this.mats.has(k)) this.mats.set(k, kind === 'solid' ? new THREE.MeshLambertMaterial({ color: c }) : new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
    return this.mats.get(k)!;
  }
  private orient(obj: THREE.Object3D, p: THREE.Vector3) {
    obj.position.copy(p);
    const n = this.normal(p);
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    if (this.flat) obj.rotateY(0);
  }
  private buildMarkers() {
    this.markerGroup.clear();
    for (const r of this.map.regions) {
      if (!r.holding) continue;
      const m = new THREE.Mesh(this.geo.holding, this.holdingMat);
      const p = this.pos(r.id, 0.0015);
      m.position.copy(p);
      m.lookAt(p.clone().add(this.normal(p)));
      this.markerGroup.add(m);
    }
  }
  private spriteCache = new Map<string, THREE.SpriteMaterial>();
  private tokenMat(kind: 'legion' | 'fleet' | 'garrison', color: string, mine = false) {
    const k = kind + color + (mine ? '!' : '');
    const hit = this.spriteCache.get(k);
    if (hit) return hit;
    const c = document.createElement('canvas');
    c.width = c.height = 192;
    const x = c.getContext('2d')!;
    x.scale(2, 2);
    x.lineJoin = 'round'; x.lineCap = 'round';
    // one engraved style for every piece: ink outline, a paper rule inside it, the nation's
    // colour as the field, and the emblem cut in paper with an ink edge so it reads on any colour
    const ink = '#1a1c1e', paper = '#ffffff';
    const emblem = (path: () => void) => {
      x.strokeStyle = ink; x.lineWidth = 6.4; x.beginPath(); path(); x.stroke();
      x.strokeStyle = paper; x.lineWidth = 3; x.beginPath(); path(); x.stroke();
    };
    if (kind !== 'garrison') {
      // the piece stands on a pin, so its exact place on the map is a point, not a smudge
      x.fillStyle = 'rgba(26,28,30,0.16)';
      x.beginPath(); x.ellipse(50, 87, 17, 3.6, 0, 0, Math.PI * 2); x.fill();
      if (mine) { // the player's own pieces stand in a gold ring
        x.fillStyle = 'rgba(255,255,255,0.92)'; x.beginPath(); x.ellipse(48, 85, 27, 8, 0, 0, Math.PI * 2); x.fill();
        x.strokeStyle = '#d6ba68'; x.lineWidth = 4.5; x.stroke();
        x.strokeStyle = '#6a561c'; x.lineWidth = 1.2; x.beginPath(); x.ellipse(48, 85, 29.5, 10.2, 0, 0, Math.PI * 2); x.stroke();
      }
      x.strokeStyle = ink; x.lineWidth = 2.4; x.beginPath(); x.moveTo(48, 74); x.lineTo(48, 84); x.stroke();
      x.fillStyle = ink; x.beginPath(); x.arc(48, 85, 2.6, 0, Math.PI * 2); x.fill();
    }
    if (kind === 'legion') {
      // a square field with crossed swords
      x.fillStyle = ink; x.fillRect(17, 12, 62, 62);
      x.fillStyle = paper; x.fillRect(20, 15, 56, 56);
      x.fillStyle = color; x.fillRect(22.5, 17.5, 51, 51);
      x.strokeStyle = ink; x.lineWidth = 1.2; x.strokeRect(22.5, 17.5, 51, 51);
      emblem(() => {
        x.moveTo(34, 29); x.lineTo(62, 57); x.moveTo(62, 29); x.lineTo(34, 57);
        x.moveTo(60.5, 48.5); x.lineTo(53.5, 55.5); x.moveTo(35.5, 48.5); x.lineTo(42.5, 55.5);
      });
    } else if (kind === 'fleet') {
      // a round field with an anchor
      x.fillStyle = ink; x.beginPath(); x.arc(48, 43, 34, 0, Math.PI * 2); x.fill();
      x.fillStyle = paper; x.beginPath(); x.arc(48, 43, 31, 0, Math.PI * 2); x.fill();
      x.fillStyle = color; x.beginPath(); x.arc(48, 43, 28.5, 0, Math.PI * 2); x.fill();
      x.strokeStyle = ink; x.lineWidth = 1.2; x.beginPath(); x.arc(48, 43, 28.5, 0, Math.PI * 2); x.stroke();
      emblem(() => {
        x.moveTo(48, 30); x.lineTo(48, 62);
        x.moveTo(39, 34.5); x.lineTo(57, 34.5);
        x.moveTo(33.4, 48.2); x.arc(48, 45, 15, Math.PI * 0.93, Math.PI * 0.07, true);
      });
      x.strokeStyle = ink; x.lineWidth = 6; x.beginPath(); x.arc(48, 25.5, 3.6, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = paper; x.lineWidth = 2.6; x.beginPath(); x.arc(48, 25.5, 3.6, 0, Math.PI * 2); x.stroke();
    } else {
      // a free city's guard: a grey fort tower, engraved, standing on the town symbol
      x.fillStyle = 'rgba(26,28,30,0.16)';
      x.beginPath(); x.ellipse(50, 85, 19, 3.6, 0, 0, Math.PI * 2); x.fill();
      const tower = () => {
        x.moveTo(31, 84); x.lineTo(33, 34); x.lineTo(28, 34); x.lineTo(28, 18); x.lineTo(37, 18); x.lineTo(37, 24);
        x.lineTo(44, 24); x.lineTo(44, 18); x.lineTo(52, 18); x.lineTo(52, 24); x.lineTo(59, 24); x.lineTo(59, 18);
        x.lineTo(68, 18); x.lineTo(68, 34); x.lineTo(63, 34); x.lineTo(65, 84); x.closePath();
      };
      x.fillStyle = color; x.beginPath(); tower(); x.fill();
      // engraved shading on the shadow side
      x.save(); x.beginPath(); tower(); x.clip();
      x.strokeStyle = 'rgba(26,28,30,0.55)'; x.lineWidth = 1.1;
      x.beginPath(); for (let yy = 22; yy < 86; yy += 4) { x.moveTo(54, yy); x.lineTo(70, yy); } x.stroke();
      x.restore();
      x.strokeStyle = ink; x.lineWidth = 3.2; x.lineJoin = 'miter'; x.beginPath(); tower(); x.stroke();
      x.lineWidth = 2; x.beginPath(); x.moveTo(30, 34); x.lineTo(66, 34); x.stroke();
      x.fillStyle = ink; x.beginPath(); x.moveTo(42, 84); x.lineTo(42, 66); x.arc(48, 66, 6, Math.PI, 0); x.lineTo(54, 84); x.closePath(); x.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = 4;
    const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    this.spriteCache.set(k, m);
    return m;
  }
  private buildUnits() {
    this.unitGroup.clear();
    for (const u of this.units) {
      const kind = u.nation === 0 ? 'garrison' : u.type;
      const col = u.nation === 0 ? '#c9ced3' : this.colors.get(u.nation) || '#777';
      const sp = new THREE.Sprite(this.tokenMat(kind, col, u.nation === this.mine && this.mine > 0));
      sp.center.set(0.5, 0.1);
      sp.userData.unit = u;
      sp.renderOrder = 2;
      sp.position.copy(this.pos(u.region, 0.002));
      this.unitGroup.add(sp);
    }
  }
  private buildArrows() {
    this.arrowGroup.clear();
    for (const a of this.arrows) {
      if (a.kind === 'hold') {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.024, 32), this.matFor(a.failed ? '#8c2f2b' : chartInk(a.color), 'flat'));
        const p = this.pos(a.from, 0.003); m.position.copy(p); m.lookAt(p.clone().add(this.normal(p)));
        this.arrowGroup.add(m);
        continue;
      }
      const start = a.kind === 'move' || a.kind === 'convoy' ? a.from : a.from;
      let endP: THREE.Vector3;
      if (a.kind === 'support' && a.via !== undefined && a.via !== a.to) {
        // support aims at the midpoint of the supported move
        endP = this.arcPoint(this.pos(a.via), this.pos(a.to), 0.5, 0.012);
      } else endP = this.pos(a.to, 0.004);
      const sP = this.pos(start, 0.004);
      if (this.flat && Math.abs(this.map.regions[start].lon - (a.via !== undefined ? this.map.regions[a.to].lon : this.map.regions[a.to].lon)) > 180) continue;
      const pts: THREE.Vector3[] = [];
      const N = 24;
      for (let i = 0; i <= N; i++) pts.push(this.arcPoint(sP, endP, i / N, a.kind === 'move' ? 0.025 : 0.018));
      const curve = new THREE.CatmullRomCurve3(pts);
      const radius = a.kind === 'move' ? 0.0028 : 0.0016;
      const col = a.failed ? '#8c2f2b' : chartInk(a.color);
      const mat = this.matFor(col, 'flat') as THREE.MeshBasicMaterial;
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, radius, 6, false), mat);
      if (a.faint) { tube.material = mat.clone(); (tube.material as THREE.MeshBasicMaterial).opacity = 0.45; }
      this.arrowGroup.add(tube);
      if (a.kind === 'move' || a.kind === 'convoy') {
        const end = pts[pts.length - 1], prev = pts[pts.length - 3];
        const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 3.2, radius * 8, 12), mat);
        cone.position.copy(end);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(prev).normalize());
        this.arrowGroup.add(cone);
      } else {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(radius * 2.4, 10, 8), mat);
        dot.position.copy(pts[pts.length - 1]);
        this.arrowGroup.add(dot);
      }
    }
  }
  private arcPoint(a: THREE.Vector3, b: THREE.Vector3, t: number, h: number) {
    if (this.flat) {
      const p = a.clone().lerp(b, t);
      p.z += Math.sin(Math.PI * t) * h * 3;
      return p;
    }
    const p = a.clone().normalize().lerp(b.clone().normalize(), t).normalize();
    return p.multiplyScalar(1 + 0.004 + Math.sin(Math.PI * t) * h * Math.max(1, a.distanceTo(b) * 4));
  }

  // ---------- picking ----------
  private ray = new THREE.Raycaster();
  pick(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    const hit = this.ray.intersectObject(this.flat ? this.plane : this.globe)[0];
    if (!hit || !hit.uv) return null;
    // same lookup as the shader, so the region under the cursor is the one drawn there
    const lat = (hit.uv.y - 0.5) * 180, lon = hit.uv.x * 360 - 180;
    const q = latLonToVec(lat, lon);
    const id = this.locate(q[0], q[1], q[2]);
    return this.map.regions[id]?.type === 'ice' ? null : id;
  }
  private bindPointer(interactive: boolean) {
    const c = this.renderer.domElement;
    if (!interactive) return;
    c.addEventListener('pointermove', (e) => {
      const r = this.pick(e.clientX, e.clientY);
      if (r !== this.hover) {
        this.hover = r;
        this.setHighlights(this.lastHi.targets, this.lastHi.selected, this.lastHi.danger);
      }
      const rect = c.getBoundingClientRect();
      this.onHover(r, e.clientX - rect.left, e.clientY - rect.top);
      c.style.cursor = this.dragFrom !== null ? 'grabbing' : r !== null && this.canDragFrom(r) ? 'grab' : r !== null ? 'pointer' : 'default';
    });
    c.addEventListener('pointerleave', () => { this.hover = null; this.onHover(null, 0, 0); });
    c.addEventListener('pointerdown', (e) => {
      this.downAt = { x: e.clientX, y: e.clientY };
      this.controls.autoRotate = false;
      const r = this.pick(e.clientX, e.clientY);
      if (r !== null && e.button === 0 && this.canDragFrom(r)) { this.dragFrom = r; this.controls.enabled = false; }
    });
    window.addEventListener('pointerup', (e) => {
      const from = this.dragFrom;
      this.dragFrom = null;
      this.controls.enabled = true;
      if (!this.downAt) return;
      const moved = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y);
      this.downAt = null;
      if (e.target !== c) return;
      const r = this.pick(e.clientX, e.clientY);
      if (from !== null && moved > 8 && r !== null && r !== from) { this.onDrag(from, r); return; }
      if (moved < 6 && r !== null) this.onClick(r, e);
    });
  }

  // ---------- frame ----------
  private resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px';
    this.renderer.domElement.style.height = h + 'px';
    const dpr = Math.min(2, window.devicePixelRatio);
    this.labels.width = w * dpr; this.labels.height = h * dpr;
    this.labels.style.width = w + 'px'; this.labels.style.height = h + 'px';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.labelDirty = true;
  }
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const t = (performance.now() - this.t0) / 1000;
    this.mat.uniforms.uTime.value = t;
    // slow sun drift for the day-night terminator
    const a = t * 0.02 + 0.8;
    this.mat.uniforms.uSun.value.set(Math.cos(a) * 1.2, 0.35, Math.sin(a) * 1.2);
    if (this.fly) {
      const k = Math.min(1, (performance.now() - this.fly.t0) / 900);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      if (this.flat) {
        const p = this.fly.from.clone().lerp(this.fly.to, e);
        this.controls.target.copy(p);
        this.camera.position.set(p.x, p.y, this.camera.position.z + (this.flyZ - this.camera.position.z) * e);
      } else {
        const len = this.fly.from.length() + (this.fly.to.length() - this.fly.from.length()) * e;
        this.camera.position.copy(this.fly.from.clone().normalize().lerp(this.fly.to.clone().normalize(), e).normalize().multiplyScalar(len));
      }
      if (k >= 1) this.fly = null;
    }
    if (this.anim) {
      const k = Math.min(1, (performance.now() - this.anim.t0) / this.anim.ms);
      const e = 1 - Math.pow(1 - k, 3);
      for (const g of this.unitGroup.children) {
        const u = g.userData.unit as Unit;
        const from = this.anim.from.get(u);
        const to = this.pos(u.region, 0.002);
        if (from) g.position.copy(this.arcPoint(from, to, e, from.distanceTo(to) > 0.001 ? 0.02 : 0));
        g.visible = k > 0.85 || !!from;
      }
      if (k >= 1) this.anim = null;
    }
    this.controls.update();
    const dist = this.flat ? this.camera.position.z : this.camera.position.length();
    this.mat.uniforms.uDetail.value = dist < 2.2 ? 1 : 0;
    // keep tokens readable at any zoom
    const s = this.flat ? Math.max(0.45, Math.min(1.3, dist / 2.2)) : Math.max(0.55, Math.min(1.2, (dist - 1) * 0.6));
    const tok = (this.flat ? 0.054 : 0.045) * s;
    this.unitGroup.children.forEach((c) => { const un = (c.userData.unit as Unit).nation; const k = un === 0 ? 0.72 : un === this.mine ? 1.12 : 1; c.scale.set(tok * k, tok * k, 1); });
    this.markerGroup.children.forEach((c) => c.scale.setScalar(s));
    this.controls.rotateSpeed = this.flat ? 0.5 : Math.max(0.08, Math.min(0.6, (dist - 1) * 0.35));
    this.renderer.render(this.scene, this.camera);
    if (!this.camera.position.equals(this.lastCam) || this.labelDirty) {
      this.lastCam.copy(this.camera.position);
      this.labelDirty = false;
      this.drawLabels(dist);
    }
  };
  private drawLabels(dist: number) {
    const ctx = this.labels.getContext('2d')!;
    const dpr = this.labels.width / Math.max(1, this.labels.clientWidth);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.labels.width, this.labels.height);
    if (!this.showLabels) return;
    const level = this.flat ? (dist > 2.6 ? 0 : dist > 1.3 ? 1 : 2) : dist > 2.9 ? 0 : dist > 1.9 ? 1 : 2;
    const boxes: number[][] = [];
    const fits = (x: number, y: number, w: number, h: number) => {
      for (const b of boxes) if (x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]) return false;
      boxes.push([x, y, w, h]); return true;
    };
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.miterLimit = 2;
    // Chart lettering. Land in Archivo: holdings in close-set capitals, plain regions in quieter
    // lower case, nations in wide spaced capitals. Water in Bodoni Moda italic, like the
    // engraved sea names on an admiralty chart. A paper halo keeps each name clear of the linework.
    const SANS = '"Archivo Variable", "Helvetica Neue", Arial, sans-serif';
    const SERIF = '"Bodoni Moda Variable", "Bodoni 72", Didot, "Times New Roman", serif';
    const INK = '#1a1c1e', INK2 = '#44484c', SEA = '#214b60';
    const PAPER_HALO = 'rgba(255,255,255,0.9)', LAND_HALO = 'rgba(250,244,222,0.88)', SEA_HALO = 'rgba(226,238,243,0.7)';
    const c2 = ctx as unknown as { letterSpacing?: string; fontStretch?: string };
    const setFont = (font: string, spacing: number, stretch = 'normal') => {
      ctx.font = font;
      c2.letterSpacing = spacing + 'px';
      if ('fontStretch' in ctx) c2.fontStretch = stretch;
    };
    const draw = (text: string, x: number, y: number, font: string, color: string, spacing: number, halo = PAPER_HALO, stretch = 'normal', haloW = 3.2) => {
      setFont(font, spacing, stretch);
      const m = ctx.measureText(text);
      const w = m.width + 10, h = 16;
      if (!fits(x - w / 2, y - h / 2, w, h)) return;
      ctx.lineWidth = haloW; ctx.strokeStyle = halo;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color; ctx.fillText(text, x, y);
    };
    // nation names over their lands; the player's own in a ruled chart cartouche, found at a glance
    if (level < 2) {
      for (const [id, p, size] of this.nationCentres()) {
        const s = this.project(p);
        if (!s) continue;
        const nat = this.nations.find((n) => n.id === id);
        if (!nat?.name) continue;
        if (id === this.mine) {
          const label = nat.name.toUpperCase();
          setFont(`700 11px ${SANS}`, 1.3, 'semi-expanded');
          const tw = ctx.measureText(label).width;
          const w = Math.round(tw + 36), h = 26;
          if (!fits(s.x - w / 2, s.y - 30 - h / 2, w, h)) continue;
          s.y -= 30; // sit above the capital's token, not on it
          const x0 = Math.round(s.x - w / 2) + 0.5, y0 = Math.round(s.y - h / 2) + 0.5;
          // offset shadow, paper ground, then the neatline: ink rule, paper gap, ink hairline
          ctx.fillStyle = 'rgba(26,28,30,0.18)'; ctx.fillRect(x0 + 1, y0 + 3, w, h);
          ctx.fillStyle = '#ffffff'; ctx.fillRect(x0, y0, w, h);
          ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.strokeRect(x0, y0, w, h);
          ctx.lineWidth = 0.8; ctx.strokeRect(x0 + 2.5, y0 + 2.5, w - 5, h - 5);
          // a leader tick down to the capital
          ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(s.x, y0 + h); ctx.lineTo(s.x, y0 + h + 7); ctx.stroke();
          // the nation's colour as a small square swatch
          ctx.fillStyle = nat.color; ctx.fillRect(x0 + 8, s.y - 4, 8, 8);
          ctx.lineWidth = 1; ctx.strokeRect(x0 + 8, s.y - 4, 8, 8);
          ctx.textAlign = 'left';
          ctx.fillStyle = INK; ctx.fillText(label, x0 + 22, s.y + 0.5);
          ctx.textAlign = 'center';
        } else if (level === 1 || size >= 3) {
          draw(nat.name.toUpperCase(), s.x, s.y, `700 ${size >= 5 ? 11.5 : 10.5}px ${SANS}`, shade(nat.color, 0.5), 1.6, PAPER_HALO, 'expanded', 3.6);
        }
      }
    }
    // continent and ocean names at a distance
    if (level === 0) {
      for (const [name, p] of this.continentCentres()) {
        const s = this.project(p);
        const sea = name.startsWith('the');
        if (!s) continue;
        if (sea) draw(name.replace(/^the /, ''), s.x, s.y, `italic 500 19px ${SERIF}`, SEA, 0.8, SEA_HALO, 'normal', 2.6);
        else draw(name.toUpperCase(), s.x, s.y, `600 12px ${SANS}`, INK, 3.4, PAPER_HALO, 'expanded', 3.6);
      }
      return;
    }
    // holdings first so they win the collision test, then the rest
    const regions = this.map.regions
      .filter((r) => r.type !== 'ice' && (level === 2 || r.holding || (r.type === 'sea' && r.terrain === 'deep' && r.id % 5 === 0)))
      .sort((a, b) => Number(b.holding) - Number(a.holding));
    for (const r of regions) {
      const s = this.project(this.posLL(r.lat, r.lon, 0.003));
      if (!s) continue;
      if (r.type === 'land') {
        if (r.holding) draw(r.name.toUpperCase(), s.x, s.y + 16, `700 10.5px ${SANS}`, INK, 0.9, LAND_HALO, 'semi-condensed', 3.4);
        else draw(r.name, s.x, s.y + 15, `500 11px ${SANS}`, INK2, 0.15, LAND_HALO, 'semi-condensed', 3);
      } else draw(r.name, s.x, s.y, `italic 500 13px ${SERIF}`, SEA, 0.4, SEA_HALO, 'normal', 2.4);
    }
  }
  private project(p: THREE.Vector3): { x: number; y: number } | null {
    if (!this.flat) {
      const camDir = this.camera.position.clone().sub(p).normalize();
      if (p.clone().normalize().dot(camDir) < 0.25) return null;
    }
    const s = p.clone().project(this.camera);
    if (s.x < -1.05 || s.x > 1.05 || s.y < -1.05 || s.y > 1.05) return null;
    return { x: ((s.x + 1) / 2) * this.labels.clientWidth, y: ((1 - s.y) / 2) * this.labels.clientHeight };
  }
  private _nationCentres: [number, THREE.Vector3, number][] | null = null;
  private nationCentres() {
    if (this._nationCentres) return this._nationCentres;
    const acc = new Map<number, { v: THREE.Vector3; n: number }>();
    this.owner.forEach((o, i) => {
      const r = this.map.regions[i];
      if (o <= 0 || r.type !== 'land') return;
      const a = acc.get(o) ?? { v: new THREE.Vector3(), n: 0 };
      a.v.add(new THREE.Vector3(...latLonToVec(r.lat, r.lon))); a.n++; acc.set(o, a);
    });
    const list = [...acc.entries()].map(([id, a]) => {
      const v = a.v.normalize();
      const lat = (Math.asin(v.y) * 180) / Math.PI, lon = (Math.atan2(-v.z, v.x) * 180) / Math.PI;
      return [id, this.posLL(lat, lon, 0.01), a.n] as [number, THREE.Vector3, number];
    });
    // own nation first so it always wins the label collision test
    list.sort((a, b) => (b[0] === this.mine ? 1 : 0) - (a[0] === this.mine ? 1 : 0) || b[2] - a[2]);
    this._nationCentres = list;
    return list;
  }
  private _centres: [string, THREE.Vector3][] | null = null;
  private centresFlat = false;
  private continentCentres() {
    if (this._centres && this.centresFlat === this.flat) return this._centres;
    const acc = new Map<string, { v: THREE.Vector3; n: number; lat: number; lon: number }>();
    for (const r of this.map.regions) {
      if (r.type === 'ice' || r.continent === 'the Ninefold Isles') continue;
      const v = new THREE.Vector3(...latLonToVec(r.lat, r.lon));
      const a = acc.get(r.continent) ?? { v: new THREE.Vector3(), n: 0, lat: 0, lon: 0 };
      a.v.add(v); a.n++; acc.set(r.continent, a);
    }
    this._centres = [...acc.entries()].map(([k, a]) => {
      const v = a.v.normalize();
      const lat = (Math.asin(v.y) * 180) / Math.PI, lon = (Math.atan2(-v.z, v.x) * 180) / Math.PI;
      return [k, this.posLL(lat, lon, 0.01)] as [string, THREE.Vector3];
    });
    this.centresFlat = this.flat;
    return this._centres;
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.el.innerHTML = '';
  }
}

/** The player's own orders arrive in plain ink; on the chart they are the active orders, so chart magenta. */
function chartInk(color: string) {
  return color.toLowerCase() === '#16202b' ? '#a3226b' : color;
}

/** Darken a hex colour toward ink so nation names stay readable on their own wash. */
function shade(hex: string, k: number) {
  const c = new THREE.Color(hex);
  return `rgb(${Math.round(c.r * 255 * k)},${Math.round(c.g * 255 * k)},${Math.round(c.b * 255 * k)})`;
}
