import * as THREE from 'three';

export type BluePetalVariant = 'sapphire' | 'cerulean' | 'powder';

export interface ProceduralTextureSet {
  petalMaps: Record<BluePetalVariant, THREE.CanvasTexture>;
  petalBumpMap: THREE.CanvasTexture;
  petalRoughnessMap: THREE.CanvasTexture;
  lilyMap: THREE.CanvasTexture;
  lilyBumpMap: THREE.CanvasTexture;
  forgetMeNotMap: THREE.CanvasTexture;
  leafMap: THREE.CanvasTexture;
  leafBumpMap: THREE.CanvasTexture;
  eucalyptusMap: THREE.CanvasTexture;
  paperMap: THREE.CanvasTexture;
  paperBumpMap: THREE.CanvasTexture;
  ribbonMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  glowSpriteMap: THREE.CanvasTexture;
  snowflakeSpriteMap: THREE.CanvasTexture;
  dispose: () => void;
}

const PETAL_PALETTES: Record<
  BluePetalVariant,
  { base: string; mid: string; tip: string; edge: string; vein: string }
> = {
  sapphire: {
    base: '#eef4ff',
    mid: '#3b73c9',
    tip: '#1e488f',
    edge: '#8cbef8',
    vein: 'rgba(18, 42, 94, 0.22)',
  },
  cerulean: {
    base: '#f2f7ff',
    mid: '#5a97e6',
    tip: '#2b67b8',
    edge: '#b4d8ff',
    vein: 'rgba(30, 74, 145, 0.19)',
  },
  powder: {
    base: '#f7faff',
    mid: '#87b8f2',
    tip: '#5287cf',
    edge: '#d6e9ff',
    vein: 'rgba(54, 96, 165, 0.16)',
  },
};

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeat = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createPetalAlbedo(
  variant: BluePetalVariant,
  anisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  const pal = PETAL_PALETTES[variant];

  // Vertical botanical gradient: creamy base -> rich sapphire body -> luminous edge
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0.0, pal.base);
  grad.addColorStop(0.14, pal.mid);
  grad.addColorStop(0.72, pal.tip);
  grad.addColorStop(0.94, pal.mid);
  grad.addColorStop(1.0, pal.edge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft edge rim glow
  const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
  sideGrad.addColorStop(0.0, 'rgba(220, 238, 255, 0.35)');
  sideGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0)');
  sideGrad.addColorStop(0.82, 'rgba(255, 255, 255, 0)');
  sideGrad.addColorStop(1.0, 'rgba(220, 238, 255, 0.35)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, w, h);

  // Longitudinal petal veins radiating upward from base
  ctx.lineCap = 'round';
  for (let i = -14; i <= 14; i++) {
    const t = i / 14;
    const baseX = w * 0.5 + t * w * 0.16;
    const midX = w * 0.5 + t * w * 0.44;
    const tipX = w * 0.5 + t * w * 0.32;

    ctx.strokeStyle = i % 2 === 0 ? pal.vein : 'rgba(235, 245, 255, 0.16)';
    ctx.lineWidth = i === 0 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(baseX, h * 0.98);
    ctx.bezierCurveTo(
      midX,
      h * 0.65,
      midX * 0.98 + w * 0.01,
      h * 0.28,
      tipX,
      h * 0.03
    );
    ctx.stroke();
  }

  // Subtle botanical speckle near throat
  for (let i = 0; i < 160; i++) {
    const px = w * (0.2 + Math.random() * 0.6);
    const py = h * (0.72 + Math.random() * 0.24);
    const r = 0.8 + Math.random() * 1.8;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

function createPetalBump(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);

  // Fine velvety longitudinal ridges
  for (let i = -22; i <= 22; i++) {
    const t = i / 22;
    const baseX = w * 0.5 + t * w * 0.18;
    const midX = w * 0.5 + t * w * 0.46;
    const tipX = w * 0.5 + t * w * 0.35;

    ctx.strokeStyle = i % 2 === 0 ? 'rgba(210, 210, 210, 0.36)' : 'rgba(65, 65, 65, 0.28)';
    ctx.lineWidth = i === 0 ? 3.5 : 2.0;
    ctx.beginPath();
    ctx.moveTo(baseX, h);
    ctx.bezierCurveTo(midX, h * 0.65, midX, h * 0.3, tipX, 0);
    ctx.stroke();
  }

  return finalizeDataTexture(canvas, anisotropy);
}

function createPetalRoughness(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;

  // Smooth waxy sheen near upper edge, velvety mid-body
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0.0, '#787878');
  grad.addColorStop(0.5, '#5a5a5a');
  grad.addColorStop(1.0, '#444444');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  return finalizeDataTexture(canvas, anisotropy);
}

