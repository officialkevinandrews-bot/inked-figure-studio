/**
 * VRoid-Style 3D Character Creator — Project State & Architecture Design Note
 * ============================================================================
 *
 * VROID STUDIO RESEARCH & UX ERGONOMICS SUMMARY (Pixiv VRoid Studio)
 * ------------------------------------------------------------------
 * 1. Non-Destructive Parametric Mental Model:
 *    VRoid Studio separates character authoring into clean hierarchical layers
 *    (Body Proportions -> Facial Sculpting/Morphs -> Skin & Layered Face Textures
 *    -> Phase 2 Hair Guides -> Phase 3 Outfits/Accessories/Shaders). Every slider
 *    adjusts non-destructive parameters relative to a captured bind pose so artists
 *    can iterate freely or reset individual groups without corrupting exportable rigs.
 *
 * 2. Bone-Driven Body Proportions + Child Counter-Scaling:
 *    Humanoid proportions are driven directly through Mixamo-compatible skeleton bones
 *    (`mixamorigHips`, `Spine*`, `Neck`, `Head`, `Shoulder`, `Arm`, `ForeArm`, `UpLeg`,
 *    `Leg`). Scaling a parent bone (e.g., torso width or upper arm length) applies
 *    inverse counter-scaling to child bones (neck/head/hands) and re-anchors feet to
 *    Y = 0 so hands/head never distort and downstream animations/VRM exports stay clean.
 *
 * 3. Layered 2D Texture & Face Decal Compositor:
 *    Like VRoid's Texture Editor (and Clip Studio / Photoshop), skin and facial details
 *    composite onto a high-resolution 2048x2048 CanvasTexture via a stack of layers with
 *    visibility, opacity, blend modes, and custom PNG uploads. Face decals (eyes, brows,
 *    iris highlights, mouths, noses, blush, marks) support X-symmetry mirroring across
 *    the face centerline and 1-click Expression Presets while keeping base skin RGB
 *    tinting isolated to the skin layer (never dulling eye sclera or specular highlights).
 *
 * 4. Studio Camera Ergonomics & UV Visibility:
 *    Instant damped camera framing between Full Body (proportions) and Head/Face
 *    (facial morphs & decal alignment), paired with a live toggleable 2D UV wireframe
 *    & decal canvas preview and UV Face-Region Calibrator (including automatic
 *    front-face UV detection and clean face-atlas remapping for AI-generated meshes).
 *
 * 5. Future Roadmap Hooks (Phase 2 & Phase 3 — Schema Slots Only, Not Built Yet):
 *    - Phase 2 (`hair` state + `hairGroup`): VRoid-style 3D head hair guide mesh,
 *      procedural & hand-drawn 3D spline hair strands, base/highlight hair textures,
 *      presets, and spring/wind bone physics.
 *    - Phase 3 (`outfits`, `accessories`, `rendering` + `outfitGroup`/`accessoryGroup`):
 *      Modular clothing with poke-through hiding, bone-socketed accessories, anime
 *      cel/toon + outline shader, pose/expression animation player, JSON project I/O,
 *      and GLB/VRM export.
 */

import { createDefaultHairState, type HairProjectState } from "./hairPresets";
import { createDefaultMeshCullingState, type MeshCullingState } from "./meshCulling";
import { createDefaultOutfitState, type OutfitProjectState } from "./outfitSystem";
import type { AccessoryItemState } from "./accessorySystem";
import { DEFAULT_RENDERING_SETTINGS, type RenderingSettings } from "./toonShader";
import { createDefaultAnimationState, type AnimationPreviewState } from "./animationPreview";

export type CameraPresetId = "full-body" | "head-face" | "head-hair";

export type ExpressionPresetId = "neutral" | "happy" | "angry" | "sad" | "surprised";

export type UvMappingMode = "face-atlas" | "original";

export type LayerBlendMode = "source-over" | "multiply" | "screen" | "overlay" | "soft-light";

export type CompositorLayerKind = "base-skin" | "face-decals" | "png-overlay" | "color-wash";

