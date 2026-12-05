import { userLsGet, userLsSet } from "../user-storage";
import { cloneHairProjectState } from "./hairPresets";
import { createDefaultMeshCullingState } from "./meshCulling";
import { createDefaultOutfitState } from "./outfitSystem";
import { DEFAULT_RENDERING_SETTINGS } from "./toonShader";
import { createDefaultAnimationState, createDefaultJointAdjustments } from "./animationPreview";
import {
  createDefaultProjectState,
  DEFAULT_VRM_META,
  type CharacterProjectState,
  type ModelSourceDescriptor,
} from "./projectState";

const PROJECT_LIBRARY_STORAGE_KEY = "koma-vroid3d-projects-v1";
const PROJECT_SNAPSHOT_VERSION = 3;

export interface SavedCharacterProjectEntry {
  id: string;
  name: string;
  updatedAt: number;
  modelName: string;
  thumbnailDataUrl?: string;
  state: CharacterProjectState;
}

export interface SerializedCharacterEnvelope {
  format: "inked-figure-studio-character";
  schemaVersion: number;
  exportedAt: string;
  state: CharacterProjectState;
}

/** Deep-clones a CharacterProjectState cleanly for undo/redo snapshots and storage. */
export function cloneCharacterProjectState(state: CharacterProjectState): CharacterProjectState {
  return {
    ...state,
    modelSource: { ...state.modelSource },
    bodySliders: { ...state.bodySliders },
    faceMorphs: { ...state.faceMorphs },
    skinColor: { ...state.skinColor },
    uvCalibration: { ...state.uvCalibration },
    layers: state.layers.map((l) => ({ ...l })),
    decals: state.decals.map((d) => ({ ...d })),
    hair: cloneHairProjectState(state.hair),
    outfits: {
      activeSetId: state.outfits.activeSetId,
      items: state.outfits.items.map((item) => ({ ...item })),
    },
    accessories: state.accessories.map((acc) => ({
      ...acc,
      position: [...acc.position] as [number, number, number],
      rotationDeg: [...acc.rotationDeg] as [number, number, number],
      scale: typeof acc.scale === "number" ? acc.scale : 1,
    })),
    meshCulling: {
      autoHideFromOutfits: state.meshCulling.autoHideFromOutfits,
      manualHiddenRegions: { ...state.meshCulling.manualHiddenRegions },
      previewHiddenWireframe: state.meshCulling.previewHiddenWireframe,
    },
    rendering: { ...state.rendering },
    animation: {
      ...state.animation,
      jointAdjustments: { ...state.animation.jointAdjustments },
    },
    vrmMeta: { ...state.vrmMeta },
  };
}

