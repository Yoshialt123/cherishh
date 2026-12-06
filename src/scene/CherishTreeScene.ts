import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { TreePhotoRow } from '../services/gardenApi';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { buildBlueCherishTree, CherishTreeBuildResult } from './treeGeometry';

export type TreeLightingMood = 'morning' | 'golden' | 'moonlight';
export type TreeCameraPreset = 'full' | 'canopy' | 'charms';

export interface CherishTreeSceneCallbacks {
  onPhotoSelect?: (photo: TreePhotoRow | null, charmIndex: number) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

interface TreeMoodConfig {
  bg: number;
  fogDensity: number;
  exposure: number;
  keyColor: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  fillColor: number;
  fillIntensity: number;
  islandColor: number;
  moteOpacity: number;
}

const TREE_MOOD_CONFIGS: Record<TreeLightingMood, TreeMoodConfig> = {
  morning: {
    bg: 0xf2f7ff,
    fogDensity: 0.032,
    exposure: 1.08,
    keyColor: 0xfff6e8,
    keyIntensity: 2.35,
    hemiSky: 0xdbeafe,
    hemiGround: 0xe7edf7,
    hemiIntensity: 0.95,
    rimColor: 0xbde0ff,
    rimIntensity: 1.5,
    fillColor: 0xeaf2ff,
    fillIntensity: 1.15,
    islandColor: 0xd8e6f6,
    moteOpacity: 0.55,
  },
  golden: {
    bg: 0xfaf1f4,
    fogDensity: 0.034,
    exposure: 1.06,
    keyColor: 0xffd0a0,
    keyIntensity: 2.55,
    hemiSky: 0xcfe2ff,
    hemiGround: 0xf0dae3,
    hemiIntensity: 0.88,
    rimColor: 0x99c6ff,
    rimIntensity: 1.45,
    fillColor: 0xffe2ec,
    fillIntensity: 1.1,
    islandColor: 0xe6e0eb,
    moteOpacity: 0.68,
  },
  moonlight: {
    bg: 0x0d1729,
    fogDensity: 0.036,
    exposure: 1.2,
    keyColor: 0xcfe4ff,
    keyIntensity: 2.05,
    hemiSky: 0x456eb2,
    hemiGround: 0x152036,
    hemiIntensity: 0.9,
    rimColor: 0x6ab4ff,
    rimIntensity: 2.1,
    fillColor: 0x87b4ff,
    fillIntensity: 1.35,
    islandColor: 0x20314f,
    moteOpacity: 0.85,
  },
};

const TREE_CAMERA_PRESETS: Record<
  TreeCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  full: { pos: [0.35, 3.25, 7.65], target: [0, 2.55, 0] },
  canopy: { pos: [0.2, 5.45, 4.9], target: [0, 3.65, 0] },
  charms: { pos: [2.25, 2.85, 3.85], target: [0.1, 2.75, 0.1] },
};