export type DecalCategory =
  "eyes" | "eyebrows" | "highlights" | "mouth" | "nose" | "blush" | "marks" | "custom";

export interface ModelSourceDescriptor {
  key: string;
  name: string;
  url: string;
  fallbackUrl?: string;
  ext: string;
  isCustom: boolean;
}

export interface BodySliderState {
  /** Overall character scale / height multiplier (0.75 - 1.25). */
  height: number;
  /** Clavicle/shoulder horizontal spread & upper-back breadth (0.75 - 1.30). */
  shoulderWidth: number;
  /** Chest / ribcage torso volume scale (0.75 - 1.30). */
  chestScale: number;
  /** Mid-torso waist taper scale (0.75 - 1.30). */
  waistWidth: number;
  /** Pelvis & hip breadth scale (0.75 - 1.30). */
  hipWidth: number;
  /** Upper + lower arm length multiplier (0.80 - 1.25). */
  armLength: number;
  /** Arm radial thickness multiplier (0.70 - 1.35). */
  armThickness: number;
  /** Upper + lower leg length multiplier (0.80 - 1.25). */
  legLength: number;
  /** Leg radial thickness multiplier (0.70 - 1.35). */
  legThickness: number;
  /** Head proportion multiplier (0.75 - 1.30). */
  headScale: number;
}

export interface FaceMorphState {
  /** Lower jaw horizontal breadth (-1 narrower .. +1 wider). */
  jawWidth: number;
  /** Chin taper & downward/forward pointiness (-1 rounded .. +1 sharp V-chin). */
  chinPointiness: number;
  /** Mid-lower cheek fullness (-1 sculpted/hollow .. +1 fuller/softer). */
  cheekFullness: number;
  /** Cranial & facial overall width (-1 slim .. +1 broad). */
  headWidth: number;
  /** Vertical facial elongation (-1 compact .. +1 longer). */
  faceLength: number;
}

export interface SkinColorState {
  r: number;
  g: number;
  b: number;
  /** Blend intensity of RGB target over original baked skin (0..1). */
  tintStrength: number;
  /** Additive exposure shift (-0.4..0.4). */
  brightness: number;
  /** Contrast multiplier offset (-0.4..0.4). */
  contrast: number;
}

export interface UvCalibrationState {
  /** "face-atlas" packs a clean high-res front-face island onto the right half; "original" uses model UVs as-is. */
  uvMode: UvMappingMode;
  /** Center U of the calibrated 2D face region (0..1). */
  u: number;
  /** Center V of the calibrated 2D face region in WebGL V-up coordinates (0..1). */
  v: number;
  /** Width of face region in UV space (0.05..1). */
  width: number;
  /** Height of face region in UV space (0.05..1). */
  height: number;
  /** In-plane UV rotation in degrees (-180..180). */
  rotationDeg: number;
  /** Flips face decals vertically inside the calibrated face region. */
  flipV: boolean;
}

export interface CompositorLayer {
  id: string;
  name: string;
  kind: CompositorLayerKind;
  visible: boolean;
  opacity: number;
  blendMode: LayerBlendMode;
  /** Core layers (base-skin, face-decals) cannot be deleted, only toggled/reordered/blended. */
  locked?: boolean;
  /** For png-overlay layers. */
  imageDataUrl?: string;
  /** For color-wash layers. */
  color?: string;
  /** Whether a custom overlay maps across the full 2048 UV atlas or strictly inside the calibrated face region. */
  region?: "full" | "face";
}

