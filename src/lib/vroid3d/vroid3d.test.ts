import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  applyExpressionPresetToDecals,
  createDefaultBodySliders,
  createDefaultDecals,
  createDefaultProjectState,
  hexToRgb,
  rgbToHex,
  type DecalCategory,
  type ExpressionPresetId,
} from "./projectState";
import {
  computeDecalPlacements,
  applyFacialAnimOverridesToDecals,
  presetsForCategory,
} from "./faceDecalCompositor";
import {
  applyBodySliders,
  applyFaceMorphs,
  applyHeadTestRotation,
  createRigAndMorphController,
  PROCEDURAL_MORPH_KEYS,
} from "./rigAndMorphs";
import { analyzeAndPrepareFaceUvs } from "./modelInspector";
import {
  buildSculptingCageGroup,
  computeHeadScalpFrame,
  createDefaultHairGuides,
  createFittedScalpCapGeometry,
  DEFAULT_SCULPTING_CAGE,
  evaluateGuideSurfacePoint,
  evaluateSculptingCagePoint,
  getParameterizedGuideSpinePoints,
  projectPointOutsideScalp,
  solveGuideControlPointForTarget,
  syncHairGroupToHead,
} from "./hairGuides";
import {
  buildStrandGeometry,
  convertProceduralToEditableStrands,
  DEFAULT_PROCEDURAL_HAIR_PARAMS,
  generateProceduralStrandsForGuide,
  insertStrandControlPoint,
  refineDrawnStrokeToStrand,
  removeStrandControlPoint,
  smoothStrandPoints,
  type HairCrossSection,
} from "./hairSplineEngine";
import {
  ANIME_HAIR_COLOR_PRESETS,
  DEFAULT_HAIR_CALIBRATION,
  hslToRgb,
  parseHexToRgb,
  rgbToHexString,
  rgbToHsl,
} from "./hairMaterials";
import { computeHeadTestRotation, DEFAULT_HAIR_PHYSICS, HairPhysicsSimulator } from "./hairPhysics";
import {
  applyHairPartPreset,
  applyHairPresetToState,
  BUILTIN_HAIR_PRESETS,
  cloneHairProjectState,
  createUserPresetFromState,
  deleteSavedHairPreset,
  exportHairPresetJson,
  HAIR_PART_PRESETS,
  parseHairPresetJson,
  renameSavedHairPreset,
} from "./hairPresets";
import {
  applyMeshCulling,
  computeEffectiveHiddenRegions,
  createDefaultMeshCullingState,
  createMeshCullingController,
  disposeMeshCullingController,
} from "./meshCulling";
import {
  applyOutfitStarterSet,
  buildOutfitGroupMeshes,
  BUILTIN_OUTFIT_SETS,
  createEquippedOutfitItem,
  getAutoHiddenRegionsForOutfits,
} from "./outfitSystem";
import {
  buildAccessoryGroupObjects,
  createAccessoryFromCatalog,
  syncAccessoriesToBones,
} from "./accessorySystem";
import {
  createCelGradientTexture,
  DEFAULT_RENDERING_SETTINGS,
  ToonShaderController,
} from "./toonShader";
import {
  createDefaultAnimationState,
  evaluateFacialMotion,
  evaluatePoseAndAnimation,
} from "./animationPreview";
import {
  cloneCharacterProjectState,
  parseCharacterProjectJson,
  serializeCharacterProjectJson,
} from "./projectIo";
import { inspectGlbBinaryHeader, injectVrmExtensionIntoGlb } from "./exporter";

/** Builds a synthetic Mixamo-rigged humanoid SkinnedMesh for deterministic unit testing. */
function buildSyntheticMixamoCharacter(fragmentedFaceUvs = false) {
  const root = new THREE.Group();
  root.name = "SyntheticHumanoid";

  const makeBone = (name: string, parent: THREE.Object3D, pos: [number, number, number]) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(pos[0], pos[1], pos[2]);
    parent.add(b);
    return b;
  };

  const hips = makeBone("mixamorigHips", root, [0, 0.95, 0]);
  const spine = makeBone("mixamorigSpine", hips, [0, 0.12, 0]);
  const spine1 = makeBone("mixamorigSpine1", spine, [0, 0.15, 0]);
  const spine2 = makeBone("mixamorigSpine2", spine1, [0, 0.16, 0]);
  const neck = makeBone("mixamorigNeck", spine2, [0, 0.14, 0]);
  const head = makeBone("mixamorigHead", neck, [0, 0.08, 0]);

  const lShoulder = makeBone("mixamorigLeftShoulder", spine2, [0.06, 0.1, 0]);
  const lArm = makeBone("mixamorigLeftArm", lShoulder, [0.12, 0, 0]);
  const lForeArm = makeBone("mixamorigLeftForeArm", lArm, [0, -0.28, 0]);
  const lHand = makeBone("mixamorigLeftHand", lForeArm, [0, -0.26, 0]);

  const rShoulder = makeBone("mixamorigRightShoulder", spine2, [-0.06, 0.1, 0]);
  const rArm = makeBone("mixamorigRightArm", rShoulder, [-0.12, 0, 0]);
  const rForeArm = makeBone("mixamorigRightForeArm", rArm, [0, -0.28, 0]);
  const rHand = makeBone("mixamorigRightHand", rForeArm, [0, -0.26, 0]);

  const lUpLeg = makeBone("mixamorigLeftUpLeg", hips, [0.1, -0.05, 0]);
  const lLeg = makeBone("mixamorigLeftLeg", lUpLeg, [0, -0.42, 0]);
  const lFoot = makeBone("mixamorigLeftFoot", lLeg, [0, -0.43, 0]);

  const rUpLeg = makeBone("mixamorigRightUpLeg", hips, [-0.1, -0.05, 0]);
  const rLeg = makeBone("mixamorigRightLeg", rUpLeg, [0, -0.42, 0]);
  const rFoot = makeBone("mixamorigRightFoot", rLeg, [0, -0.43, 0]);

  const bones = [
    hips,
    spine,
    spine1,
    spine2,
    neck,
    head,
    lShoulder,
    lArm,
    lForeArm,
    lHand,
    rShoulder,
    rArm,
    rForeArm,
    rHand,
    lUpLeg,
    lLeg,
    lFoot,
    rUpLeg,
    rLeg,
    rFoot,
  ];
  const headIdx = bones.indexOf(head);
  const hipsIdx = bones.indexOf(hips);

  // Build head sphere (top) + torso box (bottom) merged into a single non-indexed SkinnedMesh
  const headSphere = new THREE.SphereGeometry(0.11, 16, 12).toNonIndexed();
  headSphere.translate(0, 1.69, 0);
  const bodyBox = new THREE.BoxGeometry(0.32, 0.7, 0.2).toNonIndexed();
  bodyBox.translate(0, 0.9, 0);

  const headCount = headSphere.attributes.position.count;
  const bodyCount = bodyBox.attributes.position.count;
  const totalVerts = headCount + bodyCount;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);

  positions.set(headSphere.attributes.position.array as Float32Array, 0);
  positions.set(bodyBox.attributes.position.array as Float32Array, headCount * 3);
  normals.set(headSphere.attributes.normal.array as Float32Array, 0);
  normals.set(bodyBox.attributes.normal.array as Float32Array, headCount * 3);

  const headUvSrc = headSphere.attributes.uv.array as Float32Array;
  const bodyUvSrc = bodyBox.attributes.uv.array as Float32Array;
  for (let i = 0; i < headCount; i++) {
    if (fragmentedFaceUvs) {
      // Simulate fragmented AI UV islands scattered across [0..1]
      const tri = Math.floor(i / 3);
      const islandU = ((tri * 37) % 10) * 0.09;
      const islandV = ((tri * 53) % 10) * 0.09;
      uvs[i * 2] = islandU + headUvSrc[i * 2]! * 0.08;
      uvs[i * 2 + 1] = islandV + headUvSrc[i * 2 + 1]! * 0.08;
    } else {
      // Clean dedicated face UV island in [0.55..0.95] x [0.55..0.95]
      uvs[i * 2] = 0.55 + headUvSrc[i * 2]! * 0.4;
      uvs[i * 2 + 1] = 0.55 + headUvSrc[i * 2 + 1]! * 0.4;
    }
    skinIndices[i * 4] = headIdx;
    skinWeights[i * 4] = 1;
  }

  for (let i = 0; i < bodyCount; i++) {
    const dst = headCount + i;
    uvs[dst * 2] = bodyUvSrc[i * 2]! * 0.4;
    uvs[dst * 2 + 1] = bodyUvSrc[i * 2 + 1]! * 0.4;
    skinIndices[dst * 4] = hipsIdx;
    skinWeights[dst * 4] = 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));

  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
  mesh.name = "BodyMesh";
  const skeleton = new THREE.Skeleton(bones);
  root.updateMatrixWorld(true);
  mesh.bind(skeleton);
  root.add(mesh);

  return {
    root,
    mesh,
    bones: { hips, spine2, neck, head, lArm, lHand, lUpLeg, lFoot },
    headVertCount: headCount,
    bodyVertCount: bodyCount,
  };
}

