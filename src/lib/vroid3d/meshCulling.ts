import * as THREE from "three";
import { canonicalBoneName } from "../rig";

export type BodyCullRegion =
  "torso" | "upperArms" | "forearms" | "pelvis" | "thighs" | "calves" | "feet";

export const BODY_CULL_REGIONS: BodyCullRegion[] = [
  "torso",
  "upperArms",
  "forearms",
  "pelvis",
  "thighs",
  "calves",
  "feet",
];

export const BODY_CULL_REGION_LABELS: Record<BodyCullRegion, string> = {
  torso: "Torso & Chest",
  upperArms: "Upper Arms",
  forearms: "Forearms",
  pelvis: "Waist & Pelvis",
  thighs: "Thighs",
  calves: "Calves & Shins",
  feet: "Feet & Ankles",
};

export interface MeshCullingState {
  autoHideFromOutfits: boolean;
  manualHiddenRegions: Record<BodyCullRegion, boolean>;
  previewHiddenWireframe: boolean;
}

export function createDefaultManualHiddenRegions(): Record<BodyCullRegion, boolean> {
  return {
    torso: false,
    upperArms: false,
    forearms: false,
    pelvis: false,
    thighs: false,
    calves: false,
    feet: false,
  };
}

export function createDefaultMeshCullingState(): MeshCullingState {
  return {
    autoHideFromOutfits: true,
    manualHiddenRegions: createDefaultManualHiddenRegions(),
    previewHiddenWireframe: false,
  };
}

export interface MeshCullingController {
  primaryMesh: THREE.Mesh;
  /** Unfiltered original triangle index buffer (synthesized for non-indexed geometries). */
  originalIndex: Uint16Array | Uint32Array;
  hadOriginalIndexAttr: boolean;
  triangleCount: number;
  /** Per-triangle anatomical region (`null` = Head / Neck / Hands, never hidden). */
  triangleRegions: ReadonlyArray<BodyCullRegion | null>;
  regionCounts: Record<BodyCullRegion, number>;
  /** Translucent crimson wireframe twin showing currently masked body triangles on toggle. */
  hiddenPreviewMesh: THREE.Mesh;
}

export interface MeshCullingStats {
  totalTriangles: number;
  visibleTriangles: number;
  hiddenTriangles: number;
}

function getSkinComponent(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  index: number,
  comp: number,
): number {
  if (comp === 0) return attr.getX(index);
  if (comp === 1) return attr.getY(index);
  if (comp === 2) return attr.getZ(index);
  return attr.getW(index);
}

function mapCanonicalBoneToCullRegion(canon: string | null): BodyCullRegion | null {
  switch (canon) {
    case "Spine":
    case "Spine1":
    case "Spine2":
    case "LeftShoulder":
    case "RightShoulder":
      return "torso";
    case "LeftArm":
    case "RightArm":
      return "upperArms";
    case "LeftForeArm":
    case "RightForeArm":
      return "forearms";
    case "Hips":
      return "pelvis";
    case "LeftUpLeg":
    case "RightUpLeg":
      return "thighs";
    case "LeftLeg":
    case "RightLeg":
      return "calves";
    case "LeftFoot":
    case "LeftToeBase":
    case "RightFoot":
    case "RightToeBase":
      return "feet";
    default:
      return null;
  }
}

/**
 * Initializes non-destructive per-triangle body masking on `primaryMesh`.
 * Classifies triangles via Mixamo skin weights (keeping Head, Neck, and Hands protected)
 * and prepares an X-ray wireframe preview twin for hidden geometry inspection.
 */