function createLeafAlbedo(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0.0, '#3e6b54');
  grad.addColorStop(0.45, '#578b6e');
  grad.addColorStop(0.88, '#71a385');
  grad.addColorStop(1.0, '#85b396');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Central midrib & parallel veins
  ctx.strokeStyle = 'rgba(212, 236, 216, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, 0);
  ctx.stroke();

  ctx.lineWidth = 1.2;
  for (let i = -8; i <= 8; i++) {
    if (i === 0) continue;
    const x = w * 0.5 + (i / 8) * (w * 0.42);
    ctx.strokeStyle = 'rgba(42, 78, 59, 0.25)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + (i / 8) * 14, h);
    ctx.quadraticCurveTo(x, h * 0.5, w * 0.5 + (i / 8) * 18, 0);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

function createLeafBump(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#c8c8c8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, 0);
  ctx.stroke();

  for (let i = -10; i <= 10; i++) {
    if (i === 0) continue;
    const x = w * 0.5 + (i / 10) * (w * 0.45);
    ctx.strokeStyle = 'rgba(170, 170, 170, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h);
    ctx.quadraticCurveTo(x, h * 0.5, w * 0.5, 0);
    ctx.stroke();
  }

  return finalizeDataTexture(canvas, anisotropy);
}

function createLilyPetalAlbedo(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;

  // Luminous pale ice-cream base tapering into deep azure center star and crisp white margin
  const baseGrad = ctx.createLinearGradient(0, h, 0, 0);
  baseGrad.addColorStop(0.0, '#d8f0dc'); // Soft chartreuse nectar throat
  baseGrad.addColorStop(0.14, '#e9f3ff');
  baseGrad.addColorStop(0.55, '#a7cef9');
  baseGrad.addColorStop(0.88, '#dcecff');
  baseGrad.addColorStop(1.0, '#f8fbff');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft white translucent edges
  const marginGrad = ctx.createLinearGradient(0, 0, w, 0);
  marginGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.88)');
  marginGrad.addColorStop(0.22, 'rgba(255, 255, 255, 0.0)');
  marginGrad.addColorStop(0.78, 'rgba(255, 255, 255, 0.0)');
  marginGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.88)');
  ctx.fillStyle = marginGrad;
  ctx.fillRect(0, 0, w, h);

  // Rich sapphire-cobalt star flare along center midrib
  const midGrad = ctx.createLinearGradient(0, h, 0, 0);
  midGrad.addColorStop(0.0, 'rgba(42, 92, 178, 0.15)');
  midGrad.addColorStop(0.25, 'rgba(42, 98, 194, 0.65)');
  midGrad.addColorStop(0.68, 'rgba(58, 118, 214, 0.58)');
  midGrad.addColorStop(0.95, 'rgba(130, 180, 245, 0.08)');
  ctx.fillStyle = midGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.42, h);
  ctx.quadraticCurveTo(w * 0.25, h * 0.48, w * 0.5, h * 0.04);
  ctx.quadraticCurveTo(w * 0.75, h * 0.48, w * 0.58, h);
  ctx.closePath();
  ctx.fill();

  // Crisp central lime-azure nectar groove
  ctx.strokeStyle = 'rgba(218, 246, 224, 0.82)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, h * 0.18);
  ctx.stroke();

  // Delicate botanical veins
  ctx.lineCap = 'round';
  for (let i = -10; i <= 10; i++) {
    if (i === 0) continue;
    const t = i / 10;
    ctx.strokeStyle = 'rgba(32, 74, 152, 0.16)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + t * w * 0.12, h * 0.96);
    ctx.bezierCurveTo(
      w * 0.5 + t * w * 0.4,
      h * 0.62,
      w * 0.5 + t * w * 0.42,
      h * 0.3,
      w * 0.5 + t * w * 0.22,
      h * 0.04
    );
    ctx.stroke();
  }

  // Signature lily throat speckles / papillae spots
  for (let i = 0; i < 65; i++) {
    const spread = ((i * 73) % 100) / 100 - 0.5;
    const hNorm = ((i * 37) % 100) / 100;
    const px = w * (0.5 + spread * (0.34 - hNorm * 0.12));
    const py = h * (0.42 + hNorm * 0.44);
    const rx = 2.0 + (i % 3) * 1.1;
    const ry = 3.2 + (i % 4) * 1.2;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(24, 52, 122, 0.58)' : 'rgba(54, 96, 178, 0.45)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, spread * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

function createLilyPetalBump(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);

  // Raised central midrib & longitudinal tepal grooves
  ctx.strokeStyle = '#c8c8c8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, 0);
  ctx.stroke();

  for (let i = -8; i <= 8; i++) {
    if (i === 0) continue;
    const t = i / 8;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(175,175,175,0.4)' : 'rgba(85,85,85,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + t * 24, h);
    ctx.quadraticCurveTo(w * 0.5 + t * 92, h * 0.5, w * 0.5 + t * 38, 0);
    ctx.stroke();
  }

  return finalizeDataTexture(canvas, anisotropy);
}

