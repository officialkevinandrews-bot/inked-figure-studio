import * as THREE from "three";
import { loadCharacterModel, type LoadedCharacter } from "../model-loader";
import { canonicalBoneName } from "../rig";
import { detectSkinMaterials, shouldTintMaterial } from "../base-models";
import type { UvCalibrationState, UvMappingMode } from "./projectState";

export interface UvBounds {
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
}

export interface MeshTextureInfo {
  materialName: string;
  materialType: string;
  hasDiffuseMap: boolean;
  width: number | null;
  height: number | null;
  flipY: boolean | null;
  baseColorHex: string;
}

export interface MeshDiagnostic {
  name: string;
  isSkinned: boolean;
  vertexCount: number;
  triangleCount: number;
  hasUV: boolean;
  uvBounds: UvBounds | null;
  morphTargetNames: string[];
  textures: MeshTextureInfo[];
  isPrimarySkinMesh: boolean;
}

export interface BoneTreeNode {
  name: string;
  canonicalName: string | null;
  depth: number;
  children: BoneTreeNode[];
}

export interface FaceUvAnalysis {
  headBoneName: string | null;
  headWorldCenter: [number, number, number];
  headBboxMin: [number, number, number];
  headBboxMax: [number, number, number];
  headVertexCount: number;
  frontFaceTriangleCount: number;
  originalFaceUvBounds: UvBounds | null;
  uvContiguityScore: number;
  isFragmentedOrOverlapping: boolean;
  recommendedUvMode: UvMappingMode;
  originalCalibration: UvCalibrationState;
  atlasCalibration: UvCalibrationState;
}

export interface ModelDiagnostics {
  modelName: string;
  format: string;
  totalVertices: number;
  totalTriangles: number;
  meshCount: number;
  meshes: MeshDiagnostic[];
  boneCount: number;
  mixamoMappedCount: number;
  boneNames: string[];
  boneTree: BoneTreeNode[];
  boundingBox: {
    width: number;
    height: number;
    depth: number;
    min: [number, number, number];
    max: [number, number, number];
  };
  uvBounds: UvBounds | null;
  faceUvAnalysis: FaceUvAnalysis;
}

export interface InspectedModelHandle {
  loaded: LoadedCharacter;
  root: THREE.Object3D;
  primaryMesh: THREE.Mesh | null;
  skinMaterials: THREE.MeshStandardMaterial[];
  /** True when the asset carries native VRM multi-material MToon + 3D eyes/mouth/brows. */
  isNativeVrm: boolean;
  /** Captured original diffuse texture image from the primary skin mesh (before compositor replaces map). */
  originalSkinImage: CanvasImageSource | null;
  originalSkinColorHex: string;
  originalFlipY: boolean;
  /** Original UV buffer (aligned to current geometry vertex count). */
  originalUv: Float32Array | null;
  /** Packed non-overlapping Atlas UV buffer (body left half [0..0.48], front-face right half [0.53..0.97]). */
  atlasUv: Float32Array | null;
  /** Per-triangle flag: 1 = front face, 2 = other head triangle, 0 = body. */
  triangleRegionFlags: Uint8Array | null;
  /** Pre-baked 2048x2048 base skin canvas for "face-atlas" mode (preserves original skin shading seamlessly). */
  bakedAtlasBaseCanvas: HTMLCanvasElement | null;
  /** Pre-baked 2048x2048 base skin canvas for "original" UV mode. */
  bakedOriginalBaseCanvas: HTMLCanvasElement | null;
  activeUvMode: UvMappingMode;
  diagnostics: ModelDiagnostics;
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

/**
 * Computes head bone weight for a vertex on a SkinnedMesh (includes Head + 35% of upper Neck
 * when a model splits chin/jaw weights between Neck and Head).
 */
export function findHeadBoneIndex(mesh: THREE.SkinnedMesh): {
  index: number;
  name: string | null;
  bone: THREE.Bone | null;
} {
  const skeleton = mesh.skeleton;
  if (!skeleton) return { index: -1, name: null, bone: null };
  for (let i = 0; i < skeleton.bones.length; i++) {
    const b = skeleton.bones[i]!;
    const canon = canonicalBoneName(b.name);
    if (canon === "Head") {
      return { index: i, name: b.name, bone: b };
    }
  }
  for (let i = 0; i < skeleton.bones.length; i++) {
    const b = skeleton.bones[i]!;
    if (/head/i.test(b.name) && !/end|top/i.test(b.name)) {
      return { index: i, name: b.name, bone: b };
    }
  }
  return { index: -1, name: null, bone: null };
}

function computeUvBoundsForGeometry(geo: THREE.BufferGeometry): UvBounds | null {
  const uv = geo.attributes.uv;
  if (!uv || uv.count === 0) return null;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  return {
    minU: Number(minU.toFixed(4)),
    maxU: Number(maxU.toFixed(4)),
    minV: Number(minV.toFixed(4)),
    maxV: Number(maxV.toFixed(4)),
  };
}

function buildBoneTree(root: THREE.Object3D): {
  tree: BoneTreeNode[];
  names: string[];
  mapped: number;
} {
  const names: string[] = [];
  let mapped = 0;
  const boneSet = new Set<THREE.Bone>();
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) {
      const b = o as THREE.Bone;
      boneSet.add(b);
      names.push(b.name);
      if (canonicalBoneName(b.name)) mapped++;
    }
  });

  const walk = (bone: THREE.Bone, depth: number): BoneTreeNode => {
    const children: BoneTreeNode[] = [];
    for (const child of bone.children) {
      if ((child as THREE.Bone).isBone) {
        children.push(walk(child as THREE.Bone, depth + 1));
      }
    }
    return {
      name: bone.name,
      canonicalName: canonicalBoneName(bone.name),
      depth,
      children,
    };
  };

  const roots: BoneTreeNode[] = [];
  boneSet.forEach((b) => {
    if (!b.parent || !(b.parent as THREE.Bone).isBone) {
      roots.push(walk(b, 0));
    }
  });

  return { tree: roots, names, mapped };
}

/**
 * Splits only seam vertices shared between front-face and body triangles on an indexed BufferGeometry
 * so both `originalUv` and `atlasUv` can be swapped cleanly in-place without stretching seam triangles.
 */
