import * as THREE from "three";

export type HairBaseTexturePreset =
  "anime-silky" | "shonen-sharp" | "soft-watercolor" | "fine-strands";

export type HairHighlightPreset = "angel-ring" | "zigzag-anime" | "soft-band" | "sparkle-sheen";

export interface HairColorCalibration {
  baseColor: string;
  highlightColor: string;
  shadowRootColor: string;
  rootShadowStrength: number;
  baseBrightness: number;
  baseContrast: number;
  highlightIntensity: number;
  /** Normalized vertical V placement of highlight band (`0.1..0.9`, measured top->bottom). */
  highlightPosition: number;
  /** Vertical thickness of highlight band (`0.04..0.45`). */
  highlightWidth: number;
  strandOpacity: number;
  baseTexturePreset: HairBaseTexturePreset;
  highlightPreset: HairHighlightPreset;
  customBaseImageDataUrl?: string;
  customHighlightImageDataUrl?: string;
}

export const DEFAULT_HAIR_CALIBRATION: HairColorCalibration = {
  baseColor: "#232b40",
  highlightColor: "#a5c8ff",
  shadowRootColor: "#101420",
  rootShadowStrength: 0.65,
  baseBrightness: 0,
  baseContrast: 0.06,
  highlightIntensity: 0.44,
  highlightPosition: 0.34,
  highlightWidth: 0.15,
  strandOpacity: 1.0,
  baseTexturePreset: "anime-silky",
  highlightPreset: "angel-ring",
};

export const HAIR_BASE_TEXTURE_LABELS: Record<HairBaseTexturePreset, string> = {
  "anime-silky": "Silky Anime",
  "shonen-sharp": "Shonen Crisp",
  "soft-watercolor": "Soft Paint",
  "fine-strands": "Fine Fibers",
};

export const HAIR_HIGHLIGHT_PRESET_LABELS: Record<HairHighlightPreset, string> = {
  "angel-ring": "Angel Ring Halo",
  "zigzag-anime": "Zigzag Manga Gloss",
  "soft-band": "Soft Band",
  "sparkle-sheen": "Sparkle Sheen",
};

export interface HslColor {
  /** Hue in [0..360]. */
  h: number;
  /** Saturation in [0..100]. */
  s: number;
  /** Lightness in [0..100]. */
  l: number;
}

export function rgbToHsl(r: number, g: number, b: number): HslColor {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;

  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

export function parseHexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 64, g: 80, b: 120 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHexString(r: number, g: number, b: number): string {
  const bClamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" + [bClamp(r), bClamp(g), bClamp(b)].map((n) => n.toString(16).padStart(2, "0")).join("")
  );
}

const TEX_W = 512;
const TEX_H = 1024;

function adjustBrightnessContrast(hex: string, brightness: number, contrast: number): string {
  const { r, g, b } = parseHexToRgb(hex);
  const cMul = 1 + contrast;
  const bAdd = brightness * 255;
  const adj = (ch: number) =>
    Math.max(0, Math.min(255, Math.round((ch - 128) * cMul + 128 + bAdd)));
  return rgbToHexString(adj(r), adj(g), adj(b));
}

/**
 * Dual-texture Hair Material Controller managing separate Base Strand CanvasTexture
 * and Highlight Glow CanvasTexture, plus a matched Scalp Base Cap material.
 */
export class HairMaterialController {
  public readonly baseCanvas: HTMLCanvasElement;
  public readonly highlightCanvas: HTMLCanvasElement;
  public readonly baseTexture: THREE.CanvasTexture;
  public readonly highlightTexture: THREE.CanvasTexture;
  public readonly strandMaterial: THREE.MeshStandardMaterial;
  public readonly scalpCapMaterial: THREE.MeshStandardMaterial;

  private readonly baseCtx: CanvasRenderingContext2D;
  private readonly highlightCtx: CanvasRenderingContext2D;
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private onImageLoadedCb: (() => void) | null = null;
  private lastKey = "";

