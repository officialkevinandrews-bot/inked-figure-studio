import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import type { RigAndMorphController } from "./rigAndMorphs";
import type { VrmExportMeta } from "./projectState";

export type ExportFormat = "glb" | "vrm";

export interface ExportCharacterOptions {
  format: ExportFormat;
  fileNameBase: string;
  vrmMeta: VrmExportMeta;
  characterRoot: THREE.Group;
  hairGroup: THREE.Group;
  outfitGroup: THREE.Group;
  accessoryGroup: THREE.Group;
  rigCtrl: RigAndMorphController | null;
  restorePoseAndSync: () => void;
  setShaderModeForExport?: (mode: "studio" | "toon") => void;
  currentShaderMode?: "studio" | "toon";
}

export interface ExportCharacterResult {
  blob: Blob;
  fileName: string;
  format: ExportFormat;
  byteLength: number;
  meshCount: number;
  boneCount: number;
  mappedVrmBones: number;
  warnings: string[];
  caveats: string[];
}

export interface GlbHeaderInspection {
  magic: number;
  version: number;
  byteLength: number;
  jsonChunkLength: number;
  hasVrmExtension: boolean;
  vrmTitle?: string;
  vrmBoneCount: number;
  meshCount: number;
  nodeCount: number;
}

const CANONICAL_TO_VRM_BONE: Record<string, string> = {
  Hips: "hips",
  Spine: "spine",
  Spine1: "chest",
  Spine2: "upperChest",
  Neck: "neck",
  Head: "head",
  LeftShoulder: "leftShoulder",
  LeftArm: "leftUpperArm",
  LeftForeArm: "leftLowerArm",
  LeftHand: "leftHand",
  RightShoulder: "rightShoulder",
  RightArm: "rightUpperArm",
  RightForeArm: "rightLowerArm",
  RightHand: "rightHand",
  LeftUpLeg: "leftUpperLeg",
  LeftLeg: "leftLowerLeg",
  LeftFoot: "leftFoot",
  LeftToeBase: "leftToes",
  RightUpLeg: "rightUpperLeg",
  RightLeg: "rightLowerLeg",
  RightFoot: "rightFoot",
  RightToeBase: "rightToes",
};

function sanitizeBaseName(name: string): string {
  const clean = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean || "character-3d";
}

function normalizeCanonicalFromRawBoneName(rawName: string): string {
  const noPrefix = rawName.replace(/^mixamorig\d*:?/i, "").replace(/^\w+:/, "");
  return noPrefix;
}

export function buildVrmExtensionPayload(
  gltfJson: Record<string, unknown>,
  vrmMeta: VrmExportMeta,
): { payload: Record<string, unknown>; mappedBoneCount: number } {
  const nodes = Array.isArray(gltfJson.nodes) ? (gltfJson.nodes as Array<{ name?: string }>) : [];

  const humanBones: Array<{ bone: string; node: number; useDefaultValues: boolean }> = [];
  const usedVrmBones = new Set<string>();
  let headNodeIndex = 0;

  nodes.forEach((node, index) => {
    if (!node?.name) return;
    const canonical = normalizeCanonicalFromRawBoneName(node.name);
    const vrmBone = CANONICAL_TO_VRM_BONE[canonical];
    if (!vrmBone || usedVrmBones.has(vrmBone)) return;
    usedVrmBones.add(vrmBone);
    humanBones.push({
      bone: vrmBone,
      node: index,
      useDefaultValues: true,
    });
    if (vrmBone === "head") headNodeIndex = index;
  });

  const materials = Array.isArray(gltfJson.materials)
    ? (gltfJson.materials as Array<{ name?: string }>)
    : [];

  const materialProperties = materials.map((m, idx) => ({
    name: m?.name || `Material_${idx}`,
    shader: "VRM_USE_GLTFSHADER",
    renderQueue: 2000,
    floatProperties: {},
    vectorProperties: {},
    textureProperties: {},
    keywordMap: {},
    tagMap: {},
  }));

  const licenseMap: Record<VrmExportMeta["licenseName"], string> = {
    CC0: "CC0",
    "CC-BY": "CC_BY",
    Personal: "Redistribution_Prohibited",
    Other: "Other",
  };

  const payload: Record<string, unknown> = {
    exporterVersion: "InkedFigureStudio-Phase3-VRM0",
    specVersion: "0.0",
    meta: {
      title: vrmMeta.title || "Untitled Character",
      version: vrmMeta.version || "1.0",
      author: vrmMeta.author || "Inked Figure Studio",
      contactInformation: "",
      reference: "",
      allowedUserName: "Everyone",
      violentUssageName: "Disallow",
      sexualUssageName: "Disallow",
      commercialUssageName: vrmMeta.licenseName === "Personal" ? "Disallow" : "Allow",
      licenseName: licenseMap[vrmMeta.licenseName] ?? "CC_BY",
    },
    humanoid: {
      humanBones,
      armStretch: 0.05,
      legStretch: 0.05,
      upperArmTwist: 0.5,
      lowerArmTwist: 0.5,
      upperLegTwist: 0.5,
      lowerLegTwist: 0.5,
      feetSpacing: 0,
      hasTranslationDoF: false,
    },
    firstPerson: {
      firstPersonBone: headNodeIndex,
      firstPersonBoneOffset: { x: 0, y: 0.06, z: 0 },
      meshAnnotations: [],
      lookAtTypeName: "Bone",
    },
    blendShapeMaster: {
      blendShapeGroups: [],
    },
    secondaryAnimation: {
      boneGroups: [],
      colliderGroups: [],
    },
    materialProperties,
  };

  return { payload, mappedBoneCount: humanBones.length };
}

