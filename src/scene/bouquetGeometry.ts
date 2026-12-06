import * as THREE from 'three';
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

export interface BouquetBuildResult {
  rootGroup: THREE.Group;
  tulips: TulipControlHandle[];
  leafGroup: THREE.Group;
  ribbonGroup: THREE.Group;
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

const TULIP_LAYOUT: TulipPlacement[] = [
  {
    name: 'Royal Center Tulip',
    note: 'A deep sapphire bloom right at the heart — always thinking of you ♡',
    variant: 'sapphire',
    tip: [0.02, 4.18, 0.06],
    mid: [0.04, 2.7, 0.02],
    tilt: [0.06, 0.15, -0.04],
    scale: 1.08,
    delay: 0.08,
  },
  {
    name: 'Left Crown Tulip',
    note: 'Soft cerulean petals catching the morning light just for Cherish ✿',
    variant: 'cerulean',
    tip: [-0.72, 3.84, 0.22],
    mid: [-0.34, 2.65, 0.1],
    tilt: [0.16, 0.55, 0.24],
    scale: 0.98,
    delay: 0.18,
  },
  {
    name: 'Right Crown Tulip',
    note: 'Every shade of blue reminds me of calm skies with you ♡',
    variant: 'powder',
    tip: [0.76, 3.8, 0.18],
    mid: [0.35, 2.62, 0.08],
    tilt: [0.14, -0.5, -0.25],
    scale: 0.97,
    delay: 0.26,
  },
  {
    name: 'Front Sapphire Tulip',
    note: 'A quiet little reminder that you are deeply loved today ♡',
    variant: 'sapphire',
    tip: [-0.26, 3.36, 0.72],
    mid: [-0.14, 2.4, 0.36],
    tilt: [0.38, 0.25, 0.12],
    scale: 0.94,
    delay: 0.34,
  },
  {
    name: 'Front Cerulean Tulip',
    note: 'Even across any distance, this bouquet is all yours ✿',
    variant: 'cerulean',
    tip: [0.38, 3.28, 0.68],
    mid: [0.18, 2.38, 0.34],
    tilt: [0.36, -0.3, -0.15],
    scale: 0.92,
    delay: 0.42,
  },
  {
    name: 'Left Wing Tulip',
    note: 'Powder blue and soft velvet sheen — made to brighten your day ♡',
    variant: 'powder',
    tip: [-1.18, 3.24, -0.24],
    mid: [-0.56, 2.38, -0.12],
    tilt: [-0.08, 0.9, 0.36],
    scale: 0.9,
    delay: 0.5,
  },
  {
    name: 'Right Wing Tulip',
    note: 'Hold onto the gentle moments; more blooms are on the way ♡',
    variant: 'sapphire',
    tip: [1.14, 3.16, -0.28],
    mid: [0.54, 2.34, -0.14],
    tilt: [-0.1, -0.88, -0.35],
    scale: 0.91,
    delay: 0.58,
  },
];

/**
 * Creates a sculpted, double-curved 3D tulip petal BufferGeometry.
 * Pivot is at the base (0, 0, 0), rising along +Y with cup facing -Z.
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
    // Botanical silhouette width curve: narrow base, rounded belly, tapered tulip tip
    const widthEnvelope =
      Math.pow(Math.sin(Math.pow(v, 0.72) * Math.PI), 0.75) *
      (0.22 + 0.85 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5));
    const halfW = width * 0.5 * Math.max(0.08, widthEnvelope);

    // Longitudinal belly bow outward (+Z) then cup gently inward (-Z) near tip
    const bellyZ =
      Math.sin(v * Math.PI) * cupDepth -
      Math.pow(Math.max(0, v - 0.55) / 0.45, 2) * tipCurveIn;

    // Slight vertical height compression when cupped
    const y = v * height * (1 - 0.04 * v * v);

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = (iu / segU) * 2 - 1; // -1 to +1
      const x = uNorm * halfW;

      // Transverse curvature: wraps petal edges inward toward flower axis (-Z)
      const cupZ = -(uNorm * uNorm) * (width * 0.24) * Math.sin(v * Math.PI * 0.92);

      // Subtle organic botanical micro-pleating along petal veins
      const pleat =
        Math.cos(uNorm * Math.PI * 2.5) * 0.009 * Math.sin(v * Math.PI);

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
 * Creates a sculpted arching tulip leaf blade with a crisp central V-fold midrib.
 */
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

