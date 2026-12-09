import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BluePetalVariant, ProceduralTextureSet } from './textures';

export interface TulipControlHandle {
  id: number;
  name: string;
  note: string;
  anchorGroup: THREE.Group;
  swayGroup: THREE.Group;
  headGroup: THREE.Group;
  pistilMesh: THREE.Mesh;
  stamenGroup: THREE.Group;
  innerPetals: THREE.Mesh[];
  outerPetals: THREE.Mesh[];
  baseY: number;
  baseHeadScale: number;
  delay: number;
  isOpen: boolean;
  openProgress: number;
  bounceVelocity: number;
  bounceOffset: number;
  baseRotation: THREE.Euler;
}

export interface LilyControlHandle {
  id: number;
  name: string;
  note: string;
  anchorGroup: THREE.Group;
  swayGroup: THREE.Group;
  headGroup: THREE.Group;
  stamenGroup: THREE.Group;
  innerTepals: THREE.Mesh[];
  outerTepals: THREE.Mesh[];
  baseY: number;
  baseHeadScale: number;
  delay: number;
  isOpen: boolean;
  openProgress: number;
  bounceVelocity: number;
  bounceOffset: number;
  baseRotation: THREE.Euler;
}

export interface BouquetBuildResult {
  rootGroup: THREE.Group;
  tulips: TulipControlHandle[];
  lilies: LilyControlHandle[];
  leafGroup: THREE.Group;
  forgetMeNotGroup: THREE.Group;
  babysBreathGroup: THREE.Group;
  ribbonGroup: THREE.Group;
  charmGroup: THREE.Group;
  frontLeftFold: THREE.Mesh;
  frontRightFold: THREE.Mesh;
  clickableFlowers: THREE.Object3D[];
  clickablePaper: THREE.Object3D[];
  dispose: () => void;
}

interface TulipPlacement {
  name: string;
  note: string;
  variant: BluePetalVariant;
  tip: [number, number, number];
  mid: [number, number, number];
  tilt: [number, number, number];
  scale: number;
  delay: number;
}

interface LilyPlacement {
  name: string;
  note: string;
  tip: [number, number, number];
  mid: [number, number, number];
  tilt: [number, number, number];
  scale: number;
  delay: number;
}

// 11 Richly Layered Blue Tulips forming a dense, overflowing florist dome
const TULIP_LAYOUT: TulipPlacement[] = [
  {
    name: 'Royal Center Tulip',
    note: 'A deep sapphire bloom right at the heart — always thinking of you ♡',
    variant: 'sapphire',
    tip: [0.02, 4.24, 0.04],
    mid: [0.04, 2.75, 0.02],
    tilt: [0.05, 0.15, -0.04],
    scale: 1.08,
    delay: 0.06,
  },
  {
    name: 'Left Crown Tulip',
    note: 'Soft cerulean petals catching the morning light just for Cherish ✿',
    variant: 'cerulean',
    tip: [-0.68, 3.92, 0.22],
    mid: [-0.32, 2.68, 0.1],
    tilt: [0.16, 0.55, 0.22],
    scale: 0.98,
    delay: 0.12,
  },
  {
    name: 'Right Crown Tulip',
    note: 'Every shade of blue reminds me of calm skies with you ♡',
    variant: 'powder',
    tip: [0.7, 3.88, 0.18],
    mid: [0.34, 2.65, 0.08],
    tilt: [0.14, -0.5, -0.23],
    scale: 0.98,
    delay: 0.18,
  },
  {
    name: 'Back Sapphire Tulip',
    note: 'Quiet cobalt warmth woven into the upper crown ♡',
    variant: 'sapphire',
    tip: [-0.32, 4.02, -0.48],
    mid: [-0.14, 2.78, -0.22],
    tilt: [-0.14, 0.3, 0.12],
    scale: 0.96,
    delay: 0.22,
  },
  {
    name: 'Back Powder Tulip',
    note: 'Soft morning-mist petals lifting the bouquet high ✿',
    variant: 'powder',
    tip: [0.38, 3.98, -0.46],
    mid: [0.18, 2.75, -0.2],
    tilt: [-0.14, -0.35, -0.14],
    scale: 0.95,
    delay: 0.26,
  },
  {
    name: 'Front Sapphire Tulip',
    note: 'A quiet little reminder that you are deeply loved today ♡',
    variant: 'sapphire',
    tip: [-0.26, 3.4, 0.72],
    mid: [-0.14, 2.42, 0.36],
    tilt: [0.38, 0.25, 0.12],
    scale: 0.94,
    delay: 0.3,
  },
  {
    name: 'Front Cerulean Tulip',
    note: 'Even across any distance, this bouquet is all yours ✿',
    variant: 'cerulean',
    tip: [0.36, 3.36, 0.68],
    mid: [0.18, 2.4, 0.34],
    tilt: [0.36, -0.3, -0.15],
    scale: 0.93,
    delay: 0.34,
  },
  {
    name: 'Left Wing Tulip',
    note: 'Powder blue and soft velvet sheen — made to brighten your day ♡',
    variant: 'powder',
    tip: [-1.18, 3.32, -0.14],
    mid: [-0.56, 2.4, -0.06],
    tilt: [-0.04, 0.9, 0.36],
    scale: 0.92,
    delay: 0.38,
  },
  {
    name: 'Right Wing Tulip',
    note: 'Hold onto the gentle moments; more blooms are on the way ♡',
    variant: 'sapphire',
    tip: [1.16, 3.26, -0.18],
    mid: [0.54, 2.38, -0.08],
    tilt: [-0.06, -0.88, -0.35],
    scale: 0.92,
    delay: 0.42,
  },
  {
    name: 'Collar Left Tulip',
    note: 'Nestled gently by the front wrap just for your smile ✿',
    variant: 'cerulean',
    tip: [-0.74, 3.04, 0.64],
    mid: [-0.36, 2.25, 0.3],
    tilt: [0.42, 0.65, 0.28],
    scale: 0.89,
    delay: 0.46,
  },
  {
    name: 'Collar Right Tulip',
    note: 'Tucked among tiny blue stars to keep your day bright ♡',
    variant: 'sapphire',
    tip: [0.76, 3.02, 0.6],
    mid: [0.36, 2.24, 0.28],
    tilt: [0.42, -0.62, -0.28],
    scale: 0.89,
    delay: 0.5,
  },
];

// 5 Sculpted Interactive 3D Blue Oriental Lilies nestled seamlessly through the crown
const LILY_LAYOUT: LilyPlacement[] = [
  {
    name: 'Heart Star Blue Lily',
    note: 'A luminous blue star lily unfolding its heart just for Cherish ✿',
    tip: [0.02, 3.68, 0.52],
    mid: [0.02, 2.55, 0.24],
    tilt: [0.48, 0.05, 0.0],
    scale: 1.02,
    delay: 0.14,
  },
  {
    name: 'Left Starlight Blue Lily',
    note: 'Crisp porcelain petals painted in sapphire — pure grace and devotion ♡',
    tip: [-0.88, 3.55, 0.34],
    mid: [-0.42, 2.48, 0.16],
    tilt: [0.34, 0.68, 0.28],
    scale: 0.94,
    delay: 0.24,
  },
  {
    name: 'Right Starlight Blue Lily',
    note: 'Radiant blue lily starlight brightening every corner of your day ✿',
    tip: [0.9, 3.5, 0.32],
    mid: [0.44, 2.46, 0.14],
    tilt: [0.34, -0.66, -0.28],
    scale: 0.94,
    delay: 0.32,
  },
  {
    name: 'Upper Crown Blue Lily',
    note: 'Tall and serene — a gentle wish for peace and happiness ♡',
    tip: [-0.14, 4.18, -0.32],
    mid: [-0.08, 2.86, -0.14],
    tilt: [-0.18, 0.22, 0.1],
    scale: 0.92,
    delay: 0.4,
  },
  {
    name: 'Back Crest Blue Lily',
    note: 'Softly framing the crown so every angle blooms richly ✿',
    tip: [0.68, 3.88, -0.58],
    mid: [0.32, 2.72, -0.28],
    tilt: [-0.28, -0.55, -0.2],
    scale: 0.88,
    delay: 0.48,
  },
];