export interface FaceDecalItem {
  id: string;
  name: string;
  category: DecalCategory;
  presetId: string;
  visible: boolean;
  /**
   * Horizontal placement inside the face region:
   * - When `mirrorX` is true: distance from face centerline (`0.02..0.42`, mirrored to `0.5 - x` and `0.5 + x`).
   * - When `mirrorX` is false: absolute normalized X across face region (`0..1`, `0.5` = centerline).
   */
  x: number;
  /** Vertical placement top-to-bottom inside the face region (`0..1`, `0` = top forehead, `1` = chin). */
  y: number;
  scaleX: number;
  scaleY: number;
  /** Rotation in degrees (-180..180); automatically mirrored on the opposite side when `mirrorX` is true. */
  rotation: number;
  /** Primary color/tint hex. */
  color: string;
  /** Optional secondary accent color (e.g., upper iris tone / mouth interior). */
  secondaryColor?: string;
  opacity: number;
  mirrorX: boolean;
  /** Data URL when `category === "custom"` or user uploaded a custom PNG decal. */
  customImageDataUrl?: string;
}

export interface VrmExportMeta {
  title: string;
  author: string;
  version: string;
  licenseName: "CC0" | "CC-BY" | "Personal" | "Other";
  normalizeToRestPose: boolean;
}

export const DEFAULT_VRM_META: VrmExportMeta = {
  title: "Untitled Character",
  author: "Inked Figure Studio",
  version: "1.0",
  licenseName: "CC-BY",
  normalizeToRestPose: true,
};

export interface CharacterProjectState {
  version: 1;
  projectName: string;
  modelSource: ModelSourceDescriptor;
  bodySliders: BodySliderState;
  faceMorphs: FaceMorphState;
  skinColor: SkinColorState;
  uvCalibration: UvCalibrationState;
  layers: CompositorLayer[];
  decals: FaceDecalItem[];
  activeExpression: ExpressionPresetId;
  cameraPreset: CameraPresetId;
  /** Phase 2 VRoid-style 3D Hair state. */
  hair: HairProjectState;
  /** Phase 3 Outfits, Mesh Culling, Accessories, Rendering & Animation state. */
  outfits: OutfitProjectState;
  accessories: AccessoryItemState[];
  meshCulling: MeshCullingState;
  rendering: RenderingSettings;
  animation: AnimationPreviewState;
  vrmMeta: VrmExportMeta;
}

export interface SkinPresetSwatch {
  name: string;
  hex: string;
  r: number;
  g: number;
  b: number;
}

export const VROID_SKIN_SWATCHES: SkinPresetSwatch[] = [
  { name: "Porcelain", hex: "#fce6d8", r: 252, g: 230, b: 216 },
  { name: "Fair Anime", hex: "#f5d2bc", r: 245, g: 210, b: 188 },
  { name: "Warm Peach", hex: "#ebb998", r: 235, g: 185, b: 152 },
  { name: "Golden Tan", hex: "#d99d73", r: 217, g: 157, b: 115 },
  { name: "Amber", hex: "#bc7d54", r: 188, g: 125, b: 84 },
  { name: "Bronze", hex: "#965c3b", r: 150, g: 92, b: 59 },
  { name: "Deep Umber", hex: "#6f3f26", r: 111, g: 63, b: 38 },
  { name: "Espresso", hex: "#4a2a1a", r: 74, g: 42, b: 26 },
];

export const DEFAULT_BODY_SLIDERS: BodySliderState = {
  height: 1.0,
  shoulderWidth: 1.0,
  chestScale: 1.0,
  waistWidth: 1.0,
  hipWidth: 1.0,
  armLength: 1.0,
  armThickness: 1.0,
  legLength: 1.0,
  legThickness: 1.0,
  headScale: 1.0,
};

export const DEFAULT_FACE_MORPHS: FaceMorphState = {
  jawWidth: 0,
  chinPointiness: 0,
  cheekFullness: 0,
  headWidth: 0,
  faceLength: 0,
};

export const DEFAULT_SKIN_COLOR: SkinColorState = {
  r: 250,
  g: 224,
  b: 204,
  tintStrength: 0.32,
  brightness: 0.02,
  contrast: -0.04,
};

export const DEFAULT_UV_CALIBRATION: UvCalibrationState = {
  uvMode: "face-atlas",
  u: 0.75,
  v: 0.5,
  width: 0.44,
  height: 0.62,
  rotationDeg: 0,
  flipV: false,
};

export function createDefaultBodySliders(): BodySliderState {
  return { ...DEFAULT_BODY_SLIDERS };
}

