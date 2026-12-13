import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildBlueBouquet, BouquetBuildResult } from './bouquetGeometry';
import { createProceduralTextures, ProceduralTextureSet } from './textures';

export type LightingMood = 'morning' | 'golden' | 'moonlight';
export type CameraPreset = 'front' | 'crown' | 'closeup';

export interface BouquetSceneCallbacks {
  onFlowerSelect?: (
    name: string,
    note: string,
    isOpen: boolean,
    tulipId: number
  ) => void;
  onPaperTouch?: (touched: boolean) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

interface MoodConfig {
  bg: number;
  fogDensity: number;
  exposure: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  fillColor: number;
  fillIntensity: number;
  pedestalColor: number;
  moteOpacity: number;
}

const MOOD_CONFIGS: Record<LightingMood, MoodConfig> = {
  morning: {
    bg: 0xf4f8ff,
    fogDensity: 0.036,
    exposure: 1.08,
    keyColor: 0xfff5e4,
    keyIntensity: 2.35,
    keyPos: [4.2, 7.2, 4.6],
    hemiSky: 0xdbeafe,
    hemiGround: 0xf1e5ec,
    hemiIntensity: 0.95,
    rimColor: 0xc2e2ff,
    rimIntensity: 1.45,
    fillColor: 0xffedf4,
    fillIntensity: 1.15,
    pedestalColor: 0xf7f9fd,
    moteOpacity: 0.55,
  },
  golden: {
    bg: 0xfaf2f4,
    fogDensity: 0.038,
    exposure: 1.06,
    keyColor: 0xffd2a6,
    keyIntensity: 2.55,
    keyPos: [5.4, 5.1, 3.8],
    hemiSky: 0xd0e2ff,
    hemiGround: 0xedd5df,
    hemiIntensity: 0.85,
    rimColor: 0x9ac6ff,
    rimIntensity: 1.35,
    fillColor: 0xffdfea,
    fillIntensity: 1.1,
    pedestalColor: 0xfbf4f6,
    moteOpacity: 0.65,
  },
  moonlight: {
    bg: 0x101a2e,
    fogDensity: 0.042,
    exposure: 1.18,
    keyColor: 0xd8e8ff,
    keyIntensity: 2.1,
    keyPos: [-3.8, 7.0, 4.8],
    hemiSky: 0x4b74b8,
    hemiGround: 0x1c253b,
    hemiIntensity: 0.88,
    rimColor: 0x7cb8ff,
    rimIntensity: 1.95,
    fillColor: 0x9bbdff,
    fillIntensity: 1.25,
    pedestalColor: 0x162238,
    moteOpacity: 0.82,
  },
};

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  front: { pos: [0.15, 3.25, 6.2], target: [0, 2.35, 0] },
  crown: { pos: [0.0, 6.2, 2.65], target: [0, 2.95, 0] },
  closeup: { pos: [1.35, 3.85, 3.35], target: [0.0, 3.35, 0.15] },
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
const _pedestalColorTarget = new THREE.Color();
const _pointer = new THREE.Vector2();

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

export class BouquetSceneController {
  private container: HTMLElement;
  private callbacks: BouquetSceneCallbacks;
  private isSoftwareGl: boolean;
  private reducedMotion: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private textures: ProceduralTextureSet;
  private bouquet: BouquetBuildResult;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.PointLight;
  private sideWarmLight: THREE.DirectionalLight;

  private pedestalMat: THREE.MeshStandardMaterial;
  private pedestalGeo: THREE.CylinderGeometry;
  private shadowPlaneGeo: THREE.PlaneGeometry;
  private shadowPlaneMat: THREE.MeshBasicMaterial;
  private envMap: THREE.Texture;

  private motePoints: THREE.Points;
  private moteGeo: THREE.BufferGeometry;
  private moteMat: THREE.PointsMaterial;
  private moteBasePositions: Float32Array;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private isPointerDown = false;
  private lastHoverCheck = 0;

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private activeMood: LightingMood = 'morning';
  private isCameraTransitioning = false;
  private bloomStartTime = 0;
  private bloomTarget = 1;
  private bloomCurrent = 0;
  private paperTouched = false;
  private paperFoldProgress = 0;
  private breezeEnabled = true;