  constructor(maxAnisotropy = 8) {
    this.baseCanvas = document.createElement("canvas");
    this.baseCanvas.width = TEX_W;
    this.baseCanvas.height = TEX_H;
    const bCtx = this.baseCanvas.getContext("2d");
    if (!bCtx) throw new Error("Failed to acquire 2D context for hair base canvas");
    this.baseCtx = bCtx;

    this.highlightCanvas = document.createElement("canvas");
    this.highlightCanvas.width = TEX_W;
    this.highlightCanvas.height = TEX_H;
    const hCtx = this.highlightCanvas.getContext("2d");
    if (!hCtx) throw new Error("Failed to acquire 2D context for hair highlight canvas");
    this.highlightCtx = hCtx;

    this.baseTexture = new THREE.CanvasTexture(this.baseCanvas);
    this.baseTexture.colorSpace = THREE.SRGBColorSpace;
    this.baseTexture.flipY = true;
    this.baseTexture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

    this.highlightTexture = new THREE.CanvasTexture(this.highlightCanvas);
    this.highlightTexture.colorSpace = THREE.SRGBColorSpace;
    this.highlightTexture.flipY = true;
    this.highlightTexture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

    this.strandMaterial = new THREE.MeshStandardMaterial({
      name: "VroidHairStrandMat",
      map: this.baseTexture,
      emissiveMap: this.highlightTexture,
      emissive: new THREE.Color(DEFAULT_HAIR_CALIBRATION.highlightColor),
      emissiveIntensity: DEFAULT_HAIR_CALIBRATION.highlightIntensity,
      roughness: 0.5,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });

    this.scalpCapMaterial = new THREE.MeshStandardMaterial({
      name: "VroidScalpCapMat",
      color: new THREE.Color(DEFAULT_HAIR_CALIBRATION.shadowRootColor),
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
  }

  public setOnImageLoaded(cb: (() => void) | null): void {
    this.onImageLoadedCb = cb;
  }

  private getOrLoadImage(dataUrl: string): HTMLImageElement | null {
    const cached = this.imageCache.get(dataUrl);
    if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
    const img = new Image();
    img.onload = () => this.onImageLoadedCb?.();
    img.src = dataUrl;
    this.imageCache.set(dataUrl, img);
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  private renderBaseTexture(cal: HairColorCalibration): void {
    const ctx = this.baseCtx;
    const W = TEX_W;
    const H = TEX_H;

    const baseAdj = adjustBrightnessContrast(cal.baseColor, cal.baseBrightness, cal.baseContrast);
    const rootAdj = adjustBrightnessContrast(
      cal.shadowRootColor,
      cal.baseBrightness * 0.5,
      cal.baseContrast * 0.5,
    );

    const baseCol = new THREE.Color(baseAdj);
    const rootCol = new THREE.Color(rootAdj);
    const tipCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.14);
    const rootMix = baseCol.clone().lerp(rootCol, cal.rootShadowStrength);

    ctx.clearRect(0, 0, W, H);

    // 1. Custom PNG underlay OR vertical anime hair gradient (y = 0 root -> y = H tip)
    if (cal.customBaseImageDataUrl) {
      const img = this.getOrLoadImage(cal.customBaseImageDataUrl);
      if (img) {
        ctx.drawImage(img, 0, 0, W, H);
        // Apply color tint + root shadow cleanly over uploaded strand map
        ctx.save();
        ctx.globalCompositeOperation = "multiply";
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, `#${rootMix.getHexString()}`);
        grad.addColorStop(0.28, `#${baseCol.getHexString()}`);
        grad.addColorStop(1, `#${tipCol.getHexString()}`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      } else {
        ctx.fillStyle = `#${baseCol.getHexString()}`;
        ctx.fillRect(0, 0, W, H);
      }
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, `#${rootMix.getHexString()}`);
      grad.addColorStop(0.24, `#${baseCol.getHexString()}`);
      grad.addColorStop(0.86, `#${baseCol.getHexString()}`);
      grad.addColorStop(1, `#${tipCol.getHexString()}`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Edge-darkening vignette across U so adjacent hair locks read with crisp silhouette separation!
      const sideDark = ctx.createLinearGradient(0, 0, W, 0);
      sideDark.addColorStop(0, "rgba(6, 8, 16, 0.36)");
      sideDark.addColorStop(0.16, "rgba(6, 8, 16, 0.04)");
      sideDark.addColorStop(0.5, "rgba(255, 255, 255, 0.08)");
      sideDark.addColorStop(0.84, "rgba(6, 8, 16, 0.04)");
      sideDark.addColorStop(1, "rgba(6, 8, 16, 0.36)");
      ctx.fillStyle = sideDark;
      ctx.fillRect(0, 0, W, H);

      // Silky multi-width vertical hair fibers tailored by preset
      const strandCount =
        cal.baseTexturePreset === "fine-strands"
          ? 88
          : cal.baseTexturePreset === "soft-watercolor"
            ? 18
            : cal.baseTexturePreset === "anime-silky"
              ? 48
              : 28;
      const maxAlpha =
        cal.baseTexturePreset === "shonen-sharp"
          ? 0.2
          : cal.baseTexturePreset === "soft-watercolor"
            ? 0.08
            : 0.13;

      for (let i = 0; i < strandCount; i++) {
        const uPos = ((i + 0.5) / strandCount) * W;
        const isDark = i % 3 === 0;
        const fiberAlpha = isDark ? maxAlpha : maxAlpha * 0.65;
        ctx.strokeStyle = isDark
          ? `rgba(8, 10, 18, ${fiberAlpha})`
          : `rgba(255, 255, 255, ${fiberAlpha})`;
        ctx.lineWidth =
          cal.baseTexturePreset === "fine-strands"
            ? 1.8
            : cal.baseTexturePreset === "soft-watercolor"
              ? 16
              : i % 2 === 0
                ? 4.8
                : 2.6;
        ctx.beginPath();
        ctx.moveTo(uPos, 0);
        const midDrift = Math.sin(i * 1.9) * (W * 0.02);
        ctx.quadraticCurveTo(W * 0.5 + (uPos - W * 0.5) * 0.84 + midDrift, H * 0.5, uPos, H);
        ctx.stroke();
      }
    }

    this.baseTexture.needsUpdate = true;
  }

  private renderHighlightTexture(cal: HairColorCalibration): void {
    const ctx = this.highlightCtx;
    const W = TEX_W;
    const H = TEX_H;

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, W, H);

    const hlHex = cal.highlightColor || "#ffffff";
    const cy = Math.max(0.08, Math.min(0.9, cal.highlightPosition)) * H;
    const bandH = Math.max(0.04, Math.min(0.45, cal.highlightWidth)) * H;

    if (cal.customHighlightImageDataUrl) {
      const img = this.getOrLoadImage(cal.customHighlightImageDataUrl);
      if (img) {
        ctx.save();
        ctx.drawImage(img, 0, Math.max(0, cy - bandH * 0.65), W, bandH * 1.3);
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = hlHex;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
        this.highlightTexture.needsUpdate = true;
        return;
      }
    }

    ctx.save();
    ctx.fillStyle = hlHex;

    if (cal.highlightPreset === "zigzag-anime") {
      // Feathered anime specular ribbon with soft vertical gradient + crisp notched breaks
      const zigGrad = ctx.createLinearGradient(0, cy - bandH * 0.58, 0, cy + bandH * 0.58);
      zigGrad.addColorStop(0, "rgba(0,0,0,0)");
      zigGrad.addColorStop(0.28, hlHex);
      zigGrad.addColorStop(0.65, hlHex);
      zigGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = zigGrad;

      const teeth = 7;
      ctx.beginPath();
      for (let i = 0; i <= teeth; i++) {
        const x = (i / teeth) * W;
        const notch = i % 2 === 0 ? -bandH * 0.44 : -bandH * 0.14;
        if (i === 0) ctx.moveTo(x, cy + notch);
        else ctx.lineTo(x, cy + notch);
      }
      for (let i = teeth; i >= 0; i--) {
        const x = (i / teeth) * W;
        const notch = i % 2 === 0 ? bandH * 0.2 : bandH * 0.46;
        ctx.lineTo(x, cy + notch);
      }
      ctx.closePath();
      ctx.filter = "blur(6px)";
      ctx.fill();

      ctx.filter = "none";
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      for (let x = 36; x < W; x += 84) {
        ctx.fillRect(x, cy - bandH * 0.48, 8, bandH * 0.96);
      }

      // Delicate lower secondary sheen sliver
      ctx.globalAlpha = 0.36;
      ctx.fillStyle = hlHex;
      ctx.fillRect(0, cy + bandH * 0.64, W, bandH * 0.08);
    } else if (cal.highlightPreset === "angel-ring") {
      // Soft curved anime halo band with gentle white center crest and silky vertical strand gaps
      const bandGrad = ctx.createLinearGradient(0, cy - bandH * 0.72, 0, cy + bandH * 0.72);
      bandGrad.addColorStop(0, "rgba(0,0,0,0)");
      bandGrad.addColorStop(0.24, hlHex);
      bandGrad.addColorStop(0.5, "#ffffff");
      bandGrad.addColorStop(0.76, hlHex);
      bandGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bandGrad;
      ctx.filter = "blur(4px)";
      ctx.fillRect(0, cy - bandH * 0.72, W, bandH * 1.44);

      ctx.filter = "none";
      // Fine silky fiber breaks for VRoid-style anime specular shine
      ctx.fillStyle = "rgba(0,0,0,0.52)";
      for (let x = 22; x < W; x += 48) {
        ctx.fillRect(x, cy - bandH * 0.62, 10, bandH * 1.24);
      }
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      for (let x = 44; x < W; x += 48) {
        ctx.fillRect(x, cy - bandH * 0.45, 5, bandH * 0.9);
      }
    } else if (cal.highlightPreset === "sparkle-sheen") {
      // Soft band + crisp diamond glints
      const soft = ctx.createLinearGradient(0, cy - bandH * 0.5, 0, cy + bandH * 0.5);
      soft.addColorStop(0, "rgba(0,0,0,0)");
      soft.addColorStop(0.5, hlHex);
      soft.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = 0.58;
      ctx.fillStyle = soft;
      ctx.fillRect(0, cy - bandH * 0.5, W, bandH);

      ctx.globalAlpha = 1;
      ctx.fillStyle = "#ffffff";
      for (const frac of [0.22, 0.5, 0.78]) {
        const sx = W * frac;
        const r = bandH * 0.34;
        ctx.beginPath();
        ctx.moveTo(sx, cy - r);
        ctx.lineTo(sx + r * 0.5, cy);
        ctx.lineTo(sx, cy + r);
        ctx.lineTo(sx - r * 0.5, cy);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // soft-band
      const soft = ctx.createLinearGradient(0, cy - bandH * 0.65, 0, cy + bandH * 0.65);
      soft.addColorStop(0, "rgba(0,0,0,0)");
      soft.addColorStop(0.5, hlHex);
      soft.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = soft;
      ctx.fillRect(0, cy - bandH * 0.65, W, bandH * 1.3);
    }

    ctx.restore();
    this.highlightTexture.needsUpdate = true;
  }

  /** Applies updated Base + Highlight calibration to both textures and Three.js materials. */
  public updateCalibration(cal: HairColorCalibration): void {
    const cacheKey = JSON.stringify(cal);
    if (cacheKey === this.lastKey) return;
    this.lastKey = cacheKey;

    this.renderBaseTexture(cal);
    this.renderHighlightTexture(cal);

    this.strandMaterial.emissive.set(cal.highlightColor || "#93c5fd");
    this.strandMaterial.emissiveIntensity = Math.max(0, Math.min(2, cal.highlightIntensity));

    const op = Math.max(0.05, Math.min(1, cal.strandOpacity));
    this.strandMaterial.opacity = op;
    this.strandMaterial.transparent = op < 0.995;
    this.strandMaterial.depthWrite = op >= 0.995;
    this.strandMaterial.needsUpdate = true;

    // Match scalp cap seamlessly to root/shadow tone blended with base hair color
    const capCol = new THREE.Color(cal.baseColor || "#242c42").lerp(
      new THREE.Color(cal.shadowRootColor || "#111522"),
      0.55 + cal.rootShadowStrength * 0.35,
    );
    this.scalpCapMaterial.color.copy(capCol);
    this.scalpCapMaterial.needsUpdate = true;
  }

  public dispose(): void {
    this.baseTexture.dispose();
    this.highlightTexture.dispose();
    this.strandMaterial.dispose();
    this.scalpCapMaterial.dispose();
    this.imageCache.clear();
  }
}
