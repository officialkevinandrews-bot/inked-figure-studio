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

/** 8 anatomically sculpted built-in anime hairstyles for instant VRoid workflow. */
export const BUILTIN_HAIR_PRESETS: HairShapePreset[] = [
  // 1. Shonen Spiky (Default on load!)
  {
    id: "preset-shonen-spiky",
    name: "Shonen Spiky",
    description: "Lush layered spiky bangs, ear-framing side locks, full crown & signature ahoge.",
    isBuiltin: true,
    createdAt: 1,
    showScalpCap: true,
    guides: createDefaultHairGuides().map((g) => {
      if (g.group === "bangs") return { ...g, length: 1.06, fitToHead: 0.65, radialOffset: 0.085 };
      if (g.group === "sides") return { ...g, length: 1.04, fitToHead: 0.72, radialOffset: 0.085 };
      if (g.group === "back") return { ...g, length: 0.9, fitToHead: 0.68, radialOffset: 0.095 };
      return g;
    }),
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 18,
        width: 0.27,
        thickness: 0.085,
        taper: 0.9,
        curlAmplitude: 0.038,
        seed: 101,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 9,
        width: 0.26,
        taper: 0.88,
        seed: 204,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 22,
        width: 0.32,
        taper: 0.84,
        curlAmplitude: 0.04,
        twistDeg: 10,
        seed: 309,
      },
      ahoge: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.ahoge,
        strandCount: 2,
        width: 0.1,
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
          azimuthStartDeg: 1,
          azimuthEndDeg: 66,
          fitToHead: 0.72,
          radialOffset: 0.098,
          length: 1.12,
          controlPoints: [
            { id: "cp-0", pos: [0.008, 0.99, 0.28] },
            { id: "cp-1", pos: [0.42, 0.66, 0.88] },
            { id: "cp-2", pos: [0.68, 0.24, 0.92] },
            { id: "cp-3", pos: [0.74, -0.22, 0.8] },
          ],
        };
      }
      if (g.group === "ahoge") return { ...g, visible: false };
      if (g.group === "back") return { ...g, length: 0.96, fitToHead: 0.84 };
      return g;
    }),
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 11,
        width: 0.28,
        taper: 0.74,
        curlAmplitude: 0.025,
        crossSection: "crescent",
        seed: 511,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 8,
        width: 0.27,
        crossSection: "crescent",
        seed: 522,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 22,
        width: 0.33,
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
      tipColor: "#eef4ff",
      tipGradientStrength: 0.32,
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
      if (g.group === "bangs") return { ...g, length: 1.0, fitToHead: 0.68, radialOffset: 0.09 };
      if (g.group === "sides") return { ...g, length: 1.24, fitToHead: 0.58 };
      if (g.group === "back") {
        return {
          ...g,
          length: 1.42,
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
        strandCount: 17,
        width: 0.25,
        taper: 0.9,
        curlAmplitude: 0.04,
        seed: 611,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 9,
        width: 0.25,
        curlAmplitude: 0.055,
        curlFrequency: 1.6,
        seed: 622,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 22,
        width: 0.31,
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
      baseColor: "#852236",
      highlightColor: "#fda4af",
      shadowRootColor: "#380b16",
      tipColor: "#d94356",
      tipGradientStrength: 0.32,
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
      if (g.group === "bangs") {
        return { ...g, length: 0.96, fitToHead: 0.7, radialOffset: 0.105 };
      }
      if (g.group === "sides") {
        return { ...g, length: 1.55, fitToHead: 0.78, radialOffset: 0.095 };
      }
      if (g.group === "back") {
        return {
          ...g,
          length: 1.9,
          fitToHead: 0.84,
          radialOffset: 0.095,
          azimuthStartDeg: 96,
          azimuthEndDeg: 264,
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
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 16,
        width: 0.27,
        curlAmplitude: 0.015,
        crossSection: "crescent",
        seed: 711,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 8,
        width: 0.27,
        curlAmplitude: 0.02,
        crossSection: "crescent",
        seed: 722,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 24,
        width: 0.34,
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
      baseColor: "#25294a",
      highlightColor: "#67e8f9",
      shadowRootColor: "#111328",
      tipColor: "#22d3ee",
      tipGradientStrength: 0.65,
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
      if (g.group === "bangs") return { ...g, length: 0.92, fitToHead: 0.84 };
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
        strandCount: 16,
        width: 0.27,
        curlAmplitude: 0.015,
        crossSection: "crescent",
        seed: 811,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 8,
        width: 0.28,
        taper: 0.68,
        curlAmplitude: 0.02,
        crossSection: "crescent",
        seed: 822,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 22,
        width: 0.33,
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
      tipColor: "#f6d784",
      tipGradientStrength: 0.28,
      highlightPreset: "soft-band",
      highlightIntensity: 0.42,
      baseTexturePreset: "soft-watercolor",
    },
  },

  // 6. Twin Tails
  {
    id: "preset-twin-tails",
    name: "Twin Tails",
    description: "Framing bangs paired with full dual shoulder-clearing anime twin-tail cascades.",
    isBuiltin: true,
    createdAt: 6,
    showScalpCap: true,
    guides: createDefaultHairGuides().map((g) => {
      if (g.group === "bangs") {
        return {
          ...g,
          azimuthStartDeg: -74,
          azimuthEndDeg: 74,
          length: 0.96,
          fitToHead: 0.72,
          radialOffset: 0.1,
        };
      }
      if (g.group === "sides") {
        return {
          ...g,
          mirrorX: true,
          azimuthStartDeg: 70,
          azimuthEndDeg: 112,
          fitToHead: 0.25,
          radialOffset: 0.14,
          length: 1.48,
          controlPoints: [
            { id: "tt-0", pos: [0.84, 0.76, -0.18] },
            { id: "tt-1", pos: [1.34, 0.56, -0.26] },
            { id: "tt-2", pos: [1.54, -0.18, -0.34] },
            { id: "tt-3", pos: [1.44, -1.08, -0.4] },
          ],
        };
      }
      if (g.group === "back") {
        return {
          ...g,
          azimuthStartDeg: 68,
          azimuthEndDeg: 292,
          length: 0.92,
          fitToHead: 0.86,
          radialOffset: 0.095,
          controlPoints: [
            { id: "ttb-0", pos: [0, 1.0, -0.18] },
            { id: "ttb-1", pos: [0, 0.5, -1.04] },
            { id: "ttb-2", pos: [0, -0.05, -1.04] },
            { id: "ttb-3", pos: [0, -0.58, -0.84] },
          ],
        };
      }
      return { ...g, visible: false };
    }),
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 18,
        width: 0.27,
        taper: 0.86,
        crossSection: "crescent",
        seed: 911,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 10,
        width: 0.28,
        thickness: 0.1,
        taper: 0.78,
        curlAmplitude: 0.045,
        curlFrequency: 1.4,
        clumping: 0.68,
        crossSection: "crescent",
        seed: 922,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 26,
        width: 0.34,
        taper: 0.75,
        crossSection: "crescent",
        seed: 933,
      },
      ahoge: { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.ahoge, strandCount: 0 },
    },
    editableStrands: [],
    calibration: {
      ...DEFAULT_HAIR_CALIBRATION,
      baseColor: "#e885a4",
      highlightColor: "#ffe4ef",
      shadowRootColor: "#9e4262",
      tipColor: "#fbb6ce",
      tipGradientStrength: 0.34,
      highlightPreset: "angel-ring",
      highlightIntensity: 0.48,
      baseTexturePreset: "anime-silky",
    },
  },

  // 7. High Ponytail
  {
    id: "preset-high-ponytail",
    name: "High Ponytail",
    description: "Sleek forehead bangs, clean temple taper, and high-arched flowing rear ponytail.",
    isBuiltin: true,
    createdAt: 7,
    showScalpCap: true,
    guides: createDefaultHairGuides().map((g) => {
      if (g.group === "bangs") {
        return {
          ...g,
          azimuthStartDeg: -72,
          azimuthEndDeg: 72,
          length: 0.94,
          fitToHead: 0.72,
          radialOffset: 0.1,
        };
      }
      if (g.group === "sides") {
        return {
          ...g,
          mirrorX: true,
          azimuthStartDeg: 54,
          azimuthEndDeg: 174,
          fitToHead: 0.88,
          radialOffset: 0.09,
          length: 0.9,
          controlPoints: [
            { id: "hps-0", pos: [0.58, 0.88, -0.16] },
            { id: "hps-1", pos: [0.78, 0.44, -0.68] },
            { id: "hps-2", pos: [0.54, -0.06, -0.96] },
            { id: "hps-3", pos: [0.22, -0.52, -0.88] },
          ],
        };
      }
      if (g.group === "back") {
        return {
          ...g,
          azimuthStartDeg: 150,
          azimuthEndDeg: 210,
          fitToHead: 0.22,
          radialOffset: 0.14,
          length: 1.45,
          controlPoints: [
            { id: "hp-0", pos: [0, 0.94, -0.58] },
            { id: "hp-1", pos: [0, 0.88, -1.24] },
            { id: "hp-2", pos: [0, 0.18, -1.44] },
            { id: "hp-3", pos: [0, -0.82, -1.32] },
          ],
        };
      }
      return g;
    }),
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 16,
        width: 0.25,
        taper: 0.88,
        crossSection: "crescent",
        seed: 1011,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 16,
        width: 0.31,
        taper: 0.84,
        crossSection: "crescent",
        seed: 1022,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 16,
        width: 0.3,
        thickness: 0.1,
        taper: 0.82,
        curlAmplitude: 0.04,
        clumping: 0.72,
        crossSection: "crescent",
        seed: 1033,
      },
      ahoge: { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.ahoge, strandCount: 1, seed: 1044 },
    },
    editableStrands: [],
    calibration: {
      ...DEFAULT_HAIR_CALIBRATION,
      baseColor: "#6e422b",
      highlightColor: "#f7c797",
      shadowRootColor: "#381e12",
      tipColor: "#9c6240",
      tipGradientStrength: 0.3,
      highlightPreset: "angel-ring",
      highlightIntensity: 0.44,
      baseTexturePreset: "anime-silky",
    },
  },

  // 8. Slicked Back
  {
    id: "preset-slicked-back",
    name: "Slicked Back",
    description:
      "Confident lifted crown silhouette with sharp temple framing & clean tapered nape.",
    isBuiltin: true,
    createdAt: 8,
    showScalpCap: true,
    guides: createDefaultHairGuides().map((g) => {
      if (g.group === "bangs") {
        return {
          ...g,
          mirrorX: true,
          azimuthStartDeg: 18,
          azimuthEndDeg: 74,
          height: 0.08,
          fitToHead: 0.55,
          radialOffset: 0.1,
          length: 0.92,
          controlPoints: [
            { id: "sbk-0", pos: [0.06, 1.04, 0.34] },
            { id: "sbk-1", pos: [0.36, 0.92, 0.72] },
            { id: "sbk-2", pos: [0.58, 0.46, 0.68] },
            { id: "sbk-3", pos: [0.66, -0.05, 0.52] },
          ],
        };
      }
      if (g.group === "sides") return { ...g, length: 0.86, fitToHead: 0.85 };
      if (g.group === "back") return { ...g, length: 0.82, fitToHead: 0.88 };
      return { ...g, visible: false };
    }),
    proceduralByGroup: {
      bangs: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.bangs,
        strandCount: 10,
        width: 0.26,
        taper: 0.88,
        curlAmplitude: 0.025,
        seed: 1111,
      },
      sides: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.sides,
        strandCount: 7,
        width: 0.25,
        taper: 0.86,
        seed: 1122,
      },
      back: {
        ...DEFAULT_PROCEDURAL_HAIR_PARAMS.back,
        strandCount: 20,
        width: 0.32,
        taper: 0.84,
        seed: 1133,
      },
      ahoge: { ...DEFAULT_PROCEDURAL_HAIR_PARAMS.ahoge, strandCount: 0 },
    },
    editableStrands: [],
    calibration: {
      ...DEFAULT_HAIR_CALIBRATION,
      baseColor: "#1b1e26",
      highlightColor: "#93a3c7",
      shadowRootColor: "#0c0e14",
      tipColor: "#2c3448",
      tipGradientStrength: 0.24,
      highlightPreset: "zigzag-anime",
      highlightIntensity: 0.38,
      baseTexturePreset: "shonen-sharp",
    },
  },
];