function splitFrontFaceSeamVerticesIfIndexed(
  geo: THREE.BufferGeometry,
  triRegionFlags: Uint8Array,
): void {
  const indexAttr = geo.index;
  if (!indexAttr) return;

  const triCount = Math.floor(indexAttr.count / 3);
  const origVertCount = geo.attributes.position.count;
  const usedInFace = new Uint8Array(origVertCount);
  const usedInBody = new Uint8Array(origVertCount);

  for (let t = 0; t < triCount; t++) {
    const isFace = triRegionFlags[t] === 1;
    const i0 = indexAttr.getX(t * 3);
    const i1 = indexAttr.getX(t * 3 + 1);
    const i2 = indexAttr.getX(t * 3 + 2);
    if (isFace) {
      usedInFace[i0] = 1;
      usedInFace[i1] = 1;
      usedInFace[i2] = 1;
    } else {
      usedInBody[i0] = 1;
      usedInBody[i1] = 1;
      usedInBody[i2] = 1;
    }
  }

  const remap = new Int32Array(origVertCount).fill(-1);
  const dupList: number[] = [];
  for (let v = 0; v < origVertCount; v++) {
    if (usedInFace[v] && usedInBody[v]) {
      remap[v] = origVertCount + dupList.length;
      dupList.push(v);
    }
  }
  if (dupList.length === 0) return;

  const newVertCount = origVertCount + dupList.length;
  for (const attrName of Object.keys(geo.attributes)) {
    const attr = geo.attributes[attrName]!;
    const itemSize = attr.itemSize;
    const srcArr = attr.array as Float32Array | Uint16Array | Uint32Array | Uint8Array;
    const Ctor = srcArr.constructor as new (len: number) => typeof srcArr;
    const nextArr = new Ctor(newVertCount * itemSize);
    nextArr.set(srcArr, 0);
    for (let d = 0; d < dupList.length; d++) {
      const srcIdx = dupList[d]!;
      const dstIdx = origVertCount + d;
      for (let c = 0; c < itemSize; c++) {
        nextArr[dstIdx * itemSize + c] = srcArr[srcIdx * itemSize + c]!;
      }
    }
    geo.setAttribute(attrName, new THREE.BufferAttribute(nextArr, itemSize, attr.normalized));
  }

  // Remap indices for face triangles that reference a seam vertex
  const nextIndices =
    newVertCount > 65535 ? new Uint32Array(indexAttr.count) : new Uint16Array(indexAttr.count);
  for (let t = 0; t < triCount; t++) {
    const isFace = triRegionFlags[t] === 1;
    for (let c = 0; c < 3; c++) {
      const oldV = indexAttr.getX(t * 3 + c);
      nextIndices[t * 3 + c] = isFace && remap[oldV] !== -1 ? remap[oldV]! : oldV;
    }
  }
  geo.setIndex(new THREE.BufferAttribute(nextIndices, 1));
}

function getSourceImageDimensions(img: CanvasImageSource | null): {
  width: number;
  height: number;
} {
  if (!img) return { width: 0, height: 0 };
  if ("naturalWidth" in img && typeof img.naturalWidth === "number" && img.naturalWidth > 0) {
    return { width: img.naturalWidth, height: (img as HTMLImageElement).naturalHeight };
  }
  if ("width" in img && typeof img.width === "number") {
    return { width: Number(img.width), height: Number((img as { height: number }).height) };
  }
  return { width: 0, height: 0 };
}

/**
 * Samples median RGB color across the front-face UV triangles from the original skin texture
 * so the clean face-atlas background seamlessly matches the surrounding skin tone with zero seams.
 */
function sampleMedianFaceSkinRgb(
  srcImage: CanvasImageSource | null,
  originalUv: Float32Array,
  geo: THREE.BufferGeometry,
  triRegionFlags: Uint8Array,
  fallbackHex: string,
  flipY: boolean,
): [number, number, number] {
  const fb = new THREE.Color(fallbackHex || "#e6bda2");
  const fallback: [number, number, number] = [
    Math.round(fb.r * 255),
    Math.round(fb.g * 255),
    Math.round(fb.b * 255),
  ];
  if (!srcImage || typeof document === "undefined") return fallback;
  const dims = getSourceImageDimensions(srcImage);
  if (dims.width <= 0 || dims.height <= 0) return fallback;

  const sampleSize = 256;
  const sc = document.createElement("canvas");
  sc.width = sampleSize;
  sc.height = sampleSize;
  const sctx = sc.getContext("2d");
  if (!sctx) return fallback;
  sctx.drawImage(srcImage, 0, 0, sampleSize, sampleSize);
  const pixels = sctx.getImageData(0, 0, sampleSize, sampleSize).data;

  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const indexAttr = geo.index;
  const triCount = triRegionFlags.length;
  const step = Math.max(1, Math.floor(triCount / 2500));

  for (let t = 0; t < triCount; t += step) {
    if (triRegionFlags[t] !== 1) continue;
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    const u = (originalUv[i0 * 2]! + originalUv[i1 * 2]! + originalUv[i2 * 2]!) / 3;
    const v = (originalUv[i0 * 2 + 1]! + originalUv[i1 * 2 + 1]! + originalUv[i2 * 2 + 1]!) / 3;
    const px = Math.max(0, Math.min(sampleSize - 1, Math.floor(u * sampleSize)));
    const py = Math.max(0, Math.min(sampleSize - 1, Math.floor((flipY ? 1 - v : v) * sampleSize)));
    const off = (py * sampleSize + px) * 4;
    if (pixels[off + 3]! > 100) {
      rs.push(pixels[off]!);
      gs.push(pixels[off + 1]!);
      bs.push(pixels[off + 2]!);
    }
  }
  if (rs.length === 0) return fallback;
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  return [rs[mid]!, gs[mid]!, bs[mid]!];
}

/**
 * Re-bakes the original base skin texture into a 2048x2048 packed Face Atlas base canvas:
 * - Left half [0..1024] holds the original body texture (compressed to U in [0..0.48])
 * - Right half [1024..2048] holds the seamlessly re-baked front-face skin texture with zero boundary seams
 */