/**
 * Rewrites a valid GLB 2.0 binary buffer to embed a compliant VRM 0.0 extension chunk
 * while keeping the trailing binary geometry/image chunk intact.
 */
export function injectVrmExtensionIntoGlb(
  glbBuffer: ArrayBuffer,
  vrmMeta: VrmExportMeta,
): { buffer: ArrayBuffer; mappedVrmBones: number } {
  const view = new DataView(glbBuffer);
  if (glbBuffer.byteLength < 20) {
    throw new Error("GLB buffer is too small to contain header & JSON chunk.");
  }
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) {
    throw new Error("Invalid GLB magic header.");
  }

  const jsonChunkLen = view.getUint32(12, true);
  const jsonChunkType = view.getUint32(16, true);
  if (jsonChunkType !== 0x4e4f534a) {
    throw new Error("First GLB chunk is not JSON.");
  }

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const jsonBytes = new Uint8Array(glbBuffer, 20, jsonChunkLen);
  const gltfJson = JSON.parse(decoder.decode(jsonBytes)) as Record<string, unknown>;

  const { payload, mappedBoneCount } = buildVrmExtensionPayload(gltfJson, vrmMeta);
  const existingExts = (gltfJson.extensions ?? {}) as Record<string, unknown>;
  const existingUsed = Array.isArray(gltfJson.extensionsUsed)
    ? (gltfJson.extensionsUsed as string[])
    : [];

  if (!existingUsed.includes("VRM")) {
    existingUsed.push("VRM");
  }
  gltfJson.extensionsUsed = existingUsed;
  gltfJson.extensions = {
    ...existingExts,
    VRM: payload,
  };

  const rawUpdatedJson = encoder.encode(JSON.stringify(gltfJson));
  const paddedJsonLen = Math.ceil(rawUpdatedJson.byteLength / 4) * 4;
  const binChunkOffset = 20 + jsonChunkLen;
  const remainingBinLen = Math.max(0, glbBuffer.byteLength - binChunkOffset);
  const totalByteLength = 20 + paddedJsonLen + remainingBinLen;

  const outBuffer = new ArrayBuffer(totalByteLength);
  const outBytes = new Uint8Array(outBuffer);
  const outView = new DataView(outBuffer);

  // Header
  outView.setUint32(0, 0x46546c67, true); // 'glTF'
  outView.setUint32(4, 2, true); // version 2
  outView.setUint32(8, totalByteLength, true);

  // JSON chunk header
  outView.setUint32(12, paddedJsonLen, true);
  outView.setUint32(16, 0x4e4f534a, true); // 'JSON'
  outBytes.set(rawUpdatedJson, 20);
  for (let i = rawUpdatedJson.byteLength; i < paddedJsonLen; i++) {
    outBytes[20 + i] = 0x20; // space padding per glTF 2.0 spec
  }

  // Remaining BIN chunk
  if (remainingBinLen > 0) {
    outBytes.set(new Uint8Array(glbBuffer, binChunkOffset, remainingBinLen), 20 + paddedJsonLen);
  }

  return { buffer: outBuffer, mappedVrmBones: mappedBoneCount };
}