export interface HairPartPreset {
  id: string;
  group: HairGroupId;
  name: string;
  description: string;
  guidePatch: Partial<HairGuideConfig>;
  paramsPatch: Partial<ProceduralHairParams>;
}

/** Modular Mix-and-Match part catalog for swapping bangs, sides, back, or ahoge independently. */
export const HAIR_PART_PRESETS: Record<HairGroupId, HairPartPreset[]> = {
  bangs: [
    {
      id: "bangs-spiky-layered",
      group: "bangs",
      name: "Spiky Layered",
      description: "Energetic jagged forehead fringe.",
      guidePatch: {
        length: 1.06,
        fitToHead: 0.65,
        radialOffset: 0.085,
        azimuthStartDeg: -52,
        azimuthEndDeg: 52,
      },
      paramsPatch: {
        strandCount: 18,
        width: 0.27,
        taper: 0.9,
        curlAmplitude: 0.038,
        crossSection: "diamond",
      },
    },
    {
      id: "bangs-center-curtains",
      group: "bangs",
      name: "Center Curtains",
      description: "Sweeping middle-parted cheek drapes.",
      guidePatch: {
        mirrorX: true,
        azimuthStartDeg: 8,
        azimuthEndDeg: 62,
        fitToHead: 0.78,
        length: 1.14,
        controlPoints: [
          { id: "pc-0", pos: [0.03, 0.96, 0.36] },
          { id: "pc-1", pos: [0.42, 0.66, 0.88] },
          { id: "pc-2", pos: [0.68, 0.24, 0.92] },
          { id: "pc-3", pos: [0.74, -0.22, 0.8] },
        ],
      },
      paramsPatch: {
        strandCount: 11,
        width: 0.28,
        taper: 0.74,
        curlAmplitude: 0.025,
        crossSection: "crescent",
      },
    },
    {
      id: "bangs-full-blunt",
      group: "bangs",
      name: "Full Blunt",
      description: "Full uniform brow-grazing straight fringe.",
      guidePatch: {
        length: 0.88,
        fitToHead: 0.86,
        radialOffset: 0.075,
        azimuthStartDeg: -56,
        azimuthEndDeg: 56,
      },
      paramsPatch: {
        strandCount: 18,
        width: 0.28,
        taper: 0.58,
        curlAmplitude: 0.01,
        crossSection: "crescent",
      },
    },
    {
      id: "bangs-side-sweep",
      group: "bangs",
      name: "Wispy Side-Sweep",
      description: "Soft diagonal asymmetrically parted bangs.",
      guidePatch: {
        mirrorX: false,
        azimuthStartDeg: -54,
        azimuthEndDeg: 48,
        length: 1.05,
        fitToHead: 0.76,
      },
      paramsPatch: {
        strandCount: 15,
        width: 0.25,
        taper: 0.86,
        curlAmplitude: 0.032,
        clumping: 0.45,
        crossSection: "crescent",
      },
    },
    {
      id: "bangs-parted-framing",
      group: "bangs",
      name: "Parted Framing",
      description: "Clean temple-open hero forehead bangs.",
      guidePatch: {
        mirrorX: true,
        azimuthStartDeg: 14,
        azimuthEndDeg: 54,
        length: 0.96,
        fitToHead: 0.8,
      },
      paramsPatch: {
        strandCount: 9,
        width: 0.25,
        taper: 0.84,
        curlAmplitude: 0.022,
        crossSection: "crescent",
      },
    },
    {
      id: "bangs-slicked-up",
      group: "bangs",
      name: "Slicked Up",
      description: "Lifted rival crown with sharp swept temples.",
      guidePatch: {
        mirrorX: true,
        azimuthStartDeg: 18,
        azimuthEndDeg: 74,
        height: 0.08,
        fitToHead: 0.55,
        radialOffset: 0.1,
        length: 0.92,
      },
      paramsPatch: {
        strandCount: 10,
        width: 0.26,
        taper: 0.88,
        curlAmplitude: 0.025,
        crossSection: "diamond",
      },
    },
  ],
  sides: [
    {
      id: "sides-short-sideburns",
      group: "sides",
      name: "Short Sideburns",
      description: "Crisp short temple & ear-skimming points.",
      guidePatch: { length: 0.82, fitToHead: 0.85, radialOffset: 0.075 },
      paramsPatch: { strandCount: 6, width: 0.23, taper: 0.9, curlAmplitude: 0.015 },
    },
    {
      id: "sides-cheek-frame",
      group: "sides",
      name: "Cheek Frame",
      description: "Soft jawline-tucking side tendrils.",
      guidePatch: { length: 1.04, fitToHead: 0.78, radialOffset: 0.085 },
      paramsPatch: {
        strandCount: 8,
        width: 0.27,
        taper: 0.82,
        curlAmplitude: 0.022,
        crossSection: "crescent",
      },
    },
    {
      id: "sides-hime-straight",
      group: "sides",
      name: "Hime Straight",
      description: "Smooth princess-cut vertical cheek locks.",
      guidePatch: { length: 1.38, fitToHead: 0.82, radialOffset: 0.08 },
      paramsPatch: {
        strandCount: 8,
        width: 0.28,
        taper: 0.64,
        curlAmplitude: 0.012,
        crossSection: "crescent",
      },
    },
    {
      id: "sides-flared-wolf",
      group: "sides",
      name: "Flared Wolf",
      description: "Layered wavy locks kicking outward.",
      guidePatch: { length: 1.24, fitToHead: 0.56, radialOffset: 0.095 },
      paramsPatch: {
        strandCount: 9,
        width: 0.25,
        taper: 0.88,
        curlAmplitude: 0.055,
        curlFrequency: 1.6,
      },
    },
    {
      id: "sides-twin-tails",
      group: "sides",
      name: "Twin-Tail Cascades",
      description: "High dual twin-tails sweeping clear of torso.",
      guidePatch: {
        mirrorX: true,
        azimuthStartDeg: 66,
        azimuthEndDeg: 108,
        fitToHead: 0.25,
        radialOffset: 0.14,
        length: 1.48,
        controlPoints: [
          { id: "pst-0", pos: [0.88, 0.72, -0.14] },
          { id: "pst-1", pos: [1.38, 0.56, -0.24] },
          { id: "pst-2", pos: [1.56, -0.18, -0.34] },
          { id: "pst-3", pos: [1.44, -1.08, -0.4] },
        ],
      },
      paramsPatch: {
        strandCount: 10,
        width: 0.28,
        thickness: 0.1,
        taper: 0.78,
        clumping: 0.68,
        crossSection: "crescent",
      },
    },
  ],
  back: [
    {
      id: "back-short-textured",
      group: "back",
      name: "Short Textured",
      description: "Full cropped anime crown & nape spikes.",
      guidePatch: { length: 0.9, fitToHead: 0.72, radialOffset: 0.095 },
      paramsPatch: { strandCount: 22, width: 0.32, taper: 0.84, curlAmplitude: 0.04 },
    },
    {
      id: "back-curved-bob",
      group: "back",
      name: "Curved Bob",
      description: "Rounded jawline bob tucking gently inward.",
      guidePatch: {
        length: 0.96,
        fitToHead: 0.9,
        controlPoints: [
          { id: "pbb-0", pos: [0, 1.0, -0.18] },
          { id: "pbb-1", pos: [0, 0.48, -1.04] },
          { id: "pbb-2", pos: [0, -0.18, -1.06] },
          { id: "pbb-3", pos: [0, -0.78, -0.82] },
        ],
      },
      paramsPatch: {
        strandCount: 22,
        width: 0.33,
        taper: 0.72,
        curlAmplitude: 0.02,
        crossSection: "crescent",
      },
    },
    {
      id: "back-shoulder-wolf",
      group: "back",
      name: "Shoulder Wolf",
      description: "Layered shoulder-length flip & mullet tail.",
      guidePatch: {
        length: 1.42,
        fitToHead: 0.76,
        radialOffset: 0.085,
        controlPoints: [
          { id: "pbw-0", pos: [0, 1.0, -0.18] },
          { id: "pbw-1", pos: [0, 0.55, -1.04] },
          { id: "pbw-2", pos: [0, -0.25, -1.14] },
          { id: "pbw-3", pos: [0, -0.95, -1.18] },
        ],
      },
      paramsPatch: {
        strandCount: 22,
        width: 0.31,
        taper: 0.86,
        curlAmplitude: 0.055,
        curlFrequency: 1.7,
      },
    },
    {
      id: "back-waist-straight",
      group: "back",
      name: "Waist Straight",
      description: "Long silky waist-length straight curtain.",
      guidePatch: {
        length: 1.85,
        fitToHead: 0.88,
        azimuthStartDeg: 102,
        azimuthEndDeg: 258,
        controlPoints: [
          { id: "pbls-0", pos: [0, 1.0, -0.16] },
          { id: "pbls-1", pos: [0, 0.45, -1.05] },
          { id: "pbls-2", pos: [0, -0.45, -1.08] },
          { id: "pbls-3", pos: [0, -1.35, -1.04] },
        ],
      },
      paramsPatch: {
        strandCount: 24,
        width: 0.34,
        taper: 0.72,
        curlAmplitude: 0.02,
        crossSection: "crescent",
      },
    },
    {
      id: "back-high-ponytail",
      group: "back",
      name: "High Ponytail",
      description: "Gathered high rear crown ponytail arch.",
      guidePatch: {
        azimuthStartDeg: 148,
        azimuthEndDeg: 212,
        fitToHead: 0.22,
        radialOffset: 0.14,
        length: 1.45,
        controlPoints: [
          { id: "pbhp-0", pos: [0, 0.94, -0.58] },
          { id: "pbhp-1", pos: [0, 0.88, -1.24] },
          { id: "pbhp-2", pos: [0, 0.18, -1.44] },
          { id: "pbhp-3", pos: [0, -0.82, -1.32] },
        ],
      },
      paramsPatch: {
        strandCount: 16,
        width: 0.3,
        thickness: 0.1,
        taper: 0.82,
        clumping: 0.72,
        crossSection: "crescent",
      },
    },
    {
      id: "back-tapered-nape",
      group: "back",
      name: "Tapered Nape",
      description: "Neat short military/rival tapered back.",
      guidePatch: { length: 0.78, fitToHead: 0.9, radialOffset: 0.075 },
      paramsPatch: { strandCount: 20, width: 0.31, taper: 0.84, curlAmplitude: 0.015 },
    },
  ],
  ahoge: [
    {
      id: "ahoge-none",
      group: "ahoge",
      name: "None",
      description: "Clean crown with no antenna.",
      guidePatch: { visible: false },
      paramsPatch: { strandCount: 0 },
    },
    {
      id: "ahoge-classic-antenna",
      group: "ahoge",
      name: "Classic Antenna",
      description: "Single curved protagonist ahoge sprout.",
      guidePatch: { visible: true, length: 1.0, height: 0 },
      paramsPatch: { strandCount: 1, width: 0.11, taper: 0.94, curlAmplitude: 0.04 },
    },
    {
      id: "ahoge-twin-sprigs",
      group: "ahoge",
      name: "Twin Sprigs",
      description: "Playful pair of expressive top tufts.",
      guidePatch: { visible: true, length: 1.05, height: 0.02 },
      paramsPatch: { strandCount: 2, width: 0.1, taper: 0.95, curlAmplitude: 0.05 },
    },
    {
      id: "ahoge-wild-spikes",
      group: "ahoge",
      name: "Wild Spikes",
      description: "Three energetic spiky crown locks.",
      guidePatch: { visible: true, length: 1.15, height: 0.04 },
      paramsPatch: { strandCount: 3, width: 0.11, taper: 0.96, curlAmplitude: 0.06 },
    },
  ],
};