export function createDefaultFaceMorphs(): FaceMorphState {
  return { ...DEFAULT_FACE_MORPHS };
}

export function createDefaultSkinColor(): SkinColorState {
  return { ...DEFAULT_SKIN_COLOR };
}

export function createDefaultLayers(): CompositorLayer[] {
  return [
    {
      id: "layer-base-skin",
      name: "Base Skin & RGB Tint",
      kind: "base-skin",
      visible: true,
      opacity: 1,
      blendMode: "source-over",
      locked: true,
      region: "full",
    },
    {
      id: "layer-face-decals",
      name: "Face Decals Stack",
      kind: "face-decals",
      visible: true,
      opacity: 1,
      blendMode: "source-over",
      locked: true,
      region: "face",
    },
  ];
}

export function createDefaultDecals(): FaceDecalItem[] {
  return [
    {
      id: "decal-blush",
      name: "Cheek Blush",
      category: "blush",
      presetId: "blush-soft",
      visible: true,
      x: 0.208,
      y: 0.655,
      scaleX: 1.0,
      scaleY: 0.82,
      rotation: 0,
      color: "#f28b9c",
      opacity: 0.34,
      mirrorX: true,
    },
    {
      id: "decal-eyes",
      name: "Anime Eyes",
      category: "eyes",
      presetId: "eye-shonen-sharp",
      visible: true,
      x: 0.168,
      y: 0.568,
      scaleX: 1.08,
      scaleY: 1.08,
      rotation: 0,
      color: "#6b3416",
      secondaryColor: "#141824",
      opacity: 1.0,
      mirrorX: true,
    },
    {
      id: "decal-highlights",
      name: "Iris Highlights",
      category: "highlights",
      presetId: "highlight-twin-star",
      visible: false,
      x: 0.168,
      y: 0.568,
      scaleX: 1.0,
      scaleY: 1.0,
      rotation: 0,
      color: "#ffffff",
      opacity: 0.65,
      mirrorX: true,
    },
    {
      id: "decal-eyebrows",
      name: "Eyebrows",
      category: "eyebrows",
      presetId: "brow-determined",
      visible: true,
      x: 0.172,
      y: 0.468,
      scaleX: 1.04,
      scaleY: 1.0,
      rotation: 0,
      color: "#241e22",
      opacity: 1.0,
      mirrorX: true,
    },
    {
      id: "decal-nose",
      name: "Nose Shadow",
      category: "nose",
      presetId: "nose-anime-wedge",
      visible: true,
      x: 0.5,
      y: 0.692,
      scaleX: 0.9,
      scaleY: 0.9,
      rotation: 0,
      color: "#a9725d",
      opacity: 0.58,
      mirrorX: false,
    },
    {
      id: "decal-mouth",
      name: "Mouth",
      category: "mouth",
      presetId: "mouth-neutral",
      visible: true,
      x: 0.5,
      y: 0.785,
      scaleX: 0.95,
      scaleY: 0.95,
      rotation: 0,
      color: "#c86d72",
      secondaryColor: "#402227",
      opacity: 1.0,
      mirrorX: false,
    },
    {
      id: "decal-marks",
      name: "Face Mark",
      category: "marks",
      presetId: "mark-beauty-mole",
      visible: false,
      x: 0.68,
      y: 0.62,
      scaleX: 1.0,
      scaleY: 1.0,
      rotation: 0,
      color: "#3b2724",
      opacity: 0.85,
      mirrorX: false,
    },
  ];
}

export interface ExpressionPresetRecipe {
  id: ExpressionPresetId;
  label: string;
  eyePreset: string;
  browPreset: string;
  browOffsetY: number;
  browRotation: number;
  mouthPreset: string;
  mouthOffsetY: number;
  highlightsVisible: boolean;
  blushVisible: boolean;
  blushOpacity: number;
}