function createForgetMeNotAlbedo(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;

  // Base vertical gradient mapped along each petal (v = 0 base -> v = 1 rounded outer rim)
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0.0, '#fffaf0');
  grad.addColorStop(0.18, '#e3f1ff');
  grad.addColorStop(0.45, '#89c4ff');
  grad.addColorStop(0.82, '#5ca2f5');
  grad.addColorStop(1.0, '#7ab8ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle radial sky-blue sheen along petal margin
  const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
  sideGrad.addColorStop(0.0, 'rgba(232, 245, 255, 0.42)');
  sideGrad.addColorStop(0.25, 'rgba(255, 255, 255, 0)');
  sideGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0)');
  sideGrad.addColorStop(1.0, 'rgba(232, 245, 255, 0.42)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, w, h);

  // Delicate botanical petal veins radiating upward from throat
  ctx.lineCap = 'round';
  for (let i = -5; i <= 5; i++) {
    const t = i / 5;
    ctx.strokeStyle =
      i === 0 ? 'rgba(255, 255, 255, 0.25)' : 'rgba(42, 92, 168, 0.14)';
    ctx.lineWidth = i === 0 ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + t * w * 0.1, h * 0.96);
    ctx.quadraticCurveTo(
      w * 0.5 + t * w * 0.34,
      h * 0.52,
      w * 0.5 + t * w * 0.28,
      h * 0.06
    );
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

function createEucalyptusAlbedo(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    18,
    w * 0.5,
    h * 0.5,
    w * 0.56
  );
  grad.addColorStop(0.0, '#699a8d');
  grad.addColorStop(0.65, '#82b0a3');
  grad.addColorStop(1.0, '#a8ccc1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Dusty silver-sage frosted wax sheen & central midrib
  ctx.strokeStyle = 'rgba(225, 242, 236, 0.42)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, h * 0.08);
  ctx.stroke();

  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const y = h * (0.28 + Math.abs(i) * 0.16);
    ctx.strokeStyle = 'rgba(218, 238, 232, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y);
    ctx.quadraticCurveTo(
      w * (0.5 + Math.sign(i) * 0.2),
      y - 14,
      w * (0.5 + Math.sign(i) * 0.34),
      y - 26
    );
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

function createPaperTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const albedoCanvas = createCanvas(w, h);
  const aCtx = albedoCanvas.getContext('2d')!;
  const bumpCanvas = createCanvas(w, h);
  const bCtx = bumpCanvas.getContext('2d')!;

  // Soft pearl-ivory & subtle rose-tinted florist cotton paper
  const grad = aCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#fffafc');
  grad.addColorStop(0.55, '#f9eef3');
  grad.addColorStop(1.0, '#f2dfea');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Subtle woven linen paper cross-hatch
  aCtx.strokeStyle = 'rgba(220, 195, 210, 0.16)';
  bCtx.strokeStyle = 'rgba(158, 158, 158, 0.25)';
  aCtx.lineWidth = 1;
  bCtx.lineWidth = 1;

  for (let y = 0; y < h; y += 6) {
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(w, y);
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(w, y);
    bCtx.stroke();
  }

  for (let x = 0; x < w; x += 6) {
    aCtx.beginPath();
    aCtx.moveTo(x, 0);
    aCtx.lineTo(x, h);
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, h);
    bCtx.stroke();
  }

  // Organic paper fibers
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const len = 4 + Math.random() * 12;
    const angle = Math.random() * Math.PI * 2;
    aCtx.strokeStyle =
      i % 2 === 0 ? 'rgba(255, 255, 255, 0.35)' : 'rgba(216, 188, 204, 0.2)';
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    aCtx.stroke();
  }

  return {
    map: finalizeColorTexture(albedoCanvas, anisotropy),
    bump: finalizeDataTexture(bumpCanvas, anisotropy, true),
  };
}

