import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const MAX_TREE_PHOTOS = 1024;
export const TREE_ATLAS_GRID = 16;
export const TREE_ATLAS_SLOTS = TREE_ATLAS_GRID * TREE_ATLAS_GRID; // 256 per atlas
export const TREE_ATLAS_BATCHES = Math.ceil(MAX_TREE_PHOTOS / TREE_ATLAS_SLOTS); // 4

export interface TreeCharmPlacement {
  index: number;
  anchor: THREE.Vector3;
  baseRotY: number;
  baseRotZ: number;
  baseRotX: number;
  phase: number;
  jitterScale: number;
}

export interface TreeAtlasBatch {
  batchIndex: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  geometry: THREE.BufferGeometry;
  mesh: THREE.InstancedMesh;
  tileSize: number;
  dirty: boolean;
}

export interface TreePetalParticle {
  x: number;
  y: number;
  z: number;
  vy: number;
  vx: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  phase: number;
  scale: number;
}

export interface CherishTreeBuildResult {
  root: THREE.Group;
  canopyGroup: THREE.Group;
  blossomMesh: THREE.InstancedMesh;
  leafMesh: THREE.InstancedMesh;
  fallingPetalMesh: THREE.InstancedMesh;
  fallingPetals: TreePetalParticle[];
  charmPlacements: TreeCharmPlacement[];
  cordInstMesh: THREE.InstancedMesh;
  gemInstMesh: THREE.InstancedMesh;
  frameInstMesh: THREE.InstancedMesh;
  getAtlasBatch: (batchIndex: number) => TreeAtlasBatch;
  getActiveAtlasMeshes: () => THREE.InstancedMesh[];
  setActiveCharmCount: (photoCount: number) => number;
  getActiveCharmCount: () => number;
  getCharmScale: () => number;
  drawPlaceholderTile: (globalIndex: number) => void;
  islandMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function createBarkTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const aCanvas = createCanvas(w, h);
  const bCanvas = createCanvas(w, h);
  const aCtx = aCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;

  const grad = aCtx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, '#444b60');
  grad.addColorStop(0.35, '#59637c');
  grad.addColorStop(0.7, '#3d4559');
  grad.addColorStop(1.0, '#4a5268');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, w, h);

  const rand = seededRandom(4211);
  for (let i = 0; i < 180; i++) {
    const x = rand() * w;
    const width = 1.5 + rand() * 5;
    const dark = rand() > 0.45;
    aCtx.strokeStyle = dark
      ? 'rgba(28, 32, 46, 0.38)'
      : 'rgba(138, 154, 188, 0.24)';
    aCtx.lineWidth = width;
    aCtx.beginPath();
    aCtx.moveTo(x, 0);
    aCtx.bezierCurveTo(
      x + (rand() - 0.5) * 18,
      h * 0.33,
      x + (rand() - 0.5) * 18,
      h * 0.66,
      x + (rand() - 0.5) * 10,
      h
    );
    aCtx.stroke();

    bCtx.strokeStyle = dark
      ? 'rgba(42, 42, 42, 0.45)'
      : 'rgba(205, 205, 205, 0.38)';
    bCtx.lineWidth = width;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x + (rand() - 0.5) * 8, h);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 4);

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.anisotropy = anisotropy;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 4);

  return { map, bump };
}

function createBlossomTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i / 5) * Math.PI * 2);

    const pGrad = ctx.createRadialGradient(0, -18, 4, 0, -68, 72);
    pGrad.addColorStop(0.0, '#f4f9ff');
    pGrad.addColorStop(0.28, '#cde2ff');
    pGrad.addColorStop(0.85, '#9dc6fb');
    pGrad.addColorStop(1.0, '#eff6ff');

    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.bezierCurveTo(-38, -28, -46, -86, -8, -108);
    ctx.lineTo(0, -96);
    ctx.lineTo(8, -108);
    ctx.bezierCurveTo(46, -86, 38, -28, 0, -6);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(42, 92, 176, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, -88);
    ctx.stroke();

    ctx.restore();
  }

  const centerGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 22);
  centerGrad.addColorStop(0.0, '#fff7d6');
  centerGrad.addColorStop(0.65, '#ffe08a');
  centerGrad.addColorStop(1.0, 'rgba(135, 185, 255, 0)');
  ctx.fillStyle = centerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function paintDefaultTile(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  tileSize: number,
  globalIndex: number
) {
  const palettes = [
    ['#dbeafe', '#6ea4eb', '#2a5ca8'],
    ['#e6efff', '#8cb9f5', '#3e73c4'],
    ['#d7e7ff', '#5d93df', '#244d8f'],
  ];
  const pal = palettes[globalIndex % palettes.length];
  const grad = ctx.createLinearGradient(dx, dy, dx + tileSize, dy + tileSize);
  grad.addColorStop(0, pal[0]);
  grad.addColorStop(0.55, pal[1]);
  grad.addColorStop(1, pal[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(dx, dy, tileSize, tileSize);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
  ctx.font = `bold ${Math.round(tileSize * 0.34)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    globalIndex % 2 === 0 ? '♡' : '✿',
    dx + tileSize / 2,
    dy + tileSize * 0.46
  );

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = `600 ${Math.max(9, Math.round(tileSize * 0.1))}px sans-serif`;
  ctx.fillText('Cherish', dx + tileSize / 2, dy + tileSize * 0.74);
}

/**
 * Generates a tapered organic branch/trunk geometry along a 3D Catmull-Rom curve.
 */
function createTaperedBranchGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radialSegments: number,
  radiusStart: number,
  radiusEnd: number
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, P);
    const r = radiusStart + (radiusEnd - radiusStart) * Math.pow(u, 0.85);
    const normalVec = frames.normals[i];
    const binormalVec = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      N.x = cos * normalVec.x + sin * binormalVec.x;
      N.y = cos * normalVec.y + sin * binormalVec.y;
      N.z = cos * normalVec.z + sin * binormalVec.z;
      N.normalize();

      vertex.x = P.x + r * N.x;
      vertex.y = P.y + r * N.y;
      vertex.z = P.z + r * N.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(N.x, N.y, N.z);
      uvs.push(j / radialSegments, u);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = (radialSegments + 1) * i + j;
      const b = (radialSegments + 1) * (i + 1) + j;
      const c = (radialSegments + 1) * (i + 1) + (j + 1);
      const d = (radialSegments + 1) * i + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function buildBlueCherishTree(
  renderer: THREE.WebGLRenderer,
  contactShadowMap: THREE.CanvasTexture,
  isSoftwareGl = false
): CherishTreeBuildResult {
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy() || 1);
  const rand = seededRandom(20261206);

  const root = new THREE.Group();
  const canopyGroup = new THREE.Group();
  root.add(canopyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  const barkTex = createBarkTextures(anisotropy);
  const blossomTex = createBlossomTexture(anisotropy);
  disposables.push(barkTex.map, barkTex.bump, blossomTex);

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex.map,
    bumpMap: barkTex.bump,
    bumpScale: 0.04,
    roughness: 0.9,
    metalness: 0.04,
  });
  disposables.push(barkMat);

  /* ---------------- 1. GROUNDED GARDEN ISLAND MOUND, MOSS RING & STONES ---------------- */
  const moundPoints = [
    new THREE.Vector2(0.0, 0.28),
    new THREE.Vector2(0.55, 0.25),
    new THREE.Vector2(1.25, 0.16),
    new THREE.Vector2(2.05, 0.06),
    new THREE.Vector2(2.55, 0.0),
  ];
  const islandGeo = new THREE.LatheGeometry(moundPoints, 44);
  const islandMat = new THREE.MeshStandardMaterial({
    color: 0xdbe7f5,
    roughness: 0.88,
    metalness: 0.02,
  });
  const islandMesh = new THREE.Mesh(islandGeo, islandMat);
  islandMesh.receiveShadow = true;
  islandMesh.position.y = 0;
  root.add(islandMesh);
  disposables.push(islandGeo, islandMat);

  const shadowGeo = new THREE.PlaneGeometry(7.6, 7.6);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.005;
  root.add(shadowPlane);
  disposables.push(shadowGeo, shadowMat);

  const stoneGeo = new THREE.DodecahedronGeometry(0.18, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.05,
  });
  const stoneCount = 18;
  const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
  stoneInst.castShadow = !isSoftwareGl;
  stoneInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const stonePalette = [0x8d9cb5, 0xa2b1c9, 0x73849e, 0xb8c5da];

  for (let i = 0; i < stoneCount; i++) {
    const ang = (i / stoneCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const rad = 1.65 + rand() * 0.58;
    dummy.position.set(Math.cos(ang) * rad, 0.04, Math.sin(ang) * rad);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(
      0.85 + rand() * 0.85,
      0.45 + rand() * 0.35,
      0.75 + rand() * 0.75
    );
    dummy.updateMatrix();
    stoneInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(stonePalette[i % stonePalette.length]);
    stoneInst.setColorAt(i, tmpColor);
  }
  stoneInst.instanceMatrix.needsUpdate = true;
  if (stoneInst.instanceColor) stoneInst.instanceColor.needsUpdate = true;
  stoneInst.computeBoundingSphere();
  root.add(stoneInst);
  disposables.push(stoneGeo, stoneMat);

  // Delicate moss cushions & scattered ground petals around roots
  const groundPetalGeo = new THREE.CircleGeometry(0.055, 6);
  groundPetalGeo.rotateX(-Math.PI / 2);
  const groundPetalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.02,
  });
  const groundPetalCount = 140;
  const groundPetalInst = new THREE.InstancedMesh(
    groundPetalGeo,
    groundPetalMat,
    groundPetalCount
  );
  const groundPetalPalette = [0x7ab4f7, 0xa9d2ff, 0xcde2ff, 0x5c96e6];
  for (let i = 0; i < groundPetalCount; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = 0.55 + Math.pow(rand(), 0.7) * 1.75;
    const moundY = Math.max(0.012, 0.24 * (1 - rad / 2.55));
    dummy.position.set(Math.cos(ang) * rad, moundY, Math.sin(ang) * rad);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(0.8 + rand() * 0.7, 1, 0.6 + rand() * 0.5);
    dummy.updateMatrix();
    groundPetalInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(groundPetalPalette[i % groundPetalPalette.length]);
    groundPetalInst.setColorAt(i, tmpColor);
  }
  groundPetalInst.instanceMatrix.needsUpdate = true;
  if (groundPetalInst.instanceColor) groundPetalInst.instanceColor.needsUpdate = true;
  groundPetalInst.computeBoundingSphere();
  root.add(groundPetalInst);
  disposables.push(groundPetalGeo, groundPetalMat);

  /* ---------------- 2. TRUNK, FLARING ROOTS & STYLISH BRANCH NETWORK ---------------- */
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0.09, 0.85, 0.04),
    new THREE.Vector3(-0.07, 1.85, -0.04),
    new THREE.Vector3(0.05, 2.75, 0.03),
    new THREE.Vector3(0.0, 3.45, 0.0),
  ]);
  const trunkGeo = createTaperedBranchGeometry(trunkCurve, 22, 12, 0.36, 0.14);
  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = !isSoftwareGl;
  trunkMesh.receiveShadow = true;
  root.add(trunkMesh);
  disposables.push(trunkGeo);

  for (let r = 0; r < 6; r++) {
    const ang = (r / 6) * Math.PI * 2 + 0.25;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.14, 0.58, Math.sin(ang) * 0.14),
      new THREE.Vector3(Math.cos(ang) * 0.45, 0.22, Math.sin(ang) * 0.45),
      new THREE.Vector3(Math.cos(ang) * 0.9, 0.03, Math.sin(ang) * 0.9),
    ]);
    const rGeo = createTaperedBranchGeometry(rootCurve, 10, 7, 0.14, 0.03);
    const rMesh = new THREE.Mesh(rGeo, barkMat);
    rMesh.castShadow = !isSoftwareGl;
    rMesh.receiveShadow = true;
    root.add(rMesh);
    disposables.push(rGeo);
  }

  interface BoughSpec {
    start: [number, number, number];
    mid: [number, number, number];
    end: [number, number, number];
    rStart: number;
    rEnd: number;
  }

  const boughSpecs: BoughSpec[] = [
    // Lower sweeping boughs (front, sides, back)
    { start: [0.02, 2.1, 0.04], mid: [0.95, 2.7, 0.58], end: [2.08, 3.02, 1.02], rStart: 0.145, rEnd: 0.042 },
    { start: [-0.02, 2.18, 0.02], mid: [-1.0, 2.78, 0.62], end: [-2.12, 3.08, 0.88], rStart: 0.14, rEnd: 0.042 },
    { start: [0.0, 2.25, 0.04], mid: [0.08, 2.95, 1.08], end: [0.18, 3.42, 2.05], rStart: 0.135, rEnd: 0.04 },
    { start: [0.0, 2.35, -0.02], mid: [0.68, 3.0, -1.05], end: [1.65, 3.35, -1.85], rStart: 0.13, rEnd: 0.04 },
    { start: [-0.02, 2.42, -0.02], mid: [-0.82, 3.08, -1.0], end: [-1.8, 3.5, -1.65], rStart: 0.128, rEnd: 0.038 },
    // Mid-crown spreading boughs
    { start: [0.03, 2.75, 0.02], mid: [0.45, 3.55, 1.02], end: [0.85, 4.22, 1.85], rStart: 0.12, rEnd: 0.036 },
    { start: [-0.03, 2.8, 0.02], mid: [-0.55, 3.6, 0.98], end: [-0.95, 4.28, 1.78], rStart: 0.12, rEnd: 0.036 },
    { start: [-0.02, 2.95, 0.02], mid: [-1.15, 3.85, 0.1], end: [-2.05, 4.42, 0.18], rStart: 0.115, rEnd: 0.035 },
    { start: [0.02, 3.02, 0.0], mid: [1.1, 3.92, -0.15], end: [1.98, 4.48, -0.22], rStart: 0.115, rEnd: 0.035 },
    { start: [0.0, 3.08, -0.02], mid: [-0.12, 3.95, -1.05], end: [-0.22, 4.45, -1.92], rStart: 0.11, rEnd: 0.034 },
    // Upper crown spires
    { start: [0.0, 3.25, 0.0], mid: [0.22, 4.2, -0.35], end: [0.42, 5.05, -0.68], rStart: 0.105, rEnd: 0.03 },
    { start: [0.0, 3.3, 0.0], mid: [-0.28, 4.25, 0.28], end: [-0.45, 5.12, 0.55], rStart: 0.105, rEnd: 0.03 },
  ];

  const foliageCenters: THREE.Vector3[] = [];
  const boughTips: THREE.Vector3[] = [];
  const physicalAnchorCurves: THREE.CatmullRomCurve3[] = [];

  boughSpecs.forEach((spec, idx) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...spec.start),
      new THREE.Vector3(...spec.mid),
      new THREE.Vector3(...spec.end),
    ]);
    const bGeo = createTaperedBranchGeometry(curve, 14, 8, spec.rStart, spec.rEnd);
    const bMesh = new THREE.Mesh(bGeo, barkMat);
    bMesh.castShadow = !isSoftwareGl;
    canopyGroup.add(bMesh);
    disposables.push(bGeo);

    foliageCenters.push(curve.getPoint(0.58));
    foliageCenters.push(curve.getPoint(0.84));
    const endPt = curve.getPoint(1);
    foliageCenters.push(endPt);
    boughTips.push(endPt);

    // Sub-branches extending outward & slightly arching so charms hang cleanly from twigs
    for (let f = 0; f < 3; f++) {
      const origin = curve.getPoint(0.46 + f * 0.24);
      const ang = idx * 1.45 + f * 2.1 + (rand() - 0.5) * 0.5;
      const reach = 0.65 + rand() * 0.45;
      const tip = new THREE.Vector3(
        origin.x + Math.cos(ang) * reach,
        origin.y + 0.24 + rand() * 0.44,
        origin.z + Math.sin(ang) * reach
      );
      const midFork = origin.clone().lerp(tip, 0.52);
      midFork.y += 0.18;
      const subCurve = new THREE.CatmullRomCurve3([origin, midFork, tip]);
      const subGeo = createTaperedBranchGeometry(subCurve, 8, 5, 0.04, 0.014);
      const subMesh = new THREE.Mesh(subGeo, barkMat);
      canopyGroup.add(subMesh);
      disposables.push(subGeo);

      foliageCenters.push(tip.clone());
      foliageCenters.push(subCurve.getPoint(0.62));
      physicalAnchorCurves.push(subCurve);
    }
  });

  /* ---------------- 2B. DRAPED SILK MEMORY GARLANDS & FAIRY LIGHTS ---------------- */
  // Graceful catenary champagne-gold silk ribbons spanning between bough tips & mid-boughs
  // so every hanging memory photo is visibly tied onto a real physical branch or garland!
  const garlandMat = new THREE.MeshStandardMaterial({
    color: 0xe6d0a0,
    roughness: 0.34,
    metalness: 0.65,
  });
  disposables.push(garlandMat);

  const garlandPairIndices: Array<[number, number, number]> = [
    // Perimeter draped garlands connecting adjacent outer boughs (front/sides/back)
    [0, 2, 0.38],
    [2, 1, 0.38],
    [1, 4, 0.42],
    [4, 3, 0.44],
    [3, 0, 0.42],
    // Mid-tier sweeping swags
    [5, 6, 0.34],
    [6, 7, 0.36],
    [7, 9, 0.38],
    [9, 8, 0.38],
    [8, 5, 0.36],
    // Cross-canopy cathedral arches linking lower to upper boughs
    [0, 8, 0.3],
    [1, 7, 0.3],
    [2, 5, 0.28],
    [2, 6, 0.28],
    [5, 11, 0.26],
    [8, 10, 0.26],
    [7, 11, 0.26],
    [9, 10, 0.28],
  ];

  const garlandCurves: THREE.CatmullRomCurve3[] = [];
  const fairyOrbPositions: THREE.Vector3[] = [];
  const weepingStartPoints: THREE.Vector3[] = [];

  garlandPairIndices.forEach(([aIdx, bIdx, sag], gIdx) => {
    const pA = boughTips[aIdx % boughTips.length];
    const pB = boughTips[bIdx % boughTips.length];
    const q1 = pA.clone().lerp(pB, 0.28);
    q1.y -= sag * 0.72;
    const mid = pA.clone().lerp(pB, 0.5);
    mid.y -= sag;
    const q3 = pA.clone().lerp(pB, 0.72);
    q3.y -= sag * 0.72;

    const gCurve = new THREE.CatmullRomCurve3([pA, q1, mid, q3, pB]);
    const gGeo = new THREE.TubeGeometry(gCurve, 22, 0.011, 6, false);
    const gMesh = new THREE.Mesh(gGeo, garlandMat);
    canopyGroup.add(gMesh);
    disposables.push(gGeo);

    garlandCurves.push(gCurve);
    physicalAnchorCurves.push(gCurve);

    // Dot every garland with tiny glowing fairy-light pearl beads + foliage pockets
    const beads = 8;
    for (let b = 1; b < beads; b++) {
      const pt = gCurve.getPoint(b / beads);
      fairyOrbPositions.push(pt);
      if (b % 2 === 0 && gIdx < 12) {
        weepingStartPoints.push(pt.clone());
      }
    }
  });

  // Glowing Fairy Light Orbs tucked along garlands & boughs
  const orbGeo = new THREE.SphereGeometry(0.032, 8, 8);
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: new THREE.Color(0xffdfa0),
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.1,
  });
  const orbMesh = new THREE.InstancedMesh(
    orbGeo,
    orbMat,
    fairyOrbPositions.length
  );
  fairyOrbPositions.forEach((pt, i) => {
    dummy.position.copy(pt);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(i % 2 === 0 ? 1.05 : 0.76);
    dummy.updateMatrix();
    orbMesh.setMatrixAt(i, dummy.matrix);
  });
  orbMesh.instanceMatrix.needsUpdate = true;
  orbMesh.computeBoundingSphere();
  canopyGroup.add(orbMesh);
  disposables.push(orbGeo, orbMat);

  /* ---------------- 3. LUMINOUS BLUE CANOPY & WEEPING BLOSSOM TENDRILS ---------------- */
  const blossomGeo = new THREE.PlaneGeometry(0.34, 0.34, 2, 2);
  const bPos = blossomGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    bPos.setZ(i, -(x * x + y * y) * 1.35);
  }
  blossomGeo.computeVertexNormals();

  const blossomMat = new THREE.MeshStandardMaterial({
    map: blossomTex,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.46,
    metalness: 0.02,
    emissive: new THREE.Color(0x133875),
    emissiveIntensity: 0.2,
  });
  disposables.push(blossomGeo, blossomMat);

  // Add weeping blossom vine droplets hanging cleanly under garland points & bough tips
  const weepingBlossomCount = weepingStartPoints.length * 4;
  const canopyBlossomCount = 1950;
  const totalBlossomCount = canopyBlossomCount + weepingBlossomCount;
  const blossomMesh = new THREE.InstancedMesh(
    blossomGeo,
    blossomMat,
    totalBlossomCount
  );
  blossomMesh.receiveShadow = true;

  const blueCanopyPalette = [
    0x2f6ec9,
    0x4d8ee6,
    0x7ab4f7,
    0xa9d2ff,
    0x397ad4,
  ];

  for (let i = 0; i < canopyBlossomCount; i++) {
    const center = foliageCenters[i % foliageCenters.length];
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const radius = Math.pow(rand(), 0.55) * 0.94;

    dummy.position.set(
      center.x + Math.sin(phi) * Math.cos(theta) * radius,
      center.y + Math.cos(phi) * radius * 0.64 + 0.14,
      center.z + Math.sin(phi) * Math.sin(theta) * radius
    );
    dummy.rotation.set(
      (rand() - 0.5) * 1.4,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 1.4
    );
    const s = 0.78 + rand() * 0.56;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    blossomMesh.setMatrixAt(i, dummy.matrix);

    tmpColor.setHex(
      blueCanopyPalette[Math.floor(rand() * blueCanopyPalette.length)]
    );
    blossomMesh.setColorAt(i, tmpColor);
  }

  // Weeping sakura / wisteria tendrils draping gently below outer garlands
  for (let w = 0; w < weepingStartPoints.length; w++) {
    const origin = weepingStartPoints[w];
    for (let d = 0; d < 4; d++) {
      const idx = canopyBlossomCount + w * 4 + d;
      dummy.position.set(
        origin.x + (rand() - 0.5) * 0.08,
        origin.y - 0.09 * (d + 1),
        origin.z + (rand() - 0.5) * 0.08
      );
      dummy.rotation.set(
        (rand() - 0.5) * 0.9,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.9
      );
      dummy.scale.setScalar(0.68 - d * 0.09);
      dummy.updateMatrix();
      blossomMesh.setMatrixAt(idx, dummy.matrix);
      tmpColor.setHex(
        blueCanopyPalette[(w + d + 2) % blueCanopyPalette.length]
      );
      blossomMesh.setColorAt(idx, tmpColor);
    }
  }

  blossomMesh.instanceMatrix.needsUpdate = true;
  if (blossomMesh.instanceColor) blossomMesh.instanceColor.needsUpdate = true;
  blossomMesh.computeBoundingSphere();
  canopyGroup.add(blossomMesh);

  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.08, 0.11, 0, 0.24);
  leafShape.quadraticCurveTo(-0.08, 0.11, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 5);
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.04,
  });
  disposables.push(leafGeo, leafMat);

  const leafCount = 560;
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  const leafPalette = [0x24566e, 0x2f6c82, 0x1d475e, 0x3b7d8f];

  for (let i = 0; i < leafCount; i++) {
    const center = foliageCenters[i % foliageCenters.length];
    const theta = rand() * Math.PI * 2;
    const rad = rand() * 0.72;
    dummy.position.set(
      center.x + Math.cos(theta) * rad,
      center.y + (rand() - 0.45) * 0.46,
      center.z + Math.sin(theta) * rad
    );
    dummy.rotation.set(
      (rand() - 0.5) * 1.2,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 1.2
    );
    dummy.scale.setScalar(0.85 + rand() * 0.45);
    dummy.updateMatrix();
    leafMesh.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(leafPalette[i % leafPalette.length]);
    leafMesh.setColorAt(i, tmpColor);
  }
  leafMesh.instanceMatrix.needsUpdate = true;
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  leafMesh.computeBoundingSphere();
  canopyGroup.add(leafMesh);

  /* ---------------- 4. SCALABLE INSTANCED HANGING MEMORIES (UP TO 1,024) ---------------- */
  // Every Polaroid hangs straight from a physical branch twig or draped canopy garland:
  // Top loop clasp sits at y = 0 (anchor point), champagne ribbon string goes down to y = -0.38,
  // sapphire crystal bead sits at y = -0.38, Polaroid frame & image sit at y = -0.59.
  const cordTubeGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.39, 5);
  cordTubeGeo.translate(0, -0.195, 0);
  const hookRingGeo = new THREE.TorusGeometry(0.022, 0.005, 6, 12);
  hookRingGeo.translate(0, 0.002, 0);
  const cordGeo = mergeGeometries(
    [cordTubeGeo.toNonIndexed(), hookRingGeo.toNonIndexed()],
    false
  );
  cordTubeGeo.dispose();
  hookRingGeo.dispose();

  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xe3c88b,
    metalness: 0.68,
    roughness: 0.28,
  });

  const gemGeo = new THREE.OctahedronGeometry(0.036, 0);
  gemGeo.translate(0, -0.385, 0);
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0x7cb8ff,
    roughness: 0.18,
    metalness: 0.25,
    emissive: new THREE.Color(0x1e4b94),
    emissiveIntensity: 0.22,
  });

  const frameGeo = new THREE.BoxGeometry(0.32, 0.39, 0.018);
  frameGeo.translate(0, -0.59, 0);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xfefdff,
    roughness: 0.52,
    metalness: 0.04,
  });

  const frontPhotoGeo = new THREE.PlaneGeometry(0.265, 0.265);
  frontPhotoGeo.translate(0, -0.565, 0.0105);
  const backPhotoGeo = new THREE.PlaneGeometry(0.265, 0.265);
  backPhotoGeo.rotateY(Math.PI);
  backPhotoGeo.translate(0, -0.565, -0.0105);
  const basePhotoGeo = mergeGeometries([frontPhotoGeo, backPhotoGeo]);
  frontPhotoGeo.dispose();
  backPhotoGeo.dispose();

  disposables.push(
    cordGeo,
    cordMat,
    gemGeo,
    gemMat,
    frameGeo,
    frameMat,
    basePhotoGeo
  );

  const cordInstMesh = new THREE.InstancedMesh(cordGeo, cordMat, MAX_TREE_PHOTOS);
  const gemInstMesh = new THREE.InstancedMesh(gemGeo, gemMat, MAX_TREE_PHOTOS);
  const frameInstMesh = new THREE.InstancedMesh(
    frameGeo,
    frameMat,
    MAX_TREE_PHOTOS
  );
  cordInstMesh.frustumCulled = false;
  gemInstMesh.frustumCulled = false;
  frameInstMesh.frustumCulled = false;
  canopyGroup.add(cordInstMesh, gemInstMesh, frameInstMesh);

  // Place ALL 1,024 anchors directly ON real sub-branch twigs and draped garlands
  // so NOT A SINGLE cord ever floats disconnected from the tree!
  // Put front-facing draped garland anchors first so low photo counts (1..36) look picture-perfect.
  const frontOrderedCurves: THREE.CatmullRomCurve3[] = [
    garlandCurves[0],
    garlandCurves[1],
    garlandCurves[12],
    garlandCurves[13],
    garlandCurves[5],
    garlandCurves[6],
    garlandCurves[9],
    ...garlandCurves,
    ...physicalAnchorCurves,
  ];

  const charmPlacements: TreeCharmPlacement[] = [];
  const goldenFrac = 0.618033988749895;

  for (let i = 0; i < MAX_TREE_PHOTOS; i++) {
    const curve = frontOrderedCurves[i % frontOrderedCurves.length];
    // Deterministic spread along middle 76% of the branch/garland curve
    const u = 0.12 + ((i * goldenFrac + Math.floor(i / frontOrderedCurves.length) * 0.19) % 0.78);
    const anchor = curve.getPoint(u);

    charmPlacements.push({
      index: i,
      anchor,
      baseRotY: Math.atan2(anchor.x, anchor.z),
      baseRotZ: (rand() - 0.5) * 0.055,
      baseRotX: (rand() - 0.5) * 0.035,
      phase: (i % 64) * 0.37 + rand() * 0.5,
      jitterScale: 0.9 + rand() * 0.18,
    });
  }

  // On-demand Texture Atlas Batches (each batch holds 256 photos on a single 16x16 atlas)
  const atlasCanvasSize = isSoftwareGl ? 1024 : 2048;
  const tileSize = atlasCanvasSize / TREE_ATLAS_GRID;
  const atlasBatches: (TreeAtlasBatch | null)[] = new Array(
    TREE_ATLAS_BATCHES
  ).fill(null);

  const createAtlasBatch = (batchIndex: number): TreeAtlasBatch => {
    const canvas = createCanvas(atlasCanvasSize, atlasCanvasSize);
    const ctx = canvas.getContext('2d')!;
    const pad = 1.5 / atlasCanvasSize;
    const tileNorm = 1 / TREE_ATLAS_GRID;

    const uvRects = new Float32Array(TREE_ATLAS_SLOTS * 4);
    for (let slot = 0; slot < TREE_ATLAS_SLOTS; slot++) {
      const col = slot % TREE_ATLAS_GRID;
      const row = Math.floor(slot / TREE_ATLAS_GRID);
      const globalIdx = batchIndex * TREE_ATLAS_SLOTS + slot;

      paintDefaultTile(ctx, col * tileSize, row * tileSize, tileSize, globalIdx);

      uvRects[slot * 4] = col * tileNorm + pad;
      uvRects[slot * 4 + 1] = 1 - (row + 1) * tileNorm + pad;
      uvRects[slot * 4 + 2] = tileNorm - pad * 2;
      uvRects[slot * 4 + 3] = tileNorm - pad * 2;
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;

    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.34,
      metalness: 0.02,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <uv_pars_vertex>',
          `#include <uv_pars_vertex>\nattribute vec4 aUvRect;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = aUvRect.xy + vMapUv * aUvRect.zw;\n#endif`
        );
    };
    material.customProgramCacheKey = () => 'cherish-tree-atlas-v1';

    const geometry = basePhotoGeo.clone();
    geometry.setAttribute(
      'aUvRect',
      new THREE.InstancedBufferAttribute(uvRects, 4)
    );

    const mesh = new THREE.InstancedMesh(geometry, material, TREE_ATLAS_SLOTS);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.userData.atlasBatchIndex = batchIndex;
    canopyGroup.add(mesh);

    disposables.push(texture, material, geometry);

    return {
      batchIndex,
      canvas,
      ctx,
      texture,
      material,
      geometry,
      mesh,
      tileSize,
      dirty: false,
    };
  };

  const getAtlasBatch = (batchIndex: number): TreeAtlasBatch => {
    const safeIdx = Math.max(0, Math.min(TREE_ATLAS_BATCHES - 1, batchIndex));
    if (!atlasBatches[safeIdx]) {
      atlasBatches[safeIdx] = createAtlasBatch(safeIdx);
    }
    return atlasBatches[safeIdx]!;
  };

  getAtlasBatch(0);

  let activeCharmCount = 16;
  let currentCharmScale = 1.0;

  const setActiveCharmCount = (photoCount: number): number => {
    const clamped = Math.max(
      16,
      Math.min(MAX_TREE_PHOTOS, photoCount || 16)
    );
    activeCharmCount = clamped;

    const t = Math.max(0, Math.min(1, (clamped - 24) / (MAX_TREE_PHOTOS - 24)));
    currentCharmScale = 1.0 - Math.pow(t, 0.55) * 0.52;

    cordInstMesh.count = clamped;
    gemInstMesh.count = clamped;
    frameInstMesh.count = clamped;
    frameInstMesh.castShadow = !isSoftwareGl && clamped <= 64;

    const neededBatches = Math.ceil(clamped / TREE_ATLAS_SLOTS);
    for (let b = 0; b < neededBatches; b++) {
      const batch = getAtlasBatch(b);
      const start = b * TREE_ATLAS_SLOTS;
      batch.mesh.count = Math.max(0, Math.min(TREE_ATLAS_SLOTS, clamped - start));
      batch.mesh.visible = batch.mesh.count > 0;
    }
    for (let b = neededBatches; b < TREE_ATLAS_BATCHES; b++) {
      const batch = atlasBatches[b];
      if (batch) {
        batch.mesh.count = 0;
        batch.mesh.visible = false;
      }
    }

    return clamped;
  };

  const getActiveAtlasMeshes = (): THREE.InstancedMesh[] => {
    const out: THREE.InstancedMesh[] = [];
    for (let b = 0; b < TREE_ATLAS_BATCHES; b++) {
      const batch = atlasBatches[b];
      if (batch && batch.mesh.visible && batch.mesh.count > 0) {
        out.push(batch.mesh);
      }
    }
    return out;
  };

  const drawPlaceholderTile = (globalIndex: number) => {
    if (globalIndex < 0 || globalIndex >= MAX_TREE_PHOTOS) return;
    const batchIdx = Math.floor(globalIndex / TREE_ATLAS_SLOTS);
    const slot = globalIndex % TREE_ATLAS_SLOTS;
    const batch = getAtlasBatch(batchIdx);
    const col = slot % TREE_ATLAS_GRID;
    const row = Math.floor(slot / TREE_ATLAS_GRID);
    paintDefaultTile(
      batch.ctx,
      col * batch.tileSize,
      row * batch.tileSize,
      batch.tileSize,
      globalIndex
    );
    batch.dirty = true;
  };

  setActiveCharmCount(16);

  /* ---------------- 5. DRIFTING FALLING PETALS ---------------- */
  const fallingPetalGeo = new THREE.PlaneGeometry(0.11, 0.14);
  const fallingPetalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    roughness: 0.42,
    emissive: 0x2a66bd,
    emissiveIntensity: 0.22,
  });
  disposables.push(fallingPetalGeo, fallingPetalMat);

  const petalCount = 78;
  const fallingPetalMesh = new THREE.InstancedMesh(
    fallingPetalGeo,
    fallingPetalMat,
    petalCount
  );
  fallingPetalMesh.frustumCulled = false;

  const fallingPetals: TreePetalParticle[] = [];
  for (let i = 0; i < petalCount; i++) {
    const p: TreePetalParticle = {
      x: (rand() - 0.5) * 4.6,
      y: 0.4 + rand() * 4.4,
      z: (rand() - 0.5) * 4.6,
      vy: 0.28 + rand() * 0.32,
      vx: (rand() - 0.5) * 0.24,
      vz: (rand() - 0.5) * 0.24,
      rx: rand() * Math.PI * 2,
      ry: rand() * Math.PI * 2,
      rz: rand() * Math.PI * 2,
      phase: rand() * Math.PI * 2,
      scale: 0.65 + rand() * 0.6,
    };
    fallingPetals.push(p);
    tmpColor.setHex(blueCanopyPalette[i % blueCanopyPalette.length]);
    fallingPetalMesh.setColorAt(i, tmpColor);
  }
  if (fallingPetalMesh.instanceColor) {
    fallingPetalMesh.instanceColor.needsUpdate = true;
  }
  root.add(fallingPetalMesh);

  return {
    root,
    canopyGroup,
    blossomMesh,
    leafMesh,
    fallingPetalMesh,
    fallingPetals,
    charmPlacements,
    cordInstMesh,
    gemInstMesh,
    frameInstMesh,
    getAtlasBatch,
    getActiveAtlasMeshes,
    setActiveCharmCount,
    getActiveCharmCount: () => activeCharmCount,
    getCharmScale: () => currentCharmScale,
    drawPlaceholderTile,
    islandMat,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
