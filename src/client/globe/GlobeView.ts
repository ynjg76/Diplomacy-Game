// The living globe of Veyra, and its flat atlas twin. Plain three.js: one sphere (or
// plane) with a custom shader that reads a region-id texture, so every region can be
// tinted, outlined and highlighted on the GPU without any region geometry.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GameMap } from '../../shared/mapgen.ts';
import type { Unit } from '../../shared/engine.ts';
import { latLonToVec } from '../../shared/rng.ts';
import { paintBase } from './paint.ts';

export interface Arrow { kind: 'move' | 'support' | 'convoy' | 'hold'; from: number; to: number; via?: number; color: string; failed?: boolean; faint?: boolean }
export interface NationColor { id: number; color: string }

const baseCache = new Map<string, Uint8Array>();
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
const frag = /* glsl */ `
  precision highp float;
  out highp vec4 fragColor;
  uniform sampler2D uId; uniform sampler2D uBase; uniform sampler2D uState; uniform sampler2D uHi; uniform sampler2D uInfo;
  uniform vec2 uTexel; uniform vec3 uSun; uniform float uFlat; uniform float uTime; uniform float uDetail; uniform float uAnyHi;
  varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPosW;
  int rid(vec2 uv) { vec4 c = texture(uId, uv); return int(c.r * 255.0 + 0.5) + int(c.g * 255.0 + 0.5) * 256; }
  vec4 fetch(sampler2D t, int id) { return texelFetch(t, ivec2(id - (id / ${S}) * ${S}, id / ${S}), 0); }
  void main() {
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
    int id = rid(uv);
    vec3 base = texture(uBase, uv).rgb;
    vec4 st = fetch(uState, id);
    vec4 hi = fetch(uHi, id);
    vec4 info = fetch(uInfo, id);
    vec3 col = base;
    // watercolour wash of the owner's pigment
    if (st.a > 0.0) col = mix(col, col * st.rgb * 1.55, 0.62 * st.a);
    // borders
    float lat = abs(uv.y - 0.5) * 3.14159;
    vec2 tx = vec2(uTexel.x / max(0.12, cos(lat)), uTexel.y);
    float edge = 0.0; float nation = 0.0; vec3 nationCol = vec3(0.0);
    for (int k = 0; k < 4; k++) {
      vec2 o = k == 0 ? vec2(tx.x, 0.0) : k == 1 ? vec2(-tx.x, 0.0) : k == 2 ? vec2(0.0, tx.y) : vec2(0.0, -tx.y);
      int j = rid(uv + o);
      if (j != id) {
        vec4 ij = fetch(uInfo, j);
        float bothLand = step(0.5, info.r) * step(0.5, ij.r) * step(info.r, 0.6) * step(ij.r, 0.6);
        float bothSea = step(info.r, 0.1) * step(ij.r, 0.1);
        edge = max(edge, bothLand > 0.5 ? (0.22 + 0.2 * uDetail) : bothSea > 0.5 ? 0.12 * uDetail : 0.0);
        vec4 sj = fetch(uState, j);
        if ((st.a > 0.0 || sj.a > 0.0) && distance(st.rgb * st.a, sj.rgb * sj.a) > 0.01 && info.r > 0.4 && ij.r > 0.4) {
          nation = 1.0; nationCol = st.a > 0.0 ? st.rgb : sj.rgb;
        }
      }
    }
    col = mix(col, vec3(0.17, 0.14, 0.12), edge);
    if (nation > 0.5) col = mix(col, nationCol * 0.55, 0.85);
    // highlights: legal targets pulse in brass, selection glows
    float pulse = 0.5 + 0.5 * sin(uTime * 4.0);
    if (uAnyHi > 0.5 && hi.r < 0.5 && hi.g < 0.5) col *= 0.82;
    if (hi.r > 0.5) col = mix(col, vec3(0.86, 0.66, 0.26), 0.28 + 0.18 * pulse);
    if (hi.g > 0.5) col = mix(col, vec3(1.0, 0.93, 0.75), 0.35);
    if (hi.b > 0.5) col = mix(col, vec3(1.0, 0.97, 0.9), 0.16);
    if (hi.a > 0.5 && hi.a < 0.9) col = mix(col, vec3(0.48, 0.18, 0.16), 0.35);
    // light: soft terminator, never fully dark
    if (uFlat < 0.5) {
      float d = dot(normalize(vNormalW), normalize(uSun));
      float l = smoothstep(-0.25, 0.45, d);
      col *= mix(0.5, 1.06, l);
      col += vec3(0.05, 0.035, 0.0) * smoothstep(0.2, 1.0, d);
    }
    fragColor = vec4(col, 1.0);
  }`;