const _targetCamPos = new THREE.Vector3();
const _targetCamLook = new THREE.Vector3();
const _bgColorTarget = new THREE.Color();
const _keyColorTarget = new THREE.Color();
const _hemiSkyTarget = new THREE.Color();
const _hemiGroundTarget = new THREE.Color();
const _rimColorTarget = new THREE.Color();
const _fillColorTarget = new THREE.Color();
const _islandColorTarget = new THREE.Color();
const _pointer = new THREE.Vector2();
const _dummy = new THREE.Object3D();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CherishTreeSceneController {
  private container: HTMLElement;
  private callbacks: CherishTreeSceneCallbacks;
  private isSoftwareGl: boolean;
  private reducedMotion: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private textures: ProceduralTextureSet;
  private tree: CherishTreeBuildResult;
  private envMap: THREE.Texture;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.PointLight;
  private rectLeft: THREE.RectAreaLight | null = null;
  private rectRight: THREE.RectAreaLight | null = null;

  private motePoints: THREE.Points;
  private moteGeo: THREE.BufferGeometry;
  private moteMat: THREE.PointsMaterial;
  private moteBasePositions: Float32Array;

  private photoTextures: Map<string, THREE.Texture> = new Map();
  private boundPhotos: TreePhotoRow[] = [];

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };

  private activeMood: TreeLightingMood = 'morning';
  private breezeEnabled = true;
  private bloomProgress = 0;
  private camTransition: {
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null = null;

  private frameId = 0;
  private disposed = false;
  private elapsed = 0;
  private lastTime = performance.now();
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    callbacks: CherishTreeSceneCallbacks = {}
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = TREE_MOOD_CONFIGS.morning.exposure;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(TREE_MOOD_CONFIGS.morning.bg);
    this.scene.fog = new THREE.FogExp2(
      TREE_MOOD_CONFIGS.morning.bg,
      TREE_MOOD_CONFIGS.morning.fogDensity
    );

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    this.camera.position.set(...TREE_CAMERA_PRESETS.full.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...TREE_CAMERA_PRESETS.full.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 2.8;
    this.controls.maxDistance = 13;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.autoRotate = false;

    this.controls.addEventListener('start', () => {
      this.camTransition = null;
    });

    // Studio 3-point lighting rig
    this.keyLight = new THREE.DirectionalLight(
      TREE_MOOD_CONFIGS.morning.keyColor,
      TREE_MOOD_CONFIGS.morning.keyIntensity
    );
    this.keyLight.position.set(5.2, 8.6, 5.0);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 22;
      this.keyLight.shadow.camera.left = -4.5;
      this.keyLight.shadow.camera.right = 4.5;
      this.keyLight.shadow.camera.top = 6.5;
      this.keyLight.shadow.camera.bottom = -2;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    this.hemiLight = new THREE.HemisphereLight(
      TREE_MOOD_CONFIGS.morning.hemiSky,
      TREE_MOOD_CONFIGS.morning.hemiGround,
      TREE_MOOD_CONFIGS.morning.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(
      TREE_MOOD_CONFIGS.morning.rimColor,
      TREE_MOOD_CONFIGS.morning.rimIntensity
    );
    this.rimLight.position.set(-4.5, 5.8, -5.2);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.PointLight(
      TREE_MOOD_CONFIGS.morning.fillColor,
      TREE_MOOD_CONFIGS.morning.fillIntensity,
      18,
      1.6
    );
    this.fillLight.position.set(-3.0, 2.8, 4.2);
    this.scene.add(this.fillLight);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.rectLeft = new THREE.RectAreaLight(0xd9ecff, 1.4, 3.8, 5.0);
      this.rectLeft.position.set(-4.5, 4.2, 2.4);
      this.rectLeft.lookAt(0, 2.8, 0);
      this.scene.add(this.rectLeft);

      this.rectRight = new THREE.RectAreaLight(0xffeaf4, 1.15, 3.4, 4.5);
      this.rectRight.position.set(4.5, 3.9, 2.2);
      this.rectRight.lookAt(0, 2.8, 0);
      this.scene.add(this.rectRight);
    }

    // Textures & 3D Blue Tree
    this.textures = createProceduralTextures(this.renderer);
    this.tree = buildBlueCherishTree(
      this.renderer,
      this.textures.contactShadowMap
    );
    this.scene.add(this.tree.root);

    // Floating light motes around canopy
    const moteCount = 46;
    this.moteGeo = new THREE.BufferGeometry();
    this.moteBasePositions = new Float32Array(moteCount * 3);
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const ang = (i / moteCount) * Math.PI * 2;
      const rad = 1.6 + (i % 5) * 0.55;
      const px = Math.cos(ang) * rad;
      const py = 1.2 + ((i * 19) % 36) / 10;
      const pz = Math.sin(ang) * rad;
      this.moteBasePositions[i * 3] = px;
      this.moteBasePositions[i * 3 + 1] = py;
      this.moteBasePositions[i * 3 + 2] = pz;
      motePositions[i * 3] = px;
      motePositions[i * 3 + 1] = py;
      motePositions[i * 3 + 2] = pz;
    }
    this.moteGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(motePositions, 3)
    );
    this.moteMat = new THREE.PointsMaterial({
      map: this.textures.glowSpriteMap,
      size: 0.24,
      transparent: true,
      opacity: TREE_MOOD_CONFIGS.morning.moteOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motePoints = new THREE.Points(this.moteGeo, this.moteMat);
    this.scene.add(this.motePoints);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);

    this.bloomProgress = this.reducedMotion ? 1 : 0.15;
    this.startLoop();
  }

  public setMood(mood: TreeLightingMood): void {
    this.activeMood = mood;
  }

  public setBreezeEnabled(enabled: boolean): void {
    this.breezeEnabled = enabled;
  }

  public setCameraPreset(preset: TreeCameraPreset): void {
    const cfg = TREE_CAMERA_PRESETS[preset];
    _targetCamPos.set(...cfg.pos);
    _targetCamLook.set(...cfg.target);
    this.camTransition = {
      pos: _targetCamPos.clone(),
      target: _targetCamLook.clone(),
    };
  }

  public replayBloom(): void {
    this.bloomProgress = this.reducedMotion ? 1 : 0.08;
  }

  /**
   * Maps up to 16 published photos onto the 3D hanging Polaroids on the tree.
   * Resizes each photo onto a compact 256x256 canvas texture to keep VRAM tiny.
   */
  public setPhotos(photos: TreePhotoRow[]): void {
    this.boundPhotos = photos.slice(0, this.tree.charms.length);

    this.tree.charms.forEach((charm, idx) => {
      const photo = this.boundPhotos[idx];
      if (!photo) {
        if (charm.photoMat.map !== charm.defaultTex) {
          charm.photoMat.map = charm.defaultTex;
          charm.photoMat.needsUpdate = true;
        }
        return;
      }

      const cached = this.photoTextures.get(photo.image_url);
      if (cached) {
        if (charm.photoMat.map !== cached) {
          charm.photoMat.map = cached;
          charm.photoMat.needsUpdate = true;
        }
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        if (this.disposed) return;
        const size = 256;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        if (!ctx) return;

        // Center-crop square thumbnail onto crisp canvas
        const minSide = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - minSide) / 2;
        const sy = (img.naturalHeight - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(
          4,
          this.renderer.capabilities.getMaxAnisotropy() || 1
        );
        tex.needsUpdate = true;

        this.photoTextures.set(photo.image_url, tex);
        charm.photoMat.map = tex;
        charm.photoMat.needsUpdate = true;
      };
      img.src = photo.image_url;
    });
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.isSoftwareGl) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.tree.charmMeshes, false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private onPointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointer, this.camera);

    const hits = this.raycaster.intersectObjects(this.tree.charmMeshes, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.charmIndex;
      if (typeof idx === 'number') {
        const matched = this.boundPhotos[idx] ?? null;
        this.callbacks.onPhotoSelect?.(matched, idx);
      }
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private onContextRestored = () => {
    this.callbacks.onContextRestored?.();
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // Smooth lighting mood transition
    const cfg = TREE_MOOD_CONFIGS[this.activeMood];
    _bgColorTarget.setHex(cfg.bg);
    _keyColorTarget.setHex(cfg.keyColor);
    _hemiSkyTarget.setHex(cfg.hemiSky);
    _hemiGroundTarget.setHex(cfg.hemiGround);
    _rimColorTarget.setHex(cfg.rimColor);
    _fillColorTarget.setHex(cfg.fillColor);
    _islandColorTarget.setHex(cfg.islandColor);

    const dampFactor = 1 - Math.exp(-4.5 * dt);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(_bgColorTarget, dampFactor);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerp(_bgColorTarget, dampFactor);
      this.scene.fog.density = THREE.MathUtils.damp(
        this.scene.fog.density,
        cfg.fogDensity,
        4.5,
        dt
      );
    }
    this.renderer.toneMappingExposure = THREE.MathUtils.damp(
      this.renderer.toneMappingExposure,
      cfg.exposure,
      4.5,
      dt
    );
    this.keyLight.color.lerp(_keyColorTarget, dampFactor);
    this.keyLight.intensity = THREE.MathUtils.damp(
      this.keyLight.intensity,
      cfg.keyIntensity,
      4.5,
      dt
    );
    this.hemiLight.color.lerp(_hemiSkyTarget, dampFactor);
    this.hemiLight.groundColor.lerp(_hemiGroundTarget, dampFactor);
    this.hemiLight.intensity = THREE.MathUtils.damp(
      this.hemiLight.intensity,
      cfg.hemiIntensity,
      4.5,
      dt
    );
    this.rimLight.color.lerp(_rimColorTarget, dampFactor);
    this.rimLight.intensity = THREE.MathUtils.damp(
      this.rimLight.intensity,
      cfg.rimIntensity,
      4.5,
      dt
    );
    this.fillLight.color.lerp(_fillColorTarget, dampFactor);
    this.fillLight.intensity = THREE.MathUtils.damp(
      this.fillLight.intensity,
      cfg.fillIntensity,
      4.5,
      dt
    );
    this.tree.islandMat.color.lerp(_islandColorTarget, dampFactor);
    this.moteMat.opacity = THREE.MathUtils.damp(
      this.moteMat.opacity,
      cfg.moteOpacity,
      4.5,
      dt
    );

    // Smooth bloom reveal
    if (this.bloomProgress < 1) {
      this.bloomProgress = Math.min(1, this.bloomProgress + dt * 0.9);
      const ease = 1 - Math.pow(1 - this.bloomProgress, 3);
      const s = 0.65 + ease * 0.35;
      this.tree.canopyGroup.scale.set(s, 0.8 + ease * 0.2, s);
    }

    // Breeze sway on canopy, hanging memory charms, falling petals, and motes
    if (!this.reducedMotion) {
      const swayAmp = this.breezeEnabled ? 1 : 0.15;
      this.tree.canopyGroup.rotation.z =
        Math.sin(this.elapsed * 0.85) * 0.016 * swayAmp;
      this.tree.canopyGroup.rotation.x =
        Math.cos(this.elapsed * 0.65) * 0.01 * swayAmp;

      for (let i = 0; i < this.tree.charms.length; i++) {
        const ch = this.tree.charms[i];
        ch.pivot.rotation.z =
          ch.baseRotZ + Math.sin(this.elapsed * 1.35 + ch.phase) * 0.055 * swayAmp;
        ch.pivot.rotation.x =
          ch.baseRotX + Math.cos(this.elapsed * 1.1 + ch.phase) * 0.04 * swayAmp;
      }

      const petals = this.tree.fallingPetals;
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.y -= p.vy * dt;
        p.x += (p.vx + Math.sin(this.elapsed * 1.2 + p.phase) * 0.18) * dt;
        p.z += (p.vz + Math.cos(this.elapsed * 1.0 + p.phase) * 0.15) * dt;
        p.rx += dt * 0.9;
        p.ry += dt * 1.1;
        if (p.y < 0.08) {
          p.y = 4.6;
          p.x = Math.sin(i * 2.1 + this.elapsed) * 2.2;
          p.z = Math.cos(i * 1.7 + this.elapsed) * 2.2;
        }
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.rx, p.ry, p.rz);
        _dummy.scale.setScalar(p.scale);
        _dummy.updateMatrix();
        this.tree.fallingPetalMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.tree.fallingPetalMesh.instanceMatrix.needsUpdate = true;

      const moteAttr = this.moteGeo.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      for (let i = 0; i < moteAttr.count; i++) {
        const bx = this.moteBasePositions[i * 3];
        const by = this.moteBasePositions[i * 3 + 1];
        const bz = this.moteBasePositions[i * 3 + 2];
        moteAttr.setXYZ(
          i,
          bx + Math.sin(this.elapsed * 0.6 + i) * 0.18,
          by + Math.sin(this.elapsed * 0.9 + i * 1.3) * 0.22,
          bz + Math.cos(this.elapsed * 0.55 + i) * 0.18
        );
      }
      moteAttr.needsUpdate = true;
    }

    // Smooth camera preset damping
    if (this.camTransition) {
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.camTransition.pos.x,
        5.5,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.camTransition.pos.y,
        5.5,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.camTransition.pos.z,
        5.5,
        dt
      );
      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.camTransition.target.x,
        5.5,
        dt
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.camTransition.target.y,
        5.5,
        dt
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.camTransition.target.z,
        5.5,
        dt
      );

      if (
        this.camera.position.distanceTo(this.camTransition.pos) < 0.02 &&
        this.controls.target.distanceTo(this.camTransition.target) < 0.02
      ) {
        this.camTransition = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private startLoop(): void {
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(this.tick, 0);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.controls.dispose();
    this.tree.dispose();
    this.textures.dispose();
    this.moteGeo.dispose();
    this.moteMat.dispose();
    this.envMap.dispose();
    this.photoTextures.forEach((t) => t.dispose());
    this.photoTextures.clear();

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