/** Reads GLB 2.0 header and JSON summary for diagnostics & automated tests. */
export function inspectGlbBinaryHeader(glbBuffer: ArrayBuffer): GlbHeaderInspection {
  const view = new DataView(glbBuffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const byteLength = view.getUint32(8, true);
  const jsonChunkLength = view.getUint32(12, true);

  const decoder = new TextDecoder();
  const jsonStr = decoder.decode(new Uint8Array(glbBuffer, 20, jsonChunkLength));
  const json = JSON.parse(jsonStr) as Record<string, unknown>;
  const extensions = (json.extensions ?? {}) as Record<string, unknown>;
  const vrm = extensions.VRM as
    | {
        meta?: { title?: string };
        humanoid?: { humanBones?: Array<unknown> };
      }
    | undefined;

  return {
    magic,
    version,
    byteLength,
    jsonChunkLength,
    hasVrmExtension: Boolean(vrm),
    vrmTitle: vrm?.meta?.title,
    vrmBoneCount: Array.isArray(vrm?.humanoid?.humanBones) ? vrm.humanoid.humanBones.length : 0,
    meshCount: Array.isArray(json.meshes) ? json.meshes.length : 0,
    nodeCount: Array.isArray(json.nodes) ? json.nodes.length : 0,
  };
}

/**
 * Exports the complete 3D character (deformed Mixamo rig + baked 2048px skin/face canvas +
 * extruded hair strands + conforming skinned outfits + bone accessories) as `.glb` or `.vrm`.
 */
export async function exportCharacterBinary(
  opts: ExportCharacterOptions,
): Promise<ExportCharacterResult> {
  const exporter = new GLTFExporter();
  const hiddenRestore: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
  const wasToon = opts.currentShaderMode === "toon";
  const caveats: string[] = [];

  const hideTransient = (obj: THREE.Object3D) => {
    hiddenRestore.push({ obj, vis: obj.visible });
    obj.visible = false;
  };

  try {
    // Switch toon materials back to clean glTF PBR StandardMaterials for universal viewer compatibility.
    if (wasToon && opts.setShaderModeForExport) {
      opts.setShaderModeForExport("studio");
    }

    // Optionally reset animated joints back to normalized bind T-pose (recommended for VRM/rigging).
    if (opts.vrmMeta.normalizeToRestPose && opts.rigCtrl) {
      for (const entry of opts.rigCtrl.bonesByCanonical.values()) {
        entry.bone.quaternion.copy(entry.restQuaternion);
      }
      opts.characterRoot.updateMatrixWorld(true);
    }

    // Hide non-export viewport helpers (guides, sculpt cage, handles, culled wireframe preview).
    opts.characterRoot.traverse((obj) => {
      if (
        obj.userData?.isCulledPreview ||
        obj.userData?.isOutlineMesh ||
        obj.userData?.noExport === true
      ) {
        hideTransient(obj);
      }
    });
    opts.hairGroup.traverse((obj) => {
      const role = obj.userData?.hairRole;
      if (
        obj.userData?.noExport === true ||
        obj instanceof THREE.Line ||
        role === "guide-visual" ||
        role === "sculpt-cage" ||
        role === "sculpt-handle" ||
        role === "guide-point"
      ) {
        hideTransient(obj);
      }
    });

    const targets: THREE.Object3D[] = [opts.characterRoot];
    if (opts.hairGroup.children.length > 0) targets.push(opts.hairGroup);
    if (opts.outfitGroup.children.length > 0) targets.push(opts.outfitGroup);
    if (opts.accessoryGroup.children.length > 0) targets.push(opts.accessoryGroup);

    const parsed = await exporter.parseAsync(targets, {
      binary: true,
      onlyVisible: true,
      embedImages: true,
    });

    if (!(parsed instanceof ArrayBuffer)) {
      throw new Error("GLTFExporter did not return a binary ArrayBuffer.");
    }

    let finalBuffer = parsed;
    let mappedVrmBones = 0;

    if (opts.format === "vrm") {
      const injected = injectVrmExtensionIntoGlb(parsed, opts.vrmMeta);
      finalBuffer = injected.buffer;
      mappedVrmBones = injected.mappedVrmBones;
      caveats.push(
        "Exported as VRM 0.0-annotated binary glTF with humanoid bone mapping and embedded baked PBR textures.",
        "In-app toon outlines and custom hair spring physics do not auto-convert into VRM MToon/SpringBone colliders.",
      );
    } else {
      caveats.push(
        "Exported as standard binary glTF (.glb) with baked 2048px skin/face decals, hair textures, outfits, and accessories.",
      );
    }

    const stats = inspectGlbBinaryHeader(finalBuffer);
    const ext = opts.format === "vrm" ? "vrm" : "glb";
    const fileName = `${sanitizeBaseName(opts.fileNameBase)}.${ext}`;
    const mime = opts.format === "vrm" ? "model/gltf-binary" : "model/gltf-binary";

    return {
      blob: new Blob([finalBuffer], { type: mime }),
      fileName,
      format: opts.format,
      byteLength: finalBuffer.byteLength,
      meshCount: stats.meshCount,
      boneCount: opts.rigCtrl?.bonesByCanonical.size ?? 0,
      mappedVrmBones,
      warnings:
        opts.format === "vrm" && mappedVrmBones < 10
          ? ["Fewer than 10 standard VRM bones detected on base rig."]
          : [],
      caveats,
    };
  } finally {
    for (const item of hiddenRestore) {
      item.obj.visible = item.vis;
    }
    if (wasToon && opts.setShaderModeForExport) {
      opts.setShaderModeForExport("toon");
    }
    opts.restorePoseAndSync();
  }
}