    // Graceful outward arch and tip droop
    const forwardZ = Math.pow(v, 1.35) * archDrop;
    const y = v * length - Math.pow(Math.max(0, v - 0.45), 2.1) * (archDrop * 0.68);

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = (iu / segU) * 2 - 1;
      const x = uNorm * halfW;
      // Central midrib V-channel crease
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

/**
 * Creates a smooth curved florist wrapping sheet (partial cone with organic edge pleats).
 */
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
    // Flared florist cone profile: pinched softly near bottom waist, billowing gently above
    const flare = Math.pow(v, 1.15);
    const baseR = THREE.MathUtils.lerp(bottomRadius, topRadius, flare);

    for (let iu = 0; iu <= radialSegs; iu++) {
      const u = iu / radialSegs;
      const theta = arcStart + u * arcLength;

      // Soft pleats that grow stronger toward the top rim
      const pleat = Math.sin(u * Math.PI * pleatFreq) * pleatAmp * Math.pow(v, 1.3);
      const r = baseR + pleat;

      // Scalloped organic upper edge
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
  rootGroup.name = 'BlueTulipBouquet';

  // Shared PBR Materials (optimized velvet sheen without redundant heavy clearcoat double pass)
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
      color: new THREE.Color('#eef4ff'),
      roughness: 0.76,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );

