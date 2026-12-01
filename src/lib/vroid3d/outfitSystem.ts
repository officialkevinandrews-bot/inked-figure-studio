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
];

export const BUILTIN_OUTFIT_SETS: OutfitStarterSet[] = [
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

function isVertexInGarmentZone(
  itemId: string,
  wx: number,
  wy: number,
  wz: number,
  canonBone: string | null,
  lm: BodyLandmarks,
): boolean {
  if (canonBone === "Head" || canonBone === "LeftHand" || canonBone === "RightHand") {
    return false;
  }

  const dx = wx - lm.centerX;
  const dz = wz - lm.centerZ;
  const torsoNeckCut = lm.neckY - 0.018;

  switch (itemId) {
    case "top-tshirt": {
      if (canonBone === "LeftForeArm" || canonBone === "RightForeArm") return false;
      if (canonBone === "Neck" && wy > torsoNeckCut) return false;
      if (wy < lm.waistY - 0.025 || wy > torsoNeckCut) return false;
      if (
        (canonBone === "LeftArm" || canonBone === "RightArm") &&
        Math.abs(dx) > lm.shoulderHalfW * 1.95
      ) {
        return false;
      }
      return true;
    }
    case "top-school-shirt":
    case "top-hoodie": {
      if (canonBone === "Neck" && wy > lm.neckY + 0.015) return false;
      const hemY = itemId === "top-hoodie" ? lm.hipsY - 0.05 : lm.waistY - 0.03;
      return wy >= hemY && wy <= lm.neckY + 0.012;
    }
    case "outer-blazer":
    case "outer-long-coat": {
      if (canonBone === "Neck" && wy > lm.neckY + 0.01) return false;
      const hemY = itemId === "outer-long-coat" ? lm.hipsY - 0.08 : lm.hipsY - 0.07;
      if (wy < hemY || wy > lm.neckY + 0.01) return false;
      // Carve clean open front V-lapel chest window for blazer
      if (
        itemId === "outer-blazer" &&
        dz > 0.015 &&
        wy > lm.spine1Y - 0.02 &&
        Math.abs(dx) < (wy - lm.spine1Y + 0.05) * 0.28 + 0.025
      ) {
        return false;
      }
      return true;
    }
    case "dress-manga-onepiece": {
      if (canonBone === "LeftForeArm" || canonBone === "RightForeArm") return false;
      if (canonBone === "Neck" && wy > torsoNeckCut) return false;
      if (
        (canonBone === "LeftArm" || canonBone === "RightArm") &&
        Math.abs(dx) > lm.shoulderHalfW * 1.7
      ) {
        return false;
      }
      return wy >= lm.waistY - 0.01 && wy <= torsoNeckCut;
    }
    case "bottom-pants": {
      return wy >= lm.ankleY + 0.015 && wy <= lm.waistY + 0.04;
    }
    case "bottom-shorts": {
      const shortsHem = lm.hipsY - (lm.hipsY - lm.kneeY) * 0.42;
      return wy >= shortsHem && wy <= lm.waistY + 0.04;
    }
    case "shoes-sneakers": {
      return wy <= lm.ankleY + 0.055;
    }
    default:
      return false;
  }
}

/**
 * Extracts a fitted, normal-inflated SkinnedMesh shell directly from `primaryMesh` triangles
 * with re-indexed attributes and clean cylindrical cloth UVs.
 */
function buildExtractedSkinnedGarment(
  item: EquippedOutfitItem,
  primaryMesh: THREE.Mesh,
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
  mat: THREE.MeshStandardMaterial,
  inflationMetres: number,
): THREE.Mesh | null {
  const srcGeo = primaryMesh.geometry;
  const {
    originalIndex,
    triangleCount,
    worldPos,
    smoothWorldNorm,
    vertCanonBone,
    invNormalLinear,
  } = bodyData;

  const vertInside = new Uint8Array(bodyData.vertCount);
  for (let i = 0; i < bodyData.vertCount; i++) {
    if (
      isVertexInGarmentZone(
        item.itemId,
        worldPos[i * 3]!,
        worldPos[i * 3 + 1]!,
        worldPos[i * 3 + 2]!,
        vertCanonBone[i] ?? null,
        lm,
      )
    ) {
      vertInside[i] = 1;
    }
  }

  const keptTris: number[] = [];
  for (let t = 0; t < triangleCount; t++) {
    const i0 = originalIndex[t * 3]!;
    const i1 = originalIndex[t * 3 + 1]!;
    const i2 = originalIndex[t * 3 + 2]!;
    if (vertInside[i0]! + vertInside[i1]! + vertInside[i2]! >= 2) {
      keptTris.push(t);
    }
  }
  if (keptTris.length < 4) return null;

  const remap = new Int32Array(bodyData.vertCount).fill(-1);
  const oldIndices: number[] = [];
  const newTriIndices: number[] = [];

  for (const t of keptTris) {
    for (let c = 0; c < 3; c++) {
      const oldV = originalIndex[t * 3 + c]!;
      let mapped = remap[oldV]!;
      if (mapped === -1) {
        mapped = oldIndices.length;
        remap[oldV] = mapped;
        oldIndices.push(oldV);
      }
      newTriIndices.push(mapped);
    }
  }

  const outVertCount = oldIndices.length;
  const outGeo = new THREE.BufferGeometry();
  const srcPos = srcGeo.attributes.position;
  const outPos = new Float32Array(outVertCount * 3);
  const outUv = new Float32Array(outVertCount * 2);

  const localDelta = new THREE.Vector3();
  const worldNorm = new THREE.Vector3();
  const ySpan = Math.max(0.2, lm.neckY - lm.ankleY);

  for (let nv = 0; nv < outVertCount; nv++) {
    const ov = oldIndices[nv]!;
    worldNorm.set(
      smoothWorldNorm[ov * 3]!,
      smoothWorldNorm[ov * 3 + 1]!,
      smoothWorldNorm[ov * 3 + 2]!,
    );
    localDelta.copy(worldNorm).multiplyScalar(inflationMetres).applyMatrix3(invNormalLinear);

    outPos[nv * 3] = srcPos.getX(ov) + localDelta.x;
    outPos[nv * 3 + 1] = srcPos.getY(ov) + localDelta.y;
    outPos[nv * 3 + 2] = srcPos.getZ(ov) + localDelta.z;

    const wx = worldPos[ov * 3]!;
    const wy = worldPos[ov * 3 + 1]!;
    const wz = worldPos[ov * 3 + 2]!;
    const az = Math.atan2(wx - lm.centerX, wz - lm.centerZ);
    outUv[nv * 2] = (az + Math.PI) / (Math.PI * 2);
    outUv[nv * 2 + 1] = Math.max(0, Math.min(1, (wy - lm.ankleY) / ySpan));
  }

  outGeo.setAttribute("position", new THREE.BufferAttribute(outPos, 3));
  outGeo.setAttribute("uv", new THREE.BufferAttribute(outUv, 2));

  // Copy skinning & normals cleanly for exact skeleton deformation
  for (const attrName of ["normal", "skinIndex", "skinWeight"] as const) {
    const srcAttr = srcGeo.attributes[attrName];
    if (!srcAttr) continue;
    const itemSize = srcAttr.itemSize;
    const srcArr = srcAttr.array as Float32Array | Uint16Array | Uint32Array | Uint8Array;
    const Ctor = srcArr.constructor as new (len: number) => typeof srcArr;
    const dstArr = new Ctor(outVertCount * itemSize);
    for (let nv = 0; nv < outVertCount; nv++) {
      const ov = oldIndices[nv]!;
      for (let c = 0; c < itemSize; c++) {
        dstArr[nv * itemSize + c] = srcArr[ov * itemSize + c]!;
      }
    }
    outGeo.setAttribute(attrName, new THREE.BufferAttribute(dstArr, itemSize, srcAttr.normalized));
  }

  const indexArr =
    outVertCount > 65535 ? new Uint32Array(newTriIndices) : new Uint16Array(newTriIndices);
  outGeo.setIndex(new THREE.BufferAttribute(indexArr, 1));
  outGeo.computeVertexNormals();

  const skinned = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  let mesh: THREE.Mesh;
  if (skinned) {
    const skMesh = new THREE.SkinnedMesh(outGeo, mat);
    skMesh.bind(skinned.skeleton, skinned.bindMatrix.clone());
    mesh = skMesh;
  } else {
    mesh = new THREE.Mesh(outGeo, mat);
  }
  mesh.name = `outfit-${item.itemId}`;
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

/** Builds sculpted uniform collar/necktie or hood accent detail skinned to `Spine2`/`Neck`. */
function buildShirtCollarOrTieAccent(
  item: EquippedOutfitItem,
  primaryMesh: THREE.Mesh,
  bodyData: PreparedBodyData,
  lm: BodyLandmarks,
): THREE.Mesh | null {
  if (item.itemId !== "top-school-shirt" && item.itemId !== "top-hoodie") return null;

  const skinned = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  const spine2Idx = lm.boneIndexMap.get("Spine2") ?? lm.boneIndexMap.get("Spine1") ?? 0;

  let geo: THREE.BufferGeometry;
  if (item.itemId === "top-school-shirt") {
    // Crisp front necktie prism resting cleanly over upper chest
    geo = new THREE.BoxGeometry(0.036, 0.2, 0.018);
    geo.translate(lm.centerX, lm.neckY - 0.145, lm.centerZ + 0.115);
  } else {
    // Sleek sculpted rear hood rim hugging the collar back
    geo = new THREE.TorusGeometry(0.088, 0.02, 10, 24, Math.PI * 1.15);
    geo.rotateX(Math.PI * 0.48);
    geo.rotateZ(-Math.PI * 0.075);
    geo.translate(lm.centerX, lm.neckY - 0.025, lm.centerZ - 0.032);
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
    color: new THREE.Color(item.secondaryColor || "#b91c1c"),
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

  // Restore active pose quaternions immediately after rest measurement
  if (savedQuats.length > 0) {
    for (const s of savedQuats) s.bone.quaternion.copy(s.q);
    root.updateMatrixWorld(true);
    const sk = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
      ? (primaryMesh as THREE.SkinnedMesh)
      : null;
    if (sk?.skeleton) sk.skeleton.update();
  }

  const slotBaseInflation: Record<OutfitSlot, number> = {
    top: 0.0085,
    bottom: 0.0095,
    dress: 0.0105,
    outerwear: 0.0155,
    footwear: 0.011,
  };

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

    // Standard body-shell extracted garment
    const shell = buildExtractedSkinnedGarment(
      item,
      primaryMesh,
      bodyData,
      lm,
      mat,
      inflationMetres,
    );
    if (shell) outfitGroup.add(shell);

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
