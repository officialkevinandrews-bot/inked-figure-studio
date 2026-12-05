import * as THREE from "three";
import type { InspectedModelHandle } from "./modelInspector";
import type {
  CompositorLayer,
  DecalCategory,
  FaceDecalItem,
  SkinColorState,
  UvCalibrationState,
} from "./projectState";

export const COMPOSITOR_SIZE = 2048;
const SKIN_WORK_SIZE = 512;

export type DecalRecolorMode = "iris" | "ink" | "tint" | "none";

export interface DecalPresetDescriptor {
  id: string;
  label: string;
  category: DecalCategory;
  defaultMirrorX: boolean;
  imageUrl?: string;
  recolorMode?: DecalRecolorMode;
  drawScale?: number;
}

export const BUILTIN_DECAL_PRESETS: DecalPresetDescriptor[] = [
  // Eyes (AI-illustrated anime transparent PNGs matching uploaded anchor eye + smart iris recoloring)
  {
    id: "eye-shonen-sharp",
    label: "Shonen Sharp",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_shonen_sharp.png",
    recolorMode: "iris",
    drawScale: 1.52,
  },
  {
    id: "eye-gentle-round",
    label: "Gentle Protagonist",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_gentle_round.png",
    recolorMode: "iris",
    drawScale: 1.52,
  },
  {
    id: "eye-sparkle-moe",
    label: "Sparkle Shojo",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_sparkle_shojo.png",
    recolorMode: "iris",
    drawScale: 1.56,
  },
  {
    id: "eye-fierce-narrow",
    label: "Cool Rival",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_fierce_cool.png",
    recolorMode: "iris",
    drawScale: 1.5,
  },
  {
    id: "eye-calm-stoic",
    label: "Calm Stoic",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_calm_stoic.png",
    recolorMode: "iris",
    drawScale: 1.48,
  },
  {
    id: "eye-surprised-wide",
    label: "Surprised Wide",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_surprised_wide.png",
    recolorMode: "iris",
    drawScale: 1.54,
  },
  {
    id: "eye-cat-slit",
    label: "Cat Slit",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_cat_slit.png",
    recolorMode: "iris",
    drawScale: 1.5,
  },
  {
    id: "eye-star-idol",
    label: "Star Idol",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_star_idol.png",
    recolorMode: "iris",
    drawScale: 1.54,
  },
  {
    id: "eye-heart-pupil",
    label: "Heart Catchlight",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_heart_pupil.png",
    recolorMode: "iris",
    drawScale: 1.54,
  },
  {
    id: "eye-happy-arc",
    label: "Happy Closed ^^",
    category: "eyes",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/eye_happy_arc.png",
    recolorMode: "ink",
    drawScale: 1.38,
  },
  // Eyebrows
  {
    id: "brow-neutral",
    label: "Natural",
    category: "eyebrows",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/brow_neutral.png",
    recolorMode: "ink",
    drawScale: 1.38,
  },
  {
    id: "brow-determined",
    label: "Determined",
    category: "eyebrows",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/brow_determined.png",
    recolorMode: "ink",
    drawScale: 1.38,
  },
  {
    id: "brow-gentle",
    label: "Gentle Arch",
    category: "eyebrows",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/brow_gentle.png",
    recolorMode: "ink",
    drawScale: 1.38,
  },
  {
    id: "brow-bold",
    label: "Bold Shonen",
    category: "eyebrows",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/brow_bold.png",
    recolorMode: "ink",
    drawScale: 1.4,
  },
  {
    id: "brow-angry",
    label: "Angry Furrowed",
    category: "eyebrows",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/brow_angry.png",
    recolorMode: "ink",
    drawScale: 1.4,
  },
  {
    id: "brow-worried",
    label: "Sad / Worried",
    category: "eyebrows",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/brow_worried.png",
    recolorMode: "ink",
    drawScale: 1.38,
  },
  {
    id: "brow-high-arch",
    label: "Surprised High",
    category: "eyebrows",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/brow_gentle.png",
    recolorMode: "ink",
    drawScale: 1.38,
  },
  // Highlights
  {
    id: "highlight-twin-star",
    label: "Twin Catchlight",
    category: "highlights",
    defaultMirrorX: true,
  },
  {
    id: "highlight-soft-glow",
    label: "Soft Crescent",
    category: "highlights",
    defaultMirrorX: true,
  },
  {
    id: "highlight-starlight",
    label: "Starlight Spark",
    category: "highlights",
    defaultMirrorX: true,
  },
  { id: "highlight-glint", label: "Shonen Glint", category: "highlights", defaultMirrorX: true },
  // Mouths
  {
    id: "mouth-neutral",
    label: "Neutral Line",
    category: "mouth",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mouth_neutral.png",
    recolorMode: "ink",
    drawScale: 1.25,
  },
  {
    id: "mouth-warm-smile",
    label: "Warm Smile",
    category: "mouth",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mouth_warm_smile.png",
    recolorMode: "ink",
    drawScale: 1.25,
  },
  {
    id: "mouth-cheerful-grin",
    label: "Cheerful Grin",
    category: "mouth",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mouth_cheerful_grin.png",
    recolorMode: "none",
    drawScale: 1.28,
  },
  {
    id: "mouth-smirk",
    label: "Fierce Smirk",
    category: "mouth",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mouth_smirk.png",
    recolorMode: "ink",
    drawScale: 1.25,
  },
  {
    id: "mouth-angry-grit",
    label: "Angry Grit",
    category: "mouth",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mouth_angry_grit.png",
    recolorMode: "none",
    drawScale: 1.28,
  },
  {
    id: "mouth-sad-pout",
    label: "Sad Pout",
    category: "mouth",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mouth_sad_pout.png",
    recolorMode: "ink",
    drawScale: 1.22,
  },
  {
    id: "mouth-surprised-o",
    label: "Surprised O",
    category: "mouth",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/viseme_o.png",
    recolorMode: "none",
    drawScale: 1.1,
  },
  {
    id: "mouth-cat-w",
    label: "Cat Smile :3",
    category: "mouth",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mouth_cat_w.png",
    recolorMode: "ink",
    drawScale: 1.24,
  },
  // Noses
  {
    id: "nose-anime-wedge",
    label: "Anime Minimal",
    category: "nose",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/nose_anime_minimal.png",
    recolorMode: "none",
    drawScale: 0.72,
  },
  {
    id: "nose-soft-dot",
    label: "Minimal Dot",
    category: "nose",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/nose_soft_dot.png",
    recolorMode: "ink",
    drawScale: 0.65,
  },
  {
    id: "nose-sharp-line",
    label: "Sharp Manga",
    category: "nose",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/nose_sharp_manga.png",
    recolorMode: "none",
    drawScale: 0.85,
  },
  // Blush
  {
    id: "blush-soft",
    label: "Rosy Glow",
    category: "blush",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/blush_soft_cheek.png",
    recolorMode: "tint",
    drawScale: 1.38,
  },
  {
    id: "blush-hatch",
    label: "Manga Hatch ///",
    category: "blush",
    defaultMirrorX: true,
    imageUrl: "/decals/vroid3d/blush_anime_hatch.png",
    recolorMode: "tint",
    drawScale: 1.38,
  },
  { id: "blush-bridge", label: "Across-Nose Glow", category: "blush", defaultMirrorX: false },
  // Marks
  { id: "mark-beauty-mole", label: "Beauty Mole", category: "marks", defaultMirrorX: false },
  {
    id: "mark-cheek-scar",
    label: "Battle Scar",
    category: "marks",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mark_cheek_scar.png",
    recolorMode: "tint",
    drawScale: 1.15,
  },
  {
    id: "mark-nose-bandage",
    label: "Nose Bandage",
    category: "marks",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mark_nose_bandage.png",
    recolorMode: "none",
    drawScale: 1.25,
  },
  {
    id: "mark-sweat-drop",
    label: "Anime Sweat Drop",
    category: "marks",
    defaultMirrorX: false,
    imageUrl: "/decals/vroid3d/mark_sweat_drop.png",
    recolorMode: "none",
    drawScale: 0.9,
  },
  { id: "mark-forehead-crest", label: "Forehead Crest", category: "marks", defaultMirrorX: false },
  { id: "mark-freckles", label: "Freckles", category: "marks", defaultMirrorX: true },
];