function buildBakedBaseCanvases(
  srcImage: CanvasImageSource | null,
  originalColorHex: string,
  originalUv: Float32Array,
  atlasUv: Float32Array,
  geo: THREE.BufferGeometry,
  triRegionFlags: Uint8Array,
  flipY: boolean,
): { originalCanvas: HTMLCanvasElement | null; atlasCanvas: HTMLCanvasElement | null } {
  if (typeof document === "undefined") {
    return { originalCanvas: null, atlasCanvas: null };
  }
  const SIZE = 2048;

  // 1. Original-UV base canvas
  const origCanvas = document.createElement("canvas");
  origCanvas.width = SIZE;
  origCanvas.height = SIZE;
  const octx = origCanvas.getContext("2d");
  const [medR, medG, medB] = sampleMedianFaceSkinRgb(
    srcImage,
    originalUv,
    geo,
    triRegionFlags,
    originalColorHex,
    flipY,
  );
  const medFill = `rgb(${medR}, ${medG}, ${medB})`;

  if (octx) {
    octx.fillStyle = medFill;
    octx.fillRect(0, 0, SIZE, SIZE);
    if (srcImage) {
      octx.drawImage(srcImage, 0, 0, SIZE, SIZE);
    } else {
      // Synthesize gentle skin shading gradient when model has no diffuse map (e.g. xbot.glb)
      const grad = octx.createRadialGradient(
        SIZE * 0.5,
        SIZE * 0.45,
        SIZE * 0.05,
        SIZE * 0.5,
        SIZE * 0.5,
        SIZE * 0.7,
      );
      grad.addColorStop(
        0,
        `rgb(${Math.min(255, medR + 10)}, ${Math.min(255, medG + 8)}, ${Math.min(255, medB + 6)})`,
      );
      grad.addColorStop(
        1,
        `rgb(${Math.max(0, medR - 14)}, ${Math.max(0, medG - 14)}, ${Math.max(0, medB - 12)})`,
      );
      octx.fillStyle = grad;
      octx.fillRect(0, 0, SIZE, SIZE);
    }
  }

  // 2. Packed Face-Atlas base canvas
  const atlasCanvas = document.createElement("canvas");
  atlasCanvas.width = SIZE;
  atlasCanvas.height = SIZE;
  const actx = atlasCanvas.getContext("2d");
  if (actx) {
    actx.fillStyle = medFill;
    actx.fillRect(0, 0, SIZE, SIZE);

    // Left half [0 .. 0.48 * SIZE] carries full body original skin texture
    const bodyWidthPx = Math.round(SIZE * 0.48);
    if (srcImage) {
      actx.drawImage(srcImage, 0, 0, bodyWidthPx, SIZE);
      // Pad the gutter [0.48..0.50] with edge smear to avoid mip bleeding
      actx.drawImage(
        origCanvas,
        SIZE - 4,
        0,
        4,
        SIZE,
        bodyWidthPx,
        0,
        Math.round(SIZE * 0.02),
        SIZE,
      );
    }

    // Right half [0.50 .. 1.00]: bake subtle shading from original face triangles onto clean atlas UVs
    if (srcImage) {
      const dims = getSourceImageDimensions(srcImage);
      const sw = dims.width;
      const sh = dims.height;
      if (sw > 0 && sh > 0) {
        const indexAttr = geo.index;
        const triCount = triRegionFlags.length;
        // Draw into a 512px intermediate face buffer then draw smoothly at 2048 so triangle edges feather cleanly
        const tmpSize = 512;
        const tmp = document.createElement("canvas");
        tmp.width = tmpSize;
        tmp.height = tmpSize;
        const tctx = tmp.getContext("2d");
        if (tctx) {
          tctx.fillStyle = medFill;
          tctx.fillRect(0, 0, tmpSize, tmpSize);

          for (let t = 0; t < triCount; t++) {
            if (triRegionFlags[t] !== 1) continue;
            const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
            const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
            const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

            // Source triangle in original texture pixel coordinates
            const su0 = originalUv[i0 * 2]! * sw;
            const sv0 = (flipY ? 1 - originalUv[i0 * 2 + 1]! : originalUv[i0 * 2 + 1]!) * sh;
            const su1 = originalUv[i1 * 2]! * sw;
            const sv1 = (flipY ? 1 - originalUv[i1 * 2 + 1]! : originalUv[i1 * 2 + 1]!) * sh;
            const su2 = originalUv[i2 * 2]! * sw;
            const sv2 = (flipY ? 1 - originalUv[i2 * 2 + 1]! : originalUv[i2 * 2 + 1]!) * sh;

            // Dest triangle mapped from right half [0.5..1.0] -> [0..tmpSize]
            const du0 = (atlasUv[i0 * 2]! - 0.5) * 2 * tmpSize;
            const dv0 = (flipY ? 1 - atlasUv[i0 * 2 + 1]! : atlasUv[i0 * 2 + 1]!) * tmpSize;
            const du1 = (atlasUv[i1 * 2]! - 0.5) * 2 * tmpSize;
            const dv1 = (flipY ? 1 - atlasUv[i1 * 2 + 1]! : atlasUv[i1 * 2 + 1]!) * tmpSize;
            const du2 = (atlasUv[i2 * 2]! - 0.5) * 2 * tmpSize;
            const dv2 = (flipY ? 1 - atlasUv[i2 * 2 + 1]! : atlasUv[i2 * 2 + 1]!) * tmpSize;

            const denom = su0 * (sv1 - sv2) + su1 * (sv2 - sv0) + su2 * (sv0 - sv1);
            if (Math.abs(denom) < 1e-4) continue;

            const m11 = (du0 * (sv1 - sv2) + du1 * (sv2 - sv0) + du2 * (sv0 - sv1)) / denom;
            const m12 = (du0 * (su2 - su1) + du1 * (su0 - su2) + du2 * (su1 - su0)) / denom;
            const m13 =
              (du0 * (su1 * sv2 - su2 * sv1) +
                du1 * (su2 * sv0 - su0 * sv2) +
                du2 * (su0 * sv1 - su1 * sv0)) /
              denom;
            const m21 = (dv0 * (sv1 - sv2) + dv1 * (sv2 - sv0) + dv2 * (sv0 - sv1)) / denom;
            const m22 = (dv0 * (su2 - su1) + dv1 * (su0 - su2) + dv2 * (su1 - su0)) / denom;
            const m23 =
              (dv0 * (su1 * sv2 - su2 * sv1) +
                dv1 * (su2 * sv0 - su0 * sv2) +
                dv2 * (su0 * sv1 - su1 * sv0)) /
              denom;

            // Slight 0.75px outward expansion from triangle centroid eliminates hairline seam gaps
            const cx = (du0 + du1 + du2) / 3;
            const cy = (dv0 + dv1 + dv2) / 3;
            const expand = (px: number, py: number): [number, number] => {
              const dx = px - cx;
              const dy = py - cy;
              const len = Math.hypot(dx, dy) || 1;
              return [px + (dx / len) * 0.75, py + (dy / len) * 0.75];
            };
            const [e0x, e0y] = expand(du0, dv0);
            const [e1x, e1y] = expand(du1, dv1);
            const [e2x, e2y] = expand(du2, dv2);

            tctx.save();
            tctx.beginPath();
            tctx.moveTo(e0x, e0y);
            tctx.lineTo(e1x, e1y);
            tctx.lineTo(e2x, e2y);
            tctx.closePath();
            tctx.clip();
            tctx.setTransform(m11, m21, m12, m22, m13, m23);
            tctx.drawImage(srcImage, 0, 0, sw, sh);
            tctx.restore();
          }

          actx.save();
          // Softly blend re-baked shading with median skin tone so jagged face-atlas triangle borders stay seamless across all RGB skin tones
          actx.globalAlpha = 0.55;
          actx.filter = "blur(4px)";
          actx.drawImage(tmp, SIZE * 0.5, 0, SIZE * 0.5, SIZE);
          actx.restore();
        }
      }
    }
  }

  return { originalCanvas: origCanvas, atlasCanvas };
}

/**
 * Analyzes front-facing head triangles on a mesh, builds the clean packed Face Atlas UVs,
 * detects whether the model's native face UVs are contiguous or fragmented/overlapping,
 * and returns accurate auto-calibrated Face UV regions for BOTH UV modes.
 */