  private fmnOpened = false;
  private fmnOpenProgress = 0;
  private fmnBounceVelocity = 0;
  private fmnBounceOffset = 0;

  constructor(container: HTMLElement, callbacks: BouquetSceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    // 1. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = MOOD_CONFIGS.morning.exposure;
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

    // 2. Scene + Studio Environment IBL
    this.scene = new THREE.Scene();
    const initialMood = MOOD_CONFIGS.morning;
    this.scene.background = new THREE.Color(initialMood.bg);
    this.scene.fog = new THREE.FogExp2(initialMood.bg, initialMood.fogDensity);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    pmremGenerator.dispose();

    // 3. Camera + OrbitControls
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    this.camera.position.set(...CAMERA_PRESETS.front.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.front.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 10.5;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.isCameraTransitioning = false;
    });

    // 4. Lightweight 4-light studio rig (zero expensive LTC RectAreaLight shaders)
    this.hemiLight = new THREE.HemisphereLight(
      initialMood.hemiSky,
      initialMood.hemiGround,
      initialMood.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      initialMood.keyColor,
      initialMood.keyIntensity
    );
    this.keyLight.position.set(...initialMood.keyPos);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 16;
    const d = 2.7;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(
      initialMood.rimColor,
      initialMood.rimIntensity
    );
    this.rimLight.position.set(-3.8, 5.5, -4.6);
    this.scene.add(this.rimLight);

    this.sideWarmLight = new THREE.DirectionalLight(0xfff4ea, 0.72);
    this.sideWarmLight.position.set(4.2, 3.6, 2.4);
    this.scene.add(this.sideWarmLight);

    this.fillLight = new THREE.PointLight(
      initialMood.fillColor,
      initialMood.fillIntensity,
      16,
      1.5
    );
    this.fillLight.position.set(-2.6, 2.8, 3.8);
    this.scene.add(this.fillLight);

    // 5. Procedural Textures & Bouquet Model
    this.textures = createProceduralTextures(this.renderer);
    this.bouquet = buildBlueBouquet(this.textures, this.isSoftwareGl);
    this.scene.add(this.bouquet.rootGroup);

    // 6. Studio Grounding Tabletop + Contact Shadow
    this.pedestalGeo = new THREE.CylinderGeometry(11.5, 11.5, 0.3, 64);
    this.pedestalMat = new THREE.MeshStandardMaterial({
      color: initialMood.pedestalColor,
      roughness: 0.88,
      metalness: 0.02,
    });
    const pedestal = new THREE.Mesh(this.pedestalGeo, this.pedestalMat);
    pedestal.position.y = -0.15;
    pedestal.receiveShadow = true;
    this.scene.add(pedestal);

