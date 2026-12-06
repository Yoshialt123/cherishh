import * as THREE from 'three';

export interface TreeCharmHandle {
  pivot: THREE.Group;
  photoMat: THREE.MeshPhysicalMaterial;
  defaultTex: THREE.CanvasTexture;
  phase: number;
  baseRotZ: number;
  baseRotX: number;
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
  charms: TreeCharmHandle[];
  charmMeshes: THREE.Object3D[];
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
  grad.addColorStop(0.0, '#464d61');
  grad.addColorStop(0.35, '#596178');
  grad.addColorStop(0.7, '#3f4659');
  grad.addColorStop(1.0, '#4a5166');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, w, h);

  const rand = seededRandom(4211);
  for (let i = 0; i < 160; i++) {
    const x = rand() * w;
    const width = 1.5 + rand() * 5;
    const dark = rand() > 0.45;
    aCtx.strokeStyle = dark
      ? 'rgba(30, 34, 48, 0.36)'
      : 'rgba(130, 146, 178, 0.22)';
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

  // 5 overlapping delicate sakura petals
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

    // Subtle petal veins
    ctx.strokeStyle = 'rgba(42, 92, 176, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, -88);
    ctx.stroke();

    ctx.restore();
  }

  // Luminous golden-sapphire center stamens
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