const EXTRA_ANIM_DECAL_ASSETS: Record<
  string,
  { url: string; recolorMode: DecalRecolorMode; drawScale: number }
> = {
  "eye-blink-half": {
    url: "/decals/vroid3d/eye_blink_half.png",
    recolorMode: "iris",
    drawScale: 1.5,
  },
  "eye-blink-closed": {
    url: "/decals/vroid3d/eye_blink_closed.png",
    recolorMode: "ink",
    drawScale: 1.42,
  },
  "viseme-a": { url: "/decals/vroid3d/viseme_a.png", recolorMode: "none", drawScale: 1.22 },
  "viseme-i": { url: "/decals/vroid3d/viseme_i.png", recolorMode: "none", drawScale: 1.22 },
  "viseme-u": { url: "/decals/vroid3d/viseme_u.png", recolorMode: "none", drawScale: 0.96 },
  "viseme-e": { url: "/decals/vroid3d/viseme_e.png", recolorMode: "none", drawScale: 1.22 },
  "viseme-o": { url: "/decals/vroid3d/viseme_o.png", recolorMode: "none", drawScale: 1.1 },
};

const PRESET_BY_ID = new Map(BUILTIN_DECAL_PRESETS.map((p) => [p.id, p]));

export function presetsForCategory(category: DecalCategory): DecalPresetDescriptor[] {
  return BUILTIN_DECAL_PRESETS.filter((p) => p.category === category);
}

/** Pure helper computing normalized placement transforms for a decal (1 entry, or 2 symmetric entries when mirrorX). */
export interface DecalPlacementTransform {
  nx: number;
  ny: number;
  scaleX: number;
  scaleY: number;
  rotationRad: number;
  side: "center" | "right" | "left";
}

export function computeDecalPlacements(decal: FaceDecalItem): DecalPlacementTransform[] {
  const rad = (decal.rotation * Math.PI) / 180;
  if (!decal.mirrorX) {
    return [
      {
        nx: decal.x,
        ny: decal.y,
        scaleX: decal.scaleX,
        scaleY: decal.scaleY,
        rotationRad: rad,
        side: "center",
      },
    ];
  }
  // When mirrored: decal.x is distance from face centerline (0.02..0.44)
  const dist = Math.max(0.01, Math.min(0.45, decal.x));
  return [
    {
      // Viewer's right / character's left eye (+X in model space -> +U)
      nx: 0.5 + dist,
      ny: decal.y,
      scaleX: decal.scaleX,
      scaleY: decal.scaleY,
      rotationRad: rad,
      side: "right",
    },
    {
      // Viewer's left / character's right eye (-X in model space -> -U), mirrored cleanly
      nx: 0.5 - dist,
      ny: decal.y,
      scaleX: -decal.scaleX,
      scaleY: decal.scaleY,
      rotationRad: -rad,
      side: "left",
    },
  ];
}

function adjustHexLuminance(hex: string, factor: number): string {
  const c = new THREE.Color(hex || "#3b82f6");
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const a = new THREE.Color(hexA || "#3b82f6");
  const b = new THREE.Color(hexB || "#ffffff");
  a.lerp(b, Math.max(0, Math.min(1, t)));
  return `#${a.getHexString()}`;
}

/**
 * Draws a crisp, publication-grade anime procedural decal centered at local (0, 0)
 * in a reference coordinate space where `unit` (~15% of face box width) sets baseline scale.
 */