function createRibbonAlbedo(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d')!;

  // Lustrous dusty-sapphire / slate-periwinkle satin ribbon with subtle woven sheen
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#cfe1fb');
  grad.addColorStop(0.22, '#7da7df');
  grad.addColorStop(0.5, '#5987c9');
  grad.addColorStop(0.78, '#7da7df');
  grad.addColorStop(1.0, '#cfe1fb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 3) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, anisotropy);
}

function createContactShadow(): THREE.CanvasTexture {
  const size = 512;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 12, half, half, half);
  grad.addColorStop(0.0, 'rgba(30, 44, 72, 0.42)');
  grad.addColorStop(0.38, 'rgba(42, 58, 88, 0.22)');
  grad.addColorStop(0.72, 'rgba(65, 82, 114, 0.06)');
  grad.addColorStop(1.0, 'rgba(65, 82, 114, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return finalizeColorTexture(canvas, 1);
}

function createGlowSprite(): THREE.CanvasTexture {
  const size = 128;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(218, 236, 255, 0.65)');
  grad.addColorStop(0.65, 'rgba(165, 206, 255, 0.16)');
  grad.addColorStop(1.0, 'rgba(165, 206, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return finalizeColorTexture(canvas, 1);
}

function createSnowflakeSprite(): THREE.CanvasTexture {
  const size = 128;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  const glow = ctx.createRadialGradient(half, half, 2, half, half, half);
  glow.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  glow.addColorStop(0.35, 'rgba(220, 238, 255, 0.45)');
  glow.addColorStop(1.0, 'rgba(220, 238, 255, 0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(half, half);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -40);
    ctx.moveTo(0, -20);
    ctx.lineTo(-10, -30);
    ctx.moveTo(0, -20);
    ctx.lineTo(10, -30);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  return finalizeColorTexture(canvas, 1);
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer
): ProceduralTextureSet {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const petalMaps: Record<BluePetalVariant, THREE.CanvasTexture> = {
    sapphire: createPetalAlbedo('sapphire', anisotropy),
    cerulean: createPetalAlbedo('cerulean', anisotropy),
    powder: createPetalAlbedo('powder', anisotropy),
  };
  const petalBumpMap = createPetalBump(anisotropy);
  const petalRoughnessMap = createPetalRoughness(anisotropy);
  const lilyMap = createLilyPetalAlbedo(anisotropy);
  const lilyBumpMap = createLilyPetalBump(anisotropy);
  const forgetMeNotMap = createForgetMeNotAlbedo(anisotropy);
  const leafMap = createLeafAlbedo(anisotropy);
  const leafBumpMap = createLeafBump(anisotropy);
  const eucalyptusMap = createEucalyptusAlbedo(anisotropy);
  const paper = createPaperTextures(anisotropy);
  const ribbonMap = createRibbonAlbedo(anisotropy);
  const contactShadowMap = createContactShadow();
  const glowSpriteMap = createGlowSprite();
  const snowflakeSpriteMap = createSnowflakeSprite();

  return {
    petalMaps,
    petalBumpMap,
    petalRoughnessMap,
    lilyMap,
    lilyBumpMap,
    forgetMeNotMap,
    leafMap,
    leafBumpMap,
    eucalyptusMap,
    paperMap: paper.map,
    paperBumpMap: paper.bump,
    ribbonMap,
    contactShadowMap,
    glowSpriteMap,
    snowflakeSpriteMap,
    dispose: () => {
      Object.values(petalMaps).forEach((t) => t.dispose());
      petalBumpMap.dispose();
      petalRoughnessMap.dispose();
      lilyMap.dispose();
      lilyBumpMap.dispose();
      forgetMeNotMap.dispose();
      leafMap.dispose();
      leafBumpMap.dispose();
      eucalyptusMap.dispose();
      paper.map.dispose();
      paper.bump.dispose();
      ribbonMap.dispose();
      contactShadowMap.dispose();
      glowSpriteMap.dispose();
      snowflakeSpriteMap.dispose();
    },
  };
}
