import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TreePhotoRow } from '../services/gardenApi';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  buildBlueCherishTree,
  CherishTreeBuildResult,
  MAX_TREE_PHOTOS,
  TREE_ATLAS_BATCHES,
  TREE_ATLAS_GRID,
  TREE_ATLAS_SLOTS,
} from './treeGeometry';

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

// Reusable math objects (zero GC in render loop)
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
const _charmMat = new THREE.Matrix4();
const _charmQuat = new THREE.Quaternion();
const _charmEuler = new THREE.Euler();
const _charmScale = new THREE.Vector3();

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
  private sideSoftLight: THREE.DirectionalLight;

  private motePoints: THREE.Points;
  private moteGeo: THREE.BufferGeometry;
  private moteMat: THREE.PointsMaterial;
  private moteBasePositions: Float32Array;

  private boundPhotos: TreePhotoRow[] = [];
  private slotUrls: string[] = new Array(MAX_TREE_PHOTOS).fill('');
  private loadQueue: Array<{ index: number; url: string; gen: number }> = [];
  private activeLoads = 0;
  private photoGeneration = 0;
  private lastAtlasFlush = 0;
  private charmsNeedStaticUpdate = true;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private isPointerDown = false;
  private lastHoverCheck = 0;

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
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'pan-y';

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
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 13;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.autoRotate = false;

    this.controls.addEventListener('start', () => {
      this.camTransition = null;
    });

    // Lightweight 5-light studio rig (zero expensive LTC RectAreaLight shaders)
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
      this.keyLight.shadow.camera.left = -4.2;
      this.keyLight.shadow.camera.right = 4.2;
      this.keyLight.shadow.camera.top = 6.2;
      this.keyLight.shadow.camera.bottom = -1.8;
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

    this.sideSoftLight = new THREE.DirectionalLight(0xeef5ff, 0.78);
    this.sideSoftLight.position.set(4.5, 3.8, 2.5);
    this.scene.add(this.sideSoftLight);

    this.fillLight = new THREE.PointLight(
      TREE_MOOD_CONFIGS.morning.fillColor,
      TREE_MOOD_CONFIGS.morning.fillIntensity,
      18,
      1.6
    );
    this.fillLight.position.set(-3.0, 2.8, 4.2);
    this.scene.add(this.fillLight);

    // Textures & Scalable Instanced 3D Blue Tree
    this.textures = createProceduralTextures(this.renderer);
    this.tree = buildBlueCherishTree(
      this.renderer,
      this.textures.contactShadowMap,
      this.isSoftwareGl
    );
    this.scene.add(this.tree.root);

    // Stamp initial 16 charm transforms immediately
    this.updateCharmInstances(0);

    // Gentle falling snow crystals around Cherish Tree canopy
    const moteCount = 68;
    this.moteGeo = new THREE.BufferGeometry();
    this.moteBasePositions = new Float32Array(moteCount * 3);
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const ang = (i / moteCount) * Math.PI * 2;
      const rad = 1.45 + (i % 6) * 0.52;
      const px = Math.cos(ang) * rad;
      const py = 0.8 + ((i * 23) % 44) / 10;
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
      map: this.textures.snowflakeSpriteMap,
      color: 0xeaf4ff,
      size: 0.22,
      transparent: true,
      opacity: Math.min(0.9, TREE_MOOD_CONFIGS.morning.moteOpacity + 0.18),
      depthWrite: false,
      blending: THREE.NormalBlending,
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
   * Scales the 3D tree seamlessly from 16 up to 1,024 hanging Polaroid memories
   * using 4 GPU texture atlases and throttled async thumbnail streaming (7 draw calls total).
   */
  public setPhotos(photos: TreePhotoRow[]): void {
    const nextPhotos = photos.slice(0, MAX_TREE_PHOTOS);
    this.boundPhotos = nextPhotos;

    const activeCount = this.tree.setActiveCharmCount(nextPhotos.length);
    this.charmsNeedStaticUpdate = true;

    const gen = ++this.photoGeneration;
    this.loadQueue = [];

    for (let i = 0; i < activeCount; i++) {
      const photo = nextPhotos[i];
      if (!photo) {
        if (this.slotUrls[i] !== '') {
          this.slotUrls[i] = '';
          this.tree.drawPlaceholderTile(i);
        }
        continue;
      }

      if (this.slotUrls[i] === photo.image_url) {
        // Already painted onto this atlas slot
        continue;
      }

      // Draw crisp placeholder right away while streaming real image
      this.tree.drawPlaceholderTile(i);
      this.slotUrls[i] = '';
      this.loadQueue.push({ index: i, url: photo.image_url, gen });
    }

    for (let i = activeCount; i < MAX_TREE_PHOTOS; i++) {
      this.slotUrls[i] = '';
    }

    // Stamp updated instance matrices & bounding spheres right away
    this.updateCharmInstances(this.elapsed);
    this.drainLoadQueue();
  }

  private drainLoadQueue(): void {
    const maxConcurrent = this.isSoftwareGl ? 2 : 6;
    while (
      !this.disposed &&
      this.activeLoads < maxConcurrent &&
      this.loadQueue.length > 0
    ) {
      const task = this.loadQueue.shift();
      if (!task || task.gen !== this.photoGeneration) continue;

      this.activeLoads += 1;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';

      const finish = () => {
        this.activeLoads = Math.max(0, this.activeLoads - 1);
        if (!this.disposed) {
          this.drainLoadQueue();
        }
      };

      img.onload = () => {
        if (!this.disposed && task.gen === this.photoGeneration) {
          try {
            const batchIdx = Math.floor(task.index / TREE_ATLAS_SLOTS);
            const slot = task.index % TREE_ATLAS_SLOTS;
            const batch = this.tree.getAtlasBatch(batchIdx);
            const col = slot % TREE_ATLAS_GRID;
            const row = Math.floor(slot / TREE_ATLAS_GRID);
            const ts = batch.tileSize;

            const minSide = Math.min(
              img.naturalWidth || ts,
              img.naturalHeight || ts
            );
            const sx = ((img.naturalWidth || ts) - minSide) / 2;
            const sy = ((img.naturalHeight || ts) - minSide) / 2;

            batch.ctx.drawImage(
              img,
              sx,
              sy,
              minSide,
              minSide,
              col * ts,
              row * ts,
              ts,
              ts
            );
            batch.dirty = true;
            this.slotUrls[task.index] = task.url;
          } catch {
            // Keep placeholder tile cleanly if external host rejects CORS canvas draw
          }
        }
        finish();
      };

      img.onerror = finish;
      img.src = task.url;
    }
  }

  private flushDirtyAtlases(now: number): void {
    if (now - this.lastAtlasFlush < 180 && this.loadQueue.length > 0) return;
    let flushed = false;
    for (let b = 0; b < TREE_ATLAS_BATCHES; b++) {
      const meshes = this.tree.getActiveAtlasMeshes();
      // Only flush allocated active batches
      if (b < meshes.length) {
        const batch = this.tree.getAtlasBatch(b);
        if (batch.dirty) {
          batch.texture.needsUpdate = true;
          batch.dirty = false;
          flushed = true;
        }
      }
    }
    if (flushed) {
      this.lastAtlasFlush = now;
    }
  }

  private updateCharmInstances(elapsed: number): void {
    const activeCount = this.tree.getActiveCharmCount();
    const baseScale = this.tree.getCharmScale();
    const swayAmp = this.reducedMotion ? 0 : this.breezeEnabled ? 1 : 0.14;
    const placements = this.tree.charmPlacements;
    const atlasMeshes = this.tree.getActiveAtlasMeshes();

    for (let i = 0; i < activeCount; i++) {
      const p = placements[i];
      const rx =
        p.baseRotX + Math.cos(elapsed * 1.1 + p.phase) * 0.042 * swayAmp;
      const rz =
        p.baseRotZ + Math.sin(elapsed * 1.35 + p.phase) * 0.055 * swayAmp;

      _charmEuler.set(rx, p.baseRotY, rz, 'YXZ');
      _charmQuat.setFromEuler(_charmEuler);
      _charmScale.setScalar(baseScale * p.jitterScale);
      _charmMat.compose(p.anchor, _charmQuat, _charmScale);

      this.tree.cordInstMesh.setMatrixAt(i, _charmMat);
      this.tree.gemInstMesh.setMatrixAt(i, _charmMat);
      this.tree.frameInstMesh.setMatrixAt(i, _charmMat);

      const batchIdx = Math.floor(i / TREE_ATLAS_SLOTS);
      const slot = i % TREE_ATLAS_SLOTS;
      const atlasMesh = atlasMeshes[batchIdx];
      if (atlasMesh) {
        atlasMesh.setMatrixAt(slot, _charmMat);
      }
    }

    this.tree.cordInstMesh.instanceMatrix.needsUpdate = true;
    this.tree.gemInstMesh.instanceMatrix.needsUpdate = true;
    this.tree.frameInstMesh.instanceMatrix.needsUpdate = true;
    for (let b = 0; b < atlasMeshes.length; b++) {
      atlasMeshes[b].instanceMatrix.needsUpdate = true;
    }

    if (this.charmsNeedStaticUpdate) {
      this.tree.frameInstMesh.computeBoundingSphere();
      for (let b = 0; b < atlasMeshes.length; b++) {
        atlasMeshes[b].computeBoundingSphere();
      }
      this.charmsNeedStaticUpdate = false;
    }
  }

  private pickCharmAtPointer(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointer, this.camera);

    const targets: THREE.Object3D[] = [
      ...this.tree.getActiveAtlasMeshes(),
      this.tree.frameInstMesh,
    ];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;

    const hit = hits[0];
    if (typeof hit.instanceId !== 'number') return null;

    const batchIdx = hit.object.userData.atlasBatchIndex;
    if (typeof batchIdx === 'number') {
      return batchIdx * TREE_ATLAS_SLOTS + hit.instanceId;
    }
    return hit.instanceId;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.isPointerDown = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.isPointerDown || this.isSoftwareGl) return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 95) return;
    this.lastHoverCheck = now;

    const idx = this.pickCharmAtPointer(e.clientX, e.clientY);
    this.renderer.domElement.style.cursor = idx !== null ? 'pointer' : 'grab';
  };

  private onPointerUp = (e: PointerEvent) => {
    this.isPointerDown = false;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return;

    const idx = this.pickCharmAtPointer(e.clientX, e.clientY);
    if (idx !== null) {
      const matched = this.boundPhotos[idx] ?? null;
      this.callbacks.onPhotoSelect?.(matched, idx);
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.callbacks.onContextLost?.();
  };

  private onContextRestored = () => {
    this.callbacks.onContextRestored?.();
    this.startLoop();
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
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

    // 1. Flush any newly decoded photo atlas tiles (throttled for 60fps streaming)
    this.flushDirtyAtlases(now);

    // 2. Smooth lighting mood transition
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

    // 3. Smooth bloom reveal
    if (this.bloomProgress < 1) {
      this.bloomProgress = Math.min(1, this.bloomProgress + dt * 0.9);
      const ease = 1 - Math.pow(1 - this.bloomProgress, 3);
      const s = 0.65 + ease * 0.35;
      this.tree.canopyGroup.scale.set(s, 0.8 + ease * 0.2, s);
    }

    // 4. Breeze sway on canopy, instanced memory Polaroids (up to 1,024), falling petals, and motes
    if (!this.reducedMotion) {
      const swayAmp = this.breezeEnabled ? 1 : 0.15;
      this.tree.canopyGroup.rotation.z =
        Math.sin(this.elapsed * 0.85) * 0.016 * swayAmp;
      this.tree.canopyGroup.rotation.x =
        Math.cos(this.elapsed * 0.65) * 0.01 * swayAmp;

      if (this.breezeEnabled || this.charmsNeedStaticUpdate) {
        this.updateCharmInstances(this.elapsed);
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
      const snowSpan = 4.6;
      for (let i = 0; i < moteAttr.count; i++) {
        const bx = this.moteBasePositions[i * 3];
        const by = this.moteBasePositions[i * 3 + 1];
        const bz = this.moteBasePositions[i * 3 + 2];
        const fallSpeed = 0.26 + (i % 5) * 0.05;
        const wrappedY =
          5.3 - ((((5.3 - by) + this.elapsed * fallSpeed) % snowSpan + snowSpan) % snowSpan);
        moteAttr.setXYZ(
          i,
          bx + Math.sin(this.elapsed * 0.72 + i) * 0.22,
          wrappedY,
          bz + Math.cos(this.elapsed * 0.6 + i) * 0.22
        );
      }
      moteAttr.needsUpdate = true;
    } else if (this.charmsNeedStaticUpdate) {
      this.updateCharmInstances(0);
    }

    // 5. Smooth camera preset damping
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
    this.photoGeneration += 1;
    this.loadQueue = [];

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

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