/**
 * Creates a sculpted, double-curved 3D tulip petal BufferGeometry.
 */
function createTulipPetalGeometry(
  width: number,
  height: number,
  cupDepth: number,
  tipCurveIn: number
): THREE.BufferGeometry {
  const segU = 12;
  const segV = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const widthEnvelope =
      Math.pow(Math.sin(Math.pow(v, 0.72) * Math.PI), 0.75) *
      (0.22 + 0.85 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5));
    const halfW = width * 0.5 * Math.max(0.08, widthEnvelope);

    const bellyZ =
      Math.sin(v * Math.PI) * cupDepth -
      Math.pow(Math.max(0, v - 0.55) / 0.45, 2) * tipCurveIn;

    const y = v * height * (1 - 0.04 * v * v);

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = (iu / segU) * 2 - 1;
      const x = uNorm * halfW;

      const cupZ =
        -(uNorm * uNorm) * (width * 0.24) * Math.sin(v * Math.PI * 0.92);

      const pleat =
        Math.cos(uNorm * Math.PI * 2.5) * 0.009 * Math.sin(v * Math.PI) +
        Math.sin(uNorm * Math.PI * 3.0) * 0.005 * Math.pow(v, 2.4);

      positions.push(x, y, bellyZ + cupZ + pleat);
      uvs.push(iu / segU, v);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a sculpted Oriental Blue Lily tepal (lanceolate petal curving outward with ruffled margins & reflexed tip).
 * Pivot at base (0, 0, 0), rising along +Y and arcing outward along +Z.
 */
function createLilyPetalGeometry(
  maxWidth: number,
  length: number,
  reflexCurl: number
): THREE.BufferGeometry {
  const segU = 12;
  const segV = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    // Lanceolate lily tepal profile: slender throat tapering smoothly to pointed apex
    const widthEnv =
      Math.sin(Math.pow(v, 0.78) * Math.PI) * (0.28 + 0.85 * Math.sin(v * Math.PI * 0.8));
    const halfW = maxWidth * 0.5 * Math.max(0.03, widthEnv);

    // Trumpet throat rises up (+Y) then arches gracefully outward (+Z) & curls backward at apex
    const outZ = Math.pow(v, 1.42) * reflexCurl;
    const riseY = v * length * (1 - 0.34 * Math.pow(v, 1.9));

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = (iu / segU) * 2 - 1;
      const x = uNorm * halfW;

      // Central nectar groove ridge + outward margin curl + gentle botanical edge ruffle
      const groove = (1 - Math.abs(uNorm)) * 0.018 * Math.sin(v * Math.PI);
      const edgeCurl = -(uNorm * uNorm) * 0.026 * Math.sin(v * Math.PI);
      const ruffle =
        Math.sin(v * Math.PI * 5) *
        0.014 *
        Math.pow(Math.abs(uNorm), 1.6) *
        Math.sin(v * Math.PI);

      positions.push(x, riseY + groove + edgeCurl + ruffle, outZ);
      uvs.push(iu / segU, v);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single rounded spoon-shaped petal pointing radially outward (+Z)
 * for a 5-petal Forget-Me-Not (Myosotis) corolla.
 */
function createSingleForgetMeNotPetalGeo(
  length = 0.068,
  maxWidth = 0.064
): THREE.BufferGeometry {
  const segU = 6;
  const segV = 7;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const wEnv = Math.sin(Math.pow(v, 0.52) * Math.PI) * (0.28 + 0.72 * v);
    const halfW = maxWidth * 0.5 * Math.max(0.08, wEnv);
    const r = 0.012 + v * length;
    const liftY = Math.sin(v * Math.PI * 0.65) * 0.014 - Math.pow(v, 3) * 0.004;

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = (iu / segU) * 2 - 1;
      const x = uNorm * halfW;
      const dish = uNorm * uNorm * 0.006 * Math.sin(v * Math.PI);
      positions.push(x, liftY + dish, r);
      uvs.push(iu / segU, v);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createForgetMeNotCorollaGeo(): THREE.BufferGeometry {
  const petalTemplate = createSingleForgetMeNotPetalGeo(0.072, 0.068);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const g = petalTemplate.clone();
    g.rotateY((i / 5) * Math.PI * 2);
    parts.push(g);
  }
  petalTemplate.dispose();
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

function createForgetMeNotCenterGeo(): THREE.BufferGeometry {
  const torus = new THREE.TorusGeometry(0.015, 0.007, 8, 16);
  torus.rotateX(Math.PI / 2);
  torus.translate(0, 0.009, 0);

  const dome = new THREE.SphereGeometry(0.012, 10, 8);
  dome.scale(1, 0.65, 1);
  dome.translate(0, 0.008, 0);

  const merged = mergeGeometries([torus.toNonIndexed(), dome.toNonIndexed()], false);
  torus.dispose();
  dome.dispose();
  merged.computeVertexNormals();
  return merged;
}

function createBabysBreathStarGeo(): THREE.BufferGeometry {
  const p1 = new THREE.SphereGeometry(0.026, 6, 5);
  p1.scale(1.45, 0.5, 0.65);

  const p2 = new THREE.SphereGeometry(0.026, 6, 5);
  p2.scale(0.65, 0.5, 1.45);

  const center = new THREE.SphereGeometry(0.014, 6, 5);
  center.translate(0, 0.007, 0);

  const merged = mergeGeometries(
    [p1.toNonIndexed(), p2.toNonIndexed(), center.toNonIndexed()],
    false
  );
  p1.dispose();
  p2.dispose();
  center.dispose();
  merged.computeVertexNormals();
  return merged;
}

function createEucalyptusLeafGeo(): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(0.145, 0.175, 4, 4);
  const pos = plane.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const normY = y / 0.0875;
    const ovalScale = Math.sqrt(Math.max(0.06, 1 - normY * normY * 0.86));
    const cuppedZ = -(x * x) * 1.4 + Math.cos(normY * 1.1) * 0.012;
    pos.setXYZ(i, x * ovalScale, y + 0.085, cuppedZ);
  }
  plane.computeVertexNormals();
  return plane;
}

function createHeartCharmGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.035);
  s.bezierCurveTo(0.025, 0.068, 0.075, 0.045, 0.075, 0.0);
  s.bezierCurveTo(0.075, -0.045, 0.022, -0.075, 0, -0.105);
  s.bezierCurveTo(-0.022, -0.075, -0.075, -0.045, -0.075, 0.0);
  s.bezierCurveTo(-0.075, 0.045, -0.025, 0.068, 0, 0.035);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.center();
  return geo;
}

/**
 * Wide flat satin ribbon strip draping over the lower wrap cone with a V-swallowtail notch tip.
 */