describe("VRoid3D Phase 1 — projectState", () => {
  it("creates an extensible CharacterProjectState with Phase 1 defaults and Phase 2/3 schema slots", () => {
    const state = createDefaultProjectState({
      key: "builtin:shonen-base",
      name: "Shonen Hero Base",
      url: "/models/shonen_base.fbx",
      ext: "fbx",
      isCustom: false,
    });
    expect(state.version).toBe(1);
    expect(state.bodySliders.height).toBe(1);
    expect(state.faceMorphs.jawWidth).toBe(0);
    expect(state.layers.length).toBeGreaterThanOrEqual(2);
    expect(state.decals.length).toBeGreaterThanOrEqual(6);
    // Phase 2 default Shonen Spiky hair initialized + Phase 3 empty extensible slots preserved
    expect(state.hair.activePresetId).toBe("preset-shonen-spiky");
    expect(state.hair.guides).toHaveLength(4);
    expect(state.outfits.items).toEqual([]);
    expect(state.accessories).toEqual([]);
    expect(state.rendering.shaderMode).toBe("toon");
    expect(state.rendering.stageTheme).toBe("bright-anime");
    expect(state.animation.posePreset).toBe("a-pose");
  });

  it("updates eyes, eyebrows, mouth, and highlights cleanly across all 5 expression presets", () => {
    const base = createDefaultDecals();
    const presets: ExpressionPresetId[] = ["neutral", "happy", "angry", "sad", "surprised"];
    for (const preset of presets) {
      const next = applyExpressionPresetToDecals(base, preset);
      const eye = next.find((d) => d.category === "eyes")!;
      const brow = next.find((d) => d.category === "eyebrows")!;
      const mouth = next.find((d) => d.category === "mouth")!;
      expect(eye.visible).toBe(true);
      expect(brow.visible).toBe(true);
      expect(mouth.visible).toBe(true);
      if (preset === "happy") {
        expect(eye.presetId).toBe("eye-happy-arc");
        expect(mouth.presetId).toBe("mouth-cheerful-grin");
      } else if (preset === "angry") {
        expect(eye.presetId).toBe("eye-fierce-narrow");
        expect(brow.rotation).toBeGreaterThan(0);
      } else if (preset === "surprised") {
        expect(mouth.presetId).toBe("mouth-surprised-o");
      }
    }
  });

  it("converts RGB <-> Hex safely and clamps out-of-range channel values", () => {
    expect(rgbToHex(245, 210, 188)).toBe("#f5d2bc");
    expect(rgbToHex(300, -10, 128)).toBe("#ff0080");
    expect(hexToRgb("#f5d2bc")).toEqual({ r: 245, g: 210, b: 188 });
    expect(hexToRgb("invalid")).toBeNull();
  });
});

