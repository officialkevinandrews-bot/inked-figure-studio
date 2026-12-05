import * as THREE from "three";
import { canonicalBoneName } from "../rig";
import type { BodyCullRegion } from "./meshCulling";
import type { RigAndMorphController } from "./rigAndMorphs";

export type OutfitSlot = "top" | "bottom" | "dress" | "outerwear" | "footwear";

export type OutfitPatternId = "solid" | "stripes" | "plaid" | "checker" | "denim" | "sport-stripe";

export const OUTFIT_SLOT_LABELS: Record<OutfitSlot, string> = {
  top: "Top",
  bottom: "Bottom",
  dress: "Dress",
  outerwear: "Coat / Jacket",
  footwear: "Shoes",
};

export const OUTFIT_PATTERN_LABELS: Record<OutfitPatternId, string> = {
  solid: "Solid Weave",
  stripes: "Pinstripe",
  plaid: "Anime Plaid",
  checker: "Checker",
  denim: "Denim Twill",
  "sport-stripe": "Track Stripe",
};

export interface OutfitCatalogItem {
  id: string;
  name: string;
  slot: OutfitSlot;
  description: string;
  defaultPrimaryColor: string;
  defaultSecondaryColor: string;
  defaultPattern: OutfitPatternId;
  defaultLayerOffset: number;
  coversRegions: BodyCullRegion[];
}

export interface EquippedOutfitItem {
  instanceId: string;
  itemId: string;
  name: string;
  slot: OutfitSlot;
  visible: boolean;
  primaryColor: string;
  secondaryColor: string;
  pattern: OutfitPatternId;
  patternScale: number;
  roughness: number;
  /** Extra radial clearance offset in millimetres (-4 .. +18 mm). */
  layerOffsetMm: number;
  customTextureDataUrl?: string;
  customGlbFileKey?: string;
  customOffset?: [number, number, number];
  customScale?: number;
}

export interface OutfitProjectState {
  activeSetId: string | null;
  items: EquippedOutfitItem[];
}

export interface OutfitStarterSet {
  id: string;
  name: string;
  description: string;
  items: string[];
  colorOverrides?: Record<
    string,
    { primaryColor: string; secondaryColor: string; pattern?: OutfitPatternId }
  >;
}

export const BUILTIN_OUTFIT_ITEMS: OutfitCatalogItem[] = [
  {
    id: "top-tshirt",
    name: "Fitted Anime Tee",
    slot: "top",
    description: "Short-sleeve crew-neck tee fitted cleanly to chest & shoulders.",
    defaultPrimaryColor: "#f1f5f9",
    defaultSecondaryColor: "#38bdf8",
    defaultPattern: "solid",
    defaultLayerOffset: 0,
    coversRegions: ["torso"],
  },
  {
    id: "top-school-shirt",
    name: "Academy Dress Shirt",
    slot: "top",
    description: "Long-sleeve crisp uniform shirt with sculpted collar & necktie accent.",
    defaultPrimaryColor: "#f8fafc",
    defaultSecondaryColor: "#b91c1c",
    defaultPattern: "solid",
    defaultLayerOffset: 0,
    coversRegions: ["torso", "upperArms", "forearms"],
  },
  {
    id: "top-hoodie",
    name: "Streetwear Hoodie",
    slot: "top",
    description: "Relaxed long-sleeve pullover with sculpted hood rim & contrast cuffs.",
    defaultPrimaryColor: "#1e293b",
    defaultSecondaryColor: "#38bdf8",
    defaultPattern: "sport-stripe",
    defaultLayerOffset: 3,
    coversRegions: ["torso", "upperArms", "forearms"],
  },
  {
    id: "top-crewneck-sweater",
    name: "Relaxed Crewneck Sweater",
    slot: "top",
    description: "Tailored anime knit crewneck sweater with clean collar, cuff & hem ribs.",
    defaultPrimaryColor: "#2d384d",
    defaultSecondaryColor: "#cbd5e1",
    defaultPattern: "solid",
    defaultLayerOffset: 2,
    coversRegions: ["torso", "upperArms", "forearms"],
  },
  {
    id: "bottom-pants",
    name: "Tailored Trousers",
    slot: "bottom",
    description: "Full-length slim-straight pants following hips, thighs, and calves.",
    defaultPrimaryColor: "#1e2433",
    defaultSecondaryColor: "#64748b",
    defaultPattern: "denim",
    defaultLayerOffset: 1,
    coversRegions: ["pelvis", "thighs", "calves"],
  },
  {
    id: "bottom-shorts",
    name: "Athletic Shorts",
    slot: "bottom",
    description: "Above-knee shorts with crisp side hem stripe.",
    defaultPrimaryColor: "#334155",
    defaultSecondaryColor: "#f59e0b",
    defaultPattern: "sport-stripe",
    defaultLayerOffset: 1,
    coversRegions: ["pelvis"],
  },
  {
    id: "bottom-pleated-skirt",
    name: "Pleated School Skirt",
    slot: "bottom",
    description: "Flared accordion-pleat anime uniform skirt rigged to hip & leg bones.",
    defaultPrimaryColor: "#1e3a5f",
    defaultSecondaryColor: "#e2e8f0",
    defaultPattern: "plaid",
    defaultLayerOffset: 2,
    coversRegions: ["pelvis"],
  },
  {
    id: "dress-manga-onepiece",
    name: "Manga Sailor Dress",
    slot: "dress",
    description: "Seamless fitted bodice flowing into a flared pleated skirt.",
    defaultPrimaryColor: "#312e81",
    defaultSecondaryColor: "#fde68a",
    defaultPattern: "stripes",
    defaultLayerOffset: 1,
    coversRegions: ["torso", "pelvis"],
  },
  {
    id: "outer-blazer",
    name: "Academy Blazer",
    slot: "outerwear",
    description: "Structured open-lapel uniform jacket layered cleanly over tops.",
    defaultPrimaryColor: "#172554",
    defaultSecondaryColor: "#eab308",
    defaultPattern: "solid",
    defaultLayerOffset: 5,
    coversRegions: ["torso", "upperArms", "forearms"],
  },
  {
    id: "outer-long-coat",
    name: "Protagonist Trench Coat",
    slot: "outerwear",
    description: "Layered jacket bodice with dynamic mid-thigh coat tails.",
    defaultPrimaryColor: "#18181b",
    defaultSecondaryColor: "#dc2626",
    defaultPattern: "solid",
    defaultLayerOffset: 6,
    coversRegions: ["torso", "upperArms", "forearms"],
  },
  {
    id: "shoes-sneakers",
    name: "Manga High-Tops",
    slot: "footwear",
    description: "Skinned athletic sneakers with sculpted rubber soles & ankle collars.",
    defaultPrimaryColor: "#1e293b",
    defaultSecondaryColor: "#f8fafc",
    defaultPattern: "sport-stripe",
    defaultLayerOffset: 2,
    coversRegions: ["feet"],
  },
  {
    id: "shoes-slipon",
    name: "Minimal Slip-On Sneakers",
    slot: "footwear",
    description: "Clean low-profile anime canvas sneakers with flat contrast rubber soles.",
    defaultPrimaryColor: "#252e3f",
    defaultSecondaryColor: "#f8fafc",
    defaultPattern: "solid",
    defaultLayerOffset: 1,
    coversRegions: ["feet"],
  },
];

export const BUILTIN_OUTFIT_SETS: OutfitStarterSet[] = [
  {
    id: "set-manga-turnaround",
    name: "Manga Turnaround",
    description: "Relaxed crewneck sweater, straight tailored trousers & flat-sole sneakers.",
    items: ["top-crewneck-sweater", "bottom-pants", "shoes-slipon"],
    colorOverrides: {
      "top-crewneck-sweater": {
        primaryColor: "#2d384d",
        secondaryColor: "#e2e8f0",
        pattern: "solid",
      },
      "bottom-pants": {
        primaryColor: "#364257",
        secondaryColor: "#64748b",
        pattern: "solid",
      },
      "shoes-slipon": {
        primaryColor: "#252e3f",
        secondaryColor: "#f8fafc",
        pattern: "solid",
      },
    },
  },
  {
    id: "set-shonen-academy",
    name: "Shonen Academy",
    description: "Crisp uniform shirt, pleated navy blazer, tailored trousers, and sneakers.",
    items: ["top-school-shirt", "bottom-pants", "outer-blazer", "shoes-sneakers"],
    colorOverrides: {
      "top-school-shirt": { primaryColor: "#f8fafc", secondaryColor: "#b91c1c", pattern: "solid" },
      "outer-blazer": { primaryColor: "#172554", secondaryColor: "#fbbf24", pattern: "solid" },
      "bottom-pants": { primaryColor: "#1f2937", secondaryColor: "#475569", pattern: "stripes" },
      "shoes-sneakers": { primaryColor: "#1e293b", secondaryColor: "#f8fafc" },
    },
  },
  {
    id: "set-streetwear",
    name: "Streetwear Hero",
    description: "Oversized cyber hoodie, denim trousers, and red high-top sneakers.",
    items: ["top-hoodie", "bottom-pants", "shoes-sneakers"],
    colorOverrides: {
      "top-hoodie": { primaryColor: "#1e293b", secondaryColor: "#22d3ee", pattern: "sport-stripe" },
      "bottom-pants": { primaryColor: "#1d2939", secondaryColor: "#64748b", pattern: "denim" },
    },
  },
  {
    id: "set-casual-skirt",
    name: "Casual Plaid",
    description: "Fitted tee paired with an accordion plaid skirt and high-tops.",
    items: ["top-tshirt", "bottom-pleated-skirt", "shoes-sneakers"],
    colorOverrides: {
      "top-tshirt": { primaryColor: "#f8fafc", secondaryColor: "#ec4899", pattern: "solid" },
      "bottom-pleated-skirt": {
        primaryColor: "#881337",
        secondaryColor: "#fda4af",
        pattern: "plaid",
      },
      "shoes-sneakers": { primaryColor: "#f43f5e", secondaryColor: "#ffffff" },
    },
  },
  {
    id: "set-protagonist-coat",
    name: "Protagonist Coat",
    description: "Dark flowing trench coat over dark tee, trousers, and boots.",
    items: ["top-tshirt", "bottom-pants", "outer-long-coat", "shoes-sneakers"],
    colorOverrides: {
      "top-tshirt": { primaryColor: "#1e293b", secondaryColor: "#94a3b8" },
      "outer-long-coat": { primaryColor: "#111827", secondaryColor: "#ef4444" },
      "shoes-sneakers": { primaryColor: "#0f172a", secondaryColor: "#cbd5e1" },
    },
  },
];

export function createDefaultOutfitState(): OutfitProjectState {
  return {
    activeSetId: null,
    items: [],
  };
}