export function analyzeAndPrepareFaceUvs(
  mesh: THREE.Mesh,
  root: THREE.Object3D,
): {
  analysis: FaceUvAnalysis;
  originalUv: Float32Array | null;
  atlasUv: Float32Array | null;
  triangleRegionFlags: Uint8Array | null;
} {
  root.updateMatrixWorld(true);
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  if (!pos || !uvAttr) {
    const fallbackCalib: UvCalibrationState = {
      uvMode: "original",
      u: 0.5,
      v: 0.5,
      width: 0.4,
      height: 0.4,
      rotationDeg: 0,
      flipV: false,
    };
    return {
      analysis: {
        headBoneName: null,
        headWorldCenter: [0, 1.6, 0],
        headBboxMin: [-0.09, 1.5, -0.1],
        headBboxMax: [0.09, 1.8, 0.1],
        headVertexCount: 0,
        frontFaceTriangleCount: 0,
        originalFaceUvBounds: null,
        uvContiguityScore: 0,
        isFragmentedOrOverlapping: false,
        recommendedUvMode: "original",
        originalCalibration: fallbackCalib,
        atlasCalibration: {
          ...fallbackCalib,
          uvMode: "face-atlas",
          u: 0.75,
          width: 0.44,
          height: 0.62,
        },
      },
      originalUv: null,
      atlasUv: null,
      triangleRegionFlags: null,
    };
  }

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }

  const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? (mesh as THREE.SkinnedMesh) : null;
  const headInfo = skinned ? findHeadBoneIndex(skinned) : { index: -1, name: null, bone: null };
  const neckBoneIdx = skinned?.skeleton
    ? skinned.skeleton.bones.findIndex((b) => canonicalBoneName(b.name) === "Neck")
    : -1;

  // Overall model bounding box fallback if no head bone exists
  const rootBox = new THREE.Box3().setFromObject(root);
  const rootHeight = Math.max(0.1, rootBox.max.y - rootBox.min.y);

  const vertCount = pos.count;
  const worldPos = new Float32Array(vertCount * 3);
  const worldNormZ = new Float32Array(vertCount);
  const headMask = new Uint8Array(vertCount);

  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();
  const normMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;
  const norm = geo.attributes.normal;

  let minHX = Infinity;
  let maxHX = -Infinity;
  let minHY = Infinity;
  let maxHY = -Infinity;
  let minHZ = Infinity;
  let maxHZ = -Infinity;
  let headVertexCount = 0;

  for (let i = 0; i < vertCount; i++) {
    if (skinned) {
      skinned.getVertexPosition(i, vTmp).applyMatrix4(mesh.matrixWorld);
    } else {
      vTmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
    }
    worldPos[i * 3] = vTmp.x;
    worldPos[i * 3 + 1] = vTmp.y;
    worldPos[i * 3 + 2] = vTmp.z;

    if (norm) {
      nTmp.set(norm.getX(i), norm.getY(i), norm.getZ(i)).applyMatrix3(normMatrix).normalize();
      worldNormZ[i] = nTmp.z;
    }

    let isHead = false;
    if (headInfo.index >= 0 && si && sw) {
      let hw = 0;
      let nw = 0;
      for (let k = 0; k < 4; k++) {
        const bi = getSkinComponent(si, i, k);
        const w = getSkinComponent(sw, i, k);
        if (bi === headInfo.index) hw += w;
        else if (bi === neckBoneIdx) nw += w;
      }
      isHead = hw > 0.5 || (hw > 0.3 && hw >= nw);
    } else {
      // Static unrigged mesh fallback: top 15% of body height
      isHead = vTmp.y >= rootBox.max.y - rootHeight * 0.15;
    }

    if (isHead) {
      headMask[i] = 1;
      headVertexCount++;
      if (vTmp.x < minHX) minHX = vTmp.x;
      if (vTmp.x > maxHX) maxHX = vTmp.x;
      if (vTmp.y < minHY) minHY = vTmp.y;
      if (vTmp.y > maxHY) maxHY = vTmp.y;
      if (vTmp.z < minHZ) minHZ = vTmp.z;
      if (vTmp.z > maxHZ) maxHZ = vTmp.z;
    }
  }

  if (headVertexCount === 0) {
    minHX = -0.09;
    maxHX = 0.09;
    minHY = rootBox.max.y - rootHeight * 0.14;
    maxHY = rootBox.max.y;
    minHZ = -0.1;
    maxHZ = 0.1;
  }

  const headCenterX = (minHX + maxHX) * 0.5;
  const headCenterY = (minHY + maxHY) * 0.5;
  const headCenterZ = (minHZ + maxHZ) * 0.5;
  const headW = Math.max(0.05, maxHX - minHX);
  const headH = Math.max(0.05, maxHY - minHY);
  const headD = Math.max(0.05, maxHZ - minHZ);

  // Classify every triangle: 1 = front face, 2 = head (non-front), 0 = body
  const indexAttr = geo.index;
  const triCount = Math.floor((indexAttr ? indexAttr.count : vertCount) / 3);
  const triRegionFlags = new Uint8Array(triCount);

  // Ears sit near headCenterZ and throat/neck sits recessed behind chin; keep strictly front face (chin..forehead)
  const headBoneWorldY = headInfo.bone
    ? headInfo.bone.getWorldPosition(new THREE.Vector3()).y
    : minHY;
  const faceZCut = headCenterZ + headD * 0.13;
  const faceMaxAbsX = headW * 0.46;
  const faceMinY = Math.max(minHY + headH * 0.04, headBoneWorldY + headH * 0.03);
  const faceMaxY = maxHY - headH * 0.05;

  let frontFaceTriangleCount = 0;

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    const headCount = headMask[i0]! + headMask[i1]! + headMask[i2]!;
    if (headCount === 0) continue;

    const cx = (worldPos[i0 * 3]! + worldPos[i1 * 3]! + worldPos[i2 * 3]!) / 3;
    const cy = (worldPos[i0 * 3 + 1]! + worldPos[i1 * 3 + 1]! + worldPos[i2 * 3 + 1]!) / 3;
    const cz = (worldPos[i0 * 3 + 2]! + worldPos[i1 * 3 + 2]! + worldPos[i2 * 3 + 2]!) / 3;
    const avgNz = (worldNormZ[i0]! + worldNormZ[i1]! + worldNormZ[i2]!) / 3;

    // Exclude ears and recessed neck cylinder below the chin while keeping nose, cheeks, lips, and chin tip
    const inFrontCone =
      headCount >= 2 &&
      cz > faceZCut &&
      Math.abs(cx - headCenterX) < faceMaxAbsX &&
      cy >= faceMinY &&
      cy <= faceMaxY &&
      (avgNz > 0.22 || (cz > headCenterZ + headD * 0.24 && avgNz > -0.1));

    if (inFrontCone) {
      triRegionFlags[t] = 1;
      frontFaceTriangleCount++;
    } else if (headCount >= 2) {
      triRegionFlags[t] = 2;
    }
  }

  // Split seam vertices on indexed meshes BEFORE copying originalUv / building atlasUv
  splitFrontFaceSeamVerticesIfIndexed(geo, triRegionFlags);

  // Re-fetch attributes after potential seam split
  const finalPos = geo.attributes.position;
  const finalUv = geo.attributes.uv;
  const finalIdx = geo.index;
  const finalVertCount = finalPos.count;

  const originalUv = new Float32Array(finalVertCount * 2);
  for (let i = 0; i < finalVertCount; i++) {
    originalUv[i * 2] = finalUv.getX(i);
    originalUv[i * 2 + 1] = finalUv.getY(i);
  }

  // Recompute world positions for the (possibly seam-split) vertices & measure front-face world bounds
  const finalWorld = new Float32Array(finalVertCount * 3);
  const isFaceVertex = new Uint8Array(finalVertCount);
  for (let t = 0; t < triCount; t++) {
    if (triRegionFlags[t] === 1) {
      const i0 = finalIdx ? finalIdx.getX(t * 3) : t * 3;
      const i1 = finalIdx ? finalIdx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = finalIdx ? finalIdx.getX(t * 3 + 2) : t * 3 + 2;
      isFaceVertex[i0] = 1;
      isFaceVertex[i1] = 1;
      isFaceVertex[i2] = 1;
    }
  }

  let fMinX = Infinity;
  let fMaxX = -Infinity;
  let fMinY = Infinity;
  let fMaxY = -Infinity;
  let fMinZ = Infinity;
  let fMaxZ = -Infinity;

  // Also collect front-face original UVs for contiguity + island analysis
  let oMinU = Infinity;
  let oMaxU = -Infinity;
  let oMinV = Infinity;
  let oMaxV = -Infinity;
  const uvGridBins = new Map<string, number>();
  let totalFaceUvSamples = 0;

  for (let i = 0; i < finalVertCount; i++) {
    if (skinned) {
      skinned.getVertexPosition(i, vTmp).applyMatrix4(mesh.matrixWorld);
    } else {
      vTmp.set(finalPos.getX(i), finalPos.getY(i), finalPos.getZ(i)).applyMatrix4(mesh.matrixWorld);
    }
    finalWorld[i * 3] = vTmp.x;
    finalWorld[i * 3 + 1] = vTmp.y;
    finalWorld[i * 3 + 2] = vTmp.z;

    if (isFaceVertex[i]) {
      if (vTmp.x < fMinX) fMinX = vTmp.x;
      if (vTmp.x > fMaxX) fMaxX = vTmp.x;
      if (vTmp.y < fMinY) fMinY = vTmp.y;
      if (vTmp.y > fMaxY) fMaxY = vTmp.y;
      if (vTmp.z < fMinZ) fMinZ = vTmp.z;
      if (vTmp.z > fMaxZ) fMaxZ = vTmp.z;

      const u = originalUv[i * 2]!;
      const v = originalUv[i * 2 + 1]!;
      if (u < oMinU) oMinU = u;
      if (u > oMaxU) oMaxU = u;
      if (v < oMinV) oMinV = v;
      if (v > oMaxV) oMaxV = v;

      const bin = `${Math.floor(u * 8)},${Math.floor(v * 8)}`;
      uvGridBins.set(bin, (uvGridBins.get(bin) ?? 0) + 1);
      totalFaceUvSamples++;
    }
  }

  // Analyze UV contiguity & overlap on original UVs:
  // Check how many body triangles fall inside the front-face UV bounding box AND whether face triangles span huge jumps
  let longUvJumpCount = 0;
  for (let t = 0; t < triCount; t++) {
    if (triRegionFlags[t] !== 1) continue;
    const i0 = finalIdx ? finalIdx.getX(t * 3) : t * 3;
    const i1 = finalIdx ? finalIdx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = finalIdx ? finalIdx.getX(t * 3 + 2) : t * 3 + 2;
    const d01 = Math.hypot(
      originalUv[i0 * 2]! - originalUv[i1 * 2]!,
      originalUv[i0 * 2 + 1]! - originalUv[i1 * 2 + 1]!,
    );
    const d12 = Math.hypot(
      originalUv[i1 * 2]! - originalUv[i2 * 2]!,
      originalUv[i1 * 2 + 1]! - originalUv[i2 * 2 + 1]!,
    );
    const d20 = Math.hypot(
      originalUv[i2 * 2]! - originalUv[i0 * 2]!,
      originalUv[i2 * 2 + 1]! - originalUv[i0 * 2 + 1]!,
    );
    if (Math.max(d01, d12, d20) > 0.12) longUvJumpCount++;
  }

  const origSpanU = totalFaceUvSamples > 0 ? oMaxU - oMinU : 0;
  const origSpanV = totalFaceUvSamples > 0 ? oMaxV - oMinV : 0;
  // Count how many distinct non-adjacent 8x8 UV clusters contain >3% of face vertices
  const majorBins = [...uvGridBins.entries()].filter(([, c]) => c > totalFaceUvSamples * 0.03);
  let uvContiguityScore = 1.0;
  if (totalFaceUvSamples === 0) {
    uvContiguityScore = 0;
  } else {
    // Penalize huge bounding spans (e.g., Meshy scatters islands across >0.65 of the atlas)
    if (origSpanU > 0.65 || origSpanV > 0.65) uvContiguityScore -= 0.55;
    if (majorBins.length > 6) uvContiguityScore -= 0.25;
    if (longUvJumpCount > frontFaceTriangleCount * 0.05) uvContiguityScore -= 0.3;
  }

  // Check if body triangles overlap the front-face UV box on original UVs
  let overlappingBodyTris = 0;
  if (totalFaceUvSamples > 0 && origSpanU <= 0.65 && origSpanV <= 0.65) {
    for (let t = 0; t < triCount; t++) {
      if (triRegionFlags[t] !== 0) continue;
      const i0 = finalIdx ? finalIdx.getX(t * 3) : t * 3;
      const u = originalUv[i0 * 2]!;
      const v = originalUv[i0 * 2 + 1]!;
      if (u >= oMinU && u <= oMaxU && v >= oMinV && v <= oMaxV) {
        overlappingBodyTris++;
      }
    }
    if (overlappingBodyTris > 30) {
      uvContiguityScore -= 0.45;
    }
  }
  uvContiguityScore = Math.max(0, Math.min(1, Number(uvContiguityScore.toFixed(2))));
  const isFragmentedOrOverlapping = frontFaceTriangleCount > 20 && uvContiguityScore < 0.65;

  // Build packed non-overlapping Atlas UVs:
  // - Body + back-of-head triangles -> left half U in [0.005 .. 0.475], V unchanged
  // - Front-face triangles -> right half U in [0.53 .. 0.97], V in [0.18 .. 0.82] with 1:1 physical aspect ratio!
  const atlasUv = new Float32Array(finalVertCount * 2);
  const fHalfX = Math.max(
    0.035,
    Math.max(Math.abs(fMaxX - headCenterX), Math.abs(headCenterX - fMinX)),
  );
  const fSpanY = Math.max(0.05, fMaxY - fMinY);
  const faceAspect = (fHalfX * 2) / fSpanY; // typically ~0.72

  // Keep U width = 0.42 inside [0.54..0.96], compute V height so 1 texel in U == 1 texel in V in 3D space!
  const atlasUWidth = 0.42;
  const atlasVHeight = Math.min(
    0.76,
    Math.max(0.42, atlasUWidth / Math.max(0.55, Math.min(1.15, faceAspect))),
  );
  const atlasUCenter = 0.75;
  const atlasVCenter = 0.5;

  for (let i = 0; i < finalVertCount; i++) {
    if (isFaceVertex[i]) {
      const wx = finalWorld[i * 3]!;
      const wy = finalWorld[i * 3 + 1]!;
      const wz = finalWorld[i * 3 + 2]!;

      // Hybrid orthographic + gentle 22% cylindrical projection so center features have zero distortion
      // and cheeks wrap smoothly around the skull without horizontal stretching
      const relX = (wx - headCenterX) / fHalfX; // [-1 .. +1]
      const cylAngle = Math.atan2(
        wx - headCenterX,
        Math.max(0.02, wz - headCenterZ + headD * 0.18),
      );
      const cylNorm = cylAngle / (Math.PI * 0.42);
      const projX = Math.max(-1.02, Math.min(1.02, relX * 0.78 + cylNorm * 0.22));
      const projY = Math.max(-0.02, Math.min(1.02, (wy - fMinY) / fSpanY)); // 0 chin .. 1 top forehead

      // Note: viewing the face from +Z looking toward -Z, character's right cheek is -X (left side of 2D face canvas)
      // and character's left cheek is +X (right side of 2D face canvas), so +X maps to +U seamlessly!
      atlasUv[i * 2] = atlasUCenter + projX * (atlasUWidth * 0.5);
      atlasUv[i * 2 + 1] = atlasVCenter - atlasVHeight * 0.5 + projY * atlasVHeight;
    } else {
      atlasUv[i * 2] = originalUv[i * 2]! * 0.48;
      atlasUv[i * 2 + 1] = originalUv[i * 2 + 1]!;
    }
  }

  const originalFaceUvBounds: UvBounds | null =
    totalFaceUvSamples > 0
      ? {
          minU: Number(oMinU.toFixed(4)),
          maxU: Number(oMaxU.toFixed(4)),
          minV: Number(oMinV.toFixed(4)),
          maxV: Number(oMaxV.toFixed(4)),
        }
      : null;

  const origSpanUClamped = originalFaceUvBounds
    ? Math.max(0.08, Math.min(0.95, originalFaceUvBounds.maxU - originalFaceUvBounds.minU))
    : 0.35;
  const origSpanVClamped = originalFaceUvBounds
    ? Math.max(0.08, Math.min(0.95, (originalFaceUvBounds.maxV - originalFaceUvBounds.minV) * 1.12))
    : 0.35;

  const originalCalibration: UvCalibrationState = originalFaceUvBounds
    ? {
        uvMode: "original",
        u: Number(((originalFaceUvBounds.minU + originalFaceUvBounds.maxU) * 0.5).toFixed(4)),
        v: Number(
          Math.max(
            0.08,
            Math.min(
              0.92,
              (originalFaceUvBounds.minV + originalFaceUvBounds.maxV) * 0.5 +
                origSpanVClamped * 0.06,
            ),
          ).toFixed(4),
        ),
        width: Number(origSpanUClamped.toFixed(4)),
        height: Number(origSpanVClamped.toFixed(4)),
        rotationDeg: 0,
        flipV: false,
      }
    : {
        uvMode: "original",
        u: 0.5,
        v: 0.5,
        width: 0.35,
        height: 0.35,
        rotationDeg: 0,
        flipV: false,
      };

  const atlasCalibration: UvCalibrationState = {
    uvMode: "face-atlas",
    u: atlasUCenter,
    v: atlasVCenter,
    width: Number(atlasUWidth.toFixed(4)),
    height: Number(atlasVHeight.toFixed(4)),
    rotationDeg: 0,
    flipV: false,
  };

  return {
    analysis: {
      headBoneName: headInfo.name,
      headWorldCenter: [
        Number(headCenterX.toFixed(3)),
        Number(headCenterY.toFixed(3)),
        Number(headCenterZ.toFixed(3)),
      ],
      headBboxMin: [Number(minHX.toFixed(3)), Number(minHY.toFixed(3)), Number(minHZ.toFixed(3))],
      headBboxMax: [Number(maxHX.toFixed(3)), Number(maxHY.toFixed(3)), Number(maxHZ.toFixed(3))],
      headVertexCount,
      frontFaceTriangleCount,
      originalFaceUvBounds,
      uvContiguityScore,
      isFragmentedOrOverlapping,
      recommendedUvMode: isFragmentedOrOverlapping ? "face-atlas" : "original",
      originalCalibration,
      atlasCalibration,
    },
    originalUv,
    atlasUv,
    triangleRegionFlags: triRegionFlags,
  };
}