/** Replaces only one modular hair group (`bangs`/`sides`/`back`/`ahoge`), keeping sibling groups & colors intact. */
export function applyHairPartPreset(
  current: HairProjectState,
  group: HairGroupId,
  part: HairPartPreset,
): HairProjectState {
  const freshBase = createDefaultHairGuides().find((g) => g.group === group);
  let targetGuideId = "";
  const nextGuides = current.guides.map((g) => {
    if (g.group !== group) return g;
    targetGuideId = g.id;
    const base = freshBase ? { ...freshBase, id: g.id } : g;
    return {
      ...base,
      visible: part.guidePatch.visible ?? true,
      ...part.guidePatch,
      controlPoints: part.guidePatch.controlPoints
        ? part.guidePatch.controlPoints.map((cp) => ({
            id: cp.id,
            pos: [...cp.pos] as [number, number, number],
          }))
        : base.controlPoints.map((cp) => ({
            id: cp.id,
            pos: [...cp.pos] as [number, number, number],
          })),
    };
  });

  const baseParams = DEFAULT_PROCEDURAL_HAIR_PARAMS[group];
  return {
    ...current,
    activeGroup: group,
    guides: nextGuides,
    excludedProceduralIds: targetGuideId
      ? current.excludedProceduralIds.filter((id) => !id.startsWith(`proc-${targetGuideId}-`))
      : current.excludedProceduralIds,
    proceduralByGroup: {
      ...current.proceduralByGroup,
      [group]: {
        ...baseParams,
        ...part.paramsPatch,
      },
    },
  };
}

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
    calibration: { ...DEFAULT_HAIR_CALIBRATION, ...preset.calibration },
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