export function createEquippedOutfitItem(
  itemId: string,
  override?: { primaryColor?: string; secondaryColor?: string; pattern?: OutfitPatternId },
): EquippedOutfitItem | null {
  const def = BUILTIN_OUTFIT_ITEMS.find((d) => d.id === itemId);
  if (!def) return null;
  return {
    instanceId: `outfit-${def.id}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    itemId: def.id,
    name: def.name,
    slot: def.slot,
    visible: true,
    primaryColor: override?.primaryColor ?? def.defaultPrimaryColor,
    secondaryColor: override?.secondaryColor ?? def.defaultSecondaryColor,
    pattern: override?.pattern ?? def.defaultPattern,
    patternScale: 1.0,
    roughness: def.slot === "footwear" ? 0.55 : 0.78,
    layerOffsetMm: def.defaultLayerOffset,
  };
}

export function applyOutfitStarterSet(set: OutfitStarterSet): OutfitProjectState {
  const items: EquippedOutfitItem[] = [];
  for (const id of set.items) {
    const eq = createEquippedOutfitItem(id, set.colorOverrides?.[id]);
    if (eq) items.push(eq);
  }
  return {
    activeSetId: set.id,
    items,
  };
}

/** Collects body cull regions covered by all currently visible equipped outfits. */
export function getAutoHiddenRegionsForOutfits(
  items: ReadonlyArray<EquippedOutfitItem>,
): Set<BodyCullRegion> {
  const regions = new Set<BodyCullRegion>();
  for (const item of items) {
    if (!item.visible) continue;
    const def = BUILTIN_OUTFIT_ITEMS.find((d) => d.id === item.itemId);
    if (def) {
      for (const r of def.coversRegions) regions.add(r);
    }
  }
  return regions;
}

/**
 * Generates a crisp 512x512 procedural woven/patterned fabric CanvasTexture for an outfit item.
 */
export function createOutfitFabricTexture(
  item: EquippedOutfitItem,
  customImg?: HTMLImageElement | null,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    if (item.customTextureDataUrl && customImg && customImg.naturalWidth > 0) {
      ctx.drawImage(customImg, 0, 0, size, size);
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = item.primaryColor || "#ffffff";
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();
    } else {
      ctx.fillStyle = item.primaryColor || "#334155";
      ctx.fillRect(0, 0, size, size);

      const scale = Math.max(0.4, Math.min(3, item.patternScale || 1));
      const sec = item.secondaryColor || "#ffffff";

      if (item.pattern === "stripes") {
        const step = Math.max(12, Math.round(32 / scale));
        ctx.fillStyle = sec;
        ctx.globalAlpha = 0.35;
        for (let x = 0; x < size; x += step) {
          ctx.fillRect(x, 0, Math.max(3, Math.round(step * 0.22)), size);
        }
        ctx.globalAlpha = 1;
      } else if (item.pattern === "plaid") {
        const step = Math.max(24, Math.round(64 / scale));
        ctx.fillStyle = sec;
        ctx.globalAlpha = 0.26;
        for (let x = 0; x < size; x += step) {
          ctx.fillRect(x, 0, Math.round(step * 0.3), size);
          ctx.fillRect(0, x, size, Math.round(step * 0.3));
        }
        ctx.fillStyle = "#0f172a";
        ctx.globalAlpha = 0.22;
        for (let x = Math.round(step * 0.5); x < size; x += step) {
          ctx.fillRect(x, 0, 4, size);
          ctx.fillRect(0, x, size, 4);
        }
        ctx.globalAlpha = 1;
      } else if (item.pattern === "checker") {
        const step = Math.max(20, Math.round(64 / scale));
        ctx.fillStyle = sec;
        ctx.globalAlpha = 0.38;
        for (let y = 0; y < size; y += step) {
          for (let x = 0; x < size; x += step) {
            if (((x / step + y / step) | 0) % 2 === 0) {
              ctx.fillRect(x, y, step, step);
            }
          }
        }
        ctx.globalAlpha = 1;
      } else if (item.pattern === "denim") {
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 2;
        for (let d = -size; d < size * 2; d += 8) {
          ctx.beginPath();
          ctx.moveTo(d, 0);
          ctx.lineTo(d + size, size);
          ctx.stroke();
        }
        ctx.strokeStyle = sec;
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 3;
        ctx.strokeRect(12, 12, size - 24, size - 24);
        ctx.globalAlpha = 1;
      } else if (item.pattern === "sport-stripe") {
        ctx.fillStyle = sec;
        ctx.fillRect(Math.round(size * 0.04), 0, Math.round(size * 0.06), size);
        ctx.fillRect(Math.round(size * 0.47), 0, Math.round(size * 0.05), size);
        ctx.fillRect(0, Math.round(size * 0.88), size, Math.round(size * 0.04));
      }

      // Subtle fabric micro-weave grain
      ctx.fillStyle = "rgba(0,0,0,0.04)";
      for (let y = 0; y < size; y += 6) {
        ctx.fillRect(0, y, size, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

function getSkinComp(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  idx: number,
  comp: number,
): number {
  if (comp === 0) return attr.getX(idx);
  if (comp === 1) return attr.getY(idx);
  if (comp === 2) return attr.getZ(idx);
  return attr.getW(idx);
}

interface BodyLandmarks {
  rootHeight: number;
  minY: number;
  hipsY: number;
  waistY: number;
  spine1Y: number;
  spine2Y: number;
  neckY: number;
  headY: number;
  kneeY: number;
  ankleY: number;
  shoulderHalfW: number;
  centerX: number;
  centerZ: number;
  boneIndexMap: Map<string, number>;
}

function measureBodyLandmarks(
  primaryMesh: THREE.Mesh,
  root: THREE.Object3D,
  rigCtrl: RigAndMorphController | null,
): BodyLandmarks {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const rootHeight = Math.max(0.4, box.max.y - box.min.y);
  const center = box.getCenter(new THREE.Vector3());

  const getBoneY = (canon: string, fallback: number): number => {
    const entry = rigCtrl?.bonesByCanonical.get(canon);
    if (!entry) return fallback;
    return entry.bone.getWorldPosition(new THREE.Vector3()).y;
  };
  const lSh = rigCtrl?.bonesByCanonical.get("LeftArm")?.bone.getWorldPosition(new THREE.Vector3());
  const rSh = rigCtrl?.bonesByCanonical.get("RightArm")?.bone.getWorldPosition(new THREE.Vector3());
  const shoulderHalfW =
    lSh && rSh ? Math.max(0.11, Math.abs(lSh.x - rSh.x) * 0.5) : rootHeight * 0.11;

  const boneIndexMap = new Map<string, number>();
  const skinned = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  if (skinned?.skeleton) {
    skinned.skeleton.bones.forEach((b, idx) => {
      const c = canonicalBoneName(b.name);
      if (c && !boneIndexMap.has(c)) boneIndexMap.set(c, idx);
    });
  }

  const hipsY = getBoneY("Hips", box.min.y + rootHeight * 0.53);
  const spine1Y = getBoneY("Spine1", hipsY + rootHeight * 0.14);
  const spine2Y = getBoneY("Spine2", spine1Y + rootHeight * 0.1);
  const neckY = getBoneY("Neck", box.min.y + rootHeight * 0.83);
  const headY = getBoneY("Head", box.min.y + rootHeight * 0.88);
  const kneeY = getBoneY("LeftLeg", box.min.y + rootHeight * 0.28);
  const ankleY = getBoneY("LeftFoot", box.min.y + rootHeight * 0.055);
  const waistY = hipsY + (spine1Y - hipsY) * 0.22;

  return {
    rootHeight,
    minY: box.min.y,
    hipsY,
    waistY,
    spine1Y,
    spine2Y,
    neckY,
    headY,
    kneeY,
    ankleY,
    shoulderHalfW,
    centerX: center.x,
    centerZ: center.z,
    boneIndexMap,
  };
}

/** Precomputes world-space positions, spatial-welded smooth normals, and primary canonical bone per vertex. */
interface PreparedBodyData {
  vertCount: number;
  worldPos: Float32Array;
  smoothWorldNorm: Float32Array;
  vertCanonBone: (string | null)[];
  originalIndex: Uint16Array | Uint32Array;
  triangleCount: number;
  invWorldMat4: THREE.Matrix4;
  invNormalLinear: THREE.Matrix3;
}

function prepareBodyDataForExtraction(
  primaryMesh: THREE.Mesh,
  unculledIndex: Uint16Array | Uint32Array | null,
): PreparedBodyData {
  primaryMesh.updateMatrixWorld(true);
  const geo = primaryMesh.geometry;
  const pos = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;
  const skinned = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  const vertCount = pos.count;

  let originalIndex: Uint16Array | Uint32Array;
  if (unculledIndex) {
    originalIndex = unculledIndex;
  } else if (geo.index) {
    const arr = geo.index.array;
    originalIndex = arr instanceof Uint32Array ? new Uint32Array(arr) : new Uint16Array(arr);
  } else {
    originalIndex = vertCount > 65535 ? new Uint32Array(vertCount) : new Uint16Array(vertCount);
    for (let i = 0; i < vertCount; i++) originalIndex[i] = i;
  }

  const worldPos = new Float32Array(vertCount * 3);
  const smoothWorldNorm = new Float32Array(vertCount * 3);
  const vertCanonBone: (string | null)[] = new Array(vertCount).fill(null);

  const boneCanonByIdx: (string | null)[] = [];
  if (skinned?.skeleton) {
    for (let b = 0; b < skinned.skeleton.bones.length; b++) {
      boneCanonByIdx[b] = canonicalBoneName(skinned.skeleton.bones[b]!.name);
    }
  }

  const normalMat = new THREE.Matrix3().getNormalMatrix(primaryMesh.matrixWorld);
  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  // Accumulate spatially-welded normals so inflating shells never crack along UV/sharp-edge seams!
  const weldAccum = new Map<string, [number, number, number]>();

  for (let i = 0; i < vertCount; i++) {
    if (skinned) {
      skinned.getVertexPosition(i, vTmp).applyMatrix4(primaryMesh.matrixWorld);
    } else {
      vTmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(primaryMesh.matrixWorld);
    }
    worldPos[i * 3] = vTmp.x;
    worldPos[i * 3 + 1] = vTmp.y;
    worldPos[i * 3 + 2] = vTmp.z;

    if (normAttr) {
      nTmp
        .set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i))
        .applyMatrix3(normalMat)
        .normalize();
    } else {
      nTmp.set(0, 1, 0);
    }

    const key = `${Math.round(vTmp.x * 1000)},${Math.round(vTmp.y * 1000)},${Math.round(vTmp.z * 1000)}`;
    const acc = weldAccum.get(key);
    if (acc) {
      acc[0] += nTmp.x;
      acc[1] += nTmp.y;
      acc[2] += nTmp.z;
    } else {
      weldAccum.set(key, [nTmp.x, nTmp.y, nTmp.z]);
    }

    if (skinned && si && sw) {
      let bestW = -1;
      let bestBone: string | null = null;
      for (let k = 0; k < 4; k++) {
        const bi = getSkinComp(si, i, k);
        const w = getSkinComp(sw, i, k);
        if (w > bestW) {
          bestW = w;
          bestBone = boneCanonByIdx[bi] ?? null;
        }
      }
      vertCanonBone[i] = bestBone;
    }
  }

  for (let i = 0; i < vertCount; i++) {
    const key = `${Math.round(worldPos[i * 3]! * 1000)},${Math.round(worldPos[i * 3 + 1]! * 1000)},${Math.round(worldPos[i * 3 + 2]! * 1000)}`;
    const acc = weldAccum.get(key);
    if (acc) {
      const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
      smoothWorldNorm[i * 3] = acc[0] / len;
      smoothWorldNorm[i * 3 + 1] = acc[1] / len;
      smoothWorldNorm[i * 3 + 2] = acc[2] / len;
    }
  }

  const invWorldMat4 = primaryMesh.matrixWorld.clone().invert();
  const invNormalLinear = new THREE.Matrix3().setFromMatrix4(invWorldMat4);

  return {
    vertCount,
    worldPos,
    smoothWorldNorm,
    vertCanonBone,
    originalIndex,
    triangleCount: Math.floor(originalIndex.length / 3),
    invWorldMat4,
    invNormalLinear,
  };
}

interface TorsoSliceProfile {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
}

const TORSO_EXCLUDED_BONES = new Set([
  "LeftShoulder",
  "RightShoulder",
  "LeftArm",
  "LeftForeArm",
  "LeftHand",
  "RightArm",
  "RightForeArm",
  "RightHand",
  "Head",
]);

/** Measures bind-pose torso cross-section envelope `(cx, cz, rx, rz)` excluding arms & head. */
function measureTorsoSlice(
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
  yMid: number,
  bandHalfH: number,
  maxHalfX?: number,
): TorsoSliceProfile {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let count = 0;

  const armCutX = maxHalfX ?? Math.max(0.11, lm.shoulderHalfW * 0.94);
  for (let i = 0; i < bodyData.vertCount; i++) {
    const wy = bodyData.worldPos[i * 3 + 1]!;
    if (Math.abs(wy - yMid) > bandHalfH) continue;
    const bone = bodyData.vertCanonBone[i];
    if (bone && TORSO_EXCLUDED_BONES.has(bone)) continue;
    const wx = bodyData.worldPos[i * 3]!;
    if (Math.abs(wx - lm.centerX) > armCutX) continue;
    const wz = bodyData.worldPos[i * 3 + 2]!;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
    count++;
  }

  if (count >= 4 && maxX - minX > 0.04 && maxZ - minZ > 0.04) {
    return {
      cx: (minX + maxX) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      rx: (maxX - minX) * 0.5,
      rz: (maxZ - minZ) * 0.5,
    };
  }
  return {
    cx: lm.centerX,
    cz: lm.centerZ,
    rx: Math.max(0.08, lm.shoulderHalfW * 0.72),
    rz: Math.max(0.055, lm.shoulderHalfW * 0.44),
  };
}

interface LimbChainProfile {
  joints: THREE.Vector3[];
  radii: number[];
  boneIndices: number[];
}

/** Measures bind-pose limb centerline joints & radial thickness along each bone segment. */
function measureLimbChain(
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
  rigCtrl: RigAndMorphController | null,
  boneNames: readonly string[],
  fallbackRadius: number,
): LimbChainProfile | null {
  const joints: THREE.Vector3[] = [];
  const boneIndices: number[] = [];

  for (const name of boneNames) {
    boneIndices.push(lm.boneIndexMap.get(name) ?? lm.boneIndexMap.get("Hips") ?? 0);
    const boneEntry = rigCtrl?.bonesByCanonical.get(name);
    if (boneEntry) {
      joints.push(boneEntry.bone.getWorldPosition(new THREE.Vector3()));
      continue;
    }
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let c = 0;
    for (let i = 0; i < bodyData.vertCount; i++) {
      if (bodyData.vertCanonBone[i] === name) {
        sx += bodyData.worldPos[i * 3]!;
        sy += bodyData.worldPos[i * 3 + 1]!;
        sz += bodyData.worldPos[i * 3 + 2]!;
        c++;
      }
    }
    if (c > 0) {
      joints.push(new THREE.Vector3(sx / c, sy / c, sz / c));
    }
  }

  if (joints.length < 2) return null;

  const radii: number[] = [];
  const segVec = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const proj = new THREE.Vector3();

  for (let s = 0; s < joints.length - 1; s++) {
    const a = joints[s]!;
    const b = joints[s + 1]!;
    segVec.subVectors(b, a);
    const segLen = Math.max(1e-4, segVec.length());
    const dir = segVec.clone().multiplyScalar(1 / segLen);
    const targetBone = boneNames[s];

    const dists: number[] = [];
    for (let i = 0; i < bodyData.vertCount; i++) {
      if (bodyData.vertCanonBone[i] !== targetBone) continue;
      pt.set(
        bodyData.worldPos[i * 3]!,
        bodyData.worldPos[i * 3 + 1]!,
        bodyData.worldPos[i * 3 + 2]!,
      );
      const t = pt.clone().sub(a).dot(dir) / segLen;
      if (t < 0.26 || t > 0.74) continue;
      proj.copy(a).addScaledVector(dir, t * segLen);
      const d = pt.distanceTo(proj);
      if (d < 0.14) dists.push(d);
    }
    let r = fallbackRadius;
    if (dists.length >= 6) {
      dists.sort((u, v) => u - v);
      const p78 = dists[Math.min(dists.length - 1, Math.floor(dists.length * 0.78))]!;
      if (p78 > 0.015) {
        r = THREE.MathUtils.clamp(p78, 0.024, 0.11);
      }
    }
    radii.push(r);
  }

  return { joints, radii, boneIndices };
}

interface LoftRing {
  pts: THREE.Vector3[];
  v: number;
  skinIdx?: [number, number, number, number];
  skinWt?: [number, number, number, number];
  vertSkin?: Array<{
    idx: [number, number, number, number];
    wt: [number, number, number, number];
  }>;
}

/** Builds a clean indexed SkinnedBufferGeometry from ordered cross-section rings. */
function buildRingLoftGeometry(
  rings: LoftRing[],
  invWorldMat4: THREE.Matrix4,
  boneCount: number,
  flipWinding = false,
): THREE.BufferGeometry {
  const rowLen = rings[0]?.pts.length ?? 0;
  const maxBone = Math.max(0, boneCount - 1);
  const totalVerts = rings.length * rowLen;
  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIdx = new Uint16Array(totalVerts * 4);
  const skinWt = new Float32Array(totalVerts * 4);
  const tmp = new THREE.Vector3();

  for (let ir = 0; ir < rings.length; ir++) {
    const ring = rings[ir]!;
    const vClamped = THREE.MathUtils.clamp(ring.v, 0, 1);
    for (let iu = 0; iu < rowLen; iu++) {
      const idx = ir * rowLen + iu;
      tmp.copy(ring.pts[iu]!).applyMatrix4(invWorldMat4);
      positions[idx * 3] = tmp.x;
      positions[idx * 3 + 1] = tmp.y;
      positions[idx * 3 + 2] = tmp.z;

      uvs[idx * 2] = rowLen > 1 ? THREE.MathUtils.clamp(iu / (rowLen - 1), 0, 1) : 0;
      uvs[idx * 2 + 1] = vClamped;

      const sk = ring.vertSkin?.[iu] ?? {
        idx: ring.skinIdx ?? [0, 0, 0, 0],
        wt: ring.skinWt ?? [1, 0, 0, 0],
      };
      let wSum = 0;
      for (let k = 0; k < 4; k++) wSum += Math.max(0, sk.wt[k]!);
      const norm = wSum > 1e-6 ? 1 / wSum : 1;
      for (let k = 0; k < 4; k++) {
        skinIdx[idx * 4 + k] = Math.max(0, Math.min(maxBone, Math.round(sk.idx[k]!)));
        skinWt[idx * 4 + k] = wSum > 1e-6 ? Math.max(0, sk.wt[k]!) * norm : k === 0 ? 1 : 0;
      }
    }
  }

  const indices: number[] = [];
  for (let ir = 0; ir < rings.length - 1; ir++) {
    for (let iu = 0; iu < rowLen - 1; iu++) {
      const a = ir * rowLen + iu;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      if (flipWinding) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIdx, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWt, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Merges multiple lofted BufferGeometries sharing the same skeleton & material into 1 draw call. */
function mergeLoftedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 1) return geos[0]!;
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : 0;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const si = new Uint16Array(totalVerts * 4);
  const sw = new Float32Array(totalVerts * 4);
  const idx = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geos) {
    const vc = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vOffset * 3);
    if (g.attributes.normal) norm.set(g.attributes.normal.array as Float32Array, vOffset * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array as Float32Array, vOffset * 2);
    if (g.attributes.skinIndex) si.set(g.attributes.skinIndex.array as Uint16Array, vOffset * 4);
    if (g.attributes.skinWeight) sw.set(g.attributes.skinWeight.array as Float32Array, vOffset * 4);
    if (g.index) {
      const srcIdx = g.index.array;
      for (let k = 0; k < srcIdx.length; k++) {
        idx[iOffset + k] = srcIdx[k]! + vOffset;
      }
      iOffset += srcIdx.length;
    }
    vOffset += vc;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  out.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

function wrapAsSkinnedGarmentMesh(
  geo: THREE.BufferGeometry,
  primaryMesh: THREE.Mesh,
  mat: THREE.Material,
  item: EquippedOutfitItem,
  nameSuffix = "",
): THREE.Mesh {
  const skinned = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  let mesh: THREE.Mesh;
  if (skinned) {
    const sk = new THREE.SkinnedMesh(geo, mat);
    sk.bind(skinned.skeleton, skinned.bindMatrix.clone());
    mesh = sk;
  } else {
    mesh = new THREE.Mesh(geo, mat);
  }
  mesh.name = `outfit-${item.itemId}${nameSuffix}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = {
    kind: "outfit-mesh",
    instanceId: item.instanceId,
    itemId: item.itemId,
    slot: item.slot,
  };
  return mesh;
}

function getSkeletonBoneCount(primaryMesh: THREE.Mesh): number {
  const sk = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  return sk?.skeleton ? sk.skeleton.bones.length : 1;
}

/** Builds a clean, smooth tailored lofted tube sleeve along Shoulder -> Elbow -> Wrist. */
function buildSleeveLoftGeometry(
  chain: LimbChainProfile,
  chestCenter: THREE.Vector3,
  shortSleeve: boolean,
  ease: number,
  spine2Idx: number,
  invWorldMat4: THREE.Matrix4,
  boneCount: number,
): THREE.BufferGeometry {
  const sh = chain.joints[0]!;
  const el = chain.joints[1]!;
  const wr = chain.joints[2] ?? el.clone().lerp(sh, -0.85);
  const armBone = chain.boneIndices[0] ?? 0;
  const foreBone = chain.boneIndices[1] ?? armBone;
  const rUpper = THREE.MathUtils.clamp(chain.radii[0] ?? 0.044, 0.032, 0.068);
  const rLower = THREE.MathUtils.clamp(
    chain.radii[1] ?? Math.max(0.028, rUpper * 0.78),
    0.024,
    0.052,
  );

  // Smooth 4-ring hemispherical deltoid dome flush with the sloping trapezius so shoulders never corner-step
  const outDir = el.clone().sub(sh);
  if (outDir.lengthSq() < 1e-8) outDir.set(sh.x >= chestCenter.x ? 1 : -1, 0, 0);
  outDir.normalize();
  const domeCenter = sh.clone().lerp(chestCenter, 0.08);
  domeCenter.y -= 0.008;
  const shCrown = sh.clone().addScaledVector(outDir, 0.032);
  shCrown.y -= 0.004;
  const rSh = rUpper + ease * 0.55;

  const segStations: Array<{
    pos: THREE.Vector3;
    r: number;
    v: number;
    yScale?: number;
    idx: [number, number, number, number];
    wt: [number, number, number, number];
  }> = [];

  segStations.push(
    {
      pos: domeCenter.clone().addScaledVector(outDir, -0.026),
      r: Math.max(0.014, rSh * 0.28),
      v: 0.96,
      yScale: 0.85,
      idx: [spine2Idx, armBone, 0, 0],
      wt: [0.92, 0.08, 0, 0],
    },
    {
      pos: domeCenter.clone().addScaledVector(outDir, 0.004),
      r: Math.max(0.028, rSh * 0.74),
      v: 0.9,
      yScale: 0.88,
      idx: [spine2Idx, armBone, 0, 0],
      wt: [0.65, 0.35, 0, 0],
    },
    {
      pos: shCrown,
      r: rSh * 0.98,
      v: 0.83,
      yScale: 0.9,
      idx: [armBone, spine2Idx, 0, 0],
      wt: [0.7, 0.3, 0, 0],
    },
    {
      pos: sh.clone().lerp(el, 0.24),
      r: rUpper + ease * 0.62,
      v: 0.75,
      idx: [armBone, spine2Idx, 0, 0],
      wt: [0.95, 0.05, 0, 0],
    },
  );

  if (shortSleeve) {
    const cuff = sh.clone().lerp(el, 0.56);
    const cuffIn = sh.clone().lerp(el, 0.555);
    const cuffR = rUpper * 0.92 + ease * 0.68;
    segStations.push(
      { pos: cuff, r: cuffR, v: 0.42, idx: [armBone, 0, 0, 0], wt: [1, 0, 0, 0] },
      {
        pos: cuffIn,
        r: Math.max(0.02, cuffR - 0.006),
        v: 0.4,
        idx: [armBone, 0, 0, 0],
        wt: [1, 0, 0, 0],
      },
    );
  } else {
    const uMid = sh.clone().lerp(el, 0.56);
    const fMid = el.clone().lerp(wr, 0.52);
    const cuffOuter = el.clone().lerp(wr, 0.93);
    const cuffIn = el.clone().lerp(wr, 0.925);
    const cuffR = Math.max(0.026, rLower * 0.94) + ease * 0.62;
    segStations.push(
      {
        pos: uMid,
        r: rUpper * 0.94 + ease * 0.65,
        v: 0.64,
        idx: [armBone, 0, 0, 0],
        wt: [1, 0, 0, 0],
      },
      {
        pos: el,
        r: (rUpper + rLower) * 0.5 + ease * 0.65,
        v: 0.48,
        idx: [armBone, foreBone, 0, 0],
        wt: [0.5, 0.5, 0, 0],
      },
      {
        pos: fMid,
        r: rLower * 0.98 + ease * 0.64,
        v: 0.28,
        idx: [foreBone, 0, 0, 0],
        wt: [1, 0, 0, 0],
      },
      { pos: cuffOuter, r: cuffR, v: 0.08, idx: [foreBone, 0, 0, 0], wt: [1, 0, 0, 0] },
      {
        pos: cuffIn,
        r: Math.max(0.02, cuffR - 0.006),
        v: 0.06,
        idx: [foreBone, 0, 0, 0],
        wt: [1, 0, 0, 0],
      },
    );
  }

  const segAz = 16;
  const rings: LoftRing[] = [];
  const dir = new THREE.Vector3();
  const upRef = new THREE.Vector3();
  const orthoA = new THREE.Vector3();
  const orthoB = new THREE.Vector3();

  for (let s = 0; s < segStations.length; s++) {
    const prev = segStations[Math.max(0, s - 1)]!.pos;
    const next = segStations[Math.min(segStations.length - 1, s + 1)]!.pos;
    dir.subVectors(next, prev);
    if (dir.lengthSq() < 1e-8) dir.set(1, 0, 0);
    dir.normalize();
    upRef.set(0, 1, 0);
    if (Math.abs(dir.dot(upRef)) > 0.92) upRef.set(0, 0, 1);
    // Align orthoA toward horizontal front/back and orthoB toward vertical up so dome yScale hugs shoulder cleanly
    orthoA.crossVectors(dir, upRef).normalize();
    orthoB.crossVectors(orthoA, dir).normalize();

    const st = segStations[s]!;
    const vertScale = st.yScale ?? 1;
    const pts: THREE.Vector3[] = [];
    for (let ia = 0; ia <= segAz; ia++) {
      const th = (ia / segAz) * Math.PI * 2;
      const p = st.pos
        .clone()
        .addScaledVector(orthoA, Math.cos(th) * st.r)
        .addScaledVector(orthoB, Math.sin(th) * st.r * vertScale);
      pts.push(p);
    }
    rings.push({ pts, v: st.v, skinIdx: st.idx, skinWt: st.wt });
  }

  return buildRingLoftGeometry(rings, invWorldMat4, boneCount);
}

/** Builds a tailored sculpted sweater, tee, dress shirt, hoodie, or open-lapel blazer/coat loft. */
function buildTailoredTopLoft(
  item: EquippedOutfitItem,
  primaryMesh: THREE.Mesh,
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
  rigCtrl: RigAndMorphController | null,
  mat: THREE.Material,
  inflationMetres: number,
): THREE.Mesh {
  const isRelaxed =
    item.itemId === "top-crewneck-sweater" ||
    item.itemId === "top-hoodie" ||
    item.itemId === "outer-blazer" ||
    item.itemId === "outer-long-coat";
  const isOpenFront = item.itemId === "outer-blazer" || item.itemId === "outer-long-coat";
  const isShortSleeve = item.itemId === "top-tshirt" || item.itemId === "dress-manga-onepiece";
  const isLongHem = isRelaxed;

  const hipProf = measureTorsoSlice(bodyData, lm, lm.hipsY, 0.045);
  const waistProf = measureTorsoSlice(bodyData, lm, lm.waistY, 0.045);
  const midProf = measureTorsoSlice(bodyData, lm, lm.spine1Y, 0.05);
  const chestProf = measureTorsoSlice(bodyData, lm, lm.spine2Y, 0.055);
  const neckProf = measureTorsoSlice(
    bodyData,
    lm,
    lm.neckY - 0.01,
    0.028,
    Math.max(0.065, lm.shoulderHalfW * 0.45),
  );

  const ease =
    inflationMetres +
    (item.itemId === "top-crewneck-sweater" || item.itemId === "top-hoodie"
      ? 0.006
      : isOpenFront
        ? 0.009
        : 0.003);

  const hemY = isLongHem
    ? lm.hipsY - 0.052
    : item.itemId === "dress-manga-onepiece"
      ? lm.waistY - 0.01
      : lm.waistY - 0.028;
  const collarY =
    item.itemId === "top-tshirt" || item.itemId === "dress-manga-onepiece"
      ? lm.neckY - 0.016
      : lm.neckY + 0.006;

  // Tailored drape waist bypasses abs muscle dips cleanly
  const minDrape = isRelaxed ? 0.92 : 0.85;
  const hemRx = Math.max(hipProf.rx, waistProf.rx, chestProf.rx * minDrape) + ease;
  const hemRz = Math.max(hipProf.rz, waistProf.rz, chestProf.rz * minDrape) + ease;
  const waistRx = Math.max(waistProf.rx, chestProf.rx * minDrape) + ease;
  const waistRz = Math.max(waistProf.rz, chestProf.rz * minDrape) + ease;
  const chestRx = Math.max(chestProf.rx, midProf.rx) + ease * 1.04;
  const chestRz = Math.max(chestProf.rz, midProf.rz) + ease * 1.04;
  const shoulderRx = Math.max(chestRx * 0.94, lm.shoulderHalfW * 0.82);
  const shoulderRz = chestRz * 0.86;
  const collarRx = THREE.MathUtils.clamp(neckProf.rx + 0.016, 0.052, 0.088);
  const collarRz = THREE.MathUtils.clamp(neckProf.rz + 0.014, 0.048, 0.082);

  const hipsIdx = lm.boneIndexMap.get("Hips") ?? 0;
  const spineIdx = lm.boneIndexMap.get("Spine") ?? hipsIdx;
  const spine1Idx = lm.boneIndexMap.get("Spine1") ?? spineIdx;
  const spine2Idx = lm.boneIndexMap.get("Spine2") ?? spine1Idx;
  const neckIdx = lm.boneIndexMap.get("Neck") ?? spine2Idx;

  interface TorsoStation {
    y: number;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    v: number;
    gapRad: number;
    idx: [number, number, number, number];
    wt: [number, number, number, number];
  }

  const stations: TorsoStation[] = [
    {
      y: hemY + 0.004,
      cx: hipProf.cx,
      cz: hipProf.cz,
      rx: Math.max(0.06, hemRx - 0.007),
      rz: Math.max(0.05, hemRz - 0.007),
      v: 0.01,
      gapRad: isOpenFront ? 0.25 : 0,
      idx: [hipsIdx, spineIdx, 0, 0],
      wt: [0.6, 0.4, 0, 0],
    },
    {
      y: hemY,
      cx: hipProf.cx,
      cz: hipProf.cz,
      rx: hemRx,
      rz: hemRz,
      v: 0.04,
      gapRad: isOpenFront ? 0.25 : 0,
      idx: [hipsIdx, spineIdx, 0, 0],
      wt: [0.6, 0.4, 0, 0],
    },
    {
      y: lm.waistY,
      cx: waistProf.cx,
      cz: waistProf.cz,
      rx: waistRx,
      rz: waistRz,
      v: 0.32,
      gapRad: isOpenFront ? 0.26 : 0,
      idx: [spineIdx, spine1Idx, hipsIdx, 0],
      wt: [0.5, 0.3, 0.2, 0],
    },
    {
      y: lm.spine1Y,
      cx: midProf.cx,
      cz: midProf.cz,
      rx: (waistRx + chestRx) * 0.5,
      rz: (waistRz + chestRz) * 0.5,
      v: 0.54,
      gapRad: isOpenFront ? 0.31 : 0,
      idx: [spine1Idx, spine2Idx, 0, 0],
      wt: [0.65, 0.35, 0, 0],
    },
    {
      y: lm.spine2Y,
      cx: chestProf.cx,
      cz: chestProf.cz,
      rx: chestRx,
      rz: chestRz,
      v: 0.74,
      gapRad: isOpenFront ? 0.32 : 0,
      idx: [spine2Idx, spine1Idx, 0, 0],
      wt: [0.85, 0.15, 0, 0],
    },
    {
      y: THREE.MathUtils.lerp(lm.spine2Y, collarY, 0.48),
      cx: chestProf.cx,
      cz: neckProf.cz * 0.5 + chestProf.cz * 0.5,
      rx: shoulderRx,
      rz: shoulderRz,
      v: 0.84,
      gapRad: isOpenFront ? 0.24 : 0,
      idx: [spine2Idx, neckIdx, 0, 0],
      wt: [0.8, 0.2, 0, 0],
    },
    {
      y: THREE.MathUtils.lerp(lm.spine2Y, collarY, 0.76),
      cx: neckProf.cx * 0.5 + chestProf.cx * 0.5,
      cz: neckProf.cz * 0.75 + chestProf.cz * 0.25,
      rx: THREE.MathUtils.lerp(shoulderRx, collarRx, 0.48),
      rz: THREE.MathUtils.lerp(shoulderRz, collarRz, 0.42),
      v: 0.91,
      gapRad: isOpenFront ? 0.2 : 0,
      idx: [spine2Idx, neckIdx, 0, 0],
      wt: [0.65, 0.35, 0, 0],
    },
    {
      y: item.itemId === "top-crewneck-sweater" ? collarY - 0.004 : collarY,
      cx: neckProf.cx,
      cz: neckProf.cz,
      rx: item.itemId === "top-crewneck-sweater" ? collarRx - 0.003 : collarRx,
      rz: item.itemId === "top-crewneck-sweater" ? collarRz - 0.003 : collarRz,
      v: 0.97,
      gapRad: isOpenFront ? 0.18 : 0,
      idx: [spine2Idx, neckIdx, 0, 0],
      wt: [0.55, 0.45, 0, 0],
    },
    {
      y: collarY - 0.008,
      cx: neckProf.cx,
      cz: neckProf.cz,
      rx: Math.max(0.035, collarRx - 0.007),
      rz: Math.max(0.03, collarRz - 0.007),
      v: 0.99,
      gapRad: isOpenFront ? 0.18 : 0,
      idx: [spine2Idx, neckIdx, 0, 0],
      wt: [0.55, 0.45, 0, 0],
    },
  ];

  const segAz = 28;
  const torsoRings: LoftRing[] = [];
  for (const st of stations) {
    const pts: THREE.Vector3[] = [];
    const thStart = isOpenFront ? st.gapRad : 0;
    const thEnd = isOpenFront ? Math.PI * 2 - st.gapRad : Math.PI * 2;
    for (let ia = 0; ia <= segAz; ia++) {
      const frac = ia / segAz;
      const th = THREE.MathUtils.lerp(thStart, thEnd, frac);
      // Slight squircle shoulder/chest shape instead of circular pipe
      const sq = 1 + 0.04 * Math.cos(4 * th);
      pts.push(
        new THREE.Vector3(
          st.cx + st.rx * sq * Math.sin(th),
          st.y,
          st.cz + st.rz * sq * Math.cos(th),
        ),
      );
    }
    torsoRings.push({ pts, v: st.v, skinIdx: st.idx, skinWt: st.wt });
  }

  const boneCount = getSkeletonBoneCount(primaryMesh);
  const geos: THREE.BufferGeometry[] = [
    buildRingLoftGeometry(torsoRings, bodyData.invWorldMat4, boneCount),
  ];

  const chestAnchor = new THREE.Vector3(chestProf.cx, lm.spine2Y + 0.03, chestProf.cz);
  const armFallback = Math.max(0.036, lm.rootHeight * 0.032);
  const leftChain = measureLimbChain(
    bodyData,
    lm,
    rigCtrl,
    ["LeftArm", "LeftForeArm", "LeftHand"],
    armFallback,
  );
  if (leftChain) {
    geos.push(
      buildSleeveLoftGeometry(
        leftChain,
        chestAnchor,
        isShortSleeve,
        ease,
        spine2Idx,
        bodyData.invWorldMat4,
        boneCount,
      ),
    );
  }
  const rightChain = measureLimbChain(
    bodyData,
    lm,
    rigCtrl,
    ["RightArm", "RightForeArm", "RightHand"],
    armFallback,
  );
  if (rightChain) {
    geos.push(
      buildSleeveLoftGeometry(
        rightChain,
        chestAnchor,
        isShortSleeve,
        ease,
        spine2Idx,
        bodyData.invWorldMat4,
        boneCount,
      ),
    );
  }

  return wrapAsSkinnedGarmentMesh(mergeLoftedGeometries(geos), primaryMesh, mat, item);
}

/** Builds tailored pelvis waistband + straight-cut pants/shorts leg tubes. */
function buildTailoredBottomLoft(
  item: EquippedOutfitItem,
  primaryMesh: THREE.Mesh,
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
  rigCtrl: RigAndMorphController | null,
  mat: THREE.Material,
  inflationMetres: number,
): THREE.Mesh {
  const isShorts = item.itemId === "bottom-shorts";
  const waistProf = measureTorsoSlice(bodyData, lm, lm.waistY + 0.02, 0.04);
  const hipProf = measureTorsoSlice(bodyData, lm, lm.hipsY, 0.045);

  const lUpPos = rigCtrl?.bonesByCanonical
    .get("LeftUpLeg")
    ?.bone.getWorldPosition(new THREE.Vector3());
  const rUpPos = rigCtrl?.bonesByCanonical
    .get("RightUpLeg")
    ?.bone.getWorldPosition(new THREE.Vector3());
  const legHalfSep =
    lUpPos && rUpPos ? Math.max(0.065, Math.abs(lUpPos.x - rUpPos.x) * 0.5) : 0.082;

  const ease = inflationMetres + 0.004;
  const waistY = lm.waistY + 0.032;
  const crotchY = lm.hipsY - 0.032;
  const legFallback = Math.max(0.05, lm.rootHeight * 0.044);
  const leftChain = measureLimbChain(
    bodyData,
    lm,
    rigCtrl,
    ["LeftUpLeg", "LeftLeg", "LeftFoot"],
    legFallback,
  );
  const rightChain = measureLimbChain(
    bodyData,
    lm,
    rigCtrl,
    ["RightUpLeg", "RightLeg", "RightFoot"],
    legFallback,
  );

  const rThighSample = Math.max(
    leftChain?.radii[0] ?? legFallback * 1.25,
    rightChain?.radii[0] ?? legFallback * 1.25,
  );
  const clampedThighR = Math.min(legHalfSep * 0.95, rThighSample + ease);
  const targetOuterHipRx = Math.max(hipProf.rx + ease, legHalfSep + clampedThighR * 0.96);

  const pelvisStations = [
    {
      y: waistY - 0.003,
      rx: Math.max(0.06, waistProf.rx + ease - 0.006),
      rz: Math.max(0.05, waistProf.rz + ease - 0.006),
      v: 0.99,
    },
    { y: waistY, rx: waistProf.rx + ease, rz: waistProf.rz + ease, v: 0.97 },
    {
      y: THREE.MathUtils.lerp(waistY, lm.hipsY, 0.55),
      rx: THREE.MathUtils.lerp(waistProf.rx + ease, targetOuterHipRx, 0.58),
      rz: Math.max(waistProf.rz, hipProf.rz) + ease * 1.02,
      v: 0.88,
    },
    { y: lm.hipsY, rx: targetOuterHipRx, rz: Math.max(hipProf.rz, clampedThighR) + ease, v: 0.78 },
    {
      y: crotchY,
      rx: targetOuterHipRx * 0.96,
      rz: Math.max(hipProf.rz * 0.94, clampedThighR) + ease * 0.9,
      v: 0.7,
    },
  ];

  const hipsIdx = lm.boneIndexMap.get("Hips") ?? 0;
  const lUpIdx = lm.boneIndexMap.get("LeftUpLeg") ?? hipsIdx;
  const rUpIdx = lm.boneIndexMap.get("RightUpLeg") ?? hipsIdx;
  const segAz = 24;
  const pelvisRings: LoftRing[] = [];

  for (let sr = 0; sr < pelvisStations.length; sr++) {
    const st = pelvisStations[sr]!;
    const lowerFrac = sr / (pelvisStations.length - 1);
    const pts: THREE.Vector3[] = [];
    const vertSkin: LoftRing["vertSkin"] = [];
    for (let ia = 0; ia <= segAz; ia++) {
      const th = (ia / segAz) * Math.PI * 2;
      const sq = 1 + 0.035 * Math.cos(4 * th);
      pts.push(
        new THREE.Vector3(
          hipProf.cx + st.rx * sq * Math.sin(th),
          st.y,
          hipProf.cz + st.rz * sq * Math.cos(th),
        ),
      );
      const sideSin = Math.sin(th);
      const legBlend = lowerFrac * 0.45 * Math.min(1, Math.abs(sideSin) * 1.3);
      const legIdx = sideSin >= 0 ? lUpIdx : rUpIdx;
      vertSkin.push({
        idx: [hipsIdx, legIdx, 0, 0],
        wt: [1 - legBlend, legBlend, 0, 0],
      });
    }
    pelvisRings.push({ pts, v: st.v, vertSkin });
  }

  const boneCount = getSkeletonBoneCount(primaryMesh);
  const geos: THREE.BufferGeometry[] = [
    buildRingLoftGeometry(pelvisRings, bodyData.invWorldMat4, boneCount),
  ];

  const buildLegTube = (side: "Left" | "Right", chain: LimbChainProfile | null) => {
    const signX = side === "Left" ? 1 : -1;
    const upPt =
      chain?.joints[0] ??
      new THREE.Vector3(lm.centerX + signX * 0.095, lm.hipsY - 0.02, lm.centerZ);
    const knPt = chain?.joints[1] ?? new THREE.Vector3(upPt.x, lm.kneeY, upPt.z);
    const akPt = chain?.joints[2] ?? new THREE.Vector3(upPt.x, lm.ankleY, upPt.z);
    const upIdx = chain?.boneIndices[0] ?? (side === "Left" ? lUpIdx : rUpIdx);
    const legIdx = chain?.boneIndices[1] ?? upIdx;
    const rThigh = chain?.radii[0] ?? legFallback * 1.25;
    const rCalf = chain?.radii[1] ?? legFallback * 0.95;

    const topPt = upPt.clone();
    topPt.x -= signX * 0.005;
    topPt.y = Math.max(topPt.y, crotchY + 0.032);
    // Clean straight-cut tailored trouser taper with strict midline gap separation
    const rTop = Math.min(legHalfSep * 0.95, rThigh + ease);
    const rKnee = isShorts
      ? Math.min(legHalfSep * 0.88, rTop * 0.94)
      : Math.min(legHalfSep * 0.84, Math.max(rTop * 0.86, rCalf * 1.06 + ease));
    const rHem = isShorts
      ? rKnee
      : Math.min(legHalfSep * 0.78, Math.max(rTop * 0.78, rCalf * 1.08 + ease));

    const legStations: Array<{
      pos: THREE.Vector3;
      r: number;
      v: number;
      idx: [number, number, number, number];
      wt: [number, number, number, number];
    }> = isShorts
      ? [
          { pos: topPt, r: rTop, v: 0.72, idx: [hipsIdx, upIdx, 0, 0], wt: [0.35, 0.65, 0, 0] },
          {
            pos: upPt.clone().lerp(knPt, 0.25),
            r: rTop * 0.98,
            v: 0.56,
            idx: [upIdx, 0, 0, 0],
            wt: [1, 0, 0, 0],
          },
          {
            pos: upPt.clone().lerp(knPt, 0.56),
            r: rHem,
            v: 0.4,
            idx: [upIdx, legIdx, 0, 0],
            wt: [0.92, 0.08, 0, 0],
          },
          {
            pos: upPt.clone().lerp(knPt, 0.555),
            r: Math.max(0.03, rHem - 0.006),
            v: 0.38,
            idx: [upIdx, legIdx, 0, 0],
            wt: [0.92, 0.08, 0, 0],
          },
        ]
      : [
          { pos: topPt, r: rTop, v: 0.72, idx: [hipsIdx, upIdx, 0, 0], wt: [0.35, 0.65, 0, 0] },
          {
            pos: upPt.clone().lerp(knPt, 0.45),
            r: THREE.MathUtils.lerp(rTop, rKnee, 0.5),
            v: 0.54,
            idx: [upIdx, 0, 0, 0],
            wt: [1, 0, 0, 0],
          },
          { pos: knPt, r: rKnee, v: 0.36, idx: [upIdx, legIdx, 0, 0], wt: [0.5, 0.5, 0, 0] },
          {
            pos: knPt.clone().lerp(akPt, 0.48),
            r: THREE.MathUtils.lerp(rKnee, rHem, 0.5),
            v: 0.18,
            idx: [legIdx, 0, 0, 0],
            wt: [1, 0, 0, 0],
          },
          {
            pos: knPt.clone().lerp(akPt, 0.94),
            r: rHem,
            v: 0.04,
            idx: [legIdx, 0, 0, 0],
            wt: [1, 0, 0, 0],
          },
          {
            pos: knPt.clone().lerp(akPt, 0.935),
            r: Math.max(0.03, rHem - 0.006),
            v: 0.02,
            idx: [legIdx, 0, 0, 0],
            wt: [1, 0, 0, 0],
          },
        ];

    const rings: LoftRing[] = [];
    const dir = new THREE.Vector3();
    const fwd = new THREE.Vector3(0, 0, 1);
    const right = new THREE.Vector3();
    for (let s = 0; s < legStations.length; s++) {
      const prev = legStations[Math.max(0, s - 1)]!.pos;
      const next = legStations[Math.min(legStations.length - 1, s + 1)]!.pos;
      dir.subVectors(next, prev);
      if (dir.lengthSq() < 1e-8) dir.set(0, -1, 0);
      dir.normalize();
      right.crossVectors(dir, fwd).normalize();
      const fwdOrtho = new THREE.Vector3().crossVectors(right, dir).normalize();
      const st = legStations[s]!;
      const pts: THREE.Vector3[] = [];
      for (let ia = 0; ia <= 16; ia++) {
        const th = (ia / 16) * Math.PI * 2;
        pts.push(
          st.pos
            .clone()
            .addScaledVector(right, Math.sin(th) * st.r)
            .addScaledVector(fwdOrtho, Math.cos(th) * st.r * 1.04),
        );
      }
      rings.push({ pts, v: st.v, skinIdx: st.idx, skinWt: st.wt });
    }
    geos.push(buildRingLoftGeometry(rings, bodyData.invWorldMat4, boneCount, true));
  };

  buildLegTube("Left", leftChain);
  buildLegTube("Right", rightChain);

  return wrapAsSkinnedGarmentMesh(mergeLoftedGeometries(geos), primaryMesh, mat, item);
}

/** Builds solid sculpted sneakers (flat contrast outsole + smooth ankle-enclosing upper) per foot. */
function buildSculptedSneakerPair(
  item: EquippedOutfitItem,
  primaryMesh: THREE.Mesh,
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
  rigCtrl: RigAndMorphController | null,
  mat: THREE.Material,
  inflationMetres: number,
): THREE.Mesh[] {
  const isSlipOn = item.itemId === "shoes-slipon";
  const soleMat = new THREE.MeshStandardMaterial({
    name: `OutfitSoleMat_${item.itemId}`,
    color: new THREE.Color(item.secondaryColor || "#f8fafc"),
    roughness: 0.65,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const boneCount = getSkeletonBoneCount(primaryMesh);
  const upperGeos: THREE.BufferGeometry[] = [];
  const soleGeos: THREE.BufferGeometry[] = [];

  for (const side of ["Left", "Right"] as const) {
    const signX = side === "Left" ? 1 : -1;
    const footBoneName = `${side}Foot`;
    const toeBoneName = `${side}ToeBase`;
    const footIdx = lm.boneIndexMap.get(footBoneName) ?? lm.boneIndexMap.get("Hips") ?? 0;
    const toeIdx = lm.boneIndexMap.get(toeBoneName) ?? footIdx;

    const footPos =
      rigCtrl?.bonesByCanonical.get(footBoneName)?.bone.getWorldPosition(new THREE.Vector3()) ??
      new THREE.Vector3(lm.centerX + signX * 0.095, lm.ankleY, lm.centerZ);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let count = 0;

    for (let i = 0; i < bodyData.vertCount; i++) {
      const b = bodyData.vertCanonBone[i];
      const wx = bodyData.worldPos[i * 3]!;
      const wy = bodyData.worldPos[i * 3 + 1]!;
      const wz = bodyData.worldPos[i * 3 + 2]!;
      const isFootVert =
        b === footBoneName ||
        b === toeBoneName ||
        (wy <= lm.ankleY + 0.04 && (side === "Left" ? wx >= lm.centerX : wx < lm.centerX));
      if (!isFootVert) continue;
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy;
      if (wy > maxY) maxY = wy;
      if (wz < minZ) minZ = wz;
      if (wz > maxZ) maxZ = wz;
      count++;
    }

    if (count < 4 || maxZ - minZ < 0.05) {
      minX = footPos.x - 0.044;
      maxX = footPos.x + 0.044;
      minY = lm.minY;
      maxY = lm.ankleY + 0.015;
      minZ = footPos.z - 0.045;
      maxZ = footPos.z + 0.165;
    }

    const cx = (minX + maxX) * 0.5;
    const pad = 0.011 + inflationMetres * 0.25;
    const halfW = Math.max(0.042, (maxX - minX) * 0.5 + pad);
    const zBack = minZ - pad * 1.1;
    const zFront = maxZ + pad * 1.4;
    const midZ = (zBack + zFront) * 0.5;
    const halfL = Math.max(0.1, (zFront - zBack) * 0.5);

    const soleBottomY = Math.max(lm.minY - 0.002, minY - 0.003);
    const soleH = isSlipOn ? 0.022 : 0.026;
    const soleTopY = soleBottomY + soleH;
    const vampY = Math.max(soleTopY + 0.036, maxY - 0.015);
    const collarY = isSlipOn ? lm.ankleY + 0.026 : lm.ankleY + 0.068;

    const segAz = 20;
    const makeFootRing = (y: number, rx: number, z0: number, z1: number, v: number): LoftRing => {
      const zC = (z0 + z1) * 0.5;
      const rz = Math.max(0.03, (z1 - z0) * 0.5);
      const pts: THREE.Vector3[] = [];
      const vertSkin: LoftRing["vertSkin"] = [];
      for (let ia = 0; ia <= segAz; ia++) {
        const th = (ia / segAz) * Math.PI * 2;
        const cosT = Math.cos(th);
        // Slightly fuller toe box forward, snugger rounded heel back
        const widthMod = cosT > 0 ? 1.02 - 0.14 * cosT * cosT : 0.86;
        const wx = cx + rx * widthMod * Math.sin(th);
        const wz = zC + rz * cosT;
        pts.push(new THREE.Vector3(wx, y, wz));
        const toeBlend = wz > midZ + halfL * 0.22 && toeIdx !== footIdx ? 0.45 : 0;
        vertSkin.push({ idx: [footIdx, toeIdx, 0, 0], wt: [1 - toeBlend, toeBlend, 0, 0] });
      }
      return { pts, v, vertSkin };
    };

    // Outsole (capped bottom + raised rim)
    const soleRings: LoftRing[] = [
      makeFootRing(soleBottomY, 0.002, midZ - 0.01, midZ + 0.01, 0.0),
      makeFootRing(soleBottomY, halfW, zBack, zFront, 0.15),
      makeFootRing(soleTopY, halfW * 1.02, zBack - 0.002, zFront + 0.002, 0.85),
      makeFootRing(soleTopY, 0.002, midZ - 0.01, midZ + 0.01, 1.0),
    ];
    soleGeos.push(buildRingLoftGeometry(soleRings, bodyData.invWorldMat4, boneCount));

    // Upper body tapering cleanly from outsole over toes into ankle collar
    const upperRings: LoftRing[] = [
      makeFootRing(soleTopY - 0.003, halfW * 0.99, zBack, zFront, 0.08),
      makeFootRing(
        THREE.MathUtils.lerp(soleTopY, vampY, 0.52),
        halfW * 0.96,
        zBack + 0.004,
        zFront - 0.012,
        0.35,
      ),
      makeFootRing(vampY, halfW * 0.86, zBack + 0.008, zFront - halfL * 0.42, 0.62),
      makeFootRing(
        THREE.MathUtils.lerp(vampY, collarY, 0.55),
        halfW * 0.78,
        zBack + 0.012,
        footPos.z + halfW * 1.05,
        0.82,
      ),
      makeFootRing(collarY, halfW * 0.74, zBack + 0.014, footPos.z + halfW * 0.95, 0.96),
      makeFootRing(
        collarY - 0.005,
        Math.max(0.025, halfW * 0.64),
        zBack + 0.02,
        footPos.z + halfW * 0.82,
        0.99,
      ),
    ];
    upperGeos.push(buildRingLoftGeometry(upperRings, bodyData.invWorldMat4, boneCount));
  }

  return [
    wrapAsSkinnedGarmentMesh(mergeLoftedGeometries(upperGeos), primaryMesh, mat, item),
    wrapAsSkinnedGarmentMesh(mergeLoftedGeometries(soleGeos), primaryMesh, soleMat, item, "-sole"),
  ];
}

/** Transfers Mixamo skin weights via spatial nearest-vertex lookup onto custom static `.glb` garments. */
function transferSkinWeightsToCustomGlb(
  clone: THREE.Object3D,
  item: EquippedOutfitItem,
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
  primaryMesh: THREE.Mesh,
): boolean {
  const skinned = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  const srcSi = primaryMesh.geometry.attributes.skinIndex;
  const srcSw = primaryMesh.geometry.attributes.skinWeight;
  if (!skinned || !srcSi || !srcSw || bodyData.vertCount === 0) return false;

  // Build coarse 6cm spatial hash of body vertices in world space for fast O(1) lookup
  const cellSize = 0.06;
  const grid = new Map<string, number[]>();
  const stride = bodyData.vertCount > 12000 ? 2 : 1;
  for (let i = 0; i < bodyData.vertCount; i += stride) {
    const gx = Math.round(bodyData.worldPos[i * 3]! / cellSize);
    const gy = Math.round(bodyData.worldPos[i * 3 + 1]! / cellSize);
    const gz = Math.round(bodyData.worldPos[i * 3 + 2]! / cellSize);
    const key = `${gx},${gy},${gz}`;
    let list = grid.get(key);
    if (!list) {
      list = [];
      grid.set(key, list);
    }
    list.push(i);
  }

  const off = item.customOffset ?? [0, 0, 0];
  const sc = item.customScale ?? 1;
  const anchor = new THREE.Vector3(lm.centerX + off[0], lm.hipsY + off[1], lm.centerZ + off[2]);
  clone.updateMatrixWorld(true);

  const vWorld = new THREE.Vector3();
  const vLocal = new THREE.Vector3();
  const replacements: Array<{
    parent: THREE.Object3D;
    oldMesh: THREE.Mesh;
    newMesh: THREE.SkinnedMesh;
  }> = [];

  clone.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || !m.parent) return;
    const geo = m.geometry.clone();
    const pos = geo.attributes.position;
    const vc = pos.count;
    const si = new Uint16Array(vc * 4);
    const sw = new Float32Array(vc * 4);

    for (let i = 0; i < vc; i++) {
      vWorld
        .set(pos.getX(i), pos.getY(i), pos.getZ(i))
        .applyMatrix4(m.matrixWorld)
        .multiplyScalar(sc)
        .add(anchor);

      const gx = Math.round(vWorld.x / cellSize);
      const gy = Math.round(vWorld.y / cellSize);
      const gz = Math.round(vWorld.z / cellSize);

      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const cell = grid.get(`${gx + dx},${gy + dy},${gz + dz}`);
            if (!cell) continue;
            for (const bi of cell) {
              const distSq =
                (bodyData.worldPos[bi * 3]! - vWorld.x) ** 2 +
                (bodyData.worldPos[bi * 3 + 1]! - vWorld.y) ** 2 +
                (bodyData.worldPos[bi * 3 + 2]! - vWorld.z) ** 2;
              if (distSq < bestDistSq) {
                bestDistSq = distSq;
                bestIdx = bi;
              }
            }
          }
        }
      }
      if (!Number.isFinite(bestDistSq)) {
        for (let bi = 0; bi < bodyData.vertCount; bi += Math.max(1, stride * 4)) {
          const distSq =
            (bodyData.worldPos[bi * 3]! - vWorld.x) ** 2 +
            (bodyData.worldPos[bi * 3 + 1]! - vWorld.y) ** 2 +
            (bodyData.worldPos[bi * 3 + 2]! - vWorld.z) ** 2;
          if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestIdx = bi;
          }
        }
      }

      for (let k = 0; k < 4; k++) {
        si[i * 4 + k] = getSkinComp(srcSi, bestIdx, k);
        sw[i * 4 + k] = getSkinComp(srcSw, bestIdx, k);
      }

      vLocal.copy(vWorld).applyMatrix4(bodyData.invWorldMat4);
      pos.setXYZ(i, vLocal.x, vLocal.y, vLocal.z);
    }

    pos.needsUpdate = true;
    geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    geo.computeVertexNormals();

    const sk = new THREE.SkinnedMesh(geo, m.material);
    sk.name = m.name || `custom-outfit-${item.itemId}`;
    sk.castShadow = true;
    sk.receiveShadow = true;
    sk.bind(skinned.skeleton, skinned.bindMatrix.clone());
    replacements.push({ parent: m.parent, oldMesh: m, newMesh: sk });
  });

  if (replacements.length > 0) {
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.set(1, 1, 1);
    for (const r of replacements) {
      r.parent.remove(r.oldMesh);
      r.parent.add(r.newMesh);
    }
    return true;
  }
  return false;
}