const atmoVert = /* glsl */ `
  varying vec3 vN; varying vec3 vV;
  void main() { vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const atmoFrag = /* glsl */ `
  varying vec3 vN; varying vec3 vV; uniform vec3 uColor;
  void main() { float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(uColor, f * 0.55); }`;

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
    let baseData = baseCache.get(map.version);
    if (!baseData) { baseData = paintBase(map, raster, W, H); baseCache.set(map.version, baseData); }
    const baseTex = new THREE.DataTexture(baseData, W, H, THREE.RGBAFormat);
    baseTex.magFilter = THREE.LinearFilter; baseTex.minFilter = THREE.LinearMipmapLinearFilter; baseTex.generateMipmaps = true;
    baseTex.wrapS = THREE.RepeatWrapping; baseTex.anisotropy = 8; baseTex.needsUpdate = true;
    const info = new Uint8Array(S * S * 4);
    map.regions.forEach((r, i) => { info[i * 4] = r.type === 'land' ? 128 : r.type === 'ice' ? 255 : 0; info[i * 4 + 1] = r.holding ? 255 : 0; });
    const mk = (d: Uint8Array) => { const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.stateTex = mk(this.stateData); this.hiTex = mk(this.hiData);
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: vert, fragmentShader: frag,
      uniforms: {
        uId: { value: idTex }, uBase: { value: baseTex }, uState: { value: this.stateTex }, uHi: { value: this.hiTex }, uInfo: { value: mk(info) },
        uTexel: { value: new THREE.Vector2(1 / W, 1 / H) }, uSun: { value: new THREE.Vector3(1, 0.3, 0.6) }, uFlat: { value: 0 }, uTime: { value: 0 },
        uDetail: { value: 1 }, uAnyHi: { value: 0 },
      },
    });
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96), this.mat);
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), this.mat);
    this.plane.visible = false;
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 64, 32), new THREE.ShaderMaterial({
      vertexShader: atmoVert, fragmentShader: atmoFrag, uniforms: { uColor: { value: new THREE.Color('#e8d6a8') } },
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
  setWorld(owner: number[], nations: NationColor[], units: Unit[]) {
    this.colors = new Map(nations.map((n) => [n.id, n.color]));
    this.stateData.fill(0);
    owner.forEach((o, i) => {
      if (o <= 0) return;
      const c = new THREE.Color(this.colors.get(o) || '#888888');
      this.stateData[i * 4] = c.r * 255; this.stateData[i * 4 + 1] = c.g * 255; this.stateData[i * 4 + 2] = c.b * 255; this.stateData[i * 4 + 3] = 255;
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
    if (this.hover !== null) this.hiData[this.hover * 4 + 2] = 255;
    this.hiTex.needsUpdate = true;
    this.mat.uniforms.uAnyHi.value = targets.length ? 1 : 0;
    this.lastHi = { targets, selected, danger };
  }
  private lastHi = { targets: [] as number[], selected: null as number | null, danger: [] as number[] };
  setArrows(arrows: Arrow[]) { this.arrows = arrows; this.buildArrows(); }
  setFlat(flat: boolean) {
    if (flat === this.flat) return;
    this.flat = flat;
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
  };
  private mats = new Map<string, THREE.Material>();
  private matFor(color: string, kind: 'solid' | 'flat' = 'solid') {
    const k = color + kind;
    if (!this.mats.has(k)) this.mats.set(k, kind === 'solid' ? new THREE.MeshLambertMaterial({ color }) : new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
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
      const m = new THREE.Mesh(this.geo.ring, this.matFor('#2b2420', 'flat'));
      const p = this.pos(r.id, 0.0015);
      m.position.copy(p);
      m.lookAt(p.clone().add(this.normal(p)));
      this.markerGroup.add(m);
    }
  }
  private spriteCache = new Map<string, THREE.SpriteMaterial>();
  private tokenMat(kind: 'legion' | 'fleet' | 'garrison', color: string) {
    const k = kind + color;
    const hit = this.spriteCache.get(k);
    if (hit) return hit;
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const x = c.getContext('2d')!;
    x.lineJoin = 'round'; x.lineCap = 'round';
    const ink = '#2b2420', paper = '#efe6d2';
    // soft drop shadow so tokens sit on the map
    x.fillStyle = 'rgba(43,36,32,0.28)';
    x.beginPath(); x.ellipse(48, 86, 22, 6, 0, 0, Math.PI * 2); x.fill();
    if (kind === 'legion') {
      x.beginPath();
      x.moveTo(48, 8); x.lineTo(78, 18); x.lineTo(78, 44); x.bezierCurveTo(78, 64, 64, 76, 48, 84); x.bezierCurveTo(32, 76, 18, 64, 18, 44); x.lineTo(18, 18); x.closePath();
      x.fillStyle = color; x.fill(); x.lineWidth = 5; x.strokeStyle = ink; x.stroke();
      x.strokeStyle = paper; x.lineWidth = 6;
      x.beginPath(); x.moveTo(48, 22); x.lineTo(48, 66); x.moveTo(32, 38); x.lineTo(64, 38); x.stroke();
    } else if (kind === 'fleet') {
      x.beginPath(); x.arc(48, 46, 34, 0, Math.PI * 2); x.fillStyle = color; x.fill(); x.lineWidth = 5; x.strokeStyle = ink; x.stroke();
      x.fillStyle = paper; x.strokeStyle = ink; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(26, 52); x.lineTo(70, 52); x.lineTo(62, 64); x.lineTo(34, 64); x.closePath(); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(48, 50); x.lineTo(48, 22); x.lineTo(64, 46); x.closePath(); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(45, 26); x.lineTo(32, 46); x.lineTo(45, 46); x.closePath(); x.fill(); x.stroke();
    } else {
      x.fillStyle = color; x.strokeStyle = ink; x.lineWidth = 4;
      x.beginPath(); x.moveTo(28, 82); x.lineTo(30, 30); x.lineTo(26, 30); x.lineTo(26, 16); x.lineTo(36, 16); x.lineTo(36, 22); x.lineTo(44, 22); x.lineTo(44, 16); x.lineTo(52, 16); x.lineTo(52, 22); x.lineTo(60, 22); x.lineTo(60, 16); x.lineTo(70, 16); x.lineTo(70, 30); x.lineTo(66, 30); x.lineTo(68, 82); x.closePath();
      x.fill(); x.stroke();
      x.fillStyle = ink; x.fillRect(43, 60, 10, 22);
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
      const col = u.nation === 0 ? '#a99f8a' : this.colors.get(u.nation) || '#777';
      const sp = new THREE.Sprite(this.tokenMat(kind, col));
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
        const m = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.024, 32), this.matFor(a.color, 'flat'));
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
      const col = a.failed ? '#7a2e2a' : a.color;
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
    const x = Math.min(this.W - 1, Math.max(0, Math.floor(hit.uv.x * this.W)));
    const y = Math.min(this.H - 1, Math.max(0, Math.floor((1 - hit.uv.y) * this.H)));
    const id = this.raster[y * this.W + x];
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
    const tok = (this.flat ? 0.05 : 0.042) * s;
    this.unitGroup.children.forEach((c) => c.scale.set(tok, tok, 1));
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
    const draw = (text: string, x: number, y: number, font: string, color: string, spacing: number) => {
      ctx.font = font;
      (ctx as any).letterSpacing = spacing + 'px';
      const w = ctx.measureText(text).width + 6, h = 14;
      if (!fits(x - w / 2, y - h / 2, w, h)) return;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(239,230,210,0.75)';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color; ctx.fillText(text, x, y);
    };
    // continent and ocean names at a distance
    if (level === 0) {
      for (const [name, p] of this.continentCentres()) {
        const s = this.project(p);
        if (s) draw(name.replace(/^the /, '').toUpperCase(), s.x, s.y, '600 13px "Fraunces Variable", Georgia, serif', name.startsWith('the') ? '#2f4658' : '#3a2e24', 4);
      }
      return;
    }
    const regions = this.map.regions.filter((r) => r.type !== 'ice' && (level === 2 || r.holding || (r.type === 'sea' && r.terrain === 'deep' && r.id % 5 === 0)));
    for (const r of regions) {
      const s = this.project(this.posLL(r.lat, r.lon, 0.003));
      if (!s) continue;
      const land = r.type === 'land';
      const label = land ? r.name.toUpperCase() : r.name;
      draw(label, s.x, s.y + 13, land ? `${r.holding ? 600 : 500} ${r.holding ? 10 : 9}px "Fraunces Variable", Georgia, serif` : 'italic 400 10px "Fraunces Variable", Georgia, serif', land ? '#2b2420' : '#2c4558', land ? 1.4 : 0.5);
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