describe("VRoid3D Phase 1 — faceDecalCompositor helpers", () => {
  it("computes symmetric mirrored placements across the face centerline when mirrorX is enabled", () => {
    const eye = createDefaultDecals().find((d) => d.category === "eyes")!;
    const mirrored = computeDecalPlacements({
      ...eye,
      x: 0.18,
      y: 0.52,
      scaleX: 1,
      rotation: 10,
      mirrorX: true,
    });
    expect(mirrored).toHaveLength(2);
    expect(mirrored[0]!.nx).toBeCloseTo(0.68, 4);
    expect(mirrored[1]!.nx).toBeCloseTo(0.32, 4);
    expect(mirrored[0]!.scaleX).toBe(1);
    expect(mirrored[1]!.scaleX).toBe(-1);
    expect(mirrored[0]!.rotationRad).toBeCloseTo(-mirrored[1]!.rotationRad, 6);

    const single = computeDecalPlacements({ ...eye, x: 0.5, y: 0.78, mirrorX: false });
    expect(single).toHaveLength(1);
    expect(single[0]!.nx).toBe(0.5);
  });

  it("provides built-in procedural presets for every facial decal category", () => {
    const categories: DecalCategory[] = [
      "eyes",
      "eyebrows",
      "highlights",
      "mouth",
      "nose",
      "blush",
      "marks",
    ];
    for (const cat of categories) {
      expect(presetsForCategory(cat).length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("VRoid3D Phase 1 — rigAndMorphs", () => {
  it("installs procedural head morph targets scoped strictly to head vertices (zero body vertex bleed)", () => {
    const { root, mesh, headVertCount, bodyVertCount } = buildSyntheticMixamoCharacter(false);
    const ctrl = createRigAndMorphController(root, mesh);

    expect(ctrl.installedMorphs).toEqual(PROCEDURAL_MORPH_KEYS);
    expect(mesh.morphTargetDictionary).toBeDefined();
    expect(mesh.morphTargetInfluences?.length).toBe(PROCEDURAL_MORPH_KEYS.length);

    const jawIdx = mesh.morphTargetDictionary!.jawWidth!;
    const jawAttr = mesh.geometry.morphAttributes.position![jawIdx]!;

    let headNonZero = 0;
    for (let i = 0; i < headVertCount; i++) {
      if (
        Math.abs(jawAttr.getX(i)) > 1e-6 ||
        Math.abs(jawAttr.getY(i)) > 1e-6 ||
        Math.abs(jawAttr.getZ(i)) > 1e-6
      ) {
        headNonZero++;
      }
    }
    expect(headNonZero).toBeGreaterThan(20);

    // Every body vertex MUST have exact zero delta
    let maxBodyDelta = 0;
    for (let i = headVertCount; i < headVertCount + bodyVertCount; i++) {
      maxBodyDelta = Math.max(
        maxBodyDelta,
        Math.abs(jawAttr.getX(i)),
        Math.abs(jawAttr.getY(i)),
        Math.abs(jawAttr.getZ(i)),
      );
    }
    expect(maxBodyDelta).toBe(0);

    // Applying morph weights clamps cleanly to [-1, 1]
    applyFaceMorphs(ctrl, {
      jawWidth: 1.5,
      chinPointiness: -2.0,
      cheekFullness: 0.4,
      headWidth: -0.25,
      faceLength: 0.6,
    });
    expect(mesh.morphTargetInfluences![jawIdx]).toBe(1);
    expect(mesh.morphTargetInfluences![mesh.morphTargetDictionary!.chinPointiness!]).toBe(-1);
    expect(mesh.morphTargetInfluences![mesh.morphTargetDictionary!.cheekFullness!]).toBeCloseTo(
      0.4,
      5,
    );
  });

  it("counter-scales hands, feet, and neck cleanly while grounding feet on body proportion changes", () => {
    const { root, mesh, bones } = buildSyntheticMixamoCharacter(false);
    const ctrl = createRigAndMorphController(root, mesh);
    const restFootWorldY = bones.lFoot.getWorldPosition(new THREE.Vector3()).y;

    applyBodySliders(ctrl, {
      ...createDefaultBodySliders(),
      chestScale: 1.25,
      waistWidth: 0.84,
      hipWidth: 1.2,
      shoulderWidth: 1.2,
      armLength: 1.2,
      armThickness: 1.25,
      legLength: 1.18,
      legThickness: 1.2,
      headScale: 1.15,
    });

    root.updateMatrixWorld(true);
    const handWorldScale = new THREE.Vector3();
    bones.lHand.getWorldScale(handWorldScale);
    expect(handWorldScale.x).toBeCloseTo(1, 2);
    expect(handWorldScale.y).toBeCloseTo(1, 2);
    expect(handWorldScale.z).toBeCloseTo(1, 2);

    const footWorldScale = new THREE.Vector3();
    bones.lFoot.getWorldScale(footWorldScale);
    expect(footWorldScale.x).toBeCloseTo(1, 2);
    expect(footWorldScale.y).toBeCloseTo(1, 2);
    expect(footWorldScale.z).toBeCloseTo(1, 2);

    // Feet stay re-anchored to rest world Y (height = 1.0) even after legLength increased to 1.18!
    const nextFootWorldY = bones.lFoot.getWorldPosition(new THREE.Vector3()).y;
    expect(nextFootWorldY).toBeCloseTo(restFootWorldY, 3);

    // Head scales cleanly to 1.15 uniformly without inheriting torso distortion
    const headWorldScale = new THREE.Vector3();
    bones.head.getWorldScale(headWorldScale);
    expect(headWorldScale.x).toBeCloseTo(1.15, 2);
    expect(headWorldScale.y).toBeCloseTo(1.15, 2);
    expect(headWorldScale.z).toBeCloseTo(1.15, 2);

    // Pose orientation on bones must stay intact across body proportion edits
    const spineBone = ctrl.bonesByCanonical.get("Spine")!;
    spineBone.bone.rotation.set(0.25, 0.1, 0);
    applyBodySliders(ctrl, { ...createDefaultBodySliders(), waistWidth: 0.84, hipWidth: 1.2 });
    expect(spineBone.bone.rotation.x).toBeCloseTo(0.25, 4);
    spineBone.bone.rotation.set(0, 0, 0);

    // Reset restores exact bind-pose transforms
    applyBodySliders(ctrl, createDefaultBodySliders());
    root.updateMatrixWorld(true);
    const resetHeadScale = new THREE.Vector3();
    bones.head.getWorldScale(resetHeadScale);
    expect(resetHeadScale.x).toBeCloseTo(1, 5);
  });
});

describe("VRoid3D Phase 1 — modelInspector Face UV auto-detection & Face Atlas", () => {
  it("recommends original UVs for clean dedicated face islands and face-atlas for fragmented AI meshes", () => {
    const clean = buildSyntheticMixamoCharacter(false);
    const cleanRes = analyzeAndPrepareFaceUvs(clean.mesh, clean.root);
    expect(cleanRes.analysis.frontFaceTriangleCount).toBeGreaterThan(20);
    expect(cleanRes.analysis.isFragmentedOrOverlapping).toBe(false);
    expect(cleanRes.analysis.recommendedUvMode).toBe("original");

    const fragmented = buildSyntheticMixamoCharacter(true);
    const fragRes = analyzeAndPrepareFaceUvs(fragmented.mesh, fragmented.root);
    expect(fragRes.analysis.frontFaceTriangleCount).toBeGreaterThan(20);
    expect(fragRes.analysis.isFragmentedOrOverlapping).toBe(true);
    expect(fragRes.analysis.recommendedUvMode).toBe("face-atlas");

    // Verify atlas UVs place body on left half [<=0.48] and front face cleanly on right half [>=0.52]
    expect(fragRes.atlasUv).not.toBeNull();
    expect(fragRes.triangleRegionFlags).not.toBeNull();
    let maxBodyU = 0;
    let minFaceU = 1;
    const triCount = fragRes.triangleRegionFlags!.length;
    for (let t = 0; t < triCount; t++) {
      const flag = fragRes.triangleRegionFlags![t]!;
      const u = fragRes.atlasUv![t * 3 * 2]!;
      if (flag === 0 && u > maxBodyU) maxBodyU = u;
      if (flag === 1 && u < minFaceU) minFaceU = u;
    }
    expect(maxBodyU).toBeLessThanOrEqual(0.49);
    expect(minFaceU).toBeGreaterThanOrEqual(0.52);
  });
});

describe("VRoid3D Phase 2 — hairGuides & head anchoring", () => {
  it("computes scalp anchor frame and tracks head scale/position across rigs cleanly", () => {
    const { root, mesh, bones } = buildSyntheticMixamoCharacter(false);
    const prep = analyzeAndPrepareFaceUvs(mesh, root);
    const fakeDiag = {
      modelName: "Synthetic",
      format: "GLB",
      totalVertices: mesh.geometry.attributes.position.count,
      totalTriangles: 100,
      meshCount: 1,
      meshes: [],
      boneCount: 20,
      mixamoMappedCount: 20,
      boneNames: [],
      boneTree: [],
      boundingBox: {
        width: 0.5,
        height: 1.8,
        depth: 0.3,
        min: [0, 0, 0] as [number, number, number],
        max: [0, 1.8, 0] as [number, number, number],
      },
      uvBounds: null,
      faceUvAnalysis: prep.analysis,
    };

    const frame = computeHeadScalpFrame(fakeDiag, bones.head, root);
    expect(frame.unitRadius).toBeGreaterThan(0.05);
    expect(frame.ellipsoid[0]).toBeGreaterThan(0.6);

    const hairGroup = new THREE.Group();
    syncHairGroupToHead(hairGroup, frame, 0);
    const restY = hairGroup.position.y;
    const restScaleX = hairGroup.scale.x;

    // Head Scale morph / Head test rotation sync
    const rigCtrl = createRigAndMorphController(root, mesh);
    applyHeadTestRotation(
      rigCtrl,
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4),
    );
    syncHairGroupToHead(hairGroup, frame, 1.0);
    expect(hairGroup.scale.x).toBeGreaterThan(restScaleX);
    expect(hairGroup.position.y).toBeCloseTo(restY, 3);
    expect(Math.abs(hairGroup.quaternion.y)).toBeGreaterThan(0.1);
  });

  it("pushes points outside scalp ellipsoid and evaluates guides & scalp cap geometry", () => {
    const ellipsoid: [number, number, number] = [0.9, 1.1, 1.0];
    const inside = new THREE.Vector3(0.1, 0.2, 0.2);
    const pushed = projectPointOutsideScalp(inside, ellipsoid, 0.05);
    const normDist = Math.hypot(
      pushed.x / ellipsoid[0],
      pushed.y / ellipsoid[1],
      pushed.z / ellipsoid[2],
    );
    expect(normDist).toBeGreaterThanOrEqual(1.049);

    const guides = createDefaultHairGuides();
    const backGuide = guides.find((g) => g.group === "back")!;
    const midBack = evaluateGuideSurfacePoint(backGuide, 0.5, 0.6, ellipsoid, 1);
    expect(midBack.z).toBeLessThan(0);

    const capGeo = createFittedScalpCapGeometry(ellipsoid);
    expect(capGeo.attributes.position.count).toBeGreaterThan(200);
    expect(capGeo.index?.count ?? 0).toBeGreaterThan(300);
  });

  it("evaluates 360-deg sculpting cage outside scalp and solves inverse guide handles accurately", () => {
    const ellipsoid: [number, number, number] = [0.92, 1.08, 0.98];
    const angles = [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5];
    for (const az of angles) {
      const pt = evaluateSculptingCagePoint(DEFAULT_SCULPTING_CAGE, ellipsoid, az, 0.45);
      const normDist = Math.hypot(pt.x / ellipsoid[0], pt.y / ellipsoid[1], pt.z / ellipsoid[2]);
      expect(normDist).toBeGreaterThan(1.03);
    }

    const cageGroup = buildSculptingCageGroup(DEFAULT_SCULPTING_CAGE, ellipsoid, true, true);
    let hitProxyCount = 0;
    let cageHandleCount = 0;
    cageGroup.traverse((o) => {
      if (o.userData?.kind === "sculpting-cage-hit") hitProxyCount++;
      if (o.userData?.kind === "cage-handle") cageHandleCount++;
    });
    expect(hitProxyCount).toBe(1);
    expect(cageHandleCount).toBe(6);

    const guides = createDefaultHairGuides();
    const scaledGuide = { ...guides[0]!, length: 1.5, height: 0.15, fitToHead: 0.85 };
    const target = new THREE.Vector3(0.32, 0.45, 1.25);
    const solvedPos = solveGuideControlPointForTarget(scaledGuide, 2, target, ellipsoid);
    const updatedGuide = {
      ...scaledGuide,
      controlPoints: scaledGuide.controlPoints.map((cp, idx) =>
        idx === 2 ? { ...cp, pos: solvedPos } : cp,
      ),
    };
    const spine = getParameterizedGuideSpinePoints(updatedGuide, ellipsoid);
    expect(spine[2]!.distanceTo(target)).toBeLessThan(0.015);
  });
});

describe("VRoid3D Phase 2 — hairSplineEngine", () => {
  it("extrudes valid diamond, crescent, tube, and flat strand geometries with clean [0..1] UVs", () => {
    const ellipsoid: [number, number, number] = [0.9, 1.1, 1.0];
    const guides = createDefaultHairGuides();
    const generated = generateProceduralStrandsForGuide(
      guides[0]!,
      { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs, strandCount: 4 },
      ellipsoid,
    );
    expect(generated).toHaveLength(4);

    const shapes: HairCrossSection[] = ["diamond", "crescent", "tube", "flat"];
    for (const shape of shapes) {
      const geo = buildStrandGeometry({ ...generated[0]!, crossSection: shape }, 1, undefined, 12);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      expect(pos.count).toBeGreaterThan(30);
      expect(uv.count).toBe(pos.count);
      for (let i = 0; i < uv.count; i++) {
        expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
        expect(uv.getX(i)).toBeLessThanOrEqual(1);
        expect(uv.getY(i)).toBeGreaterThanOrEqual(0);
        expect(uv.getY(i)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("supports insert/remove/smooth spline operations and deterministic excludedProceduralIds", () => {
    const ellipsoid: [number, number, number] = [0.9, 1.1, 1.0];
    const guides = createDefaultHairGuides();
    const params = { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs, strandCount: 4 };
    const full = generateProceduralStrandsForGuide(guides[0]!, params, ellipsoid);
    const excluded = generateProceduralStrandsForGuide(
      guides[0]!,
      params,
      ellipsoid,
      new Set([full[1]!.id]),
    );
    expect(excluded).toHaveLength(3);
    // Lock #3 (index 2 in full) must keep the exact same geometry even after excluding lock #2!
    expect(excluded[1]!.id).toBe(full[2]!.id);
    expect(excluded[1]!.points).toEqual(full[2]!.points);

    const editable = convertProceduralToEditableStrands(full.slice(0, 1), 99)[0]!;
    const added = insertStrandControlPoint(editable);
    expect(added.points.length).toBe(editable.points.length + 1);
    const removed = removeStrandControlPoint(added);
    expect(removed.points.length).toBe(editable.points.length);
    const smoothed = smoothStrandPoints(removed, ellipsoid, 0.5);
    expect(smoothed.points[0]).toEqual(removed.points[0]);
    expect(smoothed.points[smoothed.points.length - 1]).toEqual(
      removed.points[removed.points.length - 1],
    );
  });

  it("converts procedural strands to editable strands and refines hand-drawn 3D strokes", () => {
    const ellipsoid: [number, number, number] = [0.9, 1.1, 1.0];
    const guides = createDefaultHairGuides();
    const proc = generateProceduralStrandsForGuide(
      guides[0]!,
      { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs, strandCount: 3 },
      ellipsoid,
    );
    const editable = convertProceduralToEditableStrands(proc, 12345);
    expect(editable).toHaveLength(3);
    expect(editable.every((s) => s.source === "drawn")).toBe(true);

    const rawStroke = [
      new THREE.Vector3(0.1, 0.95, 0.4),
      new THREE.Vector3(0.14, 0.65, 0.95),
      new THREE.Vector3(0.18, 0.2, 1.05),
      new THREE.Vector3(0.2, -0.1, 1.02),
    ];
    const drawn = refineDrawnStrokeToStrand(rawStroke, "bangs", ellipsoid, {
      mirrorX: true,
      crossSection: "diamond",
    });
    expect(drawn).not.toBeNull();
    expect(drawn!.source).toBe("drawn");
    expect(drawn!.mirrorX).toBe(true);
    expect(drawn!.points).toHaveLength(7);
  });
});

describe("VRoid3D Phase 2 — hairMaterials color calibration", () => {
  it("converts RGB <-> HSL <-> Hex cleanly across hair colors", () => {
    const rgb = parseHexToRgb("#3b82f6");
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    expect(hsl.h).toBeGreaterThan(200);
    expect(hsl.h).toBeLessThan(230);
    const backRgb = hslToRgb(hsl.h, hsl.s, hsl.l);
    expect(Math.abs(backRgb.r - rgb.r)).toBeLessThanOrEqual(4);
    expect(Math.abs(backRgb.g - rgb.g)).toBeLessThanOrEqual(4);
    expect(Math.abs(backRgb.b - rgb.b)).toBeLessThanOrEqual(4);
    expect(rgbToHexString(15, 118, 110)).toBe("#0f766e");
  });
});

describe("VRoid3D Phase 2 — hairPhysics", () => {
  it("simulates wind & head rotation displacement and resets losslessly to rest splines", () => {
    const ellipsoid: [number, number, number] = [0.9, 1.1, 1.0];
    const guides = createDefaultHairGuides();
    const strands = generateProceduralStrandsForGuide(
      guides[2]!,
      { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back, strandCount: 2 },
      ellipsoid,
    );
    const strand = strands[0]!;
    const mesh = new THREE.Mesh(
      buildStrandGeometry(strand, 1, undefined, 16),
      new THREE.MeshBasicMaterial(),
    );
    const sim = new HairPhysicsSimulator();
    sim.syncChains([{ mesh, strand, mirrorSign: 1 }]);
    expect(sim.getChainCount()).toBe(1);

    const restTipY = strand.points[strand.points.length - 1]![1];
    const restTipX = strand.points[strand.points.length - 1]![0];

    const phys = {
      ...DEFAULT_HAIR_PHYSICS,
      windStrength: 1.0,
      windDirectionDeg: 90,
      headMotionMode: "turn" as const,
    };
    const headPos = new THREE.Vector3(0, 1.65, 0);
    const headQuat = new THREE.Quaternion();

    for (let f = 1; f <= 12; f++) {
      computeHeadTestRotation(phys, f * 0.016, headQuat);
      sim.step(0.016, f * 0.016, phys, headPos, headQuat, ellipsoid);
    }

    const liveChain = sim.getChainPositions(0)!;
    const liveTip = liveChain[liveChain.length - 1]!;
    expect(Math.hypot(liveTip.x - restTipX, liveTip.y - restTipY)).toBeGreaterThan(0.01);

    sim.resetToRest();
    const resetChain = sim.getChainPositions(0)!;
    expect(resetChain[resetChain.length - 1]!.y).toBeCloseTo(restTipY, 5);
  });
});

describe("VRoid3D Phase 2 — hairPresets", () => {
  it("ships 8 valid built-in starter presets and supports save, rename, delete, and JSON import/export", () => {
    expect(BUILTIN_HAIR_PRESETS).toHaveLength(8);
    expect(BUILTIN_HAIR_PRESETS.map((p) => p.id)).toEqual(
      expect.arrayContaining(["preset-twin-tails", "preset-high-ponytail", "preset-slicked-back"]),
    );
    const state = applyHairPresetToState(BUILTIN_HAIR_PRESETS[2]!);
    expect(state.activePresetId).toBe("preset-wolf-cut");

    const custom = createUserPresetFromState("Custom Shonen", state, "preset-user-1");
    expect(custom.isBuiltin).toBe(false);
    expect(custom.name).toBe("Custom Shonen");

    let list = [custom];
    list = renameSavedHairPreset(list, "preset-user-1", "Cool Rival Cut");
    expect(list[0]!.name).toBe("Cool Rival Cut");

    const json = exportHairPresetJson(list[0]!);
    const imported = parseHairPresetJson(json);
    expect(imported.name).toBe("Cool Rival Cut");
    expect(imported.isBuiltin).toBe(false);
    expect(imported.guides.length).toBe(4);

    expect(() => parseHairPresetJson("{bad-json")).toThrow();

    // Backward-compatible hydration for legacy preset JSON missing sculptingCage/excludedProceduralIds
    const legacyParsed = JSON.parse(json) as Record<string, unknown>;
    delete legacyParsed.sculptingCage;
    delete legacyParsed.excludedProceduralIds;
    const hydrated = parseHairPresetJson(JSON.stringify(legacyParsed));
    expect(hydrated.sculptingCage).toEqual(DEFAULT_SCULPTING_CAGE);
    expect(hydrated.excludedProceduralIds).toEqual([]);

    // Immutable deep clone check for Undo/Redo snapshots
    const cloned = cloneHairProjectState(state);
    cloned.sculptingCage.length = 1.9;
    cloned.guides[0]!.height = 0.25;
    expect(state.sculptingCage.length).not.toBe(1.9);
    expect(state.guides[0]!.height).not.toBe(0.25);

    list = deleteSavedHairPreset(list, "preset-user-1");
    expect(list).toHaveLength(0);
  });

  it("ships 12 anime color swatches, swaps modular Mix & Match hair parts, and hydrates tip ombre defaults", () => {
    expect(ANIME_HAIR_COLOR_PRESETS.length).toBeGreaterThanOrEqual(12);
    for (const sw of ANIME_HAIR_COLOR_PRESETS) {
      expect(sw.baseColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(sw.shadowRootColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(sw.highlightColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(sw.tipColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(sw.tipGradientStrength).toBeGreaterThanOrEqual(0);
      expect(sw.tipGradientStrength).toBeLessThanOrEqual(1);
    }

    const baseState = applyHairPresetToState(BUILTIN_HAIR_PRESETS[0]!);
    baseState.calibration = {
      ...baseState.calibration,
      baseColor: "#c9d4e8",
      tipColor: "#5c6f94",
      tipGradientStrength: 0.44,
    };
    const bangsGuide = baseState.guides.find((g) => g.group === "bangs")!;
    const backGuide = baseState.guides.find((g) => g.group === "back")!;
    baseState.excludedProceduralIds = [`proc-${bangsGuide.id}-0`, `proc-${backGuide.id}-1`];

    const centerCurtains = HAIR_PART_PRESETS.bangs.find((p) => p.id === "bangs-center-curtains")!;
    expect(centerCurtains).toBeDefined();

    const swapped = applyHairPartPreset(baseState, "bangs", centerCurtains);
    expect(swapped.activeGroup).toBe("bangs");
    // Target group guide & procedural params patched, sibling groups untouched
    const swappedBangs = swapped.guides.find((g) => g.group === "bangs")!;
    expect(swappedBangs.azimuthStartDeg).toBe(centerCurtains.guidePatch.azimuthStartDeg);
    expect(swappedBangs.azimuthEndDeg).toBe(centerCurtains.guidePatch.azimuthEndDeg);
    expect(swapped.guides.filter((g) => g.group === "back")).toEqual(
      baseState.guides.filter((g) => g.group === "back"),
    );
    expect(swapped.proceduralByGroup.bangs.strandCount).toBe(
      centerCurtains.paramsPatch.strandCount,
    );
    expect(swapped.proceduralByGroup.bangs.width).toBe(centerCurtains.paramsPatch.width);
    expect(swapped.proceduralByGroup.back).toEqual(baseState.proceduralByGroup.back);
    // Exclusions cleared only for the swapped group, colors preserved
    expect(swapped.excludedProceduralIds).toEqual([`proc-${backGuide.id}-1`]);
    expect(swapped.calibration.baseColor).toBe("#c9d4e8");
    expect(swapped.calibration.tipColor).toBe("#5c6f94");
    expect(swapped.calibration.tipGradientStrength).toBe(0.44);

    // Clone & legacy JSON hydration preserve/populate tipColor & tipGradientStrength
    const cloned = cloneHairProjectState(swapped);
    cloned.calibration.tipColor = "#00ffaa";
    expect(swapped.calibration.tipColor).toBe("#5c6f94");

    const legacyJsonObj = JSON.parse(exportHairPresetJson(BUILTIN_HAIR_PRESETS[0]!)) as {
      calibration: Record<string, unknown>;
    };
    delete legacyJsonObj.calibration.tipColor;
    delete legacyJsonObj.calibration.tipGradientStrength;
    const hydrated = parseHairPresetJson(JSON.stringify(legacyJsonObj));
    expect(hydrated.calibration.tipColor).toBe(DEFAULT_HAIR_CALIBRATION.tipColor);
    expect(hydrated.calibration.tipGradientStrength).toBe(
      DEFAULT_HAIR_CALIBRATION.tipGradientStrength,
    );
  });
});

describe("VRoid3D Phase 3 — meshCulling & outfitSystem", () => {
  it("protects head triangles while non-destructively masking covered body regions and restoring cleanly", () => {
    const { root, mesh } = buildSyntheticMixamoCharacter();
    const ctrl = createMeshCullingController(mesh, root);
    const total = ctrl.triangleCount;
    expect(total).toBeGreaterThan(20);
    expect(ctrl.regionCounts.pelvis).toBeGreaterThan(0);

    const cullingState = createDefaultMeshCullingState();
    cullingState.manualHiddenRegions.pelvis = true;
    const effective = computeEffectiveHiddenRegions(cullingState, []);
    const maskedStats = applyMeshCulling(ctrl, effective, true);
    expect(maskedStats.hiddenTriangles).toBe(ctrl.regionCounts.pelvis);
    expect(maskedStats.visibleTriangles).toBe(total - ctrl.regionCounts.pelvis);
    expect(ctrl.hiddenPreviewMesh.visible).toBe(true);

    disposeMeshCullingController(ctrl);
    expect(ctrl.hiddenPreviewMesh.parent).toBeNull();
  });

  it("equips anime starter sets including Manga Turnaround and builds clean non-NaN lofted outfits with [0..1] UVs", () => {
    const mangaSet = BUILTIN_OUTFIT_SETS.find((s) => s.id === "set-manga-turnaround");
    expect(mangaSet).toBeDefined();
    const outfitState = applyOutfitStarterSet(mangaSet!);
    expect(outfitState.activeSetId).toBe("set-manga-turnaround");
    expect(outfitState.items.map((i) => i.itemId)).toEqual([
      "top-crewneck-sweater",
      "bottom-pants",
      "shoes-slipon",
    ]);

    const autoHidden = getAutoHiddenRegionsForOutfits(outfitState.items);
    expect(autoHidden.has("torso")).toBe(true);
    expect(autoHidden.has("feet")).toBe(true);

    const hoodie = createEquippedOutfitItem("top-hoodie");
    expect(hoodie).not.toBeNull();
    expect(hoodie!.slot).toBe("top");

    const blazer = createEquippedOutfitItem("outer-blazer")!;
    const { root, mesh } = buildSyntheticMixamoCharacter(false);
    const rigCtrl = createRigAndMorphController(root, mesh);
    const outfitGroup = new THREE.Group();
    buildOutfitGroupMeshes(outfitGroup, [...outfitState.items, blazer], mesh, root, rigCtrl, null);

    let skinnedCount = 0;
    outfitGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) skinnedCount++;
      const pos = m.geometry.attributes.position;
      const uv = m.geometry.attributes.uv;
      expect(pos.count).toBeGreaterThan(20);
      for (let i = 0; i < pos.count; i++) {
        expect(Number.isFinite(pos.getX(i))).toBe(true);
        expect(Number.isFinite(pos.getY(i))).toBe(true);
        expect(Number.isFinite(pos.getZ(i))).toBe(true);
      }
      if (uv) {
        for (let i = 0; i < uv.count; i++) {
          const u = uv.getX(i);
          const v = uv.getY(i);
          expect(u).toBeGreaterThanOrEqual(0);
          expect(u).toBeLessThanOrEqual(1);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
      }
    });
    expect(skinnedCount).toBeGreaterThanOrEqual(4);
  });

  it("deforms procedural hair strands live when sculptingCage volume or length changes", () => {
    const guides = createDefaultHairGuides();
    const backGuide = guides.find((g) => g.group === "back")!;
    const ellipsoid: [number, number, number] = [0.9, 1.1, 1.0];
    const baseStrands = generateProceduralStrandsForGuide(
      backGuide,
      DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
      ellipsoid,
      undefined,
      DEFAULT_SCULPTING_CAGE,
    );
    const scaledStrands = generateProceduralStrandsForGuide(
      backGuide,
      DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
      ellipsoid,
      undefined,
      { ...DEFAULT_SCULPTING_CAGE, length: 1.65, radialOffset: 0.25 },
    );
    expect(baseStrands.length).toBeGreaterThan(0);
    expect(scaledStrands.length).toBe(baseStrands.length);
    const baseTip = baseStrands[0]!.points[baseStrands[0]!.points.length - 1]!;
    const scaledTip = scaledStrands[0]!.points[scaledStrands[0]!.points.length - 1]!;
    expect(scaledTip[1]).toBeLessThan(baseTip[1] - 0.15);
  });
});

describe("VRoid3D Phase 3 — accessorySystem", () => {
  it("mounts mirrored & socketed accessories aligned to live Head/Spine2 bone scaling", () => {
    const { root, mesh, bones } = buildSyntheticMixamoCharacter();
    const rigCtrl = createRigAndMorphController(root, mesh);
    const uvRes = analyzeAndPrepareFaceUvs(mesh, root);
    const frame = computeHeadScalpFrame(
      {
        modelName: "Synth",
        format: "glb",
        totalVertices: 0,
        totalTriangles: 0,
        meshCount: 1,
        meshes: [],
        boneCount: rigCtrl.bonesByCanonical.size,
        mixamoMappedCount: rigCtrl.bonesByCanonical.size,
        boneNames: Array.from(rigCtrl.bonesByCanonical.keys()),
        boneTree: [],
        boundingBox: {
          width: 0.4,
          height: 1.8,
          depth: 0.4,
          min: [-0.2, 0, -0.2],
          max: [0.2, 1.8, 0.2],
        },
        uvBounds: { minU: 0, maxU: 1, minV: 0, maxV: 1 },
        faceUvAnalysis: uvRes.analysis,
      },
      bones.head,
      root,
    );

    const accGroup = new THREE.Group();
    const starClip = createAccessoryFromCatalog("acc-hair-clip")!;
    starClip.mirrorX = true;

    buildAccessoryGroupObjects(accGroup, [starClip], frame, rigCtrl);
    expect(accGroup.children.length).toBe(2);

    applyBodySliders(rigCtrl, { ...createDefaultBodySliders(), headScale: 1.25 });
    syncAccessoriesToBones(accGroup, rigCtrl, frame);
    expect(Math.abs(accGroup.children[0]!.scale.x)).toBeCloseTo(starClip.scale * 1.25, 2);
  });
});

describe("VRoid3D Phase 3 — toonShader & animationPreview", () => {
  it("caches cel gradient textures, skips noToonShader subtrees, and restores studio materials", () => {
    const grad3 = createCelGradientTexture(3);
    expect(createCelGradientTexture(3)).toBe(grad3);
    expect(grad3.image.width).toBe(3);

    const scene = new THREE.Scene();
    const { root, mesh } = buildSyntheticMixamoCharacter();
    scene.add(root);

    const helperGroup = new THREE.Group();
    helperGroup.userData = { noToonShader: true };
    const helperMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xff0000 }),
    );
    helperGroup.add(helperMesh);
    scene.add(helperGroup);

    const studioMat = mesh.material;
    const ctrl = new ToonShaderController(scene);
    ctrl.applyToScene([root, helperGroup], {
      ...DEFAULT_RENDERING_SETTINGS,
      shaderMode: "toon",
      outlineEnabled: true,
    });

    expect(mesh.material).toBeInstanceOf(THREE.MeshToonMaterial);
    expect(helperMesh.material).toBeInstanceOf(THREE.MeshBasicMaterial);
    expect(ctrl.outlineGroup.children.length).toBe(1);

    ctrl.applyToScene([root, helperGroup], {
      ...DEFAULT_RENDERING_SETTINGS,
      shaderMode: "studio",
    });
    expect(mesh.material).toBe(studioMat);
    ctrl.dispose();
  });

  it("evaluates poses without clobbering bone scales and drives blink/viseme overrides non-destructively", () => {
    const { root, mesh } = buildSyntheticMixamoCharacter();
    const rigCtrl = createRigAndMorphController(root, mesh);
    applyBodySliders(rigCtrl, { ...createDefaultBodySliders(), armThickness: 1.28 });

    const anim = createDefaultAnimationState();
    anim.posePreset = "greeting-wave";
    evaluatePoseAndAnimation(rigCtrl, anim, 0.5, null);

    const rArm = rigCtrl.bonesByCanonical.get("RightArm")!;
    expect(Math.abs(rArm.bone.quaternion.angleTo(rArm.restQuaternion))).toBeGreaterThan(0.2);

    // Shoulder raise sliders elevate arm world position across T-Pose, A-Pose, and Wave
    for (const preset of ["t-pose", "a-pose", "greeting-wave"] as const) {
      anim.posePreset = preset;
      anim.playing = false;
      anim.jointAdjustments.leftShoulderRaiseDeg = 0;
      evaluatePoseAndAnimation(rigCtrl, anim, 0, null);
      root.updateMatrixWorld(true);
      const lFore = rigCtrl.bonesByCanonical.get("LeftForeArm")!;
      const yNeutral = lFore.bone.getWorldPosition(new THREE.Vector3()).y;

      anim.jointAdjustments.leftShoulderRaiseDeg = 35;
      evaluatePoseAndAnimation(rigCtrl, anim, 0, null);
      root.updateMatrixWorld(true);
      const yRaised = lFore.bone.getWorldPosition(new THREE.Vector3()).y;
      expect(yRaised).toBeGreaterThan(yNeutral + 0.04);
    }

    const decals = createDefaultDecals();
    expect(evaluateFacialMotion(true, 3.7)).toBe("closed");
    const overridden = applyFacialAnimOverridesToDecals(decals, "closed", "A");
    expect(overridden.find((d) => d.category === "eyes")!.presetId).toBe("eye-blink-closed");
    expect(overridden.find((d) => d.category === "mouth")!.presetId).toBe("viseme-a");
    expect(decals.find((d) => d.category === "mouth")!.presetId).not.toBe("viseme-a");
  });
});

describe("VRoid3D Phase 3 — projectIo & exporter", () => {
  it("serializes, clones, and parses full Phase 3 projects including legacy JSON migration", () => {
    const state = createDefaultProjectState({
      key: "builtin:shonen-base",
      name: "Shonen Hero Base",
      url: "/models/shonen_base.fbx",
      ext: "fbx",
      isCustom: false,
    });
    state.projectName = "Test Ninja";
    state.outfits = applyOutfitStarterSet(BUILTIN_OUTFIT_SETS[1]!);
    state.rendering.shaderMode = "toon";

    const cloned = cloneCharacterProjectState(state);
    cloned.outfits.items[0]!.primaryColor = "#000000";
    expect(state.outfits.items[0]!.primaryColor).not.toBe("#000000");

    const json = serializeCharacterProjectJson(state);
    const parsed = parseCharacterProjectJson(json, state.modelSource);
    expect(parsed.projectName).toBe("Test Ninja");
    expect(parsed.outfits.items.length).toBe(state.outfits.items.length);
    expect(parsed.rendering.shaderMode).toBe("toon");

    // Legacy Phase 1/2 partial JSON without outfits/meshCulling/animation still migrates cleanly
    const legacy = JSON.stringify({
      version: 1,
      skinColor: { r: 240, g: 200, b: 180, saturation: 1, brightness: 1 },
    });
    const migrated = parseCharacterProjectJson(legacy, state.modelSource);
    expect(migrated.skinColor.r).toBe(240);
    expect(migrated.outfits.items).toEqual([]);
  });

  it("injects compliant 4-byte aligned VRM metadata & humanoid bones into a GLB v2 buffer", () => {
    const gltfObj = {
      asset: { version: "2.0" },
      nodes: [
        { name: "mixamorigHips" },
        { name: "mixamorigSpine" },
        { name: "mixamorigHead" },
        { name: "mixamorigLeftHand" },
      ],
      meshes: [{ name: "AvatarMesh" }],
      materials: [{ name: "SkinMat" }],
    };
    const jsonBytes = new TextEncoder().encode(JSON.stringify(gltfObj));
    const paddedJsonLen = Math.ceil(jsonBytes.byteLength / 4) * 4;
    const binPayload = new Uint8Array([1, 2, 3, 4]);
    const totalLen = 20 + paddedJsonLen + 8 + binPayload.byteLength;
    const glb = new ArrayBuffer(totalLen);
    const view = new DataView(glb);
    const out = new Uint8Array(glb);

    view.setUint32(0, 0x46546c67, true);
    view.setUint32(4, 2, true);
    view.setUint32(8, totalLen, true);
    view.setUint32(12, paddedJsonLen, true);
    view.setUint32(16, 0x4e4f534a, true);
    out.set(jsonBytes, 20);
    for (let i = jsonBytes.byteLength; i < paddedJsonLen; i++) out[20 + i] = 0x20;
    view.setUint32(20 + paddedJsonLen, binPayload.byteLength, true);
    view.setUint32(20 + paddedJsonLen + 4, 0x004e4942, true);
    out.set(binPayload, 28 + paddedJsonLen);

    const { buffer, mappedVrmBones } = injectVrmExtensionIntoGlb(glb, {
      title: "Kenji VRM",
      author: "Studio",
      version: "1.0",
      licenseName: "CC-BY",
      normalizeToRestPose: true,
    });
    expect(mappedVrmBones).toBe(4);
    expect(buffer.byteLength % 4).toBe(0);

    const inspected = inspectGlbBinaryHeader(buffer);
    expect(inspected.magic).toBe(0x46546c67);
    expect(inspected.version).toBe(2);
    expect(inspected.hasVrmExtension).toBe(true);
    expect(inspected.vrmTitle).toBe("Kenji VRM");
    expect(inspected.vrmBoneCount).toBe(4);
  });
});