/** Switches the primary mesh geometry UVs instantaneously between "face-atlas" and "original" modes. */
export function applyUvMappingMode(handle: InspectedModelHandle, mode: UvMappingMode): void {
  if (!handle.primaryMesh) return;
  const uvAttr = handle.primaryMesh.geometry.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uvAttr) return;
  const src = mode === "face-atlas" ? handle.atlasUv : handle.originalUv;
  if (!src || src.length !== uvAttr.array.length) return;
  (uvAttr.array as Float32Array).set(src);
  uvAttr.needsUpdate = true;
  handle.activeUvMode = mode;
}

/**
 * Loads any Mixamo/humanoid .glb, .gltf, .fbx, or .vrm model, inspects its meshes, bones,
 * bounding box, and UV topology, prepares dual UV buffers + baked base skin canvases, and
 * normalizes materials for clean PBR studio rendering + 2048x2048 CanvasTexture compositing.
 */
export async function loadAndInspectModel(
  url: string,
  ext: string,
  name: string,
  fallbackUrl?: string,
): Promise<InspectedModelHandle> {
  const loaded = await loadCharacterModel(url, ext, name, fallbackUrl);
  const root = loaded.object;
  root.updateMatrixWorld(true);

  const skinDetect = detectSkinMaterials(root);
  const allMeshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      allMeshes.push(m);
    }
  });

  // Identify primary skin/face mesh: prefer SkinnedMesh with most head-weighted vertices or skin material match
  let primaryMesh: THREE.Mesh | null = null;
  let bestScore = -1;
  for (const m of allMeshes) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const hasSkinMat = mats.some((mat, idx) => {
      const id = mat?.name?.trim() || `${m.name || "mesh"}#${idx}`;
      return shouldTintMaterial(id, skinDetect.all, skinDetect.targets);
    });
    const vertCount = m.geometry.attributes.position?.count ?? 0;
    const skinned = (m as THREE.SkinnedMesh).isSkinnedMesh ? (m as THREE.SkinnedMesh) : null;
    let headWeightScore = 0;
    if (skinned) {
      const hi = findHeadBoneIndex(skinned);
      const si = m.geometry.attributes.skinIndex;
      const sw = m.geometry.attributes.skinWeight;
      if (hi.index >= 0 && si && sw) {
        const stride = Math.max(1, Math.floor(vertCount / 500));
        for (let i = 0; i < vertCount; i += stride) {
          for (let k = 0; k < 4; k++) {
            if (getSkinComponent(si, i, k) === hi.index && getSkinComponent(sw, i, k) > 0.35) {
              headWeightScore++;
              break;
            }
          }
        }
      }
    }
    const score = headWeightScore * 1000 + (hasSkinMat ? 50000 : 0) + vertCount * 0.01;
    if (score > bestScore) {
      bestScore = score;
      primaryMesh = m;
    }
  }

  // Capture original base skin image & normalize materials BEFORE UV analysis
  let originalSkinImage: CanvasImageSource | null = null;
  let originalSkinColorHex = "#e8c0a6";
  let originalFlipY = true;
  const skinMaterials: THREE.MeshStandardMaterial[] = [];
  const isNativeVrm = loaded.type === "vrm";

  for (const m of allMeshes) {
    m.castShadow = true;
    m.receiveShadow = true;
    const isPrimary = m === primaryMesh;
    const srcMats = Array.isArray(m.material) ? m.material : [m.material];
    const nextMats = srcMats.map((rawMat, idx) => {
      const src = rawMat as THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
      const matId = src?.name?.trim() || `${m.name || "mesh"}#${idx}`;
      const isSkin = isPrimary || shouldTintMaterial(matId, skinDetect.all, skinDetect.targets);
      const map = src?.map ?? null;
      const isNativeMToon = Boolean(
        (rawMat as { isMToonMaterial?: boolean })?.isMToonMaterial ||
        rawMat?.type === "MToonMaterial",
      );

      if (isPrimary && !originalSkinImage && map?.image) {
        originalSkinImage = map.image as CanvasImageSource;
        originalFlipY = map.flipY !== false;
      }
      if (isPrimary && src?.color) {
        const hex = `#${src.color.getHexString()}`;
        // Meshy FBX exports DiffuseColor = #000000 when a diffuse map is present; ignore black fallback
        if (hex !== "#000000") {
          originalSkinColorHex = hex;
        }
      }

      if (isNativeVrm && isNativeMToon) {
        return rawMat;
      }

      const stdMat = new THREE.MeshStandardMaterial({
        name: src?.name || matId,
        // Critical: white multiplier whenever a texture map drives albedo (prevents Meshy FBX #000000 black render)
        color:
          isSkin || map
            ? new THREE.Color(0xffffff)
            : src?.color
              ? src.color.clone()
              : new THREE.Color(0x9ca3af),
        map: map ?? null,
        roughness: isSkin ? 0.68 : 0.45,
        metalness: isSkin ? 0.02 : 0.18,
      });

      if (!isNativeVrm && isSkin && isPrimary) {
        skinMaterials.push(stdMat);
      }
      return stdMat;
    });
    m.material = Array.isArray(m.material) ? nextMats : nextMats[0]!;
  }

  // Prepare face UV analysis & dual UV buffers on primary mesh
  let analysis: FaceUvAnalysis;
  let originalUv: Float32Array | null = null;
  let atlasUv: Float32Array | null = null;
  let triangleRegionFlags: Uint8Array | null = null;

  if (primaryMesh && !isNativeVrm) {
    const prep = analyzeAndPrepareFaceUvs(primaryMesh, root);
    analysis = prep.analysis;
    originalUv = prep.originalUv;
    atlasUv = prep.atlasUv;
    triangleRegionFlags = prep.triangleRegionFlags;

    // Install smooth vertex `aFaceMask` + gently soften facial normals toward head ellipsoid for anime MToon look
    root.updateMatrixWorld(true);
    const geo = primaryMesh.geometry;
    const pos = geo.attributes.position;
    const normAttr = geo.attributes.normal;
    if (pos && pos.count > 0) {
      const faceMask = new Float32Array(pos.count);
      const hc = analysis.headWorldCenter;
      const hx = Math.max(0.05, (analysis.headBboxMax[0] - analysis.headBboxMin[0]) * 0.5);
      const hy = Math.max(0.05, (analysis.headBboxMax[1] - analysis.headBboxMin[1]) * 0.5);
      const hz = Math.max(0.05, (analysis.headBboxMax[2] - analysis.headBboxMin[2]) * 0.5);
      const vTmp = new THREE.Vector3();
      const sphereN = new THREE.Vector3();
      const curN = new THREE.Vector3();
      const normalMat = new THREE.Matrix3().getNormalMatrix(primaryMesh.matrixWorld);
      const invNormalMat = normalMat.clone().invert();

      for (let i = 0; i < pos.count; i++) {
        vTmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(primaryMesh.matrixWorld);
        const ny = (vTmp.y - hc[1]) / hy;
        const nz = (vTmp.z - hc[2]) / hz;
        const nx = Math.abs(vTmp.x - hc[0]) / hx;
        // Front facial mask weighted cleanly to front skull above neck transition
        if (ny > -0.92 && ny < 1.15 && nx < 1.15 && nz > -0.35) {
          const yF = Math.max(0, Math.min(1, (ny + 0.9) / 0.45));
          const zF = Math.max(0, Math.min(1, (nz + 0.25) / 0.55));
          const xF = 1 - Math.max(0, Math.min(1, (nx - 0.72) / 0.42));
          const m = yF * zF * xF;
          faceMask[i] = m;
          if (normAttr && m > 0.05) {
            sphereN
              .set((vTmp.x - hc[0]) / hx, (vTmp.y - hc[1]) / hy, (vTmp.z - hc[2]) / hz)
              .normalize();
            curN
              .set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i))
              .applyMatrix3(normalMat)
              .normalize();
            curN.lerp(sphereN, m * 0.58).normalize();
            curN.applyMatrix3(invNormalMat).normalize();
            normAttr.setXYZ(i, curN.x, curN.y, curN.z);
          }
        }
      }
      if (normAttr) normAttr.needsUpdate = true;
      geo.setAttribute("aFaceMask", new THREE.BufferAttribute(faceMask, 1));
    }
  } else if (primaryMesh) {
    const prep = analyzeAndPrepareFaceUvs(primaryMesh, root);
    analysis = prep.analysis;
    originalUv = prep.originalUv;
    atlasUv = prep.atlasUv;
    triangleRegionFlags = prep.triangleRegionFlags;
  } else {
    analysis = {
      headBoneName: null,
      headWorldCenter: [0, 1.6, 0],
      headBboxMin: [-0.09, 1.5, -0.1],
      headBboxMax: [0.09, 1.8, 0.1],
      headVertexCount: 0,
      frontFaceTriangleCount: 0,
      originalFaceUvBounds: null,
      uvContiguityScore: 0,
      isFragmentedOrOverlapping: false,
      recommendedUvMode: "original",
      originalCalibration: {
        uvMode: "original",
        u: 0.5,
        v: 0.5,
        width: 0.4,
        height: 0.4,
        rotationDeg: 0,
        flipV: false,
      },
      atlasCalibration: {
        uvMode: "face-atlas",
        u: 0.75,
        v: 0.5,
        width: 0.42,
        height: 0.6,
        rotationDeg: 0,
        flipV: false,
      },
    };
  }

  // Pre-bake base skin canvases for both UV modes
  let bakedOriginalBaseCanvas: HTMLCanvasElement | null = null;
  let bakedAtlasBaseCanvas: HTMLCanvasElement | null = null;
  if (primaryMesh && originalUv && atlasUv && triangleRegionFlags) {
    const baked = buildBakedBaseCanvases(
      originalSkinImage,
      originalSkinColorHex,
      originalUv,
      atlasUv,
      primaryMesh.geometry,
      triangleRegionFlags,
      originalFlipY,
    );
    bakedOriginalBaseCanvas = baked.originalCanvas;
    bakedAtlasBaseCanvas = baked.atlasCanvas;
  }

  // Collect full diagnostics after seam preparation
  let totalVertices = 0;
  let totalTriangles = 0;
  let globalMinU = Infinity;
  let globalMaxU = -Infinity;
  let globalMinV = Infinity;
  let globalMaxV = -Infinity;
  let hasAnyUV = false;

  const meshDiagnostics: MeshDiagnostic[] = allMeshes.map((m) => {
    const g = m.geometry;
    const vCount = g.attributes.position?.count ?? 0;
    const tCount = Math.floor((g.index ? g.index.count : vCount) / 3);
    totalVertices += vCount;
    totalTriangles += tCount;
    const uvb = computeUvBoundsForGeometry(g);
    if (uvb) {
      hasAnyUV = true;
      if (uvb.minU < globalMinU) globalMinU = uvb.minU;
      if (uvb.maxU > globalMaxU) globalMaxU = uvb.maxU;
      if (uvb.minV < globalMinV) globalMinV = uvb.minV;
      if (uvb.maxV > globalMaxV) globalMaxV = uvb.maxV;
    }

    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const textures: MeshTextureInfo[] = mats.map((mat) => {
      const mm = mat as THREE.MeshStandardMaterial;
      const dims = getSourceImageDimensions(mm.map?.image as CanvasImageSource | null);
      return {
        materialName: mm.name || "Unnamed",
        materialType: mm.type,
        hasDiffuseMap: !!mm.map,
        width: dims.width || null,
        height: dims.height || null,
        flipY: mm.map ? mm.map.flipY : null,
        baseColorHex: `#${mm.color.getHexString()}`,
      };
    });

    return {
      name: m.name || "Mesh",
      isSkinned: !!(m as THREE.SkinnedMesh).isSkinnedMesh,
      vertexCount: vCount,
      triangleCount: tCount,
      hasUV: !!uvb,
      uvBounds: uvb,
      morphTargetNames: m.morphTargetDictionary ? Object.keys(m.morphTargetDictionary) : [],
      textures,
      isPrimarySkinMesh: m === primaryMesh,
    };
  });

  const { tree: boneTree, names: boneNames, mapped: mixamoMappedCount } = buildBoneTree(root);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());

  const diagnostics: ModelDiagnostics = {
    modelName: name,
    format: loaded.type.toUpperCase(),
    totalVertices,
    totalTriangles,
    meshCount: allMeshes.length,
    meshes: meshDiagnostics,
    boneCount: boneNames.length,
    mixamoMappedCount,
    boneNames,
    boneTree,
    boundingBox: {
      width: Number(size.x.toFixed(3)),
      height: Number(size.y.toFixed(3)),
      depth: Number(size.z.toFixed(3)),
      min: [
        Number(box.min.x.toFixed(3)),
        Number(box.min.y.toFixed(3)),
        Number(box.min.z.toFixed(3)),
      ],
      max: [
        Number(box.max.x.toFixed(3)),
        Number(box.max.y.toFixed(3)),
        Number(box.max.z.toFixed(3)),
      ],
    },
    uvBounds: hasAnyUV
      ? {
          minU: Number(globalMinU.toFixed(4)),
          maxU: Number(globalMaxU.toFixed(4)),
          minV: Number(globalMinV.toFixed(4)),
          maxV: Number(globalMaxV.toFixed(4)),
        }
      : null,
    faceUvAnalysis: analysis,
  };

  const handle: InspectedModelHandle = {
    loaded,
    root,
    primaryMesh,
    skinMaterials,
    isNativeVrm,
    originalSkinImage,
    originalSkinColorHex,
    originalFlipY,
    originalUv,
    atlasUv,
    triangleRegionFlags,
    bakedAtlasBaseCanvas,
    bakedOriginalBaseCanvas,
    activeUvMode: isNativeVrm ? "original" : analysis.recommendedUvMode,
    diagnostics,
  };

  // Apply the recommended UV mode immediately so fragmented AI models look sharp on frame 1
  if (!isNativeVrm) {
    applyUvMappingMode(handle, analysis.recommendedUvMode);
  }

  return handle;
}