    this.shadowPlaneGeo = new THREE.PlaneGeometry(3.4, 3.4);
    this.shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const shadowPlane = new THREE.Mesh(this.shadowPlaneGeo, this.shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.005;
    this.scene.add(shadowPlane);

    // 7. Gentle Winter Snowflakes around Bouquet
    const moteCount = 54;
    const motePositions = new Float32Array(moteCount * 3);
    this.moteBasePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const radius = 0.75 + Math.random() * 2.55;
      const angle = Math.random() * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const y = 0.7 + Math.random() * 4.4;
      const z = Math.sin(angle) * radius;
      motePositions[i * 3] = x;
      motePositions[i * 3 + 1] = y;
      motePositions[i * 3 + 2] = z;
      this.moteBasePositions[i * 3] = x;
      this.moteBasePositions[i * 3 + 1] = y;
      this.moteBasePositions[i * 3 + 2] = z;
    }
    this.moteGeo = new THREE.BufferGeometry();
    this.moteGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(motePositions, 3)
    );
    this.moteMat = new THREE.PointsMaterial({
      map: this.textures.snowflakeSpriteMap,
      color: 0xe6f2ff,
      size: 0.16,
      transparent: true,
      opacity: Math.min(0.9, initialMood.moteOpacity + 0.18),
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.motePoints = new THREE.Points(this.moteGeo, this.moteMat);
    this.scene.add(this.motePoints);

    // Pre-compile shaders on GPU for instant smooth bloom
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Start bloom state
    this.bloomCurrent = this.reducedMotion ? 1 : 0.05;
    this.bloomStartTime = performance.now();

    // Event bindings
    this.bindEvents();

    // Start loop
    this.tick();
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 280);
    const height = Math.max(this.container.clientHeight, 280);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.isPointerDown = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.isPointerDown || this.isSoftwareGl) return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 95) return;
    this.lastHoverCheck = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_pointer, this.camera);
    const hitFlower =
      this.raycaster.intersectObjects(this.bouquet.clickableFlowers, false)
        .length > 0;
    this.renderer.domElement.style.cursor = hitFlower ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent) => {
    this.isPointerDown = false;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 8) return; // Was an orbit drag

    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_pointer, this.camera);

    const flowerHits = this.raycaster.intersectObjects(
      this.bouquet.clickableFlowers,
      false
    );
    if (flowerHits.length > 0) {
      const hitObj = flowerHits[0].object;
      if (hitObj.userData.flowerType === 'forgetMeNot') {
        this.fmnOpened = !this.fmnOpened;
        this.fmnBounceVelocity = this.fmnOpened ? 4.8 : -2.8;
        this.callbacks.onFlowerSelect?.(
          'Blue Forget-Me-Nots',
          'Tiny sky-blue blooms whispering that you are always remembered ♡',
          this.fmnOpened,
          100
        );
        return;
      }

      const lilyId = hitObj.userData.lilyId;
      if (typeof lilyId === 'number') {
        const lily = this.bouquet.lilies[lilyId];
        if (lily) {
          lily.isOpen = !lily.isOpen;
          lily.bounceVelocity = lily.isOpen ? 4.6 : -2.6;
          this.callbacks.onFlowerSelect?.(
            lily.name,
            lily.note,
            lily.isOpen,
            20 + lily.id
          );
          return;
        }
      }

      const tulipId = hitObj.userData.tulipId as number;
      const tulip = this.bouquet.tulips[tulipId];
      if (tulip) {
        tulip.isOpen = !tulip.isOpen;
        tulip.bounceVelocity = tulip.isOpen ? 4.4 : -2.6;
        this.callbacks.onFlowerSelect?.(
          tulip.name,
          tulip.note,
          tulip.isOpen,
          tulip.id
        );
        return;
      }
    }

    const paperHits = this.raycaster.intersectObjects(
      this.bouquet.clickablePaper,
      false
    );
    if (paperHits.length > 0) {
      this.togglePaperTouch();
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.callbacks.onContextLost?.();
  };

  private handleContextRestored = () => {
    this.callbacks.onContextRestored?.();
    this.tick();
  };

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  public setMood(mood: LightingMood) {
    this.activeMood = mood;
  }

  public setCameraPreset(preset: CameraPreset) {
    const cfg = CAMERA_PRESETS[preset];
    _targetCamPos.set(...cfg.pos);
    _targetCamLook.set(...cfg.target);
    this.isCameraTransitioning = true;
  }

  public replayBloom() {
    this.bloomCurrent = 0.04;
    this.bloomTarget = 1;
    this.bloomStartTime = performance.now();
    this.fmnOpened = false;
    this.fmnOpenProgress = 0;
    this.fmnBounceVelocity = 0;
    this.fmnBounceOffset = 0;
    this.bouquet.tulips.forEach((tulip) => {
      tulip.isOpen = false;
      tulip.openProgress = 0;
      tulip.bounceVelocity = 0;
      tulip.bounceOffset = 0;
    });
    this.bouquet.lilies.forEach((lily) => {
      lily.isOpen = false;
      lily.openProgress = 0;
      lily.bounceVelocity = 0;
      lily.bounceOffset = 0;
    });
  }

  public togglePaperTouch(): boolean {
    this.paperTouched = !this.paperTouched;
    this.callbacks.onPaperTouch?.(this.paperTouched);
    return this.paperTouched;
  }

  public setBreezeEnabled(enabled: boolean) {
    this.breezeEnabled = enabled;
  }

  private afterDraw(cb: () => void) {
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

    const delta = Math.min(this.clock.getDelta(), 0.06);
    const elapsed = this.clock.getElapsedTime();

    // 1. Smoothly interpolate lighting mood
    const moodCfg = MOOD_CONFIGS[this.activeMood];
    const moodLambda = 4.2;

    if (this.scene.background instanceof THREE.Color) {
      _bgColorTarget.setHex(moodCfg.bg);
      this.scene.background.lerp(_bgColorTarget, 1 - Math.exp(-moodLambda * delta));
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.scene.background);
        this.scene.fog.density = THREE.MathUtils.damp(
          this.scene.fog.density,
          moodCfg.fogDensity,
          moodLambda,
          delta
        );
      }
    }

    this.renderer.toneMappingExposure = THREE.MathUtils.damp(
      this.renderer.toneMappingExposure,
      moodCfg.exposure,
      moodLambda,
      delta
    );

    _keyColorTarget.setHex(moodCfg.keyColor);
    this.keyLight.color.lerp(_keyColorTarget, 1 - Math.exp(-moodLambda * delta));
    this.keyLight.intensity = THREE.MathUtils.damp(
      this.keyLight.intensity,
      moodCfg.keyIntensity,
      moodLambda,
      delta
    );
    this.keyLight.position.x = THREE.MathUtils.damp(
      this.keyLight.position.x,
      moodCfg.keyPos[0],
      moodLambda,
      delta
    );
    this.keyLight.position.y = THREE.MathUtils.damp(
      this.keyLight.position.y,
      moodCfg.keyPos[1],
      moodLambda,
      delta
    );
    this.keyLight.position.z = THREE.MathUtils.damp(
      this.keyLight.position.z,
      moodCfg.keyPos[2],
      moodLambda,
      delta
    );

    _hemiSkyTarget.setHex(moodCfg.hemiSky);
    _hemiGroundTarget.setHex(moodCfg.hemiGround);
    this.hemiLight.color.lerp(_hemiSkyTarget, 1 - Math.exp(-moodLambda * delta));
    this.hemiLight.groundColor.lerp(
      _hemiGroundTarget,
      1 - Math.exp(-moodLambda * delta)
    );
    this.hemiLight.intensity = THREE.MathUtils.damp(
      this.hemiLight.intensity,
      moodCfg.hemiIntensity,
      moodLambda,
      delta
    );

    _rimColorTarget.setHex(moodCfg.rimColor);
    this.rimLight.color.lerp(_rimColorTarget, 1 - Math.exp(-moodLambda * delta));
    this.rimLight.intensity = THREE.MathUtils.damp(
      this.rimLight.intensity,
      moodCfg.rimIntensity,
      moodLambda,
      delta
    );

    _fillColorTarget.setHex(moodCfg.fillColor);
    this.fillLight.color.lerp(_fillColorTarget, 1 - Math.exp(-moodLambda * delta));
    this.fillLight.intensity = THREE.MathUtils.damp(
      this.fillLight.intensity,
      moodCfg.fillIntensity,
      moodLambda,
      delta
    );

    _pedestalColorTarget.setHex(moodCfg.pedestalColor);
    this.pedestalMat.color.lerp(
      _pedestalColorTarget,
      1 - Math.exp(-moodLambda * delta)
    );
    this.moteMat.opacity = THREE.MathUtils.damp(
      this.moteMat.opacity,
      moodCfg.moteOpacity,
      moodLambda,
      delta
    );

    // 2. Smooth camera preset transitions
    if (this.isCameraTransitioning) {
      const camLambda = 4.8;
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        _targetCamPos.x,
        camLambda,
        delta
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        _targetCamPos.y,
        camLambda,
        delta
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        _targetCamPos.z,
        camLambda,
        delta
      );

      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        _targetCamLook.x,
        camLambda,
        delta
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        _targetCamLook.y,
        camLambda,
        delta
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        _targetCamLook.z,
        camLambda,
        delta
      );

      if (
        this.camera.position.distanceTo(_targetCamPos) < 0.015 &&
        this.controls.target.distanceTo(_targetCamLook) < 0.015
      ) {
        this.isCameraTransitioning = false;
      }
    }

    // 3. Intro bloom, living idle motion, click open unfurl & spring bounce
    this.bloomCurrent = THREE.MathUtils.damp(
      this.bloomCurrent,
      this.bloomTarget,
      2.6,
      delta
    );

    const timeSinceBloom = (performance.now() - this.bloomStartTime) / 1000;
    const idleScale = this.reducedMotion ? 0 : this.breezeEnabled ? 1 : 0.38;

    for (let idx = 0; idx < this.bouquet.tulips.length; idx++) {
      const tulip = this.bouquet.tulips[idx];
      const localProgress = this.reducedMotion
        ? 1
        : THREE.MathUtils.clamp((timeSinceBloom - tulip.delay) * 1.2, 0.02, 1);
      const eased = 1 - Math.pow(1 - localProgress, 3);

      // Smoothly damp open-petal bloom state when clicked
      tulip.openProgress = THREE.MathUtils.damp(
        tulip.openProgress,
        tulip.isOpen ? 1 : 0,
        5.5,
        delta
      );

      // Second-order spring bounce when clicked
      const springForce = -34 * tulip.bounceOffset - 5.6 * tulip.bounceVelocity;
      tulip.bounceVelocity += springForce * delta;
      tulip.bounceOffset += tulip.bounceVelocity * delta;

      // Living idle motion: staggered sway, soft vertical float, gentle petal breathing
      const idleBob =
        Math.sin(elapsed * 1.15 + idx * 0.9) * 0.016 * idleScale;
      const swayX =
        Math.sin(elapsed * 1.25 + idx * 0.85) * 0.036 * idleScale;
      const swayZ =
        Math.cos(elapsed * 1.05 + idx * 1.15) * 0.034 * idleScale;
      const breath =
        Math.sin(elapsed * 1.65 + idx * 0.95) * 0.028 * idleScale;

      tulip.anchorGroup.scale.y = THREE.MathUtils.lerp(0.25, 1, eased);
      tulip.swayGroup.position.y =
        tulip.baseY + idleBob + tulip.bounceOffset * 0.045;

      const openScaleBoost = 1 + tulip.openProgress * 0.1 + tulip.bounceOffset * 0.035;
      tulip.headGroup.scale.setScalar(
        tulip.baseHeadScale * THREE.MathUtils.lerp(0.28, 1, eased) * openScaleBoost
      );

      // Petals smoothly unfurl wide open when clicked & breathe gently in idle
      const petalOpenInner =
        THREE.MathUtils.lerp(0.02, 0.14, eased) +
        tulip.openProgress * 0.48 +
        breath * 0.85 +
        tulip.bounceOffset * 0.06;
      const petalOpenOuter =
        THREE.MathUtils.lerp(0.06, 0.28, eased) +
        tulip.openProgress * 0.68 +
        breath * 1.15 +
        tulip.bounceOffset * 0.095;

      const innerRadialZ = 0.085 + tulip.openProgress * 0.042;
      const outerRadialZ = 0.105 + tulip.openProgress * 0.058;

      for (let p = 0; p < tulip.innerPetals.length; p++) {
        tulip.innerPetals[p].rotation.x = petalOpenInner;
        tulip.innerPetals[p].position.z = innerRadialZ;
      }
      for (let p = 0; p < tulip.outerPetals.length; p++) {
        tulip.outerPetals[p].rotation.x = petalOpenOuter;
        tulip.outerPetals[p].position.z = outerRadialZ;
      }

      // Inner golden stamens & pistil lift softly into view as bloom opens
      tulip.stamenGroup.position.y = tulip.openProgress * 0.045;
      tulip.stamenGroup.scale.setScalar(1 + tulip.openProgress * 0.14);
      tulip.pistilMesh.position.y = 0.16 + tulip.openProgress * 0.038;

      // Subtle tilt lift & turn toward viewer when opened
      tulip.headGroup.rotation.x =
        tulip.baseRotation.x +
        swayX +
        tulip.openProgress * 0.08 +
        tulip.bounceOffset * 0.07;
      tulip.headGroup.rotation.z =
        tulip.baseRotation.z + swayZ - tulip.bounceOffset * 0.05;
    }

    // 3B. Blue Oriental Lilies: bloom reveal, idle star sway, open unfurl & spring bounce
    for (let idx = 0; idx < this.bouquet.lilies.length; idx++) {
      const lily = this.bouquet.lilies[idx];
      const localProgress = this.reducedMotion
        ? 1
        : THREE.MathUtils.clamp((timeSinceBloom - lily.delay) * 1.18, 0.02, 1);
      const eased = 1 - Math.pow(1 - localProgress, 3);

      lily.openProgress = THREE.MathUtils.damp(
        lily.openProgress,
        lily.isOpen ? 1 : 0,
        5.5,
        delta
      );

      const springForce = -34 * lily.bounceOffset - 5.5 * lily.bounceVelocity;
      lily.bounceVelocity += springForce * delta;
      lily.bounceOffset += lily.bounceVelocity * delta;

      const phase = idx + 3.2;
      const idleBob =
        Math.sin(elapsed * 1.1 + phase * 0.9) * 0.015 * idleScale;
      const swayX =
        Math.sin(elapsed * 1.18 + phase * 0.85) * 0.032 * idleScale;
      const swayZ =
        Math.cos(elapsed * 1.02 + phase * 1.15) * 0.03 * idleScale;
      const breath =
        Math.sin(elapsed * 1.55 + phase * 0.9) * 0.025 * idleScale;

      lily.anchorGroup.scale.y = THREE.MathUtils.lerp(0.25, 1, eased);
      lily.swayGroup.position.y =
        lily.baseY + idleBob + lily.bounceOffset * 0.042;

      const openScaleBoost = 1 + lily.openProgress * 0.11 + lily.bounceOffset * 0.035;
      lily.headGroup.scale.setScalar(
        lily.baseHeadScale * THREE.MathUtils.lerp(0.28, 1, eased) * openScaleBoost
      );

      const innerOpenRot =
        THREE.MathUtils.lerp(0.14, 0.34, eased) +
        lily.openProgress * 0.42 +
        breath * 0.9 +
        lily.bounceOffset * 0.065;
      const outerOpenRot =
        THREE.MathUtils.lerp(0.2, 0.46, eased) +
        lily.openProgress * 0.52 +
        breath * 1.1 +
        lily.bounceOffset * 0.085;

      const innerRadialZ = 0.032 + lily.openProgress * 0.022;
      const outerRadialZ = 0.038 + lily.openProgress * 0.028;

      for (let p = 0; p < lily.innerTepals.length; p++) {
        lily.innerTepals[p].rotation.x = innerOpenRot;
        lily.innerTepals[p].position.z = innerRadialZ;
      }
      for (let p = 0; p < lily.outerTepals.length; p++) {
        lily.outerTepals[p].rotation.x = outerOpenRot;
        lily.outerTepals[p].position.z = outerRadialZ;
      }

      lily.stamenGroup.position.y = lily.openProgress * 0.03;
      lily.stamenGroup.scale.setScalar(1 + lily.openProgress * 0.16);

      lily.headGroup.rotation.x =
        lily.baseRotation.x +
        swayX +
        lily.openProgress * 0.06 +
        lily.bounceOffset * 0.06;
      lily.headGroup.rotation.z =
        lily.baseRotation.z + swayZ - lily.bounceOffset * 0.045;
    }

    // Gentle living idle sway & bloom on Forget-Me-Nots, Baby's Breath, leaves, bow & heart charm
    this.fmnOpenProgress = THREE.MathUtils.damp(
      this.fmnOpenProgress,
      this.fmnOpened ? 1 : 0,
      5.5,
      delta
    );
    const fmnSpringForce = -32 * this.fmnBounceOffset - 5.4 * this.fmnBounceVelocity;
    this.fmnBounceVelocity += fmnSpringForce * delta;
    this.fmnBounceOffset += this.fmnBounceVelocity * delta;

    const fmnBloomProg = this.reducedMotion
      ? 1
      : THREE.MathUtils.clamp((timeSinceBloom - 0.35) * 1.15, 0.04, 1);
    const fmnEase = 1 - Math.pow(1 - fmnBloomProg, 3);
    const fmnScale =
      THREE.MathUtils.lerp(0.28, 1, fmnEase) *
      (1 + this.fmnOpenProgress * 0.055 + this.fmnBounceOffset * 0.025);
    this.bouquet.forgetMeNotGroup.scale.set(
      fmnScale,
      THREE.MathUtils.lerp(0.32, 1, fmnEase) *
        (1 + this.fmnOpenProgress * 0.03 + this.fmnBounceOffset * 0.02),
      fmnScale
    );
    this.bouquet.babysBreathGroup.scale.setScalar(
      THREE.MathUtils.lerp(0.3, 1, fmnEase)
    );

    if (!this.reducedMotion) {
      this.bouquet.forgetMeNotGroup.rotation.z =
        Math.sin(elapsed * 0.92 + 0.4) * 0.02 * idleScale +
        this.fmnBounceOffset * 0.015;
      this.bouquet.forgetMeNotGroup.rotation.x =
        Math.cos(elapsed * 0.78) * 0.014 * idleScale;

      this.bouquet.babysBreathGroup.rotation.z =
        Math.cos(elapsed * 0.88 + 0.8) * 0.018 * idleScale;
      this.bouquet.babysBreathGroup.rotation.x =
        Math.sin(elapsed * 0.7) * 0.012 * idleScale;

      this.bouquet.leafGroup.rotation.y =
        Math.sin(elapsed * 0.72) * 0.022 * idleScale;
      this.bouquet.leafGroup.rotation.z =
        Math.cos(elapsed * 0.64) * 0.014 * idleScale;
      this.bouquet.ribbonGroup.rotation.z =
        Math.sin(elapsed * 0.95 + 0.5) * 0.015 * idleScale;
      this.bouquet.charmGroup.rotation.z =
        Math.sin(elapsed * 1.5 + 0.9) * 0.085 * idleScale;
      this.bouquet.charmGroup.rotation.y =
        Math.sin(elapsed * 0.85) * 0.16 * idleScale;
    }

    // 4. Interactive paper front-fold flex
    this.paperFoldProgress = THREE.MathUtils.damp(
      this.paperFoldProgress,
      this.paperTouched ? 1 : 0,
      6.5,
      delta
    );
    this.bouquet.frontLeftFold.rotation.y = -this.paperFoldProgress * 0.14;
    this.bouquet.frontLeftFold.rotation.x = this.paperFoldProgress * 0.06;
    this.bouquet.frontRightFold.rotation.y = this.paperFoldProgress * 0.14;
    this.bouquet.frontRightFold.rotation.x = this.paperFoldProgress * 0.06;

    // 5. Gentle falling winter snowflakes
    if (!this.reducedMotion) {
      const posAttr = this.moteGeo.attributes.position as THREE.BufferAttribute;
      const span = 4.6;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = this.moteBasePositions[i * 3];
        const by = this.moteBasePositions[i * 3 + 1];
        const bz = this.moteBasePositions[i * 3 + 2];
        const fallSpeed = 0.24 + (i % 5) * 0.045;
        const wrappedY =
          5.1 - ((((5.1 - by) + elapsed * fallSpeed) % span + span) % span);
        posAttr.setXYZ(
          i,
          bx + Math.sin(elapsed * 0.65 + i * 1.3) * 0.22,
          wrappedY,
          bz + Math.cos(elapsed * 0.55 + i * 1.1) * 0.2
        );
      }
      posAttr.needsUpdate = true;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.bouquet.dispose();
    this.textures.dispose();
    this.envMap.dispose();
    this.pedestalGeo.dispose();
    this.pedestalMat.dispose();
    this.shadowPlaneGeo.dispose();
    this.shadowPlaneMat.dispose();
    this.moteGeo.dispose();
    this.moteMat.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