function createFlatRibbonTailGeo(sign: number): THREE.BufferGeometry {
  const segU = 4;
  const segV = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sign * 0.045, -0.02, 0.345),
    new THREE.Vector3(sign * 0.16, -0.28, 0.405),
    new THREE.Vector3(sign * 0.25, -0.58, 0.445),
    new THREE.Vector3(sign * 0.34, -0.92, 0.495),
  ]);

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const pt = tailCurve.getPoint(v);
    const halfW = THREE.MathUtils.lerp(0.052, 0.076, v);
    const ripple = Math.sin(v * Math.PI * 2.5) * 0.012;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const uNorm = u * 2 - 1;
      // Swallowtail notch at the very bottom (v -> 1)
      const notch = v > 0.88 ? (1 - Math.abs(uNorm)) * 0.055 * ((v - 0.88) / 0.12) : 0;
      const vx = pt.x + uNorm * halfW * Math.cos(sign * 0.22);
      const vy = pt.y + notch;
      const vz = pt.z + ripple - uNorm * halfW * Math.sin(sign * 0.22) * 0.35;
      positions.push(vx, vy, vz);
      uvs.push(u, v);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createLeafGeometry(
  length: number,
  maxWidth: number,
  archDrop: number
): THREE.BufferGeometry {
  const segU = 8;
  const segV = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const widthEnv = Math.sin(Math.pow(v, 0.68) * Math.PI) * (1 - 0.15 * v);
    const halfW = maxWidth * 0.5 * Math.max(0.04, widthEnv);

    const forwardZ = Math.pow(v, 1.35) * archDrop;
    const y =
      v * length - Math.pow(Math.max(0, v - 0.45), 2.1) * (archDrop * 0.68);

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = (iu / segU) * 2 - 1;
      const x = uNorm * halfW;
      const vCrease = Math.abs(uNorm) * 0.055 * (1 - v * 0.4);
      const curl = uNorm * uNorm * 0.025 * v;
      positions.push(x, y, forwardZ + vCrease + curl);
      uvs.push(iu / segU, v);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createWrapperSheetGeometry(options: {
  bottomRadius: number;
  topRadius: number;
  height: number;
  arcStart: number;
  arcLength: number;
  pleatFreq: number;
  pleatAmp: number;
  topScallopAmp: number;
  radialSegs?: number;
  heightSegs?: number;
}): THREE.BufferGeometry {
  const {
    bottomRadius,
    topRadius,
    height,
    arcStart,
    arcLength,
    pleatFreq,
    pleatAmp,
    topScallopAmp,
    radialSegs = 28,
    heightSegs = 14,
  } = options;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= heightSegs; iv++) {
    const v = iv / heightSegs;
    const flare = Math.pow(v, 1.15);
    const baseR = THREE.MathUtils.lerp(bottomRadius, topRadius, flare);

    for (let iu = 0; iu <= radialSegs; iu++) {
      const u = iu / radialSegs;
      const theta = arcStart + u * arcLength;

      const pleat =
        Math.sin(u * Math.PI * pleatFreq) * pleatAmp * Math.pow(v, 1.3);
      const r = baseR + pleat;

      const scallop =
        Math.sin(u * Math.PI) * topScallopAmp * Math.pow(v, 2.2) +
        Math.cos(u * Math.PI * 3) * (topScallopAmp * 0.18) * Math.pow(v, 2.0);

      const x = Math.sin(theta) * r;
      const z = Math.cos(theta) * r;
      const y = v * height + scallop;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const row = radialSegs + 1;
  for (let iv = 0; iv < heightSegs; iv++) {
    for (let iu = 0; iu < radialSegs; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildBlueBouquet(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): BouquetBuildResult {
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };

  const rootGroup = new THREE.Group();
  rootGroup.name = 'BlueTulipLilyBouquet';

  // Shared PBR Materials
  const petalMaterials: Record<BluePetalVariant, THREE.MeshPhysicalMaterial> = {
    sapphire: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: textures.petalMaps.sapphire,
        bumpMap: textures.petalBumpMap,
        bumpScale: 0.012,
        roughnessMap: textures.petalRoughnessMap,
        roughness: 0.36,
        metalness: 0.02,
        sheen: 0.85,
        sheenRoughness: 0.34,
        sheenColor: new THREE.Color('#c7e1ff'),
        side: THREE.DoubleSide,
      })
    ),
    cerulean: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: textures.petalMaps.cerulean,
        bumpMap: textures.petalBumpMap,
        bumpScale: 0.011,
        roughnessMap: textures.petalRoughnessMap,
        roughness: 0.34,
        metalness: 0.02,
        sheen: 0.85,
        sheenRoughness: 0.32,
        sheenColor: new THREE.Color('#d9ecff'),
        side: THREE.DoubleSide,
      })
    ),
    powder: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: textures.petalMaps.powder,
        bumpMap: textures.petalBumpMap,
        bumpScale: 0.01,
        roughnessMap: textures.petalRoughnessMap,
        roughness: 0.32,
        metalness: 0.01,
        sheen: 0.9,
        sheenRoughness: 0.3,
        sheenColor: new THREE.Color('#eef6ff'),
        side: THREE.DoubleSide,
      })
    ),
  };

  const lilyPetalMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.lilyMap,
      bumpMap: textures.lilyBumpMap,
      bumpScale: 0.016,
      roughness: 0.3,
      metalness: 0.01,
      sheen: 0.92,
      sheenRoughness: 0.28,
      sheenColor: new THREE.Color('#e6f2ff'),
      side: THREE.DoubleSide,
    })
  );

  const lilyAntherMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d98829'),
      emissive: new THREE.Color('#4d2904'),
      emissiveIntensity: 0.25,
      roughness: 0.54,
      metalness: 0.04,
    })
  );

  const forgetMeNotCorollaMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.forgetMeNotMap,
      roughness: 0.42,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  const forgetMeNotCenterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffd358'),
      emissive: new THREE.Color('#473104'),
      emissiveIntensity: 0.24,
      roughness: 0.38,
      metalness: 0.05,
    })
  );

  const forgetMeNotBudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      roughness: 0.48,
      metalness: 0.02,
    })
  );

  const stemMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5d8c6e'),
      roughness: 0.56,
      metalness: 0.02,
    })
  );

  const leafMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.leafMap,
      bumpMap: textures.leafBumpMap,
      bumpScale: 0.015,
      roughness: 0.42,
      metalness: 0.02,
      sheen: 0.35,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color('#c2e0cc'),
      side: THREE.DoubleSide,
    })
  );

  const eucalyptusMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.eucalyptusMap,
      roughness: 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  const pistilMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c7e2a8'),
      roughness: 0.55,
      metalness: 0.0,
    })
  );

  const antherMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f0c869'),
      emissive: new THREE.Color('#3b2806'),
      emissiveIntensity: 0.2,
      roughness: 0.48,
      metalness: 0.05,
    })
  );

  const dewdropMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#eef7ff'),
      roughness: 0.05,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
    })
  );

  const outerPaperMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.paperMap,
      bumpMap: textures.paperBumpMap,
      bumpScale: 0.012,
      color: new THREE.Color('#fff7fa'),
      roughness: 0.84,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );

  const innerTissueMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.paperMap,
      color: new THREE.Color('#eaf3ff'),
      roughness: 0.76,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );

  const vellumCollarMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.paperMap,
      color: new THREE.Color('#fffdfc'),
      transparent: true,
      opacity: 0.82,
      roughness: 0.52,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  const ribbonMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.ribbonMap,
      color: new THREE.Color('#74a5e8'),
      roughness: 0.24,
      metalness: 0.12,
      sheen: 0.9,
      sheenRoughness: 0.24,
      sheenColor: new THREE.Color('#e3f0ff'),
      side: THREE.DoubleSide,
    })
  );

  const goldMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#eccf7f'),
      roughness: 0.26,
      metalness: 0.86,
    })
  );

  const sapphireGemMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#5a98eb'),
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      sheen: 0.4,
      sheenColor: new THREE.Color('#d2e8ff'),
    })
  );

  const pearlMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fffaf4'),
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.8,
    })
  );

  const babysBreathMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      roughness: 0.36,
      metalness: 0.0,
    })
  );

  // Reusable Geometries
  const innerPetalGeo = trackGeo(createTulipPetalGeometry(0.36, 0.7, 0.17, 0.09));
  const outerPetalGeo = trackGeo(createTulipPetalGeometry(0.41, 0.68, 0.2, 0.03));
  const lilyInnerTepalGeo = trackGeo(createLilyPetalGeometry(0.34, 0.62, 0.48));
  const lilyOuterTepalGeo = trackGeo(createLilyPetalGeometry(0.28, 0.6, 0.52));
  const calyxGeo = trackGeo(new THREE.ConeGeometry(0.085, 0.16, 14));
  calyxGeo.rotateX(Math.PI);
  const pistilGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.035, 0.26, 10));
  const filamentGeo = trackGeo(new THREE.CylinderGeometry(0.007, 0.009, 0.22, 6));
  const antherGeo = trackGeo(new THREE.CapsuleGeometry(0.016, 0.045, 4, 8));
  const lilyStyleGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.36, 8));
  const lilyStigmaGeo = trackGeo(new THREE.SphereGeometry(0.026, 8, 8));
  const lilyFilamentGeo = trackGeo(new THREE.CylinderGeometry(0.0055, 0.0075, 0.3, 6));
  const lilyAntherGeo = trackGeo(new THREE.CapsuleGeometry(0.015, 0.055, 4, 8));
  lilyAntherGeo.rotateZ(Math.PI / 2); // Horizontal T-poise pollen anther
  const dewdropGeo = trackGeo(new THREE.SphereGeometry(0.018, 10, 10));

  const tulips: TulipControlHandle[] = [];
  const lilies: LilyControlHandle[] = [];
  const clickableFlowers: THREE.Object3D[] = [];
  const clickablePaper: THREE.Object3D[] = [];

  const waistCenter = new THREE.Vector3(0, 1.32, 0);

  // 1. Build 11 Sculpted Blue Tulips + Stems
  TULIP_LAYOUT.forEach((cfg, idx) => {
    const anchorGroup = new THREE.Group();
    rootGroup.add(anchorGroup);

    const baseOffset = new THREE.Vector3(
      -cfg.tip[0] * 0.16,
      0.24,
      -cfg.tip[2] * 0.16
    );
    const waistPoint = new THREE.Vector3(
      waistCenter.x + cfg.tip[0] * 0.08,
      waistCenter.y,
      waistCenter.z + cfg.tip[2] * 0.08
    );
    const midPoint = new THREE.Vector3(...cfg.mid);
    const tipPoint = new THREE.Vector3(...cfg.tip);

    const stemCurve = new THREE.CatmullRomCurve3([
      baseOffset,
      waistPoint,
      midPoint,
      tipPoint,
    ]);
    const stemGeo = trackGeo(
      new THREE.TubeGeometry(stemCurve, 26, 0.03, 9, false)
    );
    const stemMesh = new THREE.Mesh(stemGeo, stemMaterial);
    stemMesh.castShadow = true;
    stemMesh.receiveShadow = true;
    anchorGroup.add(stemMesh);

    const swayGroup = new THREE.Group();
    swayGroup.position.copy(tipPoint);
    anchorGroup.add(swayGroup);

    const headGroup = new THREE.Group();
    const baseRotation = new THREE.Euler(...cfg.tilt);
    headGroup.rotation.copy(baseRotation);
    headGroup.scale.setScalar(cfg.scale);
    swayGroup.add(headGroup);

    const calyx = new THREE.Mesh(calyxGeo, stemMaterial);
    calyx.position.y = 0.02;
    headGroup.add(calyx);

    const pistil = new THREE.Mesh(pistilGeo, pistilMaterial);
    pistil.position.y = 0.16;
    headGroup.add(pistil);

    const stamenGroup = new THREE.Group();
    headGroup.add(stamenGroup);

    for (let s = 0; s < 6; s++) {
      const angle = (s / 6) * Math.PI * 2;
      const stamenWrap = new THREE.Group();
      stamenWrap.rotation.y = angle;
      const filament = new THREE.Mesh(filamentGeo, pistilMaterial);
      filament.position.set(0.055, 0.13, 0);
      filament.rotation.z = -0.18;
      stamenWrap.add(filament);

      const anther = new THREE.Mesh(antherGeo, antherMaterial);
      anther.position.set(0.075, 0.24, 0);
      anther.rotation.z = -0.25;
      stamenWrap.add(anther);

      stamenGroup.add(stamenWrap);
    }

    const mat = petalMaterials[cfg.variant];
    const innerPetals: THREE.Mesh[] = [];
    const outerPetals: THREE.Mesh[] = [];

    for (let p = 0; p < 3; p++) {
      const angle = (p / 3) * Math.PI * 2 + idx * 0.3;
      const innerHolder = new THREE.Group();
      innerHolder.rotation.y = angle;
      const innerPetal = new THREE.Mesh(innerPetalGeo, mat);
      innerPetal.position.set(0, 0.02, 0.085);
      innerPetal.rotation.x = 0.12;
      innerPetal.castShadow = !isSoftwareGl;
      innerPetal.receiveShadow = true;
      innerPetal.userData.tulipId = idx;
      innerHolder.add(innerPetal);
      headGroup.add(innerHolder);
      innerPetals.push(innerPetal);
      clickableFlowers.push(innerPetal);
    }

    for (let p = 0; p < 3; p++) {
      const angle = (p / 3) * Math.PI * 2 + Math.PI / 3 + idx * 0.3;
      const outerHolder = new THREE.Group();
      outerHolder.rotation.y = angle;
      const outerPetal = new THREE.Mesh(outerPetalGeo, mat);
      outerPetal.position.set(0, 0.015, 0.105);
      outerPetal.rotation.x = 0.25;
      outerPetal.castShadow = !isSoftwareGl;
      outerPetal.receiveShadow = true;
      outerPetal.userData.tulipId = idx;
      outerHolder.add(outerPetal);
      headGroup.add(outerHolder);
      outerPetals.push(outerPetal);
      clickableFlowers.push(outerPetal);

      if (p === 0) {
        const drop = new THREE.Mesh(dewdropGeo, dewdropMaterial);
        drop.position.set(0.05, 0.38, 0.175);
        drop.scale.set(1.0, 1.25, 0.72);
        outerPetal.add(drop);
      }
    }

    tulips.push({
      id: idx,
      name: cfg.name,
      note: cfg.note,
      anchorGroup,
      swayGroup,
      headGroup,
      pistilMesh: pistil,
      stamenGroup,
      innerPetals,
      outerPetals,
      baseY: tipPoint.y,
      baseHeadScale: cfg.scale,
      delay: cfg.delay,
      isOpen: false,
      openProgress: 0,
      bounceVelocity: 0,
      bounceOffset: 0,
      baseRotation,
    });
  });

  // 1B. Build 5 Sculpted 3D Blue Oriental Lilies (Interactive!)
  LILY_LAYOUT.forEach((cfg, idx) => {
    const anchorGroup = new THREE.Group();
    rootGroup.add(anchorGroup);

    const baseOffset = new THREE.Vector3(
      -cfg.tip[0] * 0.15,
      0.24,
      -cfg.tip[2] * 0.15
    );
    const waistPoint = new THREE.Vector3(
      waistCenter.x + cfg.tip[0] * 0.08,
      waistCenter.y,
      waistCenter.z + cfg.tip[2] * 0.08
    );
    const midPoint = new THREE.Vector3(...cfg.mid);
    const tipPoint = new THREE.Vector3(...cfg.tip);

    const stemCurve = new THREE.CatmullRomCurve3([
      baseOffset,
      waistPoint,
      midPoint,
      tipPoint,
    ]);
    const stemGeo = trackGeo(
      new THREE.TubeGeometry(stemCurve, 24, 0.026, 8, false)
    );
    const stemMesh = new THREE.Mesh(stemGeo, stemMaterial);
    stemMesh.castShadow = true;
    stemMesh.receiveShadow = true;
    anchorGroup.add(stemMesh);

    const swayGroup = new THREE.Group();
    swayGroup.position.copy(tipPoint);
    anchorGroup.add(swayGroup);

    const headGroup = new THREE.Group();
    const baseRotation = new THREE.Euler(...cfg.tilt);
    headGroup.rotation.copy(baseRotation);
    headGroup.scale.setScalar(cfg.scale);
    swayGroup.add(headGroup);

    // Tapered green lily receptacle base
    const calyx = new THREE.Mesh(calyxGeo, stemMaterial);
    calyx.position.y = 0.01;
    calyx.scale.set(0.85, 1.1, 0.85);
    headGroup.add(calyx);

    // Slender central style & velvety 3-lobed stigma
    const style = new THREE.Mesh(lilyStyleGeo, pistilMaterial);
    style.position.y = 0.22;
    headGroup.add(style);

    const stigma = new THREE.Mesh(lilyStigmaGeo, pistilMaterial);
    stigma.position.y = 0.4;
    stigma.scale.set(1.2, 0.78, 1.2);
    headGroup.add(stigma);

    // 6 graceful stamens arching outward with warm copper-gold T-anthers
    const stamenGroup = new THREE.Group();
    headGroup.add(stamenGroup);

    for (let s = 0; s < 6; s++) {
      const angle = (s / 6) * Math.PI * 2 + 0.25;
      const stamenWrap = new THREE.Group();
      stamenWrap.rotation.y = angle;

      const filament = new THREE.Mesh(lilyFilamentGeo, pistilMaterial);
      filament.position.set(0.068, 0.19, 0);
      filament.rotation.z = -0.34;
      stamenWrap.add(filament);

      const anther = new THREE.Mesh(lilyAntherGeo, lilyAntherMaterial);
      anther.position.set(0.118, 0.32, 0);
      anther.rotation.z = -0.35;
      stamenWrap.add(anther);

      stamenGroup.add(stamenWrap);
    }

    // 6 Star-shaped Oriental Lily Tepals (3 inner wider + 3 outer slightly reflexed)
    const innerTepals: THREE.Mesh[] = [];
    const outerTepals: THREE.Mesh[] = [];

    for (let p = 0; p < 3; p++) {
      const angle = (p / 3) * Math.PI * 2 + idx * 0.4;
      const holder = new THREE.Group();
      holder.rotation.y = angle;

      const tepal = new THREE.Mesh(lilyInnerTepalGeo, lilyPetalMaterial);
      tepal.position.set(0, 0.02, 0.032);
      tepal.rotation.x = 0.34;
      tepal.castShadow = !isSoftwareGl;
      tepal.receiveShadow = true;
      tepal.userData.lilyId = idx;
      holder.add(tepal);
      headGroup.add(holder);
      innerTepals.push(tepal);
      clickableFlowers.push(tepal);
    }

    for (let p = 0; p < 3; p++) {
      const angle = (p / 3) * Math.PI * 2 + Math.PI / 3 + idx * 0.4;
      const holder = new THREE.Group();
      holder.rotation.y = angle;

      const tepal = new THREE.Mesh(lilyOuterTepalGeo, lilyPetalMaterial);
      tepal.position.set(0, 0.015, 0.038);
      tepal.rotation.x = 0.46;
      tepal.castShadow = !isSoftwareGl;
      tepal.receiveShadow = true;
      tepal.userData.lilyId = idx;
      holder.add(tepal);
      headGroup.add(holder);
      outerTepals.push(tepal);
      clickableFlowers.push(tepal);
    }

    lilies.push({
      id: idx,
      name: cfg.name,
      note: cfg.note,
      anchorGroup,
      swayGroup,
      headGroup,
      stamenGroup,
      innerTepals,
      outerTepals,
      baseY: tipPoint.y,
      baseHeadScale: cfg.scale,
      delay: cfg.delay,
      isOpen: false,
      openProgress: 0,
      bounceVelocity: 0,
      bounceOffset: 0,
      baseRotation,
    });
  });

  // 2. Lush Framing Tulip Leaves + 6 Silver-Sage Eucalyptus Sprigs
  const leafGroup = new THREE.Group();
  rootGroup.add(leafGroup);
  const leafGeoA = trackGeo(createLeafGeometry(1.68, 0.44, 0.64));
  const leafGeoB = trackGeo(createLeafGeometry(1.44, 0.38, 0.56));
  const leafConfigs = [
    { pos: [-0.24, 1.62, 0.2], rot: [0.24, -0.95, 0.18], scale: 1.04, geo: leafGeoA },
    { pos: [0.26, 1.64, 0.18], rot: [0.22, 0.92, -0.16], scale: 1.04, geo: leafGeoA },
    { pos: [-0.16, 1.72, -0.2], rot: [-0.2, -2.35, 0.12], scale: 0.98, geo: leafGeoA },
    { pos: [0.18, 1.7, -0.18], rot: [-0.18, 2.38, -0.14], scale: 0.98, geo: leafGeoA },
    { pos: [0.0, 1.56, 0.32], rot: [0.36, 0.08, 0.0], scale: 0.92, geo: leafGeoB },
    { pos: [-0.36, 1.6, -0.02], rot: [0.1, -1.62, 0.2], scale: 0.96, geo: leafGeoB },
    { pos: [0.38, 1.58, -0.04], rot: [0.1, 1.58, -0.2], scale: 0.96, geo: leafGeoB },
    { pos: [-0.12, 1.66, 0.26], rot: [0.28, -0.45, 0.1], scale: 0.88, geo: leafGeoB },
    { pos: [0.14, 1.66, 0.25], rot: [0.28, 0.48, -0.1], scale: 0.88, geo: leafGeoB },
    { pos: [0.0, 1.76, -0.24], rot: [-0.22, 3.1, 0.0], scale: 0.95, geo: leafGeoA },
  ];

  leafConfigs.forEach((lc) => {
    const leaf = new THREE.Mesh(lc.geo, leafMaterial);
    leaf.position.set(lc.pos[0], lc.pos[1], lc.pos[2]);
    leaf.rotation.set(lc.rot[0], lc.rot[1], lc.rot[2]);
    leaf.scale.setScalar(lc.scale);
    leaf.castShadow = !isSoftwareGl;
    leaf.receiveShadow = true;
    leafGroup.add(leaf);
  });

  // 6 Silver-Sage Eucalyptus Sprigs fanning neatly out the rim
  const eucSprigs: [number, number, number][][] = [
    [
      [0, 1.48, 0],
      [-0.64, 2.36, 0.22],
      [-1.24, 2.94, 0.42],
    ],
    [
      [0, 1.48, 0],
      [0.66, 2.38, 0.2],
      [1.26, 2.92, 0.38],
    ],
    [
      [0, 1.52, 0],
      [-0.48, 2.78, -0.36],
      [-0.94, 3.48, -0.62],
    ],
    [
      [0, 1.52, 0],
      [0.5, 2.75, -0.34],
      [0.98, 3.44, -0.58],
    ],
    [
      [0, 1.5, 0.04],
      [-0.28, 2.42, 0.56],
      [-0.58, 2.86, 0.92],
    ],
    [
      [0, 1.5, 0.04],
      [0.32, 2.4, 0.54],
      [0.62, 2.84, 0.9],
    ],
  ];

  const eucLeafTransforms: THREE.Matrix4[] = [];
  const tempDummy = new THREE.Object3D();
  const tempUp = new THREE.Vector3(0, 1, 0);
  const tempNormal = new THREE.Vector3();

  eucSprigs.forEach((pts, sIdx) => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p))
    );
    const stemGeo = trackGeo(new THREE.TubeGeometry(curve, 12, 0.012, 5, false));
    const stemMesh = new THREE.Mesh(stemGeo, stemMaterial);
    leafGroup.add(stemMesh);

    const pairs = 6;
    for (let k = 0; k < pairs; k++) {
      const t = 0.42 + (k / (pairs - 1)) * 0.56;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      for (const side of [-1, 1]) {
        tempDummy.position.copy(pt);
        tempDummy.position.y += side * 0.015;
        tempDummy.quaternion.setFromUnitVectors(tempUp, tan);
        tempDummy.rotateY(side * (Math.PI * 0.36) + sIdx * 0.4);
        tempDummy.rotateX(0.45 * side);
        const s = (1.08 - k * 0.07) * 0.94;
        tempDummy.scale.setScalar(s);
        tempDummy.updateMatrix();
        eucLeafTransforms.push(tempDummy.matrix.clone());
      }
    }
  });

  const eucLeafGeo = trackGeo(createEucalyptusLeafGeo());
  const eucLeafMesh = new THREE.InstancedMesh(
    eucLeafGeo,
    eucalyptusMaterial,
    eucLeafTransforms.length
  );
  eucLeafTransforms.forEach((m, i) => eucLeafMesh.setMatrixAt(i, m));
  eucLeafMesh.instanceMatrix.needsUpdate = true;
  eucLeafMesh.computeBoundingSphere();
  leafGroup.add(eucLeafMesh);

  // 3. Packed 3D Blue Forget-Me-Not (Myosotis) Clusters (14 stems, ~140 blooms + 42 pink buds)
  const forgetMeNotGroup = new THREE.Group();
  rootGroup.add(forgetMeNotGroup);

  const forgetMeNotStems: [number, number, number][][] = [
    // Front spilling clusters across rim & center heart
    [
      [-0.08, 1.48, 0.14],
      [-0.36, 2.34, 0.58],
      [-0.58, 2.74, 0.88],
    ],
    [
      [0.1, 1.48, 0.14],
      [0.36, 2.32, 0.56],
      [0.58, 2.7, 0.86],
    ],
    [
      [0.0, 1.5, 0.12],
      [0.02, 2.42, 0.52],
      [0.04, 2.86, 0.78],
    ],
    [
      [-0.04, 1.5, 0.1],
      [-0.18, 2.66, 0.44],
      [-0.3, 3.16, 0.64],
    ],
    [
      [0.04, 1.5, 0.1],
      [0.2, 2.64, 0.42],
      [0.34, 3.12, 0.62],
    ],
    // Left & right rim cascades
    [
      [-0.12, 1.5, 0.06],
      [-0.68, 2.46, 0.38],
      [-1.06, 2.84, 0.52],
    ],
    [
      [-0.14, 1.52, -0.04],
      [-0.7, 2.66, -0.06],
      [-1.12, 3.06, -0.16],
    ],
    [
      [0.12, 1.5, 0.06],
      [0.68, 2.44, 0.36],
      [1.06, 2.82, 0.48],
    ],
    [
      [0.14, 1.52, -0.04],
      [0.7, 2.64, -0.08],
      [1.1, 3.02, -0.18],
    ],
    // Upper crown pockets beside tulips & lilies
    [
      [-0.06, 1.56, 0.0],
      [-0.34, 2.98, 0.2],
      [-0.48, 3.66, 0.3],
    ],
    [
      [0.06, 1.56, 0.0],
      [0.36, 2.95, 0.18],
      [0.5, 3.62, 0.28],
    ],
    [
      [-0.04, 1.56, -0.08],
      [-0.46, 2.92, -0.34],
      [-0.76, 3.55, -0.52],
    ],
    [
      [0.04, 1.56, -0.08],
      [0.44, 2.94, -0.32],
      [0.74, 3.54, -0.48],
    ],
    // Back crest fill
    [
      [0.0, 1.56, -0.1],
      [-0.06, 2.98, -0.46],
      [-0.08, 3.74, -0.66],
    ],
  ];

  const fmnBlossomTransforms: THREE.Matrix4[] = [];
  const fmnBlossomColors: THREE.Color[] = [];
  const fmnBudTransforms: THREE.Matrix4[] = [];
  const fmnBudColors: THREE.Color[] = [];

  const fmnTintPalette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#eaf4ff'),
    new THREE.Color('#d7ebff'),
    new THREE.Color('#dce8ff'),
  ];
  const fmnBudPalette = [
    new THREE.Color('#f7bfd6'),
    new THREE.Color('#f2c8e1'),
    new THREE.Color('#cde2ff'),
  ];

  forgetMeNotStems.forEach((pts, sIdx) => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p))
    );
    const stemGeo = trackGeo(new THREE.TubeGeometry(curve, 14, 0.011, 5, false));
    const stemMesh = new THREE.Mesh(stemGeo, stemMaterial);
    forgetMeNotGroup.add(stemMesh);

    const bloomsPerStem = 10;
    for (let k = 0; k < bloomsPerStem; k++) {
      const t = 0.54 + (k / (bloomsPerStem - 1)) * 0.44;
      const basePt = curve.getPoint(t);
      const spiralAng = k * 2.399 + sIdx * 1.1;
      const radialSpread = 0.055 + (k % 3) * 0.036;

      const fx = basePt.x + Math.cos(spiralAng) * radialSpread;
      const fy = basePt.y + ((k % 2 === 0 ? 1 : -1) * 0.03 + 0.018);
      const fz = basePt.z + Math.sin(spiralAng) * radialSpread;

      tempDummy.position.set(fx, fy, fz);
      tempNormal.set(fx * 0.68, 1.12, fz * 0.74 + 0.35).normalize();
      tempDummy.quaternion.setFromUnitVectors(tempUp, tempNormal);
      tempDummy.rotateY(k * 0.75);
      const scale = (0.9 + ((k * 17 + sIdx * 7) % 5) * 0.08) * 1.14;
      tempDummy.scale.setScalar(scale);
      tempDummy.updateMatrix();

      fmnBlossomTransforms.push(tempDummy.matrix.clone());
      fmnBlossomColors.push(fmnTintPalette[(k + sIdx) % fmnTintPalette.length]);
    }

    const tipPt = curve.getPoint(1);
    for (let b = 0; b < 3; b++) {
      const ba = b * 2.1 + sIdx * 0.9;
      tempDummy.position.set(
        tipPt.x + Math.cos(ba) * 0.064,
        tipPt.y + 0.048 + b * 0.014,
        tipPt.z + Math.sin(ba) * 0.064
      );
      tempDummy.rotation.set(0.4, ba, 0.25);
      tempDummy.scale.set(0.95, 1.32, 0.95);
      tempDummy.updateMatrix();
      fmnBudTransforms.push(tempDummy.matrix.clone());
      fmnBudColors.push(fmnBudPalette[(b + sIdx) % fmnBudPalette.length]);
    }
  });

  const fmnCorollaGeo = trackGeo(createForgetMeNotCorollaGeo());
  const fmnCorollaMesh = new THREE.InstancedMesh(
    fmnCorollaGeo,
    forgetMeNotCorollaMat,
    fmnBlossomTransforms.length
  );
  fmnBlossomTransforms.forEach((m, i) => {
    fmnCorollaMesh.setMatrixAt(i, m);
    fmnCorollaMesh.setColorAt(i, fmnBlossomColors[i]);
  });
  fmnCorollaMesh.instanceMatrix.needsUpdate = true;
  if (fmnCorollaMesh.instanceColor) fmnCorollaMesh.instanceColor.needsUpdate = true;
  fmnCorollaMesh.computeBoundingSphere();
  fmnCorollaMesh.userData.flowerType = 'forgetMeNot';
  forgetMeNotGroup.add(fmnCorollaMesh);
  clickableFlowers.push(fmnCorollaMesh);

  const fmnCenterGeo = trackGeo(createForgetMeNotCenterGeo());
  const fmnCenterMesh = new THREE.InstancedMesh(
    fmnCenterGeo,
    forgetMeNotCenterMat,
    fmnBlossomTransforms.length
  );
  fmnBlossomTransforms.forEach((m, i) => fmnCenterMesh.setMatrixAt(i, m));
  fmnCenterMesh.instanceMatrix.needsUpdate = true;
  fmnCenterMesh.computeBoundingSphere();
  forgetMeNotGroup.add(fmnCenterMesh);

  const fmnBudGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 8));
  const fmnBudMesh = new THREE.InstancedMesh(
    fmnBudGeo,
    forgetMeNotBudMat,
    fmnBudTransforms.length
  );
  fmnBudTransforms.forEach((m, i) => {
    fmnBudMesh.setMatrixAt(i, m);
    fmnBudMesh.setColorAt(i, fmnBudColors[i]);
  });
  fmnBudMesh.instanceMatrix.needsUpdate = true;
  if (fmnBudMesh.instanceColor) fmnBudMesh.instanceColor.needsUpdate = true;
  fmnBudMesh.computeBoundingSphere();
  forgetMeNotGroup.add(fmnBudMesh);

  // 4. Lush Baby's Breath (Gypsophila) Star Sprigs packing soft cloud fills
  const babysBreathGroup = new THREE.Group();
  rootGroup.add(babysBreathGroup);

  const sprigBranches: [number, number, number][][] = [
    [
      [0, 1.45, 0],
      [-0.48, 2.45, 0.38],
      [-0.86, 3.18, 0.62],
    ],
    [
      [0, 1.45, 0],
      [0.5, 2.5, 0.36],
      [0.88, 3.2, 0.58],
    ],
    [
      [0, 1.45, 0],
      [-0.24, 2.75, -0.35],
      [-0.5, 3.58, -0.56],
    ],
    [
      [0, 1.45, 0],
      [0.26, 2.78, -0.32],
      [0.52, 3.54, -0.52],
    ],
    [
      [0, 1.45, 0],
      [0.02, 2.52, 0.45],
      [0.04, 3.02, 0.86],
    ],
    [
      [0, 1.48, 0],
      [-0.04, 3.05, -0.18],
      [0.02, 3.96, -0.26],
    ],
    [
      [0, 1.48, 0],
      [-0.42, 2.65, -0.05],
      [-0.92, 3.38, 0.08],
    ],
    [
      [0, 1.48, 0],
      [0.44, 2.68, -0.05],
      [0.94, 3.36, 0.06],
    ],
  ];

  const floretTransforms: THREE.Matrix4[] = [];
  const floretColors: THREE.Color[] = [];
  const floretColorPalette = [
    new THREE.Color('#fffef9'),
    new THREE.Color('#f7faff'),
    new THREE.Color('#fff5f8'),
  ];

  sprigBranches.forEach((pts, bIdx) => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p))
    );
    const twigGeo = trackGeo(new THREE.TubeGeometry(curve, 12, 0.01, 5, false));
    const twig = new THREE.Mesh(twigGeo, stemMaterial);
    babysBreathGroup.add(twig);

    const clusterCenters = [
      curve.getPoint(1),
      curve.getPoint(0.78),
      curve.getPoint(0.58),
    ];

    clusterCenters.forEach((center, cIdx) => {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + bIdx * 0.8 + cIdx * 0.6;
        const r = 0.058 + ((k * 37 + cIdx * 13) % 10) * 0.012;
        const h = (((k * 53 + cIdx * 19) % 10) - 4) * 0.028;
        tempDummy.position.set(
          center.x + Math.cos(a) * r,
          center.y + h,
          center.z + Math.sin(a) * r
        );
        tempDummy.rotation.set(a * 0.5, k * 0.9, h * 4);
        const s = 0.85 + ((k * 19) % 5) * 0.11;
        tempDummy.scale.setScalar(s);
        tempDummy.updateMatrix();
        floretTransforms.push(tempDummy.matrix.clone());
        floretColors.push(
          floretColorPalette[(k + bIdx + cIdx) % floretColorPalette.length]
        );
      }
    });
  });

  const floretGeo = trackGeo(createBabysBreathStarGeo());
  const floretsMesh = new THREE.InstancedMesh(
    floretGeo,
    babysBreathMaterial,
    floretTransforms.length
  );
  floretTransforms.forEach((m, i) => {
    floretsMesh.setMatrixAt(i, m);
    floretsMesh.setColorAt(i, floretColors[i]);
  });
  floretsMesh.instanceMatrix.needsUpdate = true;
  if (floretsMesh.instanceColor) floretsMesh.instanceColor.needsUpdate = true;
  floretsMesh.computeBoundingSphere();
  babysBreathGroup.add(floretsMesh);

  // 5. Presentable Pinched-Waist Artisanal Wrapping Paper
  //    Every paper sheet narrows neatly to r <= 0.27 around the waist (y = 1.26..1.38)
  //    so the satin collar band, wide sculpted bow, swallowtail tails & heart charm
  //    sit 100% OUTSIDE the paper and never get hidden!
  const wrapperGroup = new THREE.Group();
  rootGroup.add(wrapperGroup);

  // Inner soft ice-blue tissue liner collar
  const innerLinerGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.21,
      topRadius: 1.12,
      height: 2.38,
      arcStart: Math.PI * 0.56,
      arcLength: Math.PI * 1.24,
      pleatFreq: 8,
      pleatAmp: 0.052,
      topScallopAmp: 0.24,
    })
  );
  const innerLiner = new THREE.Mesh(innerLinerGeo, innerTissueMaterial);
  innerLiner.position.y = 0.36;
  innerLiner.castShadow = true;
  innerLiner.receiveShadow = true;
  wrapperGroup.add(innerLiner);
  clickablePaper.push(innerLiner);

  // Delicate scalloped frosted-vellum pleated inner collar cuff
  const vellumCuffGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.22,
      topRadius: 1.18,
      height: 2.32,
      arcStart: Math.PI * 0.52,
      arcLength: Math.PI * 1.32,
      pleatFreq: 14,
      pleatAmp: 0.036,
      topScallopAmp: 0.19,
    })
  );
  const vellumCuff = new THREE.Mesh(vellumCuffGeo, vellumCollarMaterial);
  vellumCuff.position.y = 0.3;
  vellumCuff.receiveShadow = true;
  wrapperGroup.add(vellumCuff);
  clickablePaper.push(vellumCuff);

  // Outer tall pleated back collar (flaring cleanly above waist)
  const backWrapGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.23,
      topRadius: 1.24,
      height: 2.48,
      arcStart: Math.PI * 0.48,
      arcLength: Math.PI * 1.18,
      pleatFreq: 6,
      pleatAmp: 0.062,
      topScallopAmp: 0.28,
    })
  );
  const backWrap = new THREE.Mesh(backWrapGeo, outerPaperMaterial);
  backWrap.position.y = 0.2;
  backWrap.castShadow = true;
  backWrap.receiveShadow = true;
  wrapperGroup.add(backWrap);
  clickablePaper.push(backWrap);

  // Lower cone skirt tapering up into the pinched waist (top r = 0.245 at y = 1.35)
  const lowerConeGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.44,
      topRadius: 0.245,
      height: 1.34,
      arcStart: 0,
      arcLength: Math.PI * 2,
      pleatFreq: 10,
      pleatAmp: 0.022,
      topScallopAmp: 0.015,
    })
  );
  const lowerCone = new THREE.Mesh(lowerConeGeo, outerPaperMaterial);
  lowerCone.position.y = 0.01;
  lowerCone.castShadow = true;
  lowerCone.receiveShadow = true;
  wrapperGroup.add(lowerCone);
  clickablePaper.push(lowerCone);

  // Front Left & Right overlapping pinched lapels starting ABOVE the waist ribbon (y = 1.28)
  // so the ribbon wraps cleanly around the pinched neck and stays 100% visible!
  const frontLeftGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.24,
      topRadius: 1.0,
      height: 1.1,
      arcStart: -Math.PI * 0.56,
      arcLength: Math.PI * 0.72,
      pleatFreq: 3,
      pleatAmp: 0.045,
      topScallopAmp: 0.13,
    })
  );
  const frontLeftFold = new THREE.Mesh(frontLeftGeo, outerPaperMaterial);
  frontLeftFold.position.set(0, 1.26, 0.01);
  frontLeftFold.castShadow = true;
  frontLeftFold.receiveShadow = true;
  wrapperGroup.add(frontLeftFold);
  clickablePaper.push(frontLeftFold);

  const frontRightGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.245,
      topRadius: 1.02,
      height: 1.08,
      arcStart: -Math.PI * 0.16,
      arcLength: Math.PI * 0.72,
      pleatFreq: 3,
      pleatAmp: 0.045,
      topScallopAmp: 0.13,
    })
  );
  const frontRightFold = new THREE.Mesh(frontRightGeo, outerPaperMaterial);
  frontRightFold.position.set(0, 1.26, 0.015);
  frontRightFold.castShadow = true;
  frontRightFold.receiveShadow = true;
  wrapperGroup.add(frontRightFold);
  clickablePaper.push(frontRightFold);

  // 6. Proudly Exposed 3D Satin Ribbon Waistband, Multi-Loop Bow, Swallowtail Tails & Heart Charm
  const ribbonGroup = new THREE.Group();
  ribbonGroup.position.set(0, 1.29, 0);
  rootGroup.add(ribbonGroup);

  // Snug satin collar band sitting cleanly OUTSIDE the gathered paper waist (r = 0.295..0.31)
  const collarBandGeo = trackGeo(
    new THREE.CylinderGeometry(0.292, 0.312, 0.16, 40, 1, true)
  );
  const collarBand = new THREE.Mesh(collarBandGeo, ribbonMaterial);
  collarBand.castShadow = true;
  collarBand.receiveShadow = true;
  ribbonGroup.add(collarBand);

  // Double-wrapped satin band piping rims for high-couture florist finish
  const bandRimGeo = trackGeo(new THREE.TorusGeometry(0.302, 0.014, 10, 40));
  bandRimGeo.rotateX(Math.PI / 2);
  const topRim = new THREE.Mesh(bandRimGeo, ribbonMaterial);
  topRim.position.y = 0.072;
  const botRim = new THREE.Mesh(bandRimGeo, ribbonMaterial);
  botRim.position.y = -0.072;
  ribbonGroup.add(topRim, botRim);

  // Prominent center satin knot outside the collar band (z = 0.335)
  const knotGeo = trackGeo(new THREE.SphereGeometry(0.088, 22, 18));
  knotGeo.scale(1.18, 0.92, 0.85);
  const knot = new THREE.Mesh(knotGeo, ribbonMaterial);
  knot.position.set(0, 0, 0.335);
  knot.castShadow = true;
  ribbonGroup.add(knot);

  // Sculpted wide satin bow loops (outer + inner double-loop volume cleanly in front!)
  const createBowLoop = (sign: number, scale = 1, yOffset = 0, zOffset = 0) => {
    const loopCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, yOffset, 0.335 + zOffset),
        new THREE.Vector3(sign * 0.24 * scale, 0.16 * scale + yOffset, 0.43 + zOffset),
        new THREE.Vector3(sign * 0.44 * scale, 0.06 * scale + yOffset, 0.36 + zOffset),
        new THREE.Vector3(sign * 0.3 * scale, -0.11 * scale + yOffset, 0.35 + zOffset),
        new THREE.Vector3(0, -0.01 + yOffset, 0.335 + zOffset),
      ],
      false
    );
    const loopGeo = trackGeo(
      new THREE.TubeGeometry(loopCurve, 32, 0.052 * scale, 12, false)
    );
    loopGeo.scale(1, 1, 0.56);
    const loopMesh = new THREE.Mesh(loopGeo, ribbonMaterial);
    loopMesh.castShadow = true;
    loopMesh.receiveShadow = true;
    return loopMesh;
  };

  ribbonGroup.add(createBowLoop(-1, 1.0, 0.01, 0.0));
  ribbonGroup.add(createBowLoop(1, 1.0, 0.01, 0.0));
  ribbonGroup.add(createBowLoop(-1, 0.74, -0.02, 0.03));
  ribbonGroup.add(createBowLoop(1, 0.74, -0.02, 0.03));

  // Two wide sculpted flat satin swallowtail ribbon tails draping over the lower wrap cone
  const leftTailGeo = trackGeo(createFlatRibbonTailGeo(-1));
  const leftTail = new THREE.Mesh(leftTailGeo, ribbonMaterial);
  leftTail.castShadow = true;
  leftTail.receiveShadow = true;
  ribbonGroup.add(leftTail);

  const rightTailGeo = trackGeo(createFlatRibbonTailGeo(1));
  const rightTail = new THREE.Mesh(rightTailGeo, ribbonMaterial);
  rightTail.castShadow = true;
  rightTail.receiveShadow = true;
  ribbonGroup.add(rightTail);

  // Keepsake Sapphire Heart + Pearl Charm suspended prominently in front of the bow knot
  const charmGroup = new THREE.Group();
  charmGroup.position.set(0, -0.065, 0.415);
  ribbonGroup.add(charmGroup);

  const jumpRingGeo = trackGeo(new THREE.TorusGeometry(0.022, 0.005, 8, 18));
  const jumpRing = new THREE.Mesh(jumpRingGeo, goldMaterial);
  charmGroup.add(jumpRing);

  const pearlBeadGeo = trackGeo(new THREE.SphereGeometry(0.02, 12, 12));
  const pearlBead = new THREE.Mesh(pearlBeadGeo, pearlMaterial);
  pearlBead.position.set(0, -0.036, 0);
  charmGroup.add(pearlBead);

  const heartCharmGeo = trackGeo(createHeartCharmGeo());
  const heartCharm = new THREE.Mesh(heartCharmGeo, sapphireGemMaterial);
  heartCharm.position.set(0, -0.114, 0.006);
  heartCharm.scale.setScalar(1.0);
  heartCharm.castShadow = !isSoftwareGl;
  charmGroup.add(heartCharm);

  return {
    rootGroup,
    tulips,
    lilies,
    leafGroup,
    forgetMeNotGroup,
    babysBreathGroup,
    ribbonGroup,
    charmGroup,
    frontLeftFold,
    frontRightFold,
    clickableFlowers,
    clickablePaper,
    dispose: () => {
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
    },
  };
}