/**
 * Draws the 2D UV Layout Preview with:
 * - Optional composited 2048x2048 texture underlay
 * - Subtle body wireframe + amber head wireframe + glowing cyan Front-Face UV highlight
 * - Interactive Calibrated UV Face-Region bounding box with rotation, centerline, and top notch
 */
export function renderUvWireframePreview(
  canvas: HTMLCanvasElement,
  handle: InspectedModelHandle | null,
  uvCalibration: UvCalibrationState,
  compositedCanvas: HTMLCanvasElement | null,
  options?: { showTexture?: boolean; showWireframe?: boolean; highlightFrontFace?: boolean },
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const showTexture = options?.showTexture ?? true;
  const showWireframe = options?.showWireframe ?? true;
  const highlightFrontFace = options?.highlightFrontFace ?? true;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0b0e14";
  ctx.fillRect(0, 0, w, h);

  // Subtle checkerboard grid
  const step = Math.max(16, Math.round(w / 16));
  ctx.fillStyle = "#121722";
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if ((x / step + y / step) % 2 === 0) {
        ctx.fillRect(x, y, step, step);
      }
    }
  }

  // Texture underlay
  if (showTexture && compositedCanvas) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(compositedCanvas, 0, 0, w, h);
    ctx.restore();
  }

  // Divider line in Face-Atlas mode showing Body [left] vs Dedicated Face Island [right]
  if (uvCalibration.uvMode === "face-atlas") {
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.stroke();
    ctx.font = "600 10px ui-monospace, SFMono-Regular, monospace";
    ctx.fillStyle = "rgba(148, 163, 184, 0.78)";
    ctx.fillText("BODY UVs", 8, 14);
    ctx.fillStyle = "rgba(34, 211, 238, 0.9)";
    ctx.fillText("FACE ATLAS ISLAND", w * 0.5 + 8, 14);
    ctx.restore();
  }

  // UV Wireframe + Front-Face Highlight
  if (showWireframe && handle?.primaryMesh) {
    const geo = handle.primaryMesh.geometry;
    const uv = geo.attributes.uv;
    const idx = geo.index;
    const flags = handle.triangleRegionFlags;
    if (uv) {
      const triCount = Math.floor((idx ? idx.count : uv.count) / 3);
      const bodyStride = triCount > 24000 ? 4 : triCount > 10000 ? 2 : 1;
      const flipY = handle.originalFlipY;
      const toY = (v: number) => (flipY ? 1 - v : v) * h;

      // Pass 1: Body triangles (faint)
      ctx.strokeStyle = "rgba(226, 232, 240, 0.14)";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let t = 0; t < triCount; t += bodyStride) {
        if (flags && flags[t] !== 0) continue;
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        ctx.moveTo(uv.getX(i0) * w, toY(uv.getY(i0)));
        ctx.lineTo(uv.getX(i1) * w, toY(uv.getY(i1)));
        ctx.lineTo(uv.getX(i2) * w, toY(uv.getY(i2)));
        ctx.closePath();
      }
      ctx.stroke();

      if (highlightFrontFace && flags) {
        // Pass 2: Non-front head triangles (amber)
        ctx.strokeStyle = "rgba(251, 191, 36, 0.25)";
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        for (let t = 0; t < triCount; t++) {
          if (flags[t] !== 2) continue;
          const i0 = idx ? idx.getX(t * 3) : t * 3;
          const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          ctx.moveTo(uv.getX(i0) * w, toY(uv.getY(i0)));
          ctx.lineTo(uv.getX(i1) * w, toY(uv.getY(i1)));
          ctx.lineTo(uv.getX(i2) * w, toY(uv.getY(i2)));
          ctx.closePath();
        }
        ctx.stroke();

        // Pass 3: Front-face triangles (bright cyan!)
        ctx.strokeStyle = "rgba(34, 211, 238, 0.62)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let t = 0; t < triCount; t++) {
          if (flags[t] !== 1) continue;
          const i0 = idx ? idx.getX(t * 3) : t * 3;
          const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          ctx.moveTo(uv.getX(i0) * w, toY(uv.getY(i0)));
          ctx.lineTo(uv.getX(i1) * w, toY(uv.getY(i1)));
          ctx.lineTo(uv.getX(i2) * w, toY(uv.getY(i2)));
          ctx.closePath();
        }
        ctx.stroke();
      }
    }
  }

  // Calibrated UV Face-Region Overlay Box
  const flipY = handle?.originalFlipY ?? true;
  const cx = uvCalibration.u * w;
  const cy = (flipY ? 1 - uvCalibration.v : uvCalibration.v) * h;
  const rw = uvCalibration.width * w;
  const rh = uvCalibration.height * h;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((uvCalibration.rotationDeg * Math.PI) / 180);

  // Outer frame
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);

  // Face symmetry centerline
  ctx.strokeStyle = "rgba(52, 211, 153, 0.65)";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, -rh / 2);
  ctx.lineTo(0, rh / 2);
  ctx.stroke();

  // Eye-line guide (y = 0.495)
  const eyeLocalY = (uvCalibration.flipV ? 0.5 - 0.495 : 0.495 - 0.5) * rh;
  ctx.strokeStyle = "rgba(250, 204, 21, 0.45)";
  ctx.beginPath();
  ctx.moveTo(-rw / 2, eyeLocalY);
  ctx.lineTo(rw / 2, eyeLocalY);
  ctx.stroke();

  // Top direction indicator ("TOP")
  const topY = uvCalibration.flipV ? rh / 2 + 12 : -rh / 2 - 6;
  ctx.setLineDash([]);
  ctx.fillStyle = "#34d399";
  ctx.font = "700 10px ui-monospace, SFMono-Regular, monospace";
  ctx.textAlign = "center";
  ctx.fillText(uvCalibration.flipV ? "TOP (FLIP V)" : "FACE TOP", 0, topY);

  ctx.restore();
}