  const ribbonMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.ribbonMap,
      color: new THREE.Color('#8bb4ea'),
      roughness: 0.26,
      metalness: 0.1,
      sheen: 0.85,
      sheenRoughness: 0.25,
      sheenColor: new THREE.Color('#e3f0ff'),
      side: THREE.DoubleSide,
    })
  );

  const babysBreathMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fffdf9'),
      roughness: 0.4,
      metalness: 0.0,
    })
  );

  // Reusable Geometries
  const innerPetalGeo = trackGeo(createTulipPetalGeometry(0.36, 0.7, 0.17, 0.09));
  const outerPetalGeo = trackGeo(createTulipPetalGeometry(0.41, 0.68, 0.2, 0.03));
  const calyxGeo = trackGeo(new THREE.ConeGeometry(0.085, 0.16, 14));
  calyxGeo.rotateX(Math.PI);
  const pistilGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.035, 0.26, 10));
  const filamentGeo = trackGeo(new THREE.CylinderGeometry(0.007, 0.009, 0.22, 6));
  const antherGeo = trackGeo(new THREE.CapsuleGeometry(0.016, 0.045, 4, 8));
  const dewdropGeo = trackGeo(new THREE.SphereGeometry(0.018, 12, 12));

  const tulips: TulipControlHandle[] = [];
  const clickableFlowers: THREE.Object3D[] = [];
  const clickablePaper: THREE.Object3D[] = [];

  // 1. Build 7 Sculpted Blue Tulips + Stems
  const waistCenter = new THREE.Vector3(0, 1.38, 0);

  TULIP_LAYOUT.forEach((cfg, idx) => {
    const anchorGroup = new THREE.Group();
    rootGroup.add(anchorGroup);

    // Stem from bouquet base (inside wrapper) through waist up to tulip tip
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
    const stemGeo = trackGeo(new THREE.TubeGeometry(stemCurve, 28, 0.032, 10, false));
    const stemMesh = new THREE.Mesh(stemGeo, stemMaterial);
    stemMesh.castShadow = true;
    stemMesh.receiveShadow = true;
    anchorGroup.add(stemMesh);

    // Sway group anchored near waist for organic breeze motion
    const swayGroup = new THREE.Group();
    swayGroup.position.copy(tipPoint);
    anchorGroup.add(swayGroup);

    const headGroup = new THREE.Group();
    const baseRotation = new THREE.Euler(...cfg.tilt);
    headGroup.rotation.copy(baseRotation);
    headGroup.scale.setScalar(cfg.scale);
    swayGroup.add(headGroup);

    // Green calyx cup joining stem to petals
    const calyx = new THREE.Mesh(calyxGeo, stemMaterial);
    calyx.position.y = 0.02;
    headGroup.add(calyx);

    // Pistil & 6 stamens inside cup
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

    // Petals (3 inner + 3 outer)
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

      // Add a tiny shimmering morning dewdrop on one outer petal per bloom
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

  // 2. Sculpted Arching Tulip Leaves framing the blooms
  const leafGroup = new THREE.Group();
  rootGroup.add(leafGroup);
  const leafGeoA = trackGeo(createLeafGeometry(1.65, 0.44, 0.62));
  const leafGeoB = trackGeo(createLeafGeometry(1.42, 0.38, 0.55));
  const leafConfigs = [
    { pos: [-0.22, 1.65, 0.18], rot: [0.22, -0.95, 0.18], scale: 1.0, geo: leafGeoA },
    { pos: [0.24, 1.68, 0.15], rot: [0.2, 0.92, -0.16], scale: 1.02, geo: leafGeoA },
    { pos: [-0.14, 1.72, -0.18], rot: [-0.18, -2.35, 0.12], scale: 0.95, geo: leafGeoA },
    { pos: [0.16, 1.7, -0.16], rot: [-0.16, 2.38, -0.14], scale: 0.94, geo: leafGeoB },
    { pos: [0.0, 1.58, 0.28], rot: [0.34, 0.08, 0.0], scale: 0.88, geo: leafGeoB },
    { pos: [-0.32, 1.62, -0.02], rot: [0.08, -1.62, 0.18], scale: 0.92, geo: leafGeoB },
    { pos: [0.34, 1.6, -0.04], rot: [0.08, 1.58, -0.18], scale: 0.92, geo: leafGeoB },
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

  // 3. Delicate Baby's Breath (Gypsophila) Accent Sprigs via InstancedMesh
  const sprigBranches: [number, number, number][][] = [
    [
      [0, 1.45, 0],
      [-0.45, 2.45, 0.35],
      [-0.78, 3.15, 0.56],
    ],
    [
      [0, 1.45, 0],
      [0.48, 2.5, 0.32],
      [0.82, 3.18, 0.52],
    ],
    [
      [0, 1.45, 0],
      [-0.22, 2.75, -0.35],
      [-0.44, 3.55, -0.54],
    ],
    [
      [0, 1.45, 0],
      [0.24, 2.78, -0.32],
      [0.46, 3.52, -0.5],
    ],
    [
      [0, 1.45, 0],
      [0.02, 2.52, 0.45],
      [0.04, 2.98, 0.84],
    ],
  ];

  const floretTransforms: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  sprigBranches.forEach((pts, bIdx) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const twigGeo = trackGeo(new THREE.TubeGeometry(curve, 12, 0.011, 5, false));
    const twig = new THREE.Mesh(twigGeo, stemMaterial);
    rootGroup.add(twig);

    // Sub-twigs & cluster of tiny pearl florets
    const anchor = curve.getPoint(1);
    const mid = curve.getPoint(0.72);
    const clusterCenters = [anchor, mid];

    clusterCenters.forEach((center, cIdx) => {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + bIdx * 0.8 + cIdx;
        const r = 0.06 + ((k * 37) % 10) * 0.011;
        const h = (((k * 53) % 10) - 4) * 0.025;
        dummy.position.set(
          center.x + Math.cos(a) * r,
          center.y + h,
          center.z + Math.sin(a) * r
        );
        dummy.rotation.set(a, k, 0);
        const s = 0.78 + ((k * 19) % 5) * 0.1;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        floretTransforms.push(dummy.matrix.clone());
      }
    });
  });

  const floretGeo = trackGeo(new THREE.IcosahedronGeometry(0.036, 0));
  const floretsMesh = new THREE.InstancedMesh(
    floretGeo,
    babysBreathMaterial,
    floretTransforms.length
  );
  floretTransforms.forEach((m, i) => floretsMesh.setMatrixAt(i, m));
  floretsMesh.instanceMatrix.needsUpdate = true;
  floretsMesh.computeBoundingSphere();
  rootGroup.add(floretsMesh);

  // 4. Layered Artisanal Wrapping Paper & Satin Ribbon
  const wrapperGroup = new THREE.Group();
  rootGroup.add(wrapperGroup);

  // Inner soft ice-blue tissue liner collar (peeking gracefully above outer paper)
  const innerLinerGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.21,
      topRadius: 1.02,
      height: 2.38,
      arcStart: Math.PI * 0.62,
      arcLength: Math.PI * 1.15,
      pleatFreq: 7,
      pleatAmp: 0.055,
      topScallopAmp: 0.24,
    })
  );
  const innerLiner = new THREE.Mesh(innerLinerGeo, innerTissueMaterial);
  innerLiner.position.y = 0.34;
  innerLiner.castShadow = true;
  innerLiner.receiveShadow = true;
  wrapperGroup.add(innerLiner);
  clickablePaper.push(innerLiner);

  // Outer tall pleated back collar
  const backWrapGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.22,
      topRadius: 1.14,
      height: 2.48,
      arcStart: Math.PI * 0.56,
      arcLength: Math.PI * 1.12,
      pleatFreq: 5,
      pleatAmp: 0.065,
      topScallopAmp: 0.28,
    })
  );
  const backWrap = new THREE.Mesh(backWrapGeo, outerPaperMaterial);
  backWrap.position.y = 0.18;
  backWrap.castShadow = true;
  backWrap.receiveShadow = true;
  wrapperGroup.add(backWrap);
  clickablePaper.push(backWrap);

  // Lower cone skirt wrapping down to the ground pedestal (flush at y = 0.01)
  const lowerConeGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.42,
      topRadius: 0.23,
      height: 1.44,
      arcStart: 0,
      arcLength: Math.PI * 2,
      pleatFreq: 10,
      pleatAmp: 0.025,
      topScallopAmp: 0.02,
    })
  );
  const lowerCone = new THREE.Mesh(lowerConeGeo, outerPaperMaterial);
  lowerCone.position.y = 0.01;
  lowerCone.castShadow = true;
  lowerCone.receiveShadow = true;
  wrapperGroup.add(lowerCone);
  clickablePaper.push(lowerCone);

  // Front Left & Right overlapping folded lapels (interactive!)
  const frontLeftGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.23,
      topRadius: 0.88,
      height: 1.56,
      arcStart: -Math.PI * 0.52,
      arcLength: Math.PI * 0.72,
      pleatFreq: 3,
      pleatAmp: 0.045,
      topScallopAmp: 0.14,
    })
  );
  const frontLeftFold = new THREE.Mesh(frontLeftGeo, outerPaperMaterial);
  frontLeftFold.position.set(0, 0.84, 0.01);
  frontLeftFold.castShadow = true;
  frontLeftFold.receiveShadow = true;
  wrapperGroup.add(frontLeftFold);
  clickablePaper.push(frontLeftFold);

  const frontRightGeo = trackGeo(
    createWrapperSheetGeometry({
      bottomRadius: 0.24,
      topRadius: 0.9,
      height: 1.52,
      arcStart: -Math.PI * 0.18,
      arcLength: Math.PI * 0.72,
      pleatFreq: 3,
      pleatAmp: 0.045,
      topScallopAmp: 0.14,
    })
  );
  const frontRightFold = new THREE.Mesh(frontRightGeo, outerPaperMaterial);
  frontRightFold.position.set(0, 0.84, 0.02);
  frontRightFold.castShadow = true;
  frontRightFold.receiveShadow = true;
  wrapperGroup.add(frontRightFold);
  clickablePaper.push(frontRightFold);

  // 5. 3D Satin Ribbon Band, Knot & Bow at waist (y = 1.4)
  const ribbonGroup = new THREE.Group();
  ribbonGroup.position.set(0, 1.4, 0);
  rootGroup.add(ribbonGroup);

  const collarBandGeo = trackGeo(
    new THREE.CylinderGeometry(0.255, 0.248, 0.15, 36, 1, true)
  );
  const collarBand = new THREE.Mesh(collarBandGeo, ribbonMaterial);
  collarBand.castShadow = true;
  collarBand.receiveShadow = true;
  ribbonGroup.add(collarBand);

  // Central ribbon knot
  const knotGeo = trackGeo(new THREE.SphereGeometry(0.082, 20, 16));
  knotGeo.scale(1.15, 0.88, 0.82);
  const knot = new THREE.Mesh(knotGeo, ribbonMaterial);
  knot.position.set(0, 0, 0.27);
  knot.castShadow = true;
  ribbonGroup.add(knot);

  // Sculpted Bow Loops (left and right 3D ribbon loops)
  const createBowLoop = (sign: number) => {
    const loopCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0, 0.27),
        new THREE.Vector3(sign * 0.22, 0.14, 0.34),
        new THREE.Vector3(sign * 0.38, 0.06, 0.25),
        new THREE.Vector3(sign * 0.26, -0.09, 0.27),
        new THREE.Vector3(0, -0.01, 0.27),
      ],
      false
    );
    const loopGeo = trackGeo(new THREE.TubeGeometry(loopCurve, 32, 0.046, 12, false));
    // Flatten tube slightly like a satin ribbon
    loopGeo.scale(1, 1, 0.65);
    const loopMesh = new THREE.Mesh(loopGeo, ribbonMaterial);
    loopMesh.castShadow = true;
    loopMesh.receiveShadow = true;
    return loopMesh;
  };

  ribbonGroup.add(createBowLoop(-1));
  ribbonGroup.add(createBowLoop(1));

  // Two gracefully draped ribbon tails
  const createRibbonTail = (sign: number) => {
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.03, -0.02, 0.28),
      new THREE.Vector3(sign * 0.14, -0.26, 0.33),
      new THREE.Vector3(sign * 0.22, -0.56, 0.31),
      new THREE.Vector3(sign * 0.27, -0.82, 0.37),
    ]);
    const tailGeo = trackGeo(new THREE.TubeGeometry(tailCurve, 24, 0.034, 8, false));
    tailGeo.scale(1.3, 1, 0.32);
    const tailMesh = new THREE.Mesh(tailGeo, ribbonMaterial);
    tailMesh.castShadow = true;
    return tailMesh;
  };

  ribbonGroup.add(createRibbonTail(-1));
  ribbonGroup.add(createRibbonTail(1));

  return {
    rootGroup,
    tulips,
    leafGroup,
    ribbonGroup,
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
