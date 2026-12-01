import { userLsGet, userLsSet } from "../user-storage";
import {
  createDefaultHairGuides,
  DEFAULT_SCULPTING_CAGE,
  type HairGroupId,
  type HairGuideConfig,
  type SculptingCageConfig,
} from "./hairGuides";
import { DEFAULT_HAIR_CALIBRATION, type HairColorCalibration } from "./hairMaterials";
import { DEFAULT_HAIR_PHYSICS, type HairPhysicsState } from "./hairPhysics";
import {
  DEFAULT_PROCEDURAL_HAIR_PARAMS,
  type HairStrandData,
  type ProceduralHairParams,
} from "./hairSplineEngine";

export interface HairProjectState {
  activePresetId: string;
  showGuides: boolean;
  showScalpCap: boolean;
  activeGroup: HairGroupId;
  guides: HairGuideConfig[];
  sculptingCage: SculptingCageConfig;
  excludedProceduralIds: string[];
  proceduralByGroup: Record<HairGroupId, ProceduralHairParams>;
  /** Hand-drawn and converted editable spline strands. */
  editableStrands: HairStrandData[];
  calibration: HairColorCalibration;
  physics: HairPhysicsState;
}

export interface HairShapePreset {
  id: string;
  name: string;
  description: string;
  isBuiltin: boolean;
  createdAt: number;
  showScalpCap: boolean;
  guides: HairGuideConfig[];
  sculptingCage?: SculptingCageConfig;
  excludedProceduralIds?: string[];
  proceduralByGroup: Record<HairGroupId, ProceduralHairParams>;
  editableStrands: HairStrandData[];
  calibration: HairColorCalibration;
}

function cloneGuides(guides: HairGuideConfig[]): HairGuideConfig[] {
  return guides.map((g) => ({
    ...g,
    controlPoints: g.controlPoints.map((pt) => ({
      id: pt.id,
      pos: [...pt.pos] as [number, number, number],
    })),
  }));
}

function cloneProcedural(
  proc: Record<HairGroupId, ProceduralHairParams>,
): Record<HairGroupId, ProceduralHairParams> {
  return {
    bangs: { ...proc.bangs },
    sides: { ...proc.sides },
    back: { ...proc.back },
    ahoge: { ...proc.ahoge },
  };
}

function cloneStrands(strands: HairStrandData[]): HairStrandData[] {
  return strands.map((s) => ({
    ...s,
    points: s.points.map((p) => [p[0], p[1], p[2]]),
  }));
}

/** Deep-clones `HairProjectState` for immutable Undo/Redo history snapshots. */
export function cloneHairProjectState(state: HairProjectState): HairProjectState {
  return {
    activePresetId: state.activePresetId,
    showGuides: state.showGuides,
    showScalpCap: state.showScalpCap,
    activeGroup: state.activeGroup,
    guides: cloneGuides(state.guides),
    sculptingCage: { ...state.sculptingCage },
    excludedProceduralIds: [...state.excludedProceduralIds],
    proceduralByGroup: cloneProcedural(state.proceduralByGroup),
    editableStrands: cloneStrands(state.editableStrands),
    calibration: { ...state.calibration },
    physics: { ...state.physics },
  };
}

