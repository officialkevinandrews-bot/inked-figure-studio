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
import { computeDecalPlacements, presetsForCategory } from "./faceDecalCompositor";
import {
  applyBodySliders,
  applyFaceMorphs,
  createRigAndMorphController,
  PROCEDURAL_MORPH_KEYS,
} from "./rigAndMorphs";
import { analyzeAndPrepareFaceUvs } from "./modelInspector";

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
    // Extensible hooks exist without implementing Phase 2/3 features
    expect(state.hair).toEqual({ guides: [], strands: [], presets: [] });
    expect(state.outfits).toEqual([]);
    expect(state.accessories).toEqual([]);
    expect(state.rendering.shaderMode).toBe("studio");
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