export function createMeshCullingController(
  primaryMesh: THREE.Mesh,
  root: THREE.Object3D,
): MeshCullingController {
  root.updateMatrixWorld(true);
  const geo = primaryMesh.geometry;
  const pos = geo.attributes.position;
  const vertCount = pos.count;
  const hadOriginalIndexAttr = !!geo.index;

  let originalIndex: Uint16Array | Uint32Array;
  if (geo.index) {
    const src = geo.index.array;
    originalIndex = src instanceof Uint32Array ? new Uint32Array(src) : new Uint16Array(src);
  } else {
    originalIndex = vertCount > 65535 ? new Uint32Array(vertCount) : new Uint16Array(vertCount);
    for (let i = 0; i < vertCount; i++) originalIndex[i] = i;
    const IndexCtor = originalIndex instanceof Uint32Array ? Uint32Array : Uint16Array;
    geo.setIndex(new THREE.BufferAttribute(new IndexCtor(originalIndex), 1));
  }

  const triangleCount = Math.floor(originalIndex.length / 3);
  const skinned = (primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
    ? (primaryMesh as THREE.SkinnedMesh)
    : null;
  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;

  const rootBox = new THREE.Box3().setFromObject(root);
  const minY = rootBox.min.y;
  const height = Math.max(0.2, rootBox.max.y - minY);
  const rootCenter = rootBox.getCenter(new THREE.Vector3());

  const neckBone = skinned?.skeleton?.bones.find((b) => canonicalBoneName(b.name) === "Neck");
  const headBone = skinned?.skeleton?.bones.find((b) => canonicalBoneName(b.name) === "Head");
  const neckPos =
    (neckBone ?? headBone)
      ? (neckBone ?? headBone)!.getWorldPosition(new THREE.Vector3())
      : new THREE.Vector3(rootCenter.x, minY + height * 0.825, rootCenter.z);

  // Precompute canonical region + protected flag per bone index
  const boneRegionByIndex: (BodyCullRegion | null)[] = [];
  const boneProtectedByIndex: boolean[] = [];
  if (skinned?.skeleton) {
    for (let b = 0; b < skinned.skeleton.bones.length; b++) {
      const canon = canonicalBoneName(skinned.skeleton.bones[b]!.name);
      boneRegionByIndex[b] = mapCanonicalBoneToCullRegion(canon);
      boneProtectedByIndex[b] =
        canon === "Head" || canon === "Neck" || canon === "LeftHand" || canon === "RightHand";
    }
  }

  const vTmp = new THREE.Vector3();
  const vertRegion: (BodyCullRegion | null)[] = new Array(vertCount).fill(null);

  for (let i = 0; i < vertCount; i++) {
    vTmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(primaryMesh.matrixWorld);
    // Protect entire neck column & upper collarbone skin descending inside collars to avoid jagged rims
    if (vTmp.y >= neckPos.y - 0.036 && Math.hypot(vTmp.x - neckPos.x, vTmp.z - neckPos.z) < 0.095) {
      vertRegion[i] = null;
      continue;
    }

    if (skinned && si && sw && skinned.skeleton) {
      let protectedWeight = 0;
      const weightsByRegion: Partial<Record<BodyCullRegion, number>> = {};

      for (let k = 0; k < 4; k++) {
        const bi = getSkinComponent(si, i, k);
        const w = getSkinComponent(sw, i, k);
        if (w <= 0) continue;
        if (boneProtectedByIndex[bi]) {
          protectedWeight += w;
        }
        const reg = boneRegionByIndex[bi] ?? null;
        if (reg) {
          weightsByRegion[reg] = (weightsByRegion[reg] ?? 0) + w;
        }
      }

      if (protectedWeight >= 0.35) {
        vertRegion[i] = null;
        continue;
      }

      let bestReg: BodyCullRegion | null = null;
      let bestW = 0;
      for (const reg of BODY_CULL_REGIONS) {
        const w = weightsByRegion[reg] ?? 0;
        if (w > bestW) {
          bestW = w;
          bestReg = reg;
        }
      }
      vertRegion[i] = bestW >= 0.3 ? bestReg : null;
    } else {
      const yFrac = (vTmp.y - minY) / height;
      const absX = Math.abs(vTmp.x);
      if (yFrac > 0.82) vertRegion[i] = null;
      else if (absX > 0.24 && yFrac > 0.56) vertRegion[i] = "forearms";
      else if (absX > 0.16 && yFrac > 0.64) vertRegion[i] = "upperArms";
      else if (yFrac > 0.55) vertRegion[i] = "torso";
      else if (yFrac > 0.45) vertRegion[i] = "pelvis";
      else if (yFrac > 0.26) vertRegion[i] = "thighs";
      else if (yFrac > 0.06) vertRegion[i] = "calves";
      else vertRegion[i] = "feet";
    }
  }

  const triangleRegions: (BodyCullRegion | null)[] = new Array(triangleCount).fill(null);
  const regionCounts: Record<BodyCullRegion, number> = {
    torso: 0,
    upperArms: 0,
    forearms: 0,
    pelvis: 0,
    thighs: 0,
    calves: 0,
    feet: 0,
  };

  for (let t = 0; t < triangleCount; t++) {
    const i0 = originalIndex[t * 3]!;
    const i1 = originalIndex[t * 3 + 1]!;
    const i2 = originalIndex[t * 3 + 2]!;
    const r0 = vertRegion[i0] ?? null;
    const r1 = vertRegion[i1] ?? null;
    const r2 = vertRegion[i2] ?? null;

    // Never hide boundary triangles touching protected Head / Neck / Hands
    if (r0 === null || r1 === null || r2 === null) {
      triangleRegions[t] = null;
      continue;
    }

    // Majority vote across the 3 vertices
    const region = r0 === r1 || r0 === r2 ? r0 : r1 === r2 ? r1 : r0;
    triangleRegions[t] = region;
    regionCounts[region]++;
  }

  // Create wireframe X-ray preview mesh sharing primary attributes + skeleton
  const previewGeo = new THREE.BufferGeometry();
  for (const attrName of Object.keys(geo.attributes)) {
    previewGeo.setAttribute(attrName, geo.attributes[attrName]!);
  }
  if (geo.morphAttributes.position) {
    previewGeo.morphTargetsRelative = geo.morphTargetsRelative;
    previewGeo.morphAttributes.position = geo.morphAttributes.position;
  }
  const IndexCtor = originalIndex instanceof Uint32Array ? Uint32Array : Uint16Array;
  previewGeo.setIndex(new THREE.BufferAttribute(new IndexCtor(0), 1));

  const previewMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    wireframe: true,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  let hiddenPreviewMesh: THREE.Mesh;
  if (skinned) {
    const skPreview = new THREE.SkinnedMesh(previewGeo, previewMat);
    skPreview.bind(skinned.skeleton, skinned.bindMatrix.clone());
    skPreview.morphTargetInfluences = skinned.morphTargetInfluences;
    skPreview.morphTargetDictionary = skinned.morphTargetDictionary;
    hiddenPreviewMesh = skPreview;
  } else {
    hiddenPreviewMesh = new THREE.Mesh(previewGeo, previewMat);
  }
  hiddenPreviewMesh.name = "culledBodyPreview";
  hiddenPreviewMesh.visible = false;
  hiddenPreviewMesh.frustumCulled = false;
  hiddenPreviewMesh.renderOrder = 8;
  hiddenPreviewMesh.userData = {
    isCulledPreview: true,
    noToonShader: true,
    noOutline: true,
    noExport: true,
  };
  hiddenPreviewMesh.position.copy(primaryMesh.position);
  hiddenPreviewMesh.quaternion.copy(primaryMesh.quaternion);
  hiddenPreviewMesh.scale.copy(primaryMesh.scale);

  return {
    primaryMesh,
    originalIndex,
    hadOriginalIndexAttr,
    triangleCount,
    triangleRegions,
    regionCounts,
    hiddenPreviewMesh,
  };
}

/** Resolves effective hidden regions from equipped outfit coverage + manual user toggles. */
export function computeEffectiveHiddenRegions(
  culling: MeshCullingState,
  autoRegionsFromOutfits: Iterable<BodyCullRegion>,
): Set<BodyCullRegion> {
  const hidden = new Set<BodyCullRegion>();
  if (culling.autoHideFromOutfits) {
    for (const r of autoRegionsFromOutfits) hidden.add(r);
  }
  for (const r of BODY_CULL_REGIONS) {
    if (culling.manualHiddenRegions[r]) hidden.add(r);
  }
  return hidden;
}

/**
 * Applies triangle masking cleanly via index buffer filtering and updates the optional X-ray preview.
 */
export function applyMeshCulling(
  controller: MeshCullingController,
  hiddenRegions: ReadonlySet<BodyCullRegion>,
  previewHiddenWireframe: boolean,
): MeshCullingStats {
  const { primaryMesh, originalIndex, triangleCount, triangleRegions, hiddenPreviewMesh } =
    controller;
  const Ctor = originalIndex instanceof Uint32Array ? Uint32Array : Uint16Array;

  if (hiddenRegions.size === 0) {
    primaryMesh.geometry.setIndex(new THREE.BufferAttribute(new Ctor(originalIndex), 1));
    hiddenPreviewMesh.visible = false;
    return {
      totalTriangles: triangleCount,
      visibleTriangles: triangleCount,
      hiddenTriangles: 0,
    };
  }

  let visibleTriCount = 0;
  let hiddenTriCount = 0;
  for (let t = 0; t < triangleCount; t++) {
    const reg = triangleRegions[t];
    if (reg && hiddenRegions.has(reg)) hiddenTriCount++;
    else visibleTriCount++;
  }

  const visIdx = new Ctor(visibleTriCount * 3);
  const hidIdx = previewHiddenWireframe ? new Ctor(hiddenTriCount * 3) : new Ctor(0);

  let vp = 0;
  let hp = 0;
  for (let t = 0; t < triangleCount; t++) {
    const reg = triangleRegions[t];
    const i0 = originalIndex[t * 3]!;
    const i1 = originalIndex[t * 3 + 1]!;
    const i2 = originalIndex[t * 3 + 2]!;
    if (reg && hiddenRegions.has(reg)) {
      if (previewHiddenWireframe) {
        hidIdx[hp++] = i0;
        hidIdx[hp++] = i1;
        hidIdx[hp++] = i2;
      }
    } else {
      visIdx[vp++] = i0;
      visIdx[vp++] = i1;
      visIdx[vp++] = i2;
    }
  }

  primaryMesh.geometry.setIndex(new THREE.BufferAttribute(visIdx, 1));
  if (previewHiddenWireframe && hiddenTriCount > 0) {
    hiddenPreviewMesh.geometry.setIndex(new THREE.BufferAttribute(hidIdx, 1));
    hiddenPreviewMesh.visible = true;
  } else {
    hiddenPreviewMesh.visible = false;
  }

  return {
    totalTriangles: triangleCount,
    visibleTriangles: visibleTriCount,
    hiddenTriangles: hiddenTriCount,
  };
}

export function disposeMeshCullingController(controller: MeshCullingController): void {
  const { primaryMesh, originalIndex, hadOriginalIndexAttr, hiddenPreviewMesh } = controller;
  const Ctor = originalIndex instanceof Uint32Array ? Uint32Array : Uint16Array;
  if (hadOriginalIndexAttr) {
    primaryMesh.geometry.setIndex(new THREE.BufferAttribute(new Ctor(originalIndex), 1));
  } else {
    primaryMesh.geometry.setIndex(null);
  }
  hiddenPreviewMesh.parent?.remove(hiddenPreviewMesh);
  hiddenPreviewMesh.geometry.dispose();
  if (Array.isArray(hiddenPreviewMesh.material)) {
    hiddenPreviewMesh.material.forEach((m) => m.dispose());
  } else {
    hiddenPreviewMesh.material.dispose();
  }
}