/** Serializes the full CharacterProjectState into pretty JSON for `.json` download or storage. */
export function serializeCharacterProjectJson(state: CharacterProjectState): string {
  const envelope: SerializedCharacterEnvelope = {
    format: "inked-figure-studio-character",
    schemaVersion: PROJECT_SNAPSHOT_VERSION,
    exportedAt: new Date().toISOString(),
    state: cloneCharacterProjectState(state),
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * Parses and migrates a saved character `.json` string (both Phase 1/2 raw states and
 * Phase 3 envelopes) into a validated `CharacterProjectState`, filling any missing fields.
 */
export function parseCharacterProjectJson(
  jsonText: string,
  fallbackModelSource: ModelSourceDescriptor,
): CharacterProjectState {
  const raw = JSON.parse(jsonText) as Record<string, unknown>;
  const candidate =
    raw &&
    raw.format === "inked-figure-studio-character" &&
    raw.state &&
    typeof raw.state === "object"
      ? (raw.state as Record<string, unknown>)
      : raw;

  if (!candidate || typeof candidate !== "object") {
    throw new Error("Invalid character project JSON structure.");
  }

  const modelSrcRaw = candidate.modelSource as Partial<ModelSourceDescriptor> | undefined;
  const modelSource: ModelSourceDescriptor =
    modelSrcRaw && typeof modelSrcRaw.url === "string" && typeof modelSrcRaw.key === "string"
      ? {
          key: modelSrcRaw.key,
          name: typeof modelSrcRaw.name === "string" ? modelSrcRaw.name : fallbackModelSource.name,
          url: modelSrcRaw.url,
          fallbackUrl: modelSrcRaw.fallbackUrl,
          ext: typeof modelSrcRaw.ext === "string" ? modelSrcRaw.ext : fallbackModelSource.ext,
          isCustom: Boolean(modelSrcRaw.isCustom),
        }
      : { ...fallbackModelSource };

  const defaults = createDefaultProjectState(modelSource);

  const partialBody = (candidate.bodySliders ?? {}) as Record<string, unknown>;
  const bodySliders = { ...defaults.bodySliders };
  for (const k of Object.keys(defaults.bodySliders) as Array<keyof typeof bodySliders>) {
    if (typeof partialBody[k] === "number" && Number.isFinite(partialBody[k])) {
      bodySliders[k] = partialBody[k] as number;
    }
  }

  const partialMorphs = (candidate.faceMorphs ?? {}) as Record<string, unknown>;
  const faceMorphs = { ...defaults.faceMorphs };
  for (const k of Object.keys(defaults.faceMorphs) as Array<keyof typeof faceMorphs>) {
    if (typeof partialMorphs[k] === "number" && Number.isFinite(partialMorphs[k])) {
      faceMorphs[k] = partialMorphs[k] as number;
    }
  }

  const skinColor = {
    ...defaults.skinColor,
    ...((candidate.skinColor && typeof candidate.skinColor === "object"
      ? candidate.skinColor
      : {}) as object),
  };

  const uvCalibration = {
    ...defaults.uvCalibration,
    ...((candidate.uvCalibration && typeof candidate.uvCalibration === "object"
      ? candidate.uvCalibration
      : {}) as object),
  };

  const layers = Array.isArray(candidate.layers)
    ? (candidate.layers as CharacterProjectState["layers"])
    : defaults.layers;
  const decals = Array.isArray(candidate.decals)
    ? (candidate.decals as CharacterProjectState["decals"])
    : defaults.decals;

  const hairRaw =
    candidate.hair && typeof candidate.hair === "object"
      ? (candidate.hair as Record<string, unknown>)
      : null;

  const hair = hairRaw
    ? cloneHairProjectState({
        ...defaults.hair,
        ...(hairRaw as unknown as CharacterProjectState["hair"]),
        calibration: {
          ...defaults.hair.calibration,
          ...((hairRaw.calibration && typeof hairRaw.calibration === "object"
            ? hairRaw.calibration
            : {}) as object),
        },
        physics: {
          ...defaults.hair.physics,
          ...((hairRaw.physics && typeof hairRaw.physics === "object"
            ? hairRaw.physics
            : {}) as object),
        },
      })
    : defaults.hair;

  const outfitsDefault = createDefaultOutfitState();
  const outfitsRaw = candidate.outfits;
  const outfits: CharacterProjectState["outfits"] =
    outfitsRaw &&
    typeof outfitsRaw === "object" &&
    !Array.isArray(outfitsRaw) &&
    Array.isArray((outfitsRaw as { items?: unknown }).items)
      ? {
          activeSetId:
            typeof (outfitsRaw as { activeSetId?: unknown }).activeSetId === "string"
              ? (outfitsRaw as { activeSetId: string }).activeSetId
              : null,
          items: (outfitsRaw as { items: CharacterProjectState["outfits"]["items"] }).items.map(
            (i) => ({ ...i }),
          ),
        }
      : outfitsDefault;

  const toTuple3 = (val: unknown, fallback: [number, number, number]): [number, number, number] =>
    Array.isArray(val) && val.length >= 3
      ? [
          Number(val[0]) || fallback[0],
          Number(val[1]) || fallback[1],
          Number(val[2]) || fallback[2],
        ]
      : [...fallback];

  const accessories: CharacterProjectState["accessories"] = Array.isArray(candidate.accessories)
    ? (candidate.accessories as Array<Record<string, unknown>>).map((acc, idx) => ({
        id: typeof acc.id === "string" ? acc.id : `acc-migrated-${idx}`,
        catalogId: typeof acc.catalogId === "string" ? acc.catalogId : "acc-custom-glb",
        name: typeof acc.name === "string" ? acc.name : "Accessory",
        visible: typeof acc.visible === "boolean" ? acc.visible : true,
        socket:
          typeof acc.socket === "string"
            ? (acc.socket as CharacterProjectState["accessories"][number]["socket"])
            : "Head",
        position: toTuple3(acc.position, [0, 0, 0]),
        rotationDeg: toTuple3(acc.rotationDeg, [0, 0, 0]),
        scale:
          typeof acc.scale === "number" && Number.isFinite(acc.scale)
            ? acc.scale
            : Array.isArray(acc.scale) && typeof acc.scale[0] === "number"
              ? acc.scale[0]
              : 1,
        mirrorX: Boolean(acc.mirrorX),
        primaryColor: typeof acc.primaryColor === "string" ? acc.primaryColor : "#1e293b",
        secondaryColor: typeof acc.secondaryColor === "string" ? acc.secondaryColor : "#38bdf8",
        metalness: typeof acc.metalness === "number" ? acc.metalness : 0.4,
        roughness: typeof acc.roughness === "number" ? acc.roughness : 0.45,
        customGlbFileKey:
          typeof acc.customGlbFileKey === "string" ? acc.customGlbFileKey : undefined,
      }))
    : [];

  const cullingDefault = createDefaultMeshCullingState();
  const cullingRaw = (candidate.meshCulling ?? {}) as Partial<CharacterProjectState["meshCulling"]>;
  const meshCulling: CharacterProjectState["meshCulling"] = {
    autoHideFromOutfits:
      typeof cullingRaw.autoHideFromOutfits === "boolean"
        ? cullingRaw.autoHideFromOutfits
        : cullingDefault.autoHideFromOutfits,
    manualHiddenRegions: {
      ...cullingDefault.manualHiddenRegions,
      ...(cullingRaw.manualHiddenRegions ?? {}),
    },
    previewHiddenWireframe:
      typeof cullingRaw.previewHiddenWireframe === "boolean"
        ? cullingRaw.previewHiddenWireframe
        : cullingDefault.previewHiddenWireframe,
  };

  const renderingRaw = (candidate.rendering ?? {}) as Partial<CharacterProjectState["rendering"]>;
  const rendering = {
    ...DEFAULT_RENDERING_SETTINGS,
    ...renderingRaw,
    shaderMode:
      renderingRaw.shaderMode === "studio" || renderingRaw.shaderMode === "toon"
        ? renderingRaw.shaderMode
        : DEFAULT_RENDERING_SETTINGS.shaderMode,
    stageTheme:
      renderingRaw.stageTheme === "studio-dark" || renderingRaw.stageTheme === "bright-anime"
        ? renderingRaw.stageTheme
        : DEFAULT_RENDERING_SETTINGS.stageTheme,
    shadingShift:
      typeof renderingRaw.shadingShift === "number" && Number.isFinite(renderingRaw.shadingShift)
        ? renderingRaw.shadingShift
        : DEFAULT_RENDERING_SETTINGS.shadingShift,
    faceShadingShift:
      typeof renderingRaw.faceShadingShift === "number" &&
      Number.isFinite(renderingRaw.faceShadingShift)
        ? renderingRaw.faceShadingShift
        : DEFAULT_RENDERING_SETTINGS.faceShadingShift,
    shadingToony:
      typeof renderingRaw.shadingToony === "number" && Number.isFinite(renderingRaw.shadingToony)
        ? renderingRaw.shadingToony
        : DEFAULT_RENDERING_SETTINGS.shadingToony,
    giEqualization:
      typeof renderingRaw.giEqualization === "number" &&
      Number.isFinite(renderingRaw.giEqualization)
        ? renderingRaw.giEqualization
        : DEFAULT_RENDERING_SETTINGS.giEqualization,
    outlineWidth:
      typeof renderingRaw.outlineWidth === "number" && renderingRaw.outlineWidth > 0
        ? renderingRaw.outlineWidth
        : DEFAULT_RENDERING_SETTINGS.outlineWidth,
  } as CharacterProjectState["rendering"];

  const animDefault = createDefaultAnimationState();
  const animRaw = (candidate.animation ?? {}) as Partial<CharacterProjectState["animation"]>;
  const animation: CharacterProjectState["animation"] = {
    ...animDefault,
    ...animRaw,
    jointAdjustments: {
      ...createDefaultJointAdjustments(),
      ...(animRaw.jointAdjustments ?? {}),
    },
  };

  const vrmMeta = {
    ...DEFAULT_VRM_META,
    ...((candidate.vrmMeta && typeof candidate.vrmMeta === "object"
      ? candidate.vrmMeta
      : {}) as object),
  };

  return {
    version: 1,
    projectName:
      typeof candidate.projectName === "string" && candidate.projectName.trim()
        ? candidate.projectName.trim()
        : defaults.projectName,
    modelSource,
    bodySliders,
    faceMorphs,
    skinColor,
    uvCalibration,
    layers,
    decals,
    activeExpression:
      typeof candidate.activeExpression === "string"
        ? (candidate.activeExpression as CharacterProjectState["activeExpression"])
        : defaults.activeExpression,
    cameraPreset:
      typeof candidate.cameraPreset === "string"
        ? (candidate.cameraPreset as CharacterProjectState["cameraPreset"])
        : defaults.cameraPreset,
    hair,
    outfits,
    accessories,
    meshCulling,
    rendering,
    animation,
    vrmMeta,
  };
}

export function loadSavedCharacterProjects(): SavedCharacterProjectEntry[] {
  const raw = userLsGet(PROJECT_LIBRARY_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedCharacterProjectEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveCharacterProjects(entries: SavedCharacterProjectEntry[]): boolean {
  try {
    return userLsSet(PROJECT_LIBRARY_STORAGE_KEY, JSON.stringify(entries), "library");
  } catch {
    return false;
  }
}

export function upsertSavedCharacterProject(
  entry: SavedCharacterProjectEntry,
): SavedCharacterProjectEntry[] {
  const existing = loadSavedCharacterProjects();
  const clonedEntry: SavedCharacterProjectEntry = {
    ...entry,
    state: cloneCharacterProjectState(entry.state),
  };
  const idx = existing.findIndex((item) => item.id === clonedEntry.id);
  const next =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? clonedEntry : item))
      : [clonedEntry, ...existing];
  saveCharacterProjects(next);
  return next;
}

export function renameSavedCharacterProject(
  id: string,
  newName: string,
): SavedCharacterProjectEntry[] {
  const clean = newName.trim();
  const existing = loadSavedCharacterProjects();
  if (!clean) return existing;
  const next = existing.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          name: clean,
          updatedAt: Date.now(),
          state: { ...entry.state, projectName: clean },
        }
      : entry,
  );
  saveCharacterProjects(next);
  return next;
}

export function deleteSavedCharacterProject(id: string): SavedCharacterProjectEntry[] {
  const existing = loadSavedCharacterProjects();
  const next = existing.filter((entry) => entry.id !== id);
  saveCharacterProjects(next);
  return next;
}