/**
 * Generates a tailored, pleated flared skirt or coat-tail SkinnedMesh weighted smoothly
 * across `Hips`, `LeftUpLeg`, and `RightUpLeg` so it moves cleanly with poses.
 */
function buildFlaredSkirtOrCoatTail(
  item: EquippedOutfitItem,
  primaryMesh: THREE.Mesh,
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
  mat: THREE.MeshStandardMaterial,
  inflationMetres: number,
  options: {
    topY: number;
    bottomY: number;
    flareMetres: number;
    pleats: number;
    openFrontGapRad?: number;
  },
): THREE.Mesh {
  // Measure anatomical waist cross-section radius around topY
  let maxRx = 0.08;
  let maxRz = 0.065;
  for (let i = 0; i < bodyData.vertCount; i++) {
    const wy = bodyData.worldPos[i * 3 + 1]!;
    if (Math.abs(wy - options.topY) < 0.055) {
      const dx = Math.abs(bodyData.worldPos[i * 3]! - lm.centerX);
      const dz = Math.abs(bodyData.worldPos[i * 3 + 2]! - lm.centerZ);
      if (dx < 0.28 && dx > maxRx) maxRx = dx;
      if (dz < 0.24 && dz > maxRz) maxRz = dz;
    }
  }

  const segAz = 44;
  const segV = 8;
  const maxThetaSweep = Math.PI * 2 - (options.openFrontGapRad ?? 0);
  const startTheta = (options.openFrontGapRad ?? 0) * 0.5; // Front center (+Z) has theta = 0

  const totalVerts = (segAz + 1) * (segV + 1);
  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIdx = new Uint16Array(totalVerts * 4);
  const skinW = new Float32Array(totalVerts * 4);

  const hipsIdx = lm.boneIndexMap.get("Hips") ?? 0;
  const lLegIdx = lm.boneIndexMap.get("LeftUpLeg") ?? hipsIdx;
  const rLegIdx = lm.boneIndexMap.get("RightUpLeg") ?? hipsIdx;

  const wPos = new THREE.Vector3();
  const lPos = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 top waist -> 1 bottom hem
    const wy = THREE.MathUtils.lerp(options.topY, options.bottomY, v);
    const rx = maxRx + inflationMetres + options.flareMetres * Math.pow(v, 1.15);
    const rz = maxRz + inflationMetres + options.flareMetres * 0.92 * Math.pow(v, 1.15);

    for (let ia = 0; ia <= segAz; ia++) {
      const u = ia / segAz;
      const theta = startTheta + u * maxThetaSweep;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const pleatWave =
        options.pleats > 0 ? 1 + 0.052 * Math.pow(v, 0.7) * Math.cos(theta * options.pleats) : 1;

      wPos.set(lm.centerX + rx * pleatWave * sinT, wy, lm.centerZ + rz * pleatWave * cosT);
      lPos.copy(wPos).applyMatrix4(bodyData.invWorldMat4);

      const idx = iv * (segAz + 1) + ia;
      positions[idx * 3] = lPos.x;
      positions[idx * 3 + 1] = lPos.y;
      positions[idx * 3 + 2] = lPos.z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - v;

      // Blend leg influence cleanly toward lower hem
      const legBlend = Math.pow(v, 1.5) * 0.45;
      const sideBlend = sinT >= 0 ? Math.min(1, sinT * 1.4) : Math.max(-1, sinT * 1.4);
      const lw = sideBlend > 0 ? legBlend * sideBlend : 0;
      const rw = sideBlend < 0 ? legBlend * -sideBlend : 0;
      const hw = Math.max(0.05, 1 - lw - rw);

      skinIdx[idx * 4] = hipsIdx;
      skinW[idx * 4] = hw;
      skinIdx[idx * 4 + 1] = lLegIdx;
      skinW[idx * 4 + 1] = lw;
      skinIdx[idx * 4 + 2] = rLegIdx;
      skinW[idx * 4 + 2] = rw;
      skinIdx[idx * 4 + 3] = hipsIdx;
      skinW[idx * 4 + 3] = 0;
    }
  }

  const indices: number[] = [];
  for (let iv = 0; iv < segV; iv++) {
    for (let ia = 0; ia < segAz; ia++) {
      const a = iv * (segAz + 1) + ia;
      const b = a + 1;
      const c = a + (segAz + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIdx, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinW, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const skinned = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  let mesh: THREE.Mesh;
  if (skinned) {
    const sk = new THREE.SkinnedMesh(geo, mat);
    sk.bind(skinned.skeleton, skinned.bindMatrix.clone());
    mesh = sk;
  } else {
    mesh = new THREE.Mesh(geo, mat);
  }
  mesh.name = `outfit-${item.itemId}-skirt`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = {
    kind: "outfit-mesh",
    instanceId: item.instanceId,
    itemId: item.itemId,
    slot: item.slot,
  };
  return mesh;
}

/** Builds sculpted uniform collar/necktie, crewneck trim, or hood accent detail skinned to `Spine2`/`Neck`. */
function buildShirtCollarOrTieAccent(
  item: EquippedOutfitItem,
  primaryMesh: THREE.Mesh,
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
): THREE.Mesh | null {
  if (
    item.itemId !== "top-school-shirt" &&
    item.itemId !== "top-hoodie" &&
    item.itemId !== "top-crewneck-sweater"
  ) {
    return null;
  }

  const skinned = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  const spine2Idx = lm.boneIndexMap.get("Spine2") ?? lm.boneIndexMap.get("Spine1") ?? 0;

  let geo: THREE.BufferGeometry;
  let accentHex = item.secondaryColor || "#b91c1c";
  if (item.itemId === "top-school-shirt") {
    // Sculpted anime necktie knot + tapered pointed blade hugging the chest surface cleanly
    const chestProf = measureTorsoSlice(bodyData, lm, lm.spine2Y, 0.055);
    const frontZ = chestProf.cz + chestProf.rz + 0.011;
    const topY = lm.neckY - 0.018;
    const midY = lm.spine2Y - 0.02;
    const tipY = lm.spine1Y - 0.04;
    const d = 0.008;
    const verts = new Float32Array([
      // Knot top (0..3) & bottom (4..7)
      chestProf.cx - 0.015,
      topY,
      frontZ + d,
      chestProf.cx + 0.015,
      topY,
      frontZ + d,
      chestProf.cx + 0.015,
      topY,
      frontZ - d,
      chestProf.cx - 0.015,
      topY,
      frontZ - d,
      chestProf.cx - 0.009,
      topY - 0.026,
      frontZ + d,
      chestProf.cx + 0.009,
      topY - 0.026,
      frontZ + d,
      chestProf.cx + 0.009,
      topY - 0.026,
      frontZ - d,
      chestProf.cx - 0.009,
      topY - 0.026,
      frontZ - d,
      // Blade flare (8..11) & pointed tip (12..13)
      chestProf.cx - 0.021,
      midY,
      frontZ + d * 0.9,
      chestProf.cx + 0.021,
      midY,
      frontZ + d * 0.9,
      chestProf.cx + 0.021,
      midY,
      frontZ - d * 0.5,
      chestProf.cx - 0.021,
      midY,
      frontZ - d * 0.5,
      chestProf.cx,
      tipY,
      frontZ + d * 0.65,
      chestProf.cx,
      tipY,
      frontZ - d * 0.4,
    ]);
    const tieIdx = [
      0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0, 4, 8, 9, 4, 9, 5, 5,
      9, 10, 5, 10, 6, 6, 10, 11, 6, 11, 7, 7, 11, 8, 7, 8, 4, 8, 12, 9, 9, 12, 13, 9, 13, 10, 10,
      13, 11, 11, 13, 12, 11, 12, 8,
    ];
    geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
    geo.setIndex(tieIdx);
  } else if (item.itemId === "top-crewneck-sweater") {
    // Crisp ribbed crewneck collar ring slightly tonal-matched to knit
    const neckProf = measureTorsoSlice(
      bodyData,
      lm,
      lm.neckY - 0.01,
      0.028,
      Math.max(0.065, lm.shoulderHalfW * 0.45),
    );
    const rx = THREE.MathUtils.clamp(neckProf.rx + 0.016, 0.052, 0.088);
    const rz = THREE.MathUtils.clamp(neckProf.rz + 0.014, 0.048, 0.082);
    geo = new THREE.TorusGeometry(rx, 0.01, 10, 28);
    geo.rotateX(Math.PI * 0.5);
    geo.scale(1, 1.0, Math.max(0.75, rz / rx));
    geo.translate(neckProf.cx, lm.neckY + 0.004, neckProf.cz);
    accentHex = item.primaryColor || "#232b3a";
  } else {
    // Sleek sculpted rear hood rim hugging the collar back
    geo = new THREE.TorusGeometry(0.092, 0.021, 10, 24, Math.PI * 1.15);
    geo.rotateX(Math.PI * 0.48);
    geo.rotateZ(-Math.PI * 0.075);
    geo.translate(lm.centerX, lm.neckY - 0.02, lm.centerZ - 0.035);
  }

  const pos = geo.attributes.position;
  const count = pos.count;
  const vTmp = new THREE.Vector3();
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    vTmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(bodyData.invWorldMat4);
    pos.setXYZ(i, vTmp.x, vTmp.y, vTmp.z);
    si[i * 4] = spine2Idx;
    sw[i * 4] = 1;
  }
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  geo.computeVertexNormals();

  const accentMat = new THREE.MeshStandardMaterial({
    name: `OutfitAccentMat_${item.itemId}`,
    color: new THREE.Color(accentHex),
    roughness: 0.72,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  let mesh: THREE.Mesh;
  if (skinned) {
    const sk = new THREE.SkinnedMesh(geo, accentMat);
    sk.bind(skinned.skeleton, skinned.bindMatrix.clone());
    mesh = sk;
  } else {
    mesh = new THREE.Mesh(geo, accentMat);
  }
  mesh.name = `outfit-${item.itemId}-accent`;
  mesh.castShadow = true;
  mesh.userData = {
    kind: "outfit-mesh",
    instanceId: item.instanceId,
    itemId: item.itemId,
    slot: item.slot,
  };
  return mesh;
}

/**
 * Rebuilds all equipped clothing meshes inside `outfitGroup` and attaches them cleanly
 * to `primaryMesh`'s Mixamo skeleton so limbs and torso deform identically to skin.
 */
export function buildOutfitGroupMeshes(
  outfitGroup: THREE.Group,
  items: ReadonlyArray<EquippedOutfitItem>,
  primaryMesh: THREE.Mesh | null,
  root: THREE.Object3D | null,
  rigCtrl: RigAndMorphController | null,
  unculledIndex: Uint16Array | Uint32Array | null,
  imageCache?: Map<string, HTMLImageElement>,
  customGlbCache?: Map<string, THREE.Object3D>,
): void {
  // Dispose previous outfit children cleanly
  while (outfitGroup.children.length > 0) {
    const ch = outfitGroup.children[0]!;
    outfitGroup.remove(ch);
    ch.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          const std = mat as THREE.MeshStandardMaterial;
          if (std.map) std.map.dispose();
          mat.dispose();
        }
      }
    });
  }

  if (!primaryMesh || !root) return;
  const visibleItems = items.filter((it) => it.visible);
  if (visibleItems.length === 0) return;

  // Temporarily restore rest bone quaternions so garment landmarks & extraction stay 100% pose-invariant
  const savedQuats: { bone: THREE.Bone; q: THREE.Quaternion }[] = [];
  if (rigCtrl) {
    rigCtrl.bonesByCanonical.forEach((entry) => {
      savedQuats.push({ bone: entry.bone, q: entry.bone.quaternion.clone() });
      entry.bone.quaternion.copy(entry.restQuaternion);
    });
    root.updateMatrixWorld(true);
    const sk = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
      ? (primaryMesh as THREE.SkinnedMesh)
      : null;
    if (sk?.skeleton) sk.skeleton.update();
  }

  const bodyData = prepareBodyDataForExtraction(primaryMesh, unculledIndex);
  const lm = measureBodyLandmarks(primaryMesh, root, rigCtrl);

  const slotBaseInflation: Record<OutfitSlot, number> = {
    top: 0.0085,
    bottom: 0.0095,
    dress: 0.0105,
    outerwear: 0.0155,
    footwear: 0.011,
  };

  // Build every garment loft in exact bind rest T-pose before restoring the live active pose!
  try {
    for (const item of visibleItems) {
      // 1. Custom uploaded GLB garment item
      if (item.customGlbFileKey && customGlbCache?.has(item.customGlbFileKey)) {
        const template = customGlbCache.get(item.customGlbFileKey)!;
        const clone = template.clone(true);
        clone.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.material = new THREE.MeshStandardMaterial({
              color: new THREE.Color(item.primaryColor || "#e2e8f0"),
              roughness: item.roughness,
              side: THREE.DoubleSide,
            });
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        const transferred = transferSkinWeightsToCustomGlb(clone, item, bodyData, lm, primaryMesh);
        if (!transferred) {
          const off = item.customOffset ?? [0, 0, 0];
          const sc = item.customScale ?? 1;
          const invPos = new THREE.Vector3(
            lm.centerX + off[0],
            lm.hipsY + off[1],
            lm.centerZ + off[2],
          ).applyMatrix4(bodyData.invWorldMat4);
          clone.position.copy(invPos);
          const scaleVec = new THREE.Vector3().setFromMatrixScale(bodyData.invWorldMat4);
          clone.scale.copy(scaleVec).multiplyScalar(sc);
        }
        clone.userData = {
          kind: "outfit-mesh",
          instanceId: item.instanceId,
          itemId: item.itemId,
          slot: item.slot,
        };
        outfitGroup.add(clone);
        continue;
      }

      const customImg =
        item.customTextureDataUrl && imageCache ? imageCache.get(item.customTextureDataUrl) : null;
      const fabricTex = createOutfitFabricTexture(item, customImg);
      const mat = new THREE.MeshStandardMaterial({
        name: `OutfitMat_${item.itemId}`,
        map: fabricTex,
        roughness: Math.max(0.15, Math.min(0.98, item.roughness)),
        metalness: item.slot === "footwear" ? 0.08 : 0.02,
        side: THREE.DoubleSide,
      });

      const inflationMetres = Math.max(
        0.003,
        (slotBaseInflation[item.slot] ?? 0.01) + (item.layerOffsetMm || 0) * 0.001,
      );

      if (item.itemId === "bottom-pleated-skirt") {
        const skirt = buildFlaredSkirtOrCoatTail(
          item,
          primaryMesh,
          bodyData,
          lm,
          mat,
          inflationMetres,
          {
            topY: lm.waistY + 0.035,
            bottomY: lm.hipsY - (lm.hipsY - lm.kneeY) * 0.62,
            flareMetres: 0.135,
            pleats: 16,
          },
        );
        outfitGroup.add(skirt);
        continue;
      }

      if (item.itemId === "shoes-sneakers" || item.itemId === "shoes-slipon") {
        const pair = buildSculptedSneakerPair(
          item,
          primaryMesh,
          bodyData,
          lm,
          rigCtrl,
          mat,
          inflationMetres,
        );
        for (const shoeMesh of pair) outfitGroup.add(shoeMesh);
        continue;
      }

      if (item.itemId === "bottom-pants" || item.itemId === "bottom-shorts") {
        const bottoms = buildTailoredBottomLoft(
          item,
          primaryMesh,
          bodyData,
          lm,
          rigCtrl,
          mat,
          inflationMetres,
        );
        outfitGroup.add(bottoms);
        continue;
      }

      // Tailored sculpted top / bodice / outerwear loft
      const topLoft = buildTailoredTopLoft(
        item,
        primaryMesh,
        bodyData,
        lm,
        rigCtrl,
        mat,
        inflationMetres,
      );
      outfitGroup.add(topLoft);

      // Sculpted skirt / coat tail extensions for Dress & Trench Coat
      if (item.itemId === "dress-manga-onepiece") {
        const skirt = buildFlaredSkirtOrCoatTail(
          item,
          primaryMesh,
          bodyData,
          lm,
          mat,
          inflationMetres,
          {
            topY: lm.waistY + 0.02,
            bottomY: lm.hipsY - (lm.hipsY - lm.kneeY) * 0.72,
            flareMetres: 0.15,
            pleats: 14,
          },
        );
        outfitGroup.add(skirt);
      } else if (item.itemId === "outer-long-coat") {
        const tail = buildFlaredSkirtOrCoatTail(
          item,
          primaryMesh,
          bodyData,
          lm,
          mat,
          inflationMetres + 0.004,
          {
            topY: lm.waistY + 0.01,
            bottomY: lm.kneeY + 0.04,
            flareMetres: 0.125,
            pleats: 0,
            openFrontGapRad: Math.PI * 0.42,
          },
        );
        outfitGroup.add(tail);
      }

      const accent = buildShirtCollarOrTieAccent(item, primaryMesh, bodyData, lm);
      if (accent) outfitGroup.add(accent);
    }
  } finally {
    // Restore active pose quaternions immediately after all garment lofts finish
    if (savedQuats.length > 0) {
      for (const s of savedQuats) s.bone.quaternion.copy(s.q);
      root.updateMatrixWorld(true);
      const sk = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
        ? (primaryMesh as THREE.SkinnedMesh)
        : null;
      if (sk?.skeleton) sk.skeleton.update();
    }
  }

  syncOutfitGroupToModel(outfitGroup, primaryMesh);
}

const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();

/** Keeps `outfitGroup` world transform synchronized 1:1 with `primaryMesh` across poses & body sliders. */
export function syncOutfitGroupToModel(
  outfitGroup: THREE.Group,
  primaryMesh: THREE.Mesh | null,
): void {
  if (!primaryMesh) return;
  primaryMesh.updateWorldMatrix(true, false);
  primaryMesh.matrixWorld.decompose(_tmpPos, _tmpQuat, _tmpScale);
  outfitGroup.position.copy(_tmpPos);
  outfitGroup.quaternion.copy(_tmpQuat);
  outfitGroup.scale.copy(_tmpScale);
  outfitGroup.updateMatrixWorld(true);
}