export const EXPRESSION_PRESET_RECIPES: Record<ExpressionPresetId, ExpressionPresetRecipe> = {
  neutral: {
    id: "neutral",
    label: "Neutral",
    eyePreset: "eye-shonen-sharp",
    browPreset: "brow-determined",
    browOffsetY: 0.468,
    browRotation: 0,
    mouthPreset: "mouth-neutral",
    mouthOffsetY: 0.785,
    highlightsVisible: false,
    blushVisible: true,
    blushOpacity: 0.34,
  },
  happy: {
    id: "happy",
    label: "Happy",
    eyePreset: "eye-happy-arc",
    browPreset: "brow-gentle",
    browOffsetY: 0.455,
    browRotation: -4,
    mouthPreset: "mouth-cheerful-grin",
    mouthOffsetY: 0.785,
    highlightsVisible: false,
    blushVisible: true,
    blushOpacity: 0.62,
  },
  angry: {
    id: "angry",
    label: "Angry",
    eyePreset: "eye-fierce-narrow",
    browPreset: "brow-angry",
    browOffsetY: 0.48,
    browRotation: 12,
    mouthPreset: "mouth-angry-grit",
    mouthOffsetY: 0.79,
    highlightsVisible: false,
    blushVisible: false,
    blushOpacity: 0.2,
  },
  sad: {
    id: "sad",
    label: "Sad",
    eyePreset: "eye-gentle-round",
    browPreset: "brow-worried",
    browOffsetY: 0.462,
    browRotation: -11,
    mouthPreset: "mouth-sad-pout",
    mouthOffsetY: 0.79,
    highlightsVisible: false,
    blushVisible: true,
    blushOpacity: 0.34,
  },
  surprised: {
    id: "surprised",
    label: "Surprised",
    eyePreset: "eye-surprised-wide",
    browPreset: "brow-high-arch",
    browOffsetY: 0.435,
    browRotation: -3,
    mouthPreset: "mouth-surprised-o",
    mouthOffsetY: 0.79,
    highlightsVisible: false,
    blushVisible: true,
    blushOpacity: 0.44,
  },
};

export function applyExpressionPresetToDecals(
  decals: FaceDecalItem[],
  presetId: ExpressionPresetId,
): FaceDecalItem[] {
  const recipe = EXPRESSION_PRESET_RECIPES[presetId];
  return decals.map((d) => {
    if (d.category === "eyes") {
      return { ...d, visible: true, presetId: recipe.eyePreset };
    }
    if (d.category === "eyebrows") {
      return {
        ...d,
        visible: true,
        presetId: recipe.browPreset,
        y: recipe.browOffsetY,
        rotation: recipe.browRotation,
      };
    }
    if (d.category === "mouth") {
      return {
        ...d,
        visible: true,
        presetId: recipe.mouthPreset,
        y: recipe.mouthOffsetY,
      };
    }
    if (d.category === "highlights") {
      return { ...d, visible: recipe.highlightsVisible };
    }
    if (d.category === "blush") {
      return { ...d, visible: recipe.blushVisible, opacity: recipe.blushOpacity };
    }
    return d;
  });
}

export function createDefaultProjectState(
  modelSource: ModelSourceDescriptor,
): CharacterProjectState {
  return {
    version: 1,
    projectName: `${modelSource.name} Character`,
    modelSource,
    bodySliders: createDefaultBodySliders(),
    faceMorphs: createDefaultFaceMorphs(),
    skinColor: createDefaultSkinColor(),
    uvCalibration: { ...DEFAULT_UV_CALIBRATION },
    layers: createDefaultLayers(),
    decals: createDefaultDecals(),
    activeExpression: "neutral",
    cameraPreset: "full-body",
    hair: createDefaultHairState(),
    outfits: createDefaultOutfitState(),
    accessories: [],
    meshCulling: createDefaultMeshCullingState(),
    rendering: { ...DEFAULT_RENDERING_SETTINGS },
    animation: createDefaultAnimationState(),
    vrmMeta: { ...DEFAULT_VRM_META, title: `${modelSource.name} Character` },
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clampByte(r), clampByte(g), clampByte(b)].map((n) => n.toString(16).padStart(2, "0")).join("")
  );
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}