function drawBuiltinDecalVector(
  ctx: CanvasRenderingContext2D,
  decal: FaceDecalItem,
  unit: number,
): void {
  const primary = decal.color || "#2b6cb0";
  const ink = decal.secondaryColor || "#18141c";

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // ========================== EYES ==========================
  if (decal.category === "eyes") {
    const w = unit * 1.08;
    const h =
      decal.presetId === "eye-gentle-round" || decal.presetId === "eye-sparkle-moe"
        ? unit * 0.92
        : decal.presetId === "eye-fierce-narrow"
          ? unit * 0.54
          : decal.presetId === "eye-surprised-wide"
            ? unit * 0.88
            : unit * 0.7;

    if (decal.presetId === "eye-happy-arc") {
      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.14;
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, h * 0.18);
      ctx.quadraticCurveTo(0, -h * 0.52, w * 0.52, h * 0.12);
      ctx.stroke();

      ctx.lineWidth = unit * 0.05;
      ctx.beginPath();
      ctx.moveTo(w * 0.34, -h * 0.06);
      ctx.lineTo(w * 0.56, -h * 0.18);
      ctx.stroke();
      return;
    }

    if (decal.presetId === "eye-blink-closed") {
      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.13;
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, h * 0.06);
      ctx.quadraticCurveTo(0, h * 0.34, w * 0.52, h * 0.02);
      ctx.stroke();

      // Subtle outer lash flick
      ctx.lineWidth = unit * 0.055;
      ctx.beginPath();
      ctx.moveTo(w * 0.38, h * 0.09);
      ctx.lineTo(w * 0.58, -h * 0.02);
      ctx.stroke();
      return;
    }

    if (decal.presetId === "eye-blink-half") {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, 0);
      ctx.quadraticCurveTo(0, -h * 0.08, w * 0.52, -h * 0.04);
      ctx.bezierCurveTo(w * 0.38, h * 0.44, -w * 0.32, h * 0.44, -w * 0.5, 0);
      ctx.closePath();
      ctx.fillStyle = "#f4f7fc";
      ctx.fill();
      ctx.clip();

      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.ellipse(0, h * 0.12, unit * 0.28, unit * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = adjustHexLuminance(primary, 0.16);
      ctx.beginPath();
      ctx.ellipse(0, h * 0.12, unit * 0.14, unit * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.12;
      ctx.beginPath();
      ctx.moveTo(-w * 0.52, -h * 0.01);
      ctx.quadraticCurveTo(0, -h * 0.1, w * 0.54, -h * 0.05);
      ctx.stroke();
      return;
    }

    // 1. Crisp Sclera Silhouette (inner corner on -X, outer corner on +X)
    ctx.save();
    ctx.beginPath();
    if (decal.presetId === "eye-fierce-narrow") {
      ctx.moveTo(-w * 0.52, h * 0.14);
      ctx.bezierCurveTo(-w * 0.25, -h * 0.58, w * 0.25, -h * 0.62, w * 0.55, -h * 0.24);
      ctx.bezierCurveTo(w * 0.38, h * 0.44, -w * 0.22, h * 0.48, -w * 0.52, h * 0.14);
    } else if (decal.presetId === "eye-gentle-round" || decal.presetId === "eye-sparkle-moe") {
      ctx.moveTo(-w * 0.48, h * 0.1);
      ctx.bezierCurveTo(-w * 0.32, -h * 0.58, w * 0.32, -h * 0.58, w * 0.5, h * 0.04);
      ctx.bezierCurveTo(w * 0.36, h * 0.52, -w * 0.3, h * 0.52, -w * 0.48, h * 0.1);
    } else if (decal.presetId === "eye-surprised-wide") {
      ctx.ellipse(0, 0, w * 0.5, h * 0.52, 0, 0, Math.PI * 2);
    } else {
      // eye-shonen-sharp
      ctx.moveTo(-w * 0.52, h * 0.1);
      ctx.bezierCurveTo(-w * 0.28, -h * 0.55, w * 0.24, -h * 0.58, w * 0.54, -h * 0.1);
      ctx.bezierCurveTo(w * 0.36, h * 0.48, -w * 0.24, h * 0.48, -w * 0.52, h * 0.1);
    }
    ctx.closePath();

    // Soft cool white sclera with subtle upper eyelid drop shadow
    const scleraGrad = ctx.createLinearGradient(0, -h * 0.55, 0, h * 0.5);
    scleraGrad.addColorStop(0, "#d8dfeb");
    scleraGrad.addColorStop(0.28, "#f7f9fc");
    scleraGrad.addColorStop(1, "#ffffff");
    ctx.fillStyle = scleraGrad;
    ctx.fill();

    // Clip Iris & Pupil cleanly inside sclera!
    ctx.clip();

    const irisR =
      decal.presetId === "eye-surprised-wide"
        ? unit * 0.24
        : decal.presetId === "eye-gentle-round" || decal.presetId === "eye-sparkle-moe"
          ? unit * 0.37
          : unit * 0.33;
    const irisRx = irisR * 0.88;
    const irisRy = irisR * 1.06;
    const irisY = decal.presetId === "eye-surprised-wide" ? 0 : h * 0.03;

    // Layered Anime Iris Gradient (dark upper rim -> rich mid hue -> luminous lower crescent)
    const irisGrad = ctx.createLinearGradient(0, irisY - irisRy, 0, irisY + irisRy);
    irisGrad.addColorStop(0, adjustHexLuminance(primary, 0.38));
    irisGrad.addColorStop(0.35, primary);
    irisGrad.addColorStop(0.75, mixHex(primary, "#ffffff", 0.34));
    irisGrad.addColorStop(1, mixHex(primary, "#ffffff", 0.58));

    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(0, irisY, irisRx, irisRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle lower luminous crescent inside iris
    ctx.fillStyle = mixHex(primary, "#ffffff", 0.72);
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    ctx.ellipse(0, irisY + irisRy * 0.44, irisRx * 0.62, irisRy * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Dark limbal ring
    ctx.strokeStyle = adjustHexLuminance(primary, 0.28);
    ctx.lineWidth = unit * 0.055;
    ctx.beginPath();
    ctx.ellipse(0, irisY, irisRx, irisRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Deep centered pupil
    const pupilScale = decal.presetId === "eye-surprised-wide" ? 0.38 : 0.48;
    ctx.fillStyle = adjustHexLuminance(primary, 0.16);
    ctx.beginPath();
    ctx.ellipse(
      0,
      irisY - irisRy * 0.04,
      irisRx * pupilScale,
      irisRy * pupilScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // Soft upper eyelid cast shadow across sclera + top of iris
    ctx.fillStyle = "rgba(18, 22, 38, 0.24)";
    ctx.fillRect(-w * 0.6, -h * 0.6, w * 1.2, h * 0.34);

    ctx.restore();

    // 2. Bold Tapered Upper Eyelash Line (signature anime silhouette!)
    ctx.fillStyle = ink;
    ctx.beginPath();
    if (decal.presetId === "eye-fierce-narrow") {
      ctx.moveTo(-w * 0.55, h * 0.14);
      ctx.bezierCurveTo(-w * 0.26, -h * 0.68, w * 0.28, -h * 0.76, w * 0.64, -h * 0.34);
      ctx.bezierCurveTo(w * 0.48, -h * 0.1, w * 0.2, -h * 0.44, -w * 0.52, h * 0.16);
    } else if (decal.presetId === "eye-gentle-round" || decal.presetId === "eye-sparkle-moe") {
      ctx.moveTo(-w * 0.52, h * 0.08);
      ctx.bezierCurveTo(-w * 0.32, -h * 0.72, w * 0.34, -h * 0.72, w * 0.58, -h * 0.06);
      ctx.bezierCurveTo(w * 0.44, h * 0.08, w * 0.26, -h * 0.48, -w * 0.48, h * 0.12);
    } else {
      ctx.moveTo(-w * 0.56, h * 0.1);
      ctx.bezierCurveTo(-w * 0.3, -h * 0.68, w * 0.26, -h * 0.72, w * 0.62, -h * 0.18);
      ctx.bezierCurveTo(w * 0.48, -h * 0.02, w * 0.22, -h * 0.46, -w * 0.52, h * 0.12);
    }
    ctx.closePath();
    ctx.fill();

    // 3. Delicate lower lash accent & upper double-eyelid crease
    ctx.strokeStyle = ink;
    ctx.lineWidth = unit * 0.04;
    ctx.beginPath();
    ctx.moveTo(-w * 0.28, h * 0.46);
    ctx.quadraticCurveTo(w * 0.06, h * 0.52, w * 0.38, h * 0.32);
    ctx.stroke();

    ctx.strokeStyle = "rgba(40, 28, 30, 0.55)";
    ctx.lineWidth = unit * 0.032;
    ctx.beginPath();
    ctx.moveTo(-w * 0.38, -h * 0.56);
    ctx.quadraticCurveTo(w * 0.06, -h * 0.86, w * 0.48, -h * 0.48);
    ctx.stroke();
    return;
  }

  // ========================== IRIS HIGHLIGHTS ==========================
  if (decal.category === "highlights") {
    ctx.fillStyle = primary;
    if (decal.presetId === "highlight-soft-glow") {
      ctx.beginPath();
      ctx.ellipse(-unit * 0.12, -unit * 0.12, unit * 0.14, unit * 0.09, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha *= 0.65;
      ctx.beginPath();
      ctx.arc(unit * 0.14, unit * 0.15, unit * 0.065, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (decal.presetId === "highlight-starlight") {
      const drawStar = (sx: number, sy: number, r: number) => {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const rad = i % 2 === 0 ? r : r * 0.34;
          const a = (i * Math.PI) / 4;
          const px = sx + Math.cos(a) * rad;
          const py = sy + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      };
      drawStar(-unit * 0.14, -unit * 0.12, unit * 0.17);
      drawStar(unit * 0.14, unit * 0.14, unit * 0.09);
      return;
    }
    if (decal.presetId === "highlight-glint") {
      ctx.beginPath();
      ctx.ellipse(-unit * 0.13, -unit * 0.1, unit * 0.12, unit * 0.065, -0.35, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // highlight-twin-star (default classic anime twin catchlight)
    ctx.beginPath();
    ctx.ellipse(-unit * 0.14, -unit * 0.13, unit * 0.12, unit * 0.1, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(unit * 0.13, unit * 0.14, unit * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha *= 0.72;
    ctx.beginPath();
    ctx.arc(-unit * 0.02, -unit * 0.21, unit * 0.035, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // ========================== EYEBROWS ==========================
  if (decal.category === "eyebrows") {
    const w = unit * 1.15;
    ctx.fillStyle = primary;
    ctx.beginPath();
    if (decal.presetId === "brow-bold") {
      ctx.moveTo(-w * 0.52, unit * 0.06);
      ctx.quadraticCurveTo(-w * 0.05, -unit * 0.22, w * 0.56, -unit * 0.04);
      ctx.quadraticCurveTo(w * 0.04, -unit * 0.04, -w * 0.48, unit * 0.18);
    } else if (decal.presetId === "brow-angry") {
      ctx.moveTo(-w * 0.54, unit * 0.22);
      ctx.quadraticCurveTo(-w * 0.05, -unit * 0.06, w * 0.56, -unit * 0.24);
      ctx.quadraticCurveTo(w * 0.06, 0.04 * unit, -w * 0.48, unit * 0.3);
    } else if (decal.presetId === "brow-worried") {
      ctx.moveTo(-w * 0.5, -unit * 0.18);
      ctx.quadraticCurveTo(0, -unit * 0.04, w * 0.54, unit * 0.2);
      ctx.quadraticCurveTo(0, unit * 0.06, -w * 0.48, -unit * 0.08);
    } else if (decal.presetId === "brow-high-arch") {
      ctx.moveTo(-w * 0.5, unit * 0.08);
      ctx.quadraticCurveTo(w * 0.04, -unit * 0.34, w * 0.54, unit * 0.04);
      ctx.quadraticCurveTo(w * 0.04, -unit * 0.22, -w * 0.48, unit * 0.14);
    } else if (decal.presetId === "brow-gentle") {
      ctx.moveTo(-w * 0.48, unit * 0.02);
      ctx.quadraticCurveTo(0, -unit * 0.18, w * 0.52, unit * 0.04);
      ctx.quadraticCurveTo(0, -unit * 0.09, -w * 0.46, unit * 0.09);
    } else {
      // brow-determined
      ctx.moveTo(-w * 0.52, unit * 0.1);
      ctx.quadraticCurveTo(-w * 0.02, -unit * 0.14, w * 0.55, -unit * 0.08);
      ctx.quadraticCurveTo(0, -unit * 0.02, -w * 0.48, unit * 0.18);
    }
    ctx.closePath();
    ctx.fill();
    return;
  }

  // ========================== NOSES ==========================
  if (decal.category === "nose") {
    if (decal.presetId === "nose-soft-dot") {
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.ellipse(0, 0, unit * 0.09, unit * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (decal.presetId === "nose-sharp-line") {
      ctx.strokeStyle = primary;
      ctx.lineWidth = unit * 0.05;
      ctx.beginPath();
      ctx.moveTo(0, -unit * 0.26);
      ctx.lineTo(-unit * 0.05, unit * 0.14);
      ctx.lineTo(unit * 0.06, unit * 0.2);
      ctx.stroke();
      return;
    }
    // nose-anime-wedge
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(-unit * 0.02, -unit * 0.2);
    ctx.lineTo(-unit * 0.14, unit * 0.12);
    ctx.lineTo(unit * 0.08, unit * 0.18);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // ========================== MOUTHS ==========================
  if (decal.category === "mouth") {
    const w = unit * 1.15;
    if (decal.presetId === "mouth-cheerful-grin") {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-w * 0.52, -unit * 0.12);
      ctx.quadraticCurveTo(0, -unit * 0.02, w * 0.52, -unit * 0.12);
      ctx.bezierCurveTo(w * 0.42, unit * 0.5, -w * 0.42, unit * 0.5, -w * 0.52, -unit * 0.12);
      ctx.closePath();
      ctx.fillStyle = adjustHexLuminance(primary, 0.52);
      ctx.fill();
      ctx.clip();

      // Upper crisp teeth band
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-w * 0.55, -unit * 0.16, w * 1.1, unit * 0.2);

      // Soft warm tongue curve
      ctx.fillStyle = mixHex(primary, "#ff8b94", 0.5);
      ctx.beginPath();
      ctx.ellipse(0, unit * 0.42, w * 0.36, unit * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.055;
      ctx.beginPath();
      ctx.moveTo(-w * 0.52, -unit * 0.12);
      ctx.quadraticCurveTo(0, -unit * 0.02, w * 0.52, -unit * 0.12);
      ctx.bezierCurveTo(w * 0.42, unit * 0.5, -w * 0.42, unit * 0.5, -w * 0.52, -unit * 0.12);
      ctx.stroke();
      return;
    }

    if (decal.presetId === "mouth-angry-grit") {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-w * 0.52, unit * 0.14);
      ctx.quadraticCurveTo(0, -unit * 0.26, w * 0.52, unit * 0.14);
      ctx.quadraticCurveTo(0, unit * 0.32, -w * 0.52, unit * 0.14);
      ctx.closePath();
      ctx.fillStyle = "#fbfbfb";
      ctx.fill();
      ctx.clip();

      ctx.strokeStyle = "rgba(40, 32, 38, 0.45)";
      ctx.lineWidth = unit * 0.032;
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, unit * 0.08);
      ctx.quadraticCurveTo(0, -unit * 0.06, w * 0.5, unit * 0.08);
      ctx.stroke();
      for (const tx of [-0.26, 0, 0.26]) {
        ctx.beginPath();
        ctx.moveTo(w * tx, -unit * 0.2);
        ctx.lineTo(w * tx, unit * 0.3);
        ctx.stroke();
      }
      ctx.restore();

      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.06;
      ctx.beginPath();
      ctx.moveTo(-w * 0.52, unit * 0.14);
      ctx.quadraticCurveTo(0, -unit * 0.26, w * 0.52, unit * 0.14);
      ctx.quadraticCurveTo(0, unit * 0.32, -w * 0.52, unit * 0.14);
      ctx.stroke();
      return;
    }

    if (
      decal.presetId === "mouth-surprised-o" ||
      decal.presetId === "viseme-u" ||
      decal.presetId === "viseme-o"
    ) {
      const rx =
        decal.presetId === "viseme-u"
          ? unit * 0.16
          : decal.presetId === "viseme-o"
            ? unit * 0.25
            : unit * 0.24;
      const ry =
        decal.presetId === "viseme-u"
          ? unit * 0.18
          : decal.presetId === "viseme-o"
            ? unit * 0.34
            : unit * 0.3;
      ctx.fillStyle = adjustHexLuminance(primary, 0.52);
      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.055;
      ctx.beginPath();
      ctx.ellipse(0, unit * 0.06, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (decal.presetId === "viseme-a" || decal.presetId === "viseme-e") {
      const isA = decal.presetId === "viseme-a";
      const rx = isA ? w * 0.44 : w * 0.5;
      const topY = -unit * 0.12;
      const botY = isA ? unit * 0.52 : unit * 0.32;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-rx, topY);
      ctx.quadraticCurveTo(0, -unit * 0.04, rx, topY);
      ctx.bezierCurveTo(rx * 0.85, botY, -rx * 0.85, botY, -rx, topY);
      ctx.closePath();
      ctx.fillStyle = adjustHexLuminance(primary, 0.52);
      ctx.fill();
      ctx.clip();

      ctx.fillStyle = "#fbfbfb";
      ctx.fillRect(-rx, topY - unit * 0.04, rx * 2, unit * 0.16);
      ctx.fillStyle = mixHex(primary, "#ff9bb0", 0.5);
      ctx.beginPath();
      ctx.ellipse(0, botY * 0.65, rx * 0.64, unit * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.055;
      ctx.beginPath();
      ctx.moveTo(-rx, topY);
      ctx.quadraticCurveTo(0, -unit * 0.04, rx, topY);
      ctx.bezierCurveTo(rx * 0.85, botY, -rx * 0.85, botY, -rx, topY);
      ctx.stroke();
      return;
    }

    if (decal.presetId === "viseme-i") {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, unit * 0.04);
      ctx.quadraticCurveTo(0, -unit * 0.1, w * 0.5, unit * 0.04);
      ctx.quadraticCurveTo(0, unit * 0.22, -w * 0.5, unit * 0.04);
      ctx.closePath();
      ctx.fillStyle = "#fbfbfb";
      ctx.fill();
      ctx.clip();

      ctx.strokeStyle = "rgba(40, 32, 38, 0.35)";
      ctx.lineWidth = unit * 0.025;
      ctx.beginPath();
      ctx.moveTo(-w * 0.48, unit * 0.05);
      ctx.lineTo(w * 0.48, unit * 0.05);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.055;
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, unit * 0.04);
      ctx.quadraticCurveTo(0, -unit * 0.1, w * 0.5, unit * 0.04);
      ctx.quadraticCurveTo(0, unit * 0.22, -w * 0.5, unit * 0.04);
      ctx.stroke();
      return;
    }

    if (decal.presetId === "mouth-warm-smile") {
      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.06;
      ctx.beginPath();
      ctx.moveTo(-w * 0.46, -unit * 0.04);
      ctx.quadraticCurveTo(0, unit * 0.26, w * 0.46, -unit * 0.04);
      ctx.stroke();
      // Subtle lower lip tint
      ctx.strokeStyle = primary;
      ctx.globalAlpha *= 0.45;
      ctx.lineWidth = unit * 0.05;
      ctx.beginPath();
      ctx.moveTo(-w * 0.22, unit * 0.2);
      ctx.quadraticCurveTo(0, unit * 0.26, w * 0.22, unit * 0.2);
      ctx.stroke();
      return;
    }

    if (decal.presetId === "mouth-smirk") {
      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.062;
      ctx.beginPath();
      ctx.moveTo(-w * 0.4, unit * 0.08);
      ctx.quadraticCurveTo(w * 0.08, unit * 0.12, w * 0.48, -unit * 0.16);
      ctx.stroke();
      return;
    }

    if (decal.presetId === "mouth-sad-pout") {
      ctx.strokeStyle = ink;
      ctx.lineWidth = unit * 0.058;
      ctx.beginPath();
      ctx.moveTo(-w * 0.38, unit * 0.14);
      ctx.quadraticCurveTo(0, -unit * 0.14, w * 0.38, unit * 0.14);
      ctx.stroke();
      return;
    }

    // mouth-neutral
    ctx.strokeStyle = ink;
    ctx.lineWidth = unit * 0.055;
    ctx.beginPath();
    ctx.moveTo(-w * 0.38, 0);
    ctx.quadraticCurveTo(0, unit * 0.09, w * 0.38, 0);
    ctx.stroke();

    ctx.strokeStyle = primary;
    ctx.globalAlpha *= 0.4;
    ctx.lineWidth = unit * 0.048;
    ctx.beginPath();
    ctx.moveTo(-w * 0.18, unit * 0.15);
    ctx.quadraticCurveTo(0, unit * 0.2, w * 0.18, unit * 0.15);
    ctx.stroke();
    return;
  }

  // ========================== BLUSH ==========================
  if (decal.category === "blush") {
    if (decal.presetId === "blush-bridge") {
      const grad = ctx.createRadialGradient(0, 0, unit * 0.08, 0, 0, unit * 1.45);
      grad.addColorStop(0, primary);
      grad.addColorStop(1, "rgba(255, 140, 160, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, unit * 1.45, unit * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    const grad = ctx.createRadialGradient(0, 0, unit * 0.05, 0, 0, unit * 0.72);
    grad.addColorStop(0, primary);
    grad.addColorStop(1, "rgba(255, 140, 160, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, unit * 0.72, unit * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    if (decal.presetId === "blush-hatch") {
      ctx.strokeStyle = adjustHexLuminance(primary, 0.75);
      ctx.lineWidth = unit * 0.045;
      for (const ox of [-0.34, -0.11, 0.12, 0.35]) {
        ctx.beginPath();
        ctx.moveTo(unit * (ox - 0.09), unit * 0.18);
        ctx.lineTo(unit * (ox + 0.09), -unit * 0.18);
        ctx.stroke();
      }
    }
    return;
  }

  // ========================== MARKS ==========================
  if (decal.category === "marks") {
    ctx.fillStyle = primary;
    ctx.strokeStyle = primary;
    if (decal.presetId === "mark-cheek-scar") {
      ctx.lineWidth = unit * 0.065;
      ctx.beginPath();
      ctx.moveTo(-unit * 0.36, -unit * 0.18);
      ctx.quadraticCurveTo(0, unit * 0.04, unit * 0.4, unit * 0.22);
      ctx.stroke();
      ctx.lineWidth = unit * 0.032;
      for (const t of [-0.2, 0, 0.2]) {
        ctx.beginPath();
        ctx.moveTo(unit * (t - 0.05), unit * (t * 0.55 + 0.1));
        ctx.lineTo(unit * (t + 0.05), unit * (t * 0.55 - 0.1));
        ctx.stroke();
      }
      return;
    }
    if (decal.presetId === "mark-forehead-crest") {
      ctx.beginPath();
      ctx.moveTo(0, -unit * 0.35);
      ctx.lineTo(unit * 0.22, 0);
      ctx.lineTo(0, unit * 0.35);
      ctx.lineTo(-unit * 0.22, 0);
      ctx.closePath();
      ctx.fill();
      return;
    }
    if (decal.presetId === "mark-freckles") {
      const dots = [
        [-0.25, -0.05, 0.045],
        [-0.08, 0.08, 0.04],
        [0.12, -0.06, 0.048],
        [0.28, 0.07, 0.04],
        [0.02, -0.14, 0.036],
      ];
      for (const [dx, dy, r] of dots) {
        ctx.beginPath();
        ctx.arc(unit * dx!, unit * dy!, unit * r!, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    // mark-beauty-mole
    ctx.beginPath();
    ctx.arc(0, 0, unit * 0.085, 0, Math.PI * 2);
    ctx.fill();
  }
}

export class FaceDecalCompositor {
  /** Offscreen 2048x2048 canvas driving the 3D skin/face CanvasTexture. */
  public readonly decalCanvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly skinWorkCanvas: HTMLCanvasElement;
  private readonly skinWorkCtx: CanvasRenderingContext2D;
  private readonly decalLayerCanvas: HTMLCanvasElement;
  private readonly decalLayerCtx: CanvasRenderingContext2D;
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private readonly recoloredCache = new Map<string, HTMLCanvasElement>();
  private onImageLoadedCallback: (() => void) | null = null;
  private boundHandle: InspectedModelHandle | null = null;
  private lastBaseSkinKey = "";

  constructor(maxAnisotropy = 8) {
    this.decalCanvas = document.createElement("canvas");
    this.decalCanvas.width = COMPOSITOR_SIZE;
    this.decalCanvas.height = COMPOSITOR_SIZE;
    const ctx = this.decalCanvas.getContext("2d");
    if (!ctx) throw new Error("Failed to acquire 2D canvas context for FaceDecalCompositor");
    this.ctx = ctx;

    this.skinWorkCanvas = document.createElement("canvas");
    this.skinWorkCanvas.width = SKIN_WORK_SIZE;
    this.skinWorkCanvas.height = SKIN_WORK_SIZE;
    const sctx = this.skinWorkCanvas.getContext("2d", { willReadFrequently: true });
    if (!sctx) throw new Error("Failed to acquire skin work canvas context");
    this.skinWorkCtx = sctx;

    this.decalLayerCanvas = document.createElement("canvas");
    this.decalLayerCanvas.width = COMPOSITOR_SIZE;
    this.decalLayerCanvas.height = COMPOSITOR_SIZE;
    const dctx = this.decalLayerCanvas.getContext("2d");
    if (!dctx) throw new Error("Failed to acquire decal layer canvas context");
    this.decalLayerCtx = dctx;

    this.texture = new THREE.CanvasTexture(this.decalCanvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.flipY = true;
    this.texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    this.texture.generateMipmaps = true;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
  }

  public setOnImageLoaded(cb: (() => void) | null): void {
    this.onImageLoadedCallback = cb;
  }

  /** Attaches the 2048x2048 CanvasTexture to the loaded model's skin material(s). */
  public attachToModel(handle: InspectedModelHandle): void {
    this.boundHandle = handle;
    this.lastBaseSkinKey = "";
    this.texture.flipY = handle.originalFlipY;
    if (handle.isNativeVrm) return;
    for (const mat of handle.skinMaterials) {
      mat.map = this.texture;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
    }
  }

  private getRecoloredDecalSource(
    assetUrl: string,
    img: HTMLImageElement,
    mode: DecalRecolorMode,
    hexColor: string,
  ): CanvasImageSource {
    if (mode === "none") return img;
    const key = `${assetUrl}|${mode}|${hexColor.toLowerCase()}`;
    const hit = this.recoloredCache.get(key);
    if (hit) return hit;

    const w = img.naturalWidth || 256;
    const h = img.naturalHeight || 256;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return img;
    ctx.drawImage(img, 0, 0, w, h);

    const target = new THREE.Color(hexColor || "#3b82f6");
    const targetHsl = { h: 0, s: 0, l: 0 };
    target.getHSL(targetHsl);
    const tmpCol = new THREE.Color();
    const tmpHsl = { h: 0, s: 0, l: 0 };

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3]!;
      if (a < 4) continue;
      const r = d[i]! / 255;
      const g = d[i + 1]! / 255;
      const b = d[i + 2]! / 255;

      if (mode === "ink") {
        // Tint dark ink lines smoothly while preserving readability
        d[i] = Math.round(target.r * 255 * 0.85 + r * 255 * 0.15);
        d[i + 1] = Math.round(target.g * 255 * 0.85 + g * 255 * 0.15);
        d[i + 2] = Math.round(target.b * 255 * 0.85 + b * 255 * 0.15);
        continue;
      }

      if (mode === "tint") {
        tmpCol.setRGB(r, g, b);
        tmpCol.getHSL(tmpHsl);
        tmpCol.setHSL(targetHsl.h, Math.min(1, targetHsl.s * 0.78 + tmpHsl.s * 0.22), tmpHsl.l);
        d[i] = Math.round(tmpCol.r * 255);
        d[i + 1] = Math.round(tmpCol.g * 255);
        d[i + 2] = Math.round(tmpCol.b * 255);
        continue;
      }

      // "iris" mode: leave white sclera/highlights (s<0.16, l>0.68) and black lashes/pupil (l<0.14) untouched
      tmpCol.setRGB(r, g, b);
      tmpCol.getHSL(tmpHsl);
      if (tmpHsl.l > 0.86 || (tmpHsl.s < 0.16 && tmpHsl.l > 0.68) || tmpHsl.l < 0.13) {
        continue;
      }
      const blendL = THREE.MathUtils.clamp(tmpHsl.l * 0.82 + targetHsl.l * 0.22, 0.08, 0.88);
      const blendS = THREE.MathUtils.clamp(targetHsl.s * 0.85 + tmpHsl.s * 0.15, 0.12, 1.0);
      tmpCol.setHSL(targetHsl.h, blendS, blendL);
      d[i] = Math.round(tmpCol.r * 255);
      d[i + 1] = Math.round(tmpCol.g * 255);
      d[i + 2] = Math.round(tmpCol.b * 255);
    }

    ctx.putImageData(imgData, 0, 0);
    if (this.recoloredCache.size > 48) {
      const oldest = this.recoloredCache.keys().next().value;
      if (oldest) this.recoloredCache.delete(oldest);
    }
    this.recoloredCache.set(key, canvas);
    return canvas;
  }

  private getOrLoadImage(dataUrl: string): HTMLImageElement | null {
    const cached = this.imageCache.get(dataUrl);
    if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
    const img = new Image();
    img.onload = () => {
      this.onImageLoadedCallback?.();
    };
    img.src = dataUrl;
    this.imageCache.set(dataUrl, img);
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  /**
   * Computes luminance-preserving RGB skin recoloring + brightness/contrast strictly onto the
   * base skin buffer so skin shading details survive and painted decals stay crisp/untinted.
   */
  private updateBaseSkinBuffer(
    skinColor: SkinColorState,
    uvMode: UvCalibrationState["uvMode"],
  ): void {
    const cacheKey = `${this.boundHandle?.diagnostics.modelName ?? "none"}|${uvMode}|${skinColor.r},${skinColor.g},${skinColor.b}|${skinColor.tintStrength.toFixed(3)}|${skinColor.brightness.toFixed(3)}|${skinColor.contrast.toFixed(3)}`;
    if (cacheKey === this.lastBaseSkinKey) return;
    this.lastBaseSkinKey = cacheKey;

    const w = SKIN_WORK_SIZE;
    const h = SKIN_WORK_SIZE;
    const sctx = this.skinWorkCtx;

    const srcBase =
      uvMode === "face-atlas"
        ? (this.boundHandle?.bakedAtlasBaseCanvas ?? this.boundHandle?.bakedOriginalBaseCanvas)
        : this.boundHandle?.bakedOriginalBaseCanvas;

    if (srcBase) {
      sctx.drawImage(srcBase, 0, 0, w, h);
    } else {
      sctx.fillStyle = "#e6bda2";
      sctx.fillRect(0, 0, w, h);
    }

    const imgData = sctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Estimate average source luminance cleanly with a strided pass
    let lumSum = 0;
    let lumCount = 0;
    for (let i = 0; i < data.length; i += 64) {
      if (data[i + 3]! < 32) continue;
      lumSum += 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
      lumCount++;
    }
    const baseMeanLum = Math.max(40, lumCount > 0 ? lumSum / lumCount : 175);

    const tStrength = Math.max(0, Math.min(1, skinColor.tintStrength));
    const tr = skinColor.r;
    const tg = skinColor.g;
    const tb = skinColor.b;
    const contrastMul = 1 + skinColor.contrast;
    const brightAdd = skinColor.brightness * 255;

    for (let i = 0; i < data.length; i += 4) {
      const sr = data[i]!;
      const sg = data[i + 1]!;
      const sb = data[i + 2]!;

      const srcLum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
      // Softly preserve original shading ratio relative to mean skin brightness
      const rawRatio = srcLum / baseMeanLum;
      const lumRatio = 1 + (Math.max(0.45, Math.min(1.38, rawRatio)) - 1) * 0.72;

      const recolorR = tr * lumRatio;
      const recolorG = tg * lumRatio;
      const recolorB = tb * lumRatio;

      let r = sr + (recolorR - sr) * tStrength;
      let g = sg + (recolorG - sg) * tStrength;
      let b = sb + (recolorB - sb) * tStrength;

      // Apply brightness & contrast
      r = (r - 128) * contrastMul + 128 + brightAdd;
      g = (g - 128) * contrastMul + 128 + brightAdd;
      b = (b - 128) * contrastMul + 128 + brightAdd;

      data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
      data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      data[i + 3] = 255;
    }

    sctx.putImageData(imgData, 0, 0);
  }

  /** Renders all visible 2D face decals into the calibrated face-region rectangle on `decalLayerCanvas`. */
  private renderFaceDecalsLayer(decals: FaceDecalItem[], uvCalibration: UvCalibrationState): void {
    const dctx = this.decalLayerCtx;
    const S = COMPOSITOR_SIZE;
    dctx.clearRect(0, 0, S, S);

    const flipY = this.texture.flipY;
    const cx = uvCalibration.u * S;
    const cy = (flipY ? 1 - uvCalibration.v : uvCalibration.v) * S;
    const boxW = Math.max(32, uvCalibration.width * S);
    const boxH = Math.max(32, uvCalibration.height * S);
    const unit = Math.min(boxW, boxH) * 0.165;

    dctx.save();
    dctx.translate(cx, cy);
    dctx.rotate((uvCalibration.rotationDeg * Math.PI) / 180);
    if (uvCalibration.flipV) {
      dctx.scale(1, -1);
    }

    // Clip strictly to the calibrated face region so decals never spill onto body UVs!
    dctx.beginPath();
    dctx.rect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);
    dctx.clip();

    for (const decal of decals) {
      if (!decal.visible || decal.opacity <= 0.001) continue;
      const placements = computeDecalPlacements(decal);

      for (const p of placements) {
        const px = (p.nx - 0.5) * boxW;
        const py = (p.ny - 0.5) * boxH;

        dctx.save();
        dctx.globalAlpha = Math.max(0, Math.min(1, decal.opacity));
        dctx.translate(px, py);
        dctx.rotate(p.rotationRad);
        dctx.scale(p.scaleX, p.scaleY);

        if (decal.customImageDataUrl) {
          const img = this.getOrLoadImage(decal.customImageDataUrl);
          if (img) {
            const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
            const drawH = unit * 1.45;
            const drawW = drawH * aspect;
            dctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
          }
        } else {
          const presetAsset =
            EXTRA_ANIM_DECAL_ASSETS[decal.presetId] ?? PRESET_BY_ID.get(decal.presetId);
          const assetUrl = presetAsset && "url" in presetAsset ? presetAsset.url : undefined;
          const img = assetUrl ? this.getOrLoadImage(assetUrl) : null;
          if (img && assetUrl && presetAsset) {
            const mode: DecalRecolorMode = presetAsset.recolorMode ?? "none";
            const src = this.getRecoloredDecalSource(assetUrl, img, mode, decal.color);
            const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
            const drawH = unit * (presetAsset.drawScale ?? 1.42);
            const drawW = drawH * aspect;
            dctx.drawImage(src, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
          } else {
            drawBuiltinDecalVector(dctx, decal, unit);
          }
        }

        dctx.restore();
      }
    }

    dctx.restore();
  }

  /**
   * Executes the full bottom-to-top Layer Stack composite onto the 2048x2048 CanvasTexture
   * and marks `texture.needsUpdate = true` for immediate GPU upload.
   */
  public composite(params: {
    skinColor: SkinColorState;
    uvCalibration: UvCalibrationState;
    layers: CompositorLayer[];
    decals: FaceDecalItem[];
  }): void {
    const { skinColor, uvCalibration, layers, decals } = params;
    const ctx = this.ctx;
    const S = COMPOSITOR_SIZE;

    this.updateBaseSkinBuffer(skinColor, uvCalibration.uvMode);
    this.renderFaceDecalsLayer(decals, uvCalibration);

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    // Neutral skin fallback underneath in case user hides the base skin layer
    ctx.fillStyle = "#1b1f2a";
    ctx.fillRect(0, 0, S, S);

    const flipY = this.texture.flipY;
    const cx = uvCalibration.u * S;
    const cy = (flipY ? 1 - uvCalibration.v : uvCalibration.v) * S;
    const boxW = Math.max(32, uvCalibration.width * S);
    const boxH = Math.max(32, uvCalibration.height * S);

    for (const layer of layers) {
      if (!layer.visible || layer.opacity <= 0.001) continue;
      ctx.save();
      ctx.globalCompositeOperation = layer.blendMode;
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));

      if (layer.kind === "base-skin") {
        ctx.drawImage(this.skinWorkCanvas, 0, 0, S, S);
      } else if (layer.kind === "face-decals") {
        ctx.drawImage(this.decalLayerCanvas, 0, 0, S, S);
      } else if (layer.kind === "color-wash") {
        ctx.fillStyle = layer.color || "#f59e0b";
        if (layer.region === "face") {
          ctx.translate(cx, cy);
          ctx.rotate((uvCalibration.rotationDeg * Math.PI) / 180);
          ctx.fillRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);
        } else {
          ctx.fillRect(0, 0, S, S);
        }
      } else if (layer.kind === "png-overlay" && layer.imageDataUrl) {
        const img = this.getOrLoadImage(layer.imageDataUrl);
        if (img) {
          if (layer.region === "face") {
            ctx.translate(cx, cy);
            ctx.rotate((uvCalibration.rotationDeg * Math.PI) / 180);
            if (uvCalibration.flipV) ctx.scale(1, -1);
            ctx.drawImage(img, -boxW * 0.5, -boxH * 0.5, boxW, boxH);
          } else {
            ctx.drawImage(img, 0, 0, S, S);
          }
        }
      }

      ctx.restore();
    }

    ctx.restore();
    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
    this.imageCache.clear();
    this.recoloredCache.clear();
  }
}

/**
 * Applies transient auto-blink and viseme mouth overrides without mutating the user's saved decals.
 */
export function applyFacialAnimOverridesToDecals(
  decals: ReadonlyArray<FaceDecalItem>,
  blinkPhase: "open" | "half" | "closed",
  viseme: "neutral" | "A" | "I" | "U" | "E" | "O",
): FaceDecalItem[] {
  if (blinkPhase === "open" && viseme === "neutral") {
    return decals as FaceDecalItem[];
  }
  return decals.map((d) => {
    if (d.category === "eyes" && blinkPhase !== "open") {
      return {
        ...d,
        presetId: blinkPhase === "closed" ? "eye-blink-closed" : "eye-blink-half",
      };
    }
    if (d.category === "highlights" && blinkPhase === "closed") {
      return {
        ...d,
        visible: false,
      };
    }
    if (d.category === "mouth" && viseme !== "neutral") {
      return {
        ...d,
        presetId: `viseme-${viseme.toLowerCase()}`,
      };
    }
    return d;
  });
}