/** 5 anatomically sculpted built-in starter hairstyles for immediate VRoid workflow. */
export const BUILTIN_HAIR_PRESETS: HairShapePreset[] = [
  // 1. Shonen Spiky (Default on load!)
  {
    id: "preset-shonen-spiky",
    name: "Shonen Spiky",
    description: "Dynamic layered bangs, ear-framing side locks, spiky crown, and energetic ahoge.",
    isBuiltin: true,
    createdAt: 1,
    showScalpCap: true,
    guides: createDefaultHairGuides().map((g) => {
      if (g.group === "bangs") return { ...g, length: 1.05, fitToHead: 0.62, radialOffset: 0.085 };
      if (g.group === "back") return { ...g, length: 0.85, fitToHead: 0.65, radialOffset: 0.1 };
      return g;
    }),
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 15,
        width: 0.23,
        taper: 0.92,
        curlAmplitude: 0.04,
        seed: 101,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 7,
        width: 0.23,
        taper: 0.9,
        seed: 204,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 18,
        width: 0.29,
        taper: 0.86,
        curlAmplitude: 0.045,
        twistDeg: 10,
        seed: 309,
      },
      ahoge: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.ahoge,
        strandCount: 2,
        width: 0.095,
        taper: 0.95,
        seed: 410,
      },
    },
    editableStrands: [],
    calibration: {
      ...DEFAULT_HAIR_CALIBRATION,
      highlightIntensity: 0.44,
      highlightPreset: "angel-ring",
      baseTexturePreset: "anime-silky",
    },
  },

  // 2. Curtain Part
  {
    id: "preset-curtain-part",
    name: "Curtain Part",
    description: "Center-parted sweeping bangs, soft cheek frames, and silky silver-ash volume.",
    isBuiltin: true,
    createdAt: 2,
    showScalpCap: true,
    guides: createDefaultHairGuides().map((g) => {
      if (g.group === "bangs") {
        return {
          ...g,
          mirrorX: true,
          azimuthStartDeg: 10,
          azimuthEndDeg: 58,
          fitToHead: 0.78,
          length: 1.12,
          controlPoints: [
            { id: "cp-0", pos: [0.04, 0.96, 0.36] },
            { id: "cp-1", pos: [0.42, 0.66, 0.88] },
            { id: "cp-2", pos: [0.68, 0.24, 0.92] },
            { id: "cp-3", pos: [0.74, -0.22, 0.8] },
          ],
        };
      }
      if (g.group === "ahoge") return { ...g, visible: false };
      if (g.group === "back") return { ...g, length: 0.92, fitToHead: 0.84 };
      return g;
    }),
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 8,
        width: 0.25,
        taper: 0.74,
        curlAmplitude: 0.025,
        crossSection: "crescent",
        seed: 511,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 7,
        width: 0.24,
        crossSection: "crescent",
        seed: 522,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 18,
        width: 0.29,
        curlAmplitude: 0.02,
        crossSection: "crescent",
        seed: 533,
      },
      ahoge: { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.ahoge, strandCount: 0 },
    },
    editableStrands: [],
    calibration: {
      ...DEFAULT_HAIR_CALIBRATION,
      baseColor: "#c9d2e3",
      highlightColor: "#f8fafc",
      shadowRootColor: "#6e7a94",
      rootShadowStrength: 0.58,
      highlightIntensity: 0.38,
      highlightPreset: "angel-ring",
      baseTexturePreset: "anime-silky",
    },
  },

  // 3. Layered Wolf Cut
  {
    id: "preset-wolf-cut",
    name: "Layered Wolf Cut",
    description:
      "Textured forehead fringe, choppy cheekbone frames, and flared shoulder-length mullet tail.",
    isBuiltin: true,
    createdAt: 3,
    showScalpCap: true,
    guides: createDefaultHairGuides().map((g) => {
      if (g.group === "bangs") return { ...g, length: 0.98, fitToHead: 0.65, radialOffset: 0.09 };
      if (g.group === "sides") return { ...g, length: 1.24, fitToHead: 0.55 };
      if (g.group === "back") {
        return {
          ...g,
          length: 1.4,
          fitToHead: 0.76,
          radialOffset: 0.085,
          controlPoints: [
            { id: "wc-0", pos: [0, 1.0, -0.18] },
            { id: "wc-1", pos: [0, 0.55, -1.04] },
            { id: "wc-2", pos: [0, -0.25, -1.14] },
            { id: "wc-3", pos: [0, -0.95, -1.18] },
          ],
        };
      }
      return g;
    }),
    sculptingCage: { ...DEFAULT_SCULPTING_CAGE, length: 1.25, flare: 0.16 },
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 15,
        width: 0.21,
        taper: 0.9,
        curlAmplitude: 0.04,
        seed: 611,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 8,
        width: 0.22,
        curlAmplitude: 0.055,
        curlFrequency: 1.6,
        seed: 622,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 20,
        width: 0.27,
        taper: 0.86,
        curlAmplitude: 0.055,
        curlFrequency: 1.7,
        seed: 633,
      },
      ahoge: { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.ahoge, strandCount: 2, seed: 644 },
    },
    editableStrands: [],
    calibration: {
      ...DEFAULT_HAIR_CALIBRATION,
      baseColor: "#782538",
      highlightColor: "#fda4af",
      shadowRootColor: "#2f0b15",
      highlightPreset: "zigzag-anime",
      highlightIntensity: 0.45,
      baseTexturePreset: "shonen-sharp",
    },
  },

  // 4. Long Straight
  {
    id: "preset-long-straight",
    name: "Long Straight",
    description:
      "Sleek curtain bangs, symmetrical cheek locks, and waist-length flowing anime hair.",
    isBuiltin: true,
    createdAt: 4,
    showScalpCap: true,
    guides: createDefaultHairGuides().map((g) => {
      if (g.group === "bangs") return { ...g, length: 0.94, fitToHead: 0.8 };
      if (g.group === "sides") return { ...g, length: 1.5, fitToHead: 0.82 };
      if (g.group === "back") {
        return {
          ...g,
          length: 1.85,
          fitToHead: 0.88,
          azimuthStartDeg: 102,
          azimuthEndDeg: 258,
          controlPoints: [
            { id: "ls-0", pos: [0, 1.0, -0.16] },
            { id: "ls-1", pos: [0, 0.45, -1.05] },
            { id: "ls-2", pos: [0, -0.45, -1.08] },
            { id: "ls-3", pos: [0, -1.35, -1.04] },
          ],
        };
      }
      return { ...g, visible: false };
    }),
    sculptingCage: { ...DEFAULT_SCULPTING_CAGE, length: 1.65, flare: 0.04, curveInward: 0.08 },
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 14,
        width: 0.24,
        curlAmplitude: 0.015,
        crossSection: "crescent",
        seed: 711,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 7,
        width: 0.24,
        curlAmplitude: 0.02,
        crossSection: "crescent",
        seed: 722,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 22,
        width: 0.3,
        taper: 0.72,
        curlAmplitude: 0.02,
        crossSection: "crescent",
        seed: 733,
      },
      ahoge: { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.ahoge, strandCount: 0 },
    },
    editableStrands: [],
    calibration: {
      ...DEFAULT_HAIR_CALIBRATION,
      baseColor: "#251d3a",
      highlightColor: "#c4b5fd",
      shadowRootColor: "#110d1c",
      highlightPreset: "angel-ring",
      highlightPosition: 0.28,
      highlightIntensity: 0.46,
      baseTexturePreset: "anime-silky",
    },
  },

  // 5. Short Bob
  {
    id: "preset-short-bob",
    name: "Short Bob",
    description:
      "Soft eyebrow-skimming fringe, jawline-tucking rounded side locks, and clean bob nape.",
    isBuiltin: true,
    createdAt: 5,
    showScalpCap: true,
    guides: createDefaultHairGuides().map((g) => {
      if (g.group === "bangs") return { ...g, length: 0.9, fitToHead: 0.82 };
      if (g.group === "sides") {
        return {
          ...g,
          length: 1.02,
          fitToHead: 0.86,
          controlPoints: [
            { id: "sb-0", pos: [0.58, 0.84, 0.18] },
            { id: "sb-1", pos: [0.98, 0.28, 0.34] },
            { id: "sb-2", pos: [0.92, -0.3, 0.38] },
            { id: "sb-3", pos: [0.56, -0.82, 0.42] },
          ],
        };
      }
      if (g.group === "back") {
        return {
          ...g,
          length: 0.96,
          fitToHead: 0.9,
          controlPoints: [
            { id: "sbb-0", pos: [0, 1.0, -0.18] },
            { id: "sbb-1", pos: [0, 0.48, -1.04] },
            { id: "sbb-2", pos: [0, -0.18, -1.06] },
            { id: "sbb-3", pos: [0, -0.78, -0.82] },
          ],
        };
      }
      return { ...g, visible: false };
    }),
    sculptingCage: { ...DEFAULT_SCULPTING_CAGE, length: 0.85, curveInward: 0.26 },
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 15,
        width: 0.24,
        curlAmplitude: 0.015,
        crossSection: "crescent",
        seed: 811,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 7,
        width: 0.25,
        taper: 0.68,
        curlAmplitude: 0.02,
        crossSection: "crescent",
        seed: 822,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 18,
        width: 0.29,
        taper: 0.72,
        curlAmplitude: 0.02,
        crossSection: "crescent",
        seed: 833,
      },
      ahoge: { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.ahoge, strandCount: 0 },
    },
    editableStrands: [],
    calibration: {
      ...DEFAULT_HAIR_CALIBRATION,
      baseColor: "#cfa058",
      highlightColor: "#fef3c7",
      shadowRootColor: "#785324",
      highlightPreset: "soft-band",
      highlightIntensity: 0.42,
      baseTexturePreset: "soft-watercolor",
    },
  },
];