function createDefaultCharmTexture(
  index: number,
  anisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d')!;

  const palettes = [
    ['#dbeafe', '#6ea4eb', '#2a5ca8'],
    ['#e6efff', '#8cb9f5', '#3e73c4'],
    ['#d7e7ff', '#5d93df', '#244d8f'],
  ];
  const pal = palettes[index % palettes.length];
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, pal[0]);
  grad.addColorStop(0.55, pal[1]);
  grad.addColorStop(1, pal[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle botanical heart & star emblem
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(index % 2 === 0 ? '♡' : '✿', size / 2, size / 2 - 10);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '600 18px sans-serif';
  ctx.fillText('Cherish Memory', size / 2, size / 2 + 44);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Generates a tapered organic branch/trunk TubeGeometry along a 3D Catmull-Rom curve.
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
    // Smooth organic taper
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
  contactShadowMap: THREE.CanvasTexture
): CherishTreeBuildResult {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  const rand = seededRandom(20261206);

  const root = new THREE.Group();
  const canopyGroup = new THREE.Group();
  root.add(canopyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  const barkTex = createBarkTextures(anisotropy);
  const blossomTex = createBlossomTexture(anisotropy);
  disposables.push(barkTex.map, barkTex.bump, blossomTex);

  // Bark material (rough matte organic bark contrasting glossy blue petals)
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex.map,
    bumpMap: barkTex.bump,
    bumpScale: 0.04,
    roughness: 0.9,
    metalness: 0.04,
  });
  disposables.push(barkMat);

  /* ---------------- 1. GROUNDED GARDEN ISLAND MOUND & STONES ---------------- */
  const moundPoints = [
    new THREE.Vector2(0.0, 0.24),
    new THREE.Vector2(0.55, 0.22),
    new THREE.Vector2(1.25, 0.14),
    new THREE.Vector2(1.95, 0.05),
    new THREE.Vector2(2.35, 0.0),
  ];
  const islandGeo = new THREE.LatheGeometry(moundPoints, 48);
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

  // Soft radial contact shadow beneath mound
  const shadowGeo = new THREE.PlaneGeometry(7.2, 7.2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.005;
  root.add(shadowPlane);
  disposables.push(shadowGeo, shadowMat);

  // Stone perimeter accents seated into the mound
  const stoneGeo = new THREE.DodecahedronGeometry(0.18, 1);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.05,
  });
  const stoneCount = 16;
  const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
  stoneInst.castShadow = true;
  stoneInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const stonePalette = [0x8d9cb5, 0xa2b1c9, 0x73849e, 0xb8c5da];

  for (let i = 0; i < stoneCount; i++) {
    const ang = (i / stoneCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const rad = 1.65 + rand() * 0.52;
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

  /* ---------------- 2. TRUNK, FLARING ROOTS & BRANCH NETWORK ---------------- */
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0.08, 0.85, 0.04),
    new THREE.Vector3(-0.06, 1.85, -0.04),
    new THREE.Vector3(0.05, 2.75, 0.03),
    new THREE.Vector3(0.0, 3.35, 0.0),
  ]);
  const trunkGeo = createTaperedBranchGeometry(trunkCurve, 28, 14, 0.34, 0.14);
  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  root.add(trunkMesh);
  disposables.push(trunkGeo);

  // 5 Flaring Roots anchoring trunk into mound
  for (let r = 0; r < 5; r++) {
    const ang = (r / 5) * Math.PI * 2 + 0.25;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.14, 0.55, Math.sin(ang) * 0.14),
      new THREE.Vector3(Math.cos(ang) * 0.42, 0.22, Math.sin(ang) * 0.42),
      new THREE.Vector3(Math.cos(ang) * 0.82, 0.03, Math.sin(ang) * 0.82),
    ]);
    const rGeo = createTaperedBranchGeometry(rootCurve, 12, 8, 0.14, 0.03);
    const rMesh = new THREE.Mesh(rGeo, barkMat);
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    root.add(rMesh);
    disposables.push(rGeo);
  }

  // Sweeping Boughs + Sub-branches collecting blossom & charm anchors
  interface BoughSpec {
    start: [number, number, number];
    mid: [number, number, number];
    end: [number, number, number];
    rStart: number;
    rEnd: number;
  }

  const boughSpecs: BoughSpec[] = [
    // Lower sweeping boughs
    { start: [0.02, 2.15, 0.02], mid: [0.85, 2.75, 0.45], end: [1.95, 3.05, 0.85], rStart: 0.14, rEnd: 0.042 },
    { start: [-0.02, 2.25, 0.0], mid: [-0.95, 2.85, 0.55], end: [-2.0, 3.15, 0.72], rStart: 0.135, rEnd: 0.04 },
    { start: [0.0, 2.35, -0.02], mid: [0.6, 3.0, -1.0], end: [1.55, 3.35, -1.75], rStart: 0.13, rEnd: 0.04 },
    { start: [-0.02, 2.45, -0.02], mid: [-0.8, 3.1, -0.95], end: [-1.75, 3.55, -1.55], rStart: 0.125, rEnd: 0.038 },
    // Mid-crown boughs
    { start: [0.03, 2.8, 0.02], mid: [0.25, 3.6, 0.95], end: [0.45, 4.3, 1.75], rStart: 0.12, rEnd: 0.035 },
    { start: [-0.02, 2.95, 0.02], mid: [-1.1, 3.85, 0.1], end: [-1.95, 4.45, 0.15], rStart: 0.115, rEnd: 0.035 },
    { start: [0.02, 3.05, 0.0], mid: [1.05, 3.95, -0.15], end: [1.85, 4.55, -0.25], rStart: 0.115, rEnd: 0.035 },
    // Crown apex
    { start: [0.0, 3.25, 0.0], mid: [0.15, 4.15, -0.25], end: [0.25, 4.95, -0.55], rStart: 0.11, rEnd: 0.03 },
    { start: [0.0, 3.25, 0.0], mid: [-0.25, 4.2, 0.25], end: [-0.35, 5.05, 0.45], rStart: 0.105, rEnd: 0.03 },
  ];

  const foliageCenters: THREE.Vector3[] = [];
  const charmAnchors: THREE.Vector3[] = [];

  boughSpecs.forEach((spec, idx) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...spec.start),
      new THREE.Vector3(...spec.mid),
      new THREE.Vector3(...spec.end),
    ]);
    const bGeo = createTaperedBranchGeometry(curve, 18, 10, spec.rStart, spec.rEnd);
    const bMesh = new THREE.Mesh(bGeo, barkMat);
    bMesh.castShadow = true;
    canopyGroup.add(bMesh);
    disposables.push(bGeo);

    // Collect mid/end points for foliage clouds
    foliageCenters.push(curve.getPoint(0.68));
    foliageCenters.push(curve.getPoint(0.95));

    // Attach 2 secondary fork twigs per main bough
    for (let f = 0; f < 2; f++) {
      const origin = curve.getPoint(0.55 + f * 0.28);
      const ang = idx * 1.3 + f * 2.4 + (rand() - 0.5) * 0.6;
      const reach = 0.72 + rand() * 0.45;
      const tip = new THREE.Vector3(
        origin.x + Math.cos(ang) * reach,
        origin.y + 0.32 + rand() * 0.48,
        origin.z + Math.sin(ang) * reach
      );
      const midFork = origin.clone().lerp(tip, 0.5);
      midFork.y += 0.16;
      const subCurve = new THREE.CatmullRomCurve3([origin, midFork, tip]);
      const subGeo = createTaperedBranchGeometry(subCurve, 10, 6, 0.042, 0.015);
      const subMesh = new THREE.Mesh(subGeo, barkMat);
      subMesh.castShadow = true;
      canopyGroup.add(subMesh);
      disposables.push(subGeo);

      foliageCenters.push(tip.clone());
      foliageCenters.push(subCurve.getPoint(0.65));

      // First 16 outer branch undersides hold hanging memory charms
      if (charmAnchors.length < 16) {
        charmAnchors.push(
          new THREE.Vector3(
            tip.x * 0.92,
            tip.y - 0.08,
            tip.z * 0.92
          )
        );
      }
    }
  });

  /* ---------------- 3. LUMINOUS BLUE CANOPY (INSTANCED BLOSSOMS & LEAVES) ---------------- */
  // Curved sakura-blossom quad card
  const blossomGeo = new THREE.PlaneGeometry(0.32, 0.32, 2, 2);
  const bPos = blossomGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    // Subtle petal cup curvature
    bPos.setZ(i, -(x * x + y * y) * 1.35);
  }
  blossomGeo.computeVertexNormals();

  const blossomMat = new THREE.MeshPhysicalMaterial({
    map: blossomTex,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.44,
    metalness: 0.02,
    sheen: 0.65,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(0xcde4ff),
    emissive: new THREE.Color(0x133875),
    emissiveIntensity: 0.16,
  });
  disposables.push(blossomGeo, blossomMat);

  const blossomCount = 1350;
  const blossomMesh = new THREE.InstancedMesh(
    blossomGeo,
    blossomMat,
    blossomCount
  );
  blossomMesh.castShadow = true;
  blossomMesh.receiveShadow = true;

  const blueCanopyPalette = [
    0x2f6ec9, // Sapphire bloom
    0x4d8ee6, // Cerulean
    0x7ab4f7, // Sky blue
    0xa9d2ff, // Ice sakura
    0x397ad4, // Royal cobalt
  ];

  for (let i = 0; i < blossomCount; i++) {
    const center = foliageCenters[i % foliageCenters.length];
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const radius = Math.pow(rand(), 0.55) * 0.88;

    dummy.position.set(
      center.x + Math.sin(phi) * Math.cos(theta) * radius,
      center.y + Math.cos(phi) * radius * 0.62 + 0.12,
      center.z + Math.sin(phi) * Math.sin(theta) * radius
    );
    dummy.rotation.set(
      (rand() - 0.5) * 1.4,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 1.4
    );
    const s = 0.78 + rand() * 0.52;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    blossomMesh.setMatrixAt(i, dummy.matrix);

    tmpColor.setHex(
      blueCanopyPalette[Math.floor(rand() * blueCanopyPalette.length)]
    );
    blossomMesh.setColorAt(i, tmpColor);
  }
  blossomMesh.instanceMatrix.needsUpdate = true;
  if (blossomMesh.instanceColor) blossomMesh.instanceColor.needsUpdate = true;
  blossomMesh.computeBoundingSphere();
  canopyGroup.add(blossomMesh);

  // Deep teal-indigo botanical leaves tucked inside canopy
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.08, 0.11, 0, 0.24);
  leafShape.quadraticCurveTo(-0.08, 0.11, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.04,
  });
  disposables.push(leafGeo, leafMat);

  const leafCount = 420;
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  const leafPalette = [0x24566e, 0x2f6c82, 0x1d475e, 0x3b7d8f];

  for (let i = 0; i < leafCount; i++) {
    const center = foliageCenters[i % foliageCenters.length];
    const theta = rand() * Math.PI * 2;
    const rad = rand() * 0.68;
    dummy.position.set(
      center.x + Math.cos(theta) * rad,
      center.y + (rand() - 0.45) * 0.45,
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

  /* ---------------- 4. HANGING MEMORY CHARMS (POLAROIDS) ---------------- */
  const cordGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.34, 6);
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xd9c28f,
    metalness: 0.72,
    roughness: 0.28,
  });
  const gemGeo = new THREE.OctahedronGeometry(0.036, 0);
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0x7cb8ff,
    roughness: 0.15,
    metalness: 0.1,
    clearcoat: 1.0,
  });
  const frameGeo = new THREE.BoxGeometry(0.32, 0.39, 0.018);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xfefdff,
    roughness: 0.5,
    metalness: 0.04,
  });
  const photoPlaneGeo = new THREE.PlaneGeometry(0.265, 0.265);
  disposables.push(cordGeo, cordMat, gemGeo, gemMat, frameGeo, frameMat, photoPlaneGeo);

  const charms: TreeCharmHandle[] = [];
  const charmMeshes: THREE.Object3D[] = [];

  charmAnchors.forEach((anchor, idx) => {
    const pivot = new THREE.Group();
    pivot.position.copy(anchor);
    const baseRotY = Math.atan2(anchor.x, anchor.z);
    pivot.rotation.y = baseRotY;

    const cord = new THREE.Mesh(cordGeo, cordMat);
    cord.position.y = -0.17;
    pivot.add(cord);

    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.position.y = -0.33;
    pivot.add(gem);

    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.y = -0.54;
    frame.castShadow = true;
    frame.userData.charmIndex = idx;
    pivot.add(frame);

    const defaultTex = createDefaultCharmTexture(idx, anisotropy);
    const photoMat = new THREE.MeshPhysicalMaterial({
      map: defaultTex,
      roughness: 0.25,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
    });
    disposables.push(defaultTex, photoMat);

    // Front and back photo planes so it looks rich from 360° orbit
    const photoFront = new THREE.Mesh(photoPlaneGeo, photoMat);
    photoFront.position.set(0, -0.515, 0.0105);
    photoFront.userData.charmIndex = idx;
    pivot.add(photoFront);

    const photoBack = new THREE.Mesh(photoPlaneGeo, photoMat);
    photoBack.position.set(0, -0.515, -0.0105);
    photoBack.rotation.y = Math.PI;
    photoBack.userData.charmIndex = idx;
    pivot.add(photoBack);

    charmMeshes.push(frame, photoFront, photoBack);

    const baseRotZ = (rand() - 0.5) * 0.06;
    const baseRotX = (rand() - 0.5) * 0.04;
    pivot.rotation.z = baseRotZ;
    pivot.rotation.x = baseRotX;

    canopyGroup.add(pivot);
    charms.push({
      pivot,
      photoMat,
      defaultTex,
      phase: idx * 0.72 + rand() * 0.5,
      baseRotZ,
      baseRotX,
    });
  });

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

  const petalCount = 72;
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
    charms,
    charmMeshes,
    islandMat,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