export function applyHairPresetToState(
  preset: HairShapePreset,
  prevPhysics: HairPhysicsState = DEFAULT_HAIR_PHYSICS,
): HairProjectState {
  return {
    activePresetId: preset.id,
    showGuides: false,
    showScalpCap: preset.showScalpCap,
    activeGroup: "bangs",
    guides: cloneGuides(preset.guides),
    sculptingCage: preset.sculptingCage
      ? { ...DEFAULT_SCULPTING_CAGE, ...preset.sculptingCage }
      : { ...DEFAULT_SCULPTING_CAGE },
    excludedProceduralIds: Array.isArray(preset.excludedProceduralIds)
      ? [...preset.excludedProceduralIds]
      : [],
    proceduralByGroup: cloneProcedural(preset.proceduralByGroup),
    editableStrands: cloneStrands(preset.editableStrands),
    calibration: { ...preset.calibration },
    physics: { ...prevPhysics },
  };
}

export function createDefaultHairState(): HairProjectState {
  return applyHairPresetToState(BUILTIN_HAIR_PRESETS[0]!, DEFAULT_HAIR_PHYSICS);
}

const HAIR_PRESETS_STORAGE_KEY = "koma-vroid3d-hair-presets";

export function loadSavedHairPresets(): HairShapePreset[] {
  try {
    const raw = userLsGet(HAIR_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is HairShapePreset =>
        !!p &&
        typeof p === "object" &&
        typeof (p as HairShapePreset).id === "string" &&
        typeof (p as HairShapePreset).name === "string" &&
        Array.isArray((p as HairShapePreset).guides),
    );
  } catch {
    return [];
  }
}

export function saveHairPresets(list: HairShapePreset[]): boolean {
  const userOnly = list.filter((p) => !p.isBuiltin);
  return userLsSet(HAIR_PRESETS_STORAGE_KEY, JSON.stringify(userOnly), "workspace");
}

export function createUserPresetFromState(
  name: string,
  hairState: HairProjectState,
  id = `preset-user-${Date.now()}`,
): HairShapePreset {
  return {
    id,
    name: name.trim() || "Custom Hairstyle",
    description: "User-saved hairstyle preset.",
    isBuiltin: false,
    createdAt: Date.now(),
    showScalpCap: hairState.showScalpCap,
    guides: cloneGuides(hairState.guides),
    sculptingCage: { ...hairState.sculptingCage },
    excludedProceduralIds: [...hairState.excludedProceduralIds],
    proceduralByGroup: cloneProcedural(hairState.proceduralByGroup),
    editableStrands: cloneStrands(hairState.editableStrands),
    calibration: { ...hairState.calibration },
  };
}

export function renameSavedHairPreset(
  list: HairShapePreset[],
  id: string,
  newName: string,
): HairShapePreset[] {
  const clean = newName.trim();
  if (!clean) return list;
  return list.map((p) => (p.id === id && !p.isBuiltin ? { ...p, name: clean } : p));
}

export function deleteSavedHairPreset(list: HairShapePreset[], id: string): HairShapePreset[] {
  return list.filter((p) => p.id !== id || p.isBuiltin);
}

export function exportHairPresetJson(preset: HairShapePreset): string {
  return JSON.stringify(preset, null, 2);
}

export function parseHairPresetJson(rawJson: string): HairShapePreset {
  const parsed = JSON.parse(rawJson) as Partial<HairShapePreset> | null;
  if (
    !parsed ||
    typeof parsed !== "object" ||
    typeof parsed.name !== "string" ||
    !Array.isArray(parsed.guides) ||
    !parsed.calibration
  ) {
    throw new Error("Invalid hair preset JSON structure.");
  }

  return {
    id:
      typeof parsed.id === "string" && !parsed.id.startsWith("preset-shonen") && !parsed.isBuiltin
        ? parsed.id
        : `preset-import-${Date.now()}`,
    name: parsed.name.trim() || "Imported Hairstyle",
    description: typeof parsed.description === "string" ? parsed.description : "Imported preset.",
    isBuiltin: false,
    createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : Date.now(),
    showScalpCap: typeof parsed.showScalpCap === "boolean" ? parsed.showScalpCap : true,
    guides: cloneGuides(parsed.guides),
    sculptingCage: parsed.sculptingCage
      ? { ...DEFAULT_SCULPTING_CAGE, ...parsed.sculptingCage }
      : { ...DEFAULT_SCULPTING_CAGE },
    excludedProceduralIds: Array.isArray(parsed.excludedProceduralIds)
      ? [...parsed.excludedProceduralIds]
      : [],
    proceduralByGroup: parsed.proceduralByGroup
      ? cloneProcedural(parsed.proceduralByGroup)
      : cloneProcedural(DEFAULT_PROCEDURAL_HAIR_PARAMS),
    editableStrands: Array.isArray(parsed.editableStrands)
      ? cloneStrands(parsed.editableStrands)
      : [],
    calibration: { ...DEFAULT_HAIR_CALIBRATION, ...parsed.calibration },
  };
}
