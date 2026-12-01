import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal2,
  ImagePlus,
  Layers,
  Palette,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  Wind,
} from "lucide-react";
import {
  HAIR_GROUP_COLORS,
  HAIR_GROUP_LABELS,
  type HairGroupId,
  type HairGuideConfig,
} from "@/lib/vroid3d/hairGuides";
import {
  HAIR_BASE_TEXTURE_LABELS,
  HAIR_HIGHLIGHT_PRESET_LABELS,
  hslToRgb,
  parseHexToRgb,
  rgbToHexString,
  rgbToHsl,
  type HairBaseTexturePreset,
  type HairColorCalibration,
  type HairHighlightPreset,
} from "@/lib/vroid3d/hairMaterials";
import {
  DEFAULT_HAIR_PHYSICS,
  type HairPhysicsState,
  type HeadMotionTestMode,
} from "@/lib/vroid3d/hairPhysics";
import type { HairProjectState, HairShapePreset } from "@/lib/vroid3d/hairPresets";
import type {
  HairCrossSection,
  HairStrandData,
  ProceduralHairParams,
} from "@/lib/vroid3d/hairSplineEngine";
import type { ViewportInteractionMode } from "@/lib/vroid3d/viewport";

export type HairLeftTab = "strands" | "guides" | "presets";

interface HairSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue?: string;
  accentClass?: string;
  testId?: string;
  onChange: (value: number) => void;
}

function HairSlider({
  label,
  value,
  min,
  max,
  step,
  displayValue,
  accentClass = "accent-cyan-400",
  testId,
  onChange,
}: HairSliderProps) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-300 font-medium">{label}</span>
        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
          {displayValue ?? value.toFixed(2)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        data-testid={testId}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className={`w-full h-1.5 rounded-lg appearance-none bg-slate-800 cursor-pointer ${accentClass}`}
      />
    </label>
  );
}

const HAIR_GROUPS: HairGroupId[] = ["bangs", "sides", "back", "ahoge"];

const CROSS_SECTION_LABELS: { id: HairCrossSection; label: string }[] = [
  { id: "diamond", label: "Diamond" },
  { id: "crescent", label: "Ribbon" },
  { id: "tube", label: "Tube" },
];

export interface HairLeftSidebarProps {
  hair: HairProjectState;
  leftTab: HairLeftTab;
  onChangeLeftTab: (tab: HairLeftTab) => void;
  selectedStrandId: string | null;
  onSelectStrand: (id: string | null) => void;
  interactionMode: ViewportInteractionMode;
  onChangeInteractionMode: (mode: ViewportInteractionMode) => void;
  drawBrush: { width: number; thickness: number; mirrorX: boolean; crossSection: HairCrossSection };
  onChangeDrawBrush: (
    patch: Partial<{
      width: number;
      thickness: number;
      mirrorX: boolean;
      crossSection: HairCrossSection;
    }>,
  ) => void;
  onUpdateHair: (updater: (prev: HairProjectState) => HairProjectState) => void;
  onConvertProceduralToEditable: (group: HairGroupId) => void;
  onDuplicateStrand: (id: string) => void;
  onDeleteStrand: (id: string) => void;
  onUndoLastDrawn: () => void;
  allPresets: HairShapePreset[];
  onApplyPreset: (preset: HairShapePreset) => void;
  onSaveUserPreset: (name: string) => void;
  onRenameUserPreset: (id: string, name: string) => void;
  onDeleteUserPreset: (id: string) => void;
  onExportPresetJson: (preset: HairShapePreset) => void;
  onImportPresetJson: (raw: string) => void;
}

export function HairLeftSidebar({
  hair,
  leftTab,
  onChangeLeftTab,
  selectedStrandId,
  onSelectStrand,
  interactionMode,
  onChangeInteractionMode,
  drawBrush,
  onChangeDrawBrush,
  onUpdateHair,
  onConvertProceduralToEditable,
  onDuplicateStrand,
  onDeleteStrand,
  onUndoLastDrawn,
  allPresets,
  onApplyPreset,
  onSaveUserPreset,
  onRenameUserPreset,
  onDeleteUserPreset,
  onExportPresetJson,
  onImportPresetJson,
}: HairLeftSidebarProps) {
  const [newPresetName, setNewPresetName] = useState("My Hairstyle");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeGroup = hair.activeGroup;
  const activeGuide: HairGuideConfig | undefined =
    hair.guides.find((g) => g.group === activeGroup) ?? hair.guides[0];
  const procParams: ProceduralHairParams = hair.proceduralByGroup[activeGroup];
  const groupEditableStrands = hair.editableStrands.filter((s) => s.group === activeGroup);
  const selectedStrand: HairStrandData | null =
    hair.editableStrands.find((s) => s.id === selectedStrandId) ?? null;

  const updateGuide = (guideId: string, patch: Partial<HairGuideConfig>) => {
    onUpdateHair((prev) => ({
      ...prev,
      guides: prev.guides.map((g) => (g.id === guideId ? { ...g, ...patch } : g)),
    }));
  };

  const updateProc = (group: HairGroupId, patch: Partial<ProceduralHairParams>) => {
    onUpdateHair((prev) => ({
      ...prev,
      proceduralByGroup: {
        ...prev.proceduralByGroup,
        [group]: { ...prev.proceduralByGroup[group], ...patch },
      },
    }));
  };

  const updateStrand = (id: string, patch: Partial<HairStrandData>) => {
    onUpdateHair((prev) => ({
      ...prev,
      editableStrands: prev.editableStrands.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (typeof reader.result === "string") {
          onImportPresetJson(reader.result);
        }
      } catch (err) {
        setImportError(err instanceof Error ? err.message : "Invalid preset JSON");
      }
    };
    reader.readAsText(file);
  };

  return (
    <aside className="w-[300px] xl:w-[325px] shrink-0 border-r border-slate-800 bg-[#121622] flex flex-col min-h-0">
      <input
        ref={jsonFileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportJsonFile}
      />

      {/* Left Hair Tab Bar */}
      <div className="grid grid-cols-3 border-b border-slate-800 bg-[#0e121b] p-1 gap-1 shrink-0">
        {(
          [
            { id: "strands", label: "Strands", icon: Scissors },
            { id: "guides", label: "Guides", icon: Layers },
            { id: "presets", label: "Presets", icon: Sparkles },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`hair-left-tab-${id}`}
            onClick={() => onChangeLeftTab(id)}
            className={`flex items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-semibold transition-colors ${
              leftTab === id
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Group Selector Strip (always visible on Strands/Guides) */}
      {leftTab !== "presets" && (
        <div className="p-2.5 border-b border-slate-800 bg-[#0f131e] space-y-1.5 shrink-0">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Hair Group</span>
            <span className="font-mono text-slate-500">
              {groupEditableStrands.length} custom · {procParams.strandCount} proc
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {HAIR_GROUPS.map((g) => {
              const active = activeGroup === g;
              const label = g === "ahoge" ? "Ahoge" : HAIR_GROUP_LABELS[g];
              return (
                <button
                  key={g}
                  type="button"
                  data-testid={`hair-group-${g}`}
                  onClick={() =>
                    onUpdateHair((prev) => ({
                      ...prev,
                      activeGroup: g,
                    }))
                  }
                  className={`rounded px-1.5 py-1 text-[10px] font-semibold border transition-colors ${
                    active
                      ? "border-cyan-400/70 bg-cyan-500/20 text-white"
                      : "border-slate-800 bg-[#141926] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full mr-1 align-middle"
                    style={{ backgroundColor: HAIR_GROUP_COLORS[g] }}
                  />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* ==================== TAB 1: PROCEDURAL & EDITABLE STRANDS ==================== */}
        {leftTab === "strands" && (
          <>
            {/* Procedural Generator Controls for Active Group */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Procedural Generator ({HAIR_GROUP_LABELS[activeGroup]})
                </span>
                {activeGuide && (
                  <button
                    type="button"
                    onClick={() => updateGuide(activeGuide.id, { visible: !activeGuide.visible })}
                    title={activeGuide.visible ? "Hide group" : "Show group"}
                    className="text-slate-400 hover:text-white"
                  >
                    {activeGuide.visible ? (
                      <Eye className="h-3.5 w-3.5 text-cyan-400" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-slate-600" />
                    )}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1">
                {CROSS_SECTION_LABELS.map((cs) => (
                  <button
                    key={cs.id}
                    type="button"
                    onClick={() => updateProc(activeGroup, { crossSection: cs.id })}
                    className={`rounded py-1 text-[10px] font-semibold border transition-colors ${
                      procParams.crossSection === cs.id
                        ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                        : "border-slate-800 bg-[#141926] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {cs.label}
                  </button>
                ))}
              </div>

              <HairSlider
                label="Strand Count"
                value={procParams.strandCount}
                min={0}
                max={26}
                step={1}
                displayValue={`${procParams.strandCount}`}
                testId="proc-strand-count"
                onChange={(v) => updateProc(activeGroup, { strandCount: Math.round(v) })}
              />
              <div className="grid grid-cols-2 gap-2">
                <HairSlider
                  label="Width"
                  value={procParams.width}
                  min={0.05}
                  max={0.36}
                  step={0.005}
                  onChange={(v) => updateProc(activeGroup, { width: v })}
                />
                <HairSlider
                  label="Thickness"
                  value={procParams.thickness}
                  min={0.02}
                  max={0.18}
                  step={0.005}
                  onChange={(v) => updateProc(activeGroup, { thickness: v })}
                />
              </div>
              <HairSlider
                label="Root-to-Tip Taper"
                value={procParams.taper}
                min={0.2}
                max={1.0}
                step={0.02}
                displayValue={`${Math.round(procParams.taper * 100)}%`}
                onChange={(v) => updateProc(activeGroup, { taper: v })}
              />
              <div className="grid grid-cols-2 gap-2">
                <HairSlider
                  label="Wave / Curl"
                  value={procParams.curlAmplitude}
                  min={0}
                  max={0.16}
                  step={0.005}
                  onChange={(v) => updateProc(activeGroup, { curlAmplitude: v })}
                />
                <HairSlider
                  label="Clumping"
                  value={procParams.clumping}
                  min={0}
                  max={0.95}
                  step={0.02}
                  onChange={(v) => updateProc(activeGroup, { clumping: v })}
                />
              </div>
              <HairSlider
                label="Axial Twist"
                value={procParams.twistDeg}
                min={-120}
                max={120}
                step={2}
                displayValue={`${Math.round(procParams.twistDeg)}°`}
                onChange={(v) => updateProc(activeGroup, { twistDeg: v })}
              />

              <button
                type="button"
                data-testid="convert-proc-strands-btn"
                disabled={procParams.strandCount <= 0}
                onClick={() => onConvertProceduralToEditable(activeGroup)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded border border-indigo-400/50 bg-indigo-500/20 py-1.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/30 disabled:opacity-35 transition-colors"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Convert Procedural to Editable Strands
              </button>
            </section>

            {/* Hand-Drawn & Converted Editable Strands List */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Editable Strands ({hair.editableStrands.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeInteractionMode(interactionMode === "draw-hair" ? "orbit" : "draw-hair")
                  }
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold border ${
                    interactionMode === "draw-hair"
                      ? "border-cyan-400 bg-cyan-500 text-slate-950"
                      : "border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25"
                  }`}
                >
                  <Pencil className="h-3 w-3" />
                  {interactionMode === "draw-hair" ? "Drawing..." : "Draw Lock"}
                </button>
              </div>

              {hair.editableStrands.length === 0 ? (
                <div className="rounded border border-dashed border-slate-800 bg-[#141926] p-2.5 text-[10px] text-slate-400 leading-relaxed">
                  No editable strands yet. Use{" "}
                  <span className="text-indigo-300 font-semibold">Convert Procedural</span> above or{" "}
                  <span className="text-cyan-300 font-semibold">Draw Hair Stroke</span> in the
                  viewport to sketch custom locks.
                </div>
              ) : (
                <div className="space-y-1 max-h-[160px] overflow-y-auto pr-0.5">
                  {hair.editableStrands.map((st) => {
                    const isSel = selectedStrand?.id === st.id;
                    return (
                      <div
                        key={st.id}
                        onClick={() => onSelectStrand(st.id)}
                        data-testid={`editable-strand-${st.id}`}
                        className={`flex items-center gap-1.5 rounded px-2 py-1 cursor-pointer border text-[11px] transition-colors ${
                          isSel
                            ? "border-cyan-500/60 bg-cyan-500/15 text-white"
                            : "border-slate-800 bg-[#141926] text-slate-300 hover:border-slate-700"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateStrand(st.id, { visible: !st.visible });
                          }}
                          className="text-slate-400 hover:text-white"
                        >
                          {st.visible ? (
                            <Eye className="h-3 w-3 text-cyan-400" />
                          ) : (
                            <EyeOff className="h-3 w-3 text-slate-600" />
                          )}
                        </button>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: HAIR_GROUP_COLORS[st.group] }}
                        />
                        <span className="truncate flex-1 font-medium">{st.name}</span>
                        {st.mirrorX && (
                          <span className="rounded bg-indigo-500/20 px-1 text-[9px] text-indigo-300">
                            2×
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateStrand(st.id);
                          }}
                          title="Duplicate strand"
                          className="text-slate-400 hover:text-cyan-300"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteStrand(st.id);
                          }}
                          title="Delete strand"
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Selected Editable Strand Inspector */}
              {selectedStrand && (
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-cyan-200 truncate">
                      {selectedStrand.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateStrand(selectedStrand.id, { mirrorX: !selectedStrand.mirrorX })
                      }
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold border ${
                        selectedStrand.mirrorX
                          ? "border-indigo-400/60 bg-indigo-500/20 text-indigo-200"
                          : "border-slate-700 bg-slate-800 text-slate-400"
                      }`}
                    >
                      <FlipHorizontal2 className="h-3 w-3" />
                      {selectedStrand.mirrorX ? "Symmetry ON" : "Single"}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <HairSlider
                      label="Width"
                      value={selectedStrand.width}
                      min={0.04}
                      max={0.4}
                      step={0.005}
                      onChange={(v) => updateStrand(selectedStrand.id, { width: v })}
                    />
                    <HairSlider
                      label="Thickness"
                      value={selectedStrand.thickness}
                      min={0.02}
                      max={0.2}
                      step={0.005}
                      onChange={(v) => updateStrand(selectedStrand.id, { thickness: v })}
                    />
                  </div>
                  <HairSlider
                    label="Tip Taper"
                    value={selectedStrand.taper}
                    min={0.15}
                    max={1}
                    step={0.02}
                    onChange={(v) => updateStrand(selectedStrand.id, { taper: v })}
                  />
                  <HairSlider
                    label="Twist"
                    value={selectedStrand.twistDeg}
                    min={-180}
                    max={180}
                    step={2}
                    displayValue={`${Math.round(selectedStrand.twistDeg)}°`}
                    onChange={(v) => updateStrand(selectedStrand.id, { twistDeg: v })}
                  />
                </div>
              )}
            </section>
          </>
        )}

        {/* ==================== TAB 2: 3D HAIR GUIDES & HAND-DRAWN STROKE TOOLS ==================== */}
        {leftTab === "guides" && (
          <>
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Guide Controls
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="toggle-hair-guides-btn"
                    onClick={() =>
                      onUpdateHair((prev) => ({ ...prev, showGuides: !prev.showGuides }))
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold border ${
                      hair.showGuides
                        ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                        : "border-slate-700 bg-slate-800 text-slate-400"
                    }`}
                  >
                    {hair.showGuides ? "Guides Visible" : "Show Guides"}
                  </button>
                </div>
              </div>

              {activeGuide && (
                <>
                  <div className="flex items-center justify-between rounded border border-slate-800 bg-[#141926] px-2 py-1 text-[11px]">
                    <span className="font-semibold text-slate-200">{activeGuide.name}</span>
                    <button
                      type="button"
                      onClick={() => updateGuide(activeGuide.id, { mirrorX: !activeGuide.mirrorX })}
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        activeGuide.mirrorX
                          ? "bg-indigo-500/25 text-indigo-200"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      <FlipHorizontal2 className="h-3 w-3" />
                      {activeGuide.mirrorX ? "Mirror X" : "1-Side"}
                    </button>
                  </div>

                  <HairSlider
                    label="Guide Height"
                    value={activeGuide.height}
                    min={-0.35}
                    max={0.35}
                    step={0.01}
                    displayValue={`${activeGuide.height >= 0 ? "+" : ""}${activeGuide.height.toFixed(2)}`}
                    onChange={(v) => updateGuide(activeGuide.id, { height: v })}
                  />
                  <HairSlider
                    label="Radial / Surface Offset"
                    value={activeGuide.radialOffset}
                    min={0.02}
                    max={0.42}
                    step={0.01}
                    onChange={(v) => updateGuide(activeGuide.id, { radialOffset: v })}
                  />
                  <HairSlider
                    label="Fit-to-Head Tension"
                    value={activeGuide.fitToHead}
                    min={0}
                    max={1}
                    step={0.02}
                    displayValue={`${Math.round(activeGuide.fitToHead * 100)}%`}
                    onChange={(v) => updateGuide(activeGuide.id, { fitToHead: v })}
                  />
                  <HairSlider
                    label="Hair Length"
                    value={activeGuide.length}
                    min={0.4}
                    max={2.4}
                    step={0.02}
                    displayValue={`${Math.round(activeGuide.length * 100)}%`}
                    testId="guide-length-slider"
                    onChange={(v) => updateGuide(activeGuide.id, { length: v })}
                  />
                </>
              )}
            </section>

            {/* Draw Stroke Brush Settings */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  3D Stroke Brush
                </span>
                <label className="inline-flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={drawBrush.mirrorX}
                    onChange={(e) => onChangeDrawBrush({ mirrorX: e.target.checked })}
                    className="h-3 w-3 accent-cyan-400"
                  />
                  Mirror X
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <HairSlider
                  label="Stroke Width"
                  value={drawBrush.width}
                  min={0.05}
                  max={0.34}
                  step={0.005}
                  onChange={(v) => onChangeDrawBrush({ width: v })}
                />
                <HairSlider
                  label="Depth"
                  value={drawBrush.thickness}
                  min={0.02}
                  max={0.16}
                  step={0.005}
                  onChange={(v) => onChangeDrawBrush({ thickness: v })}
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onUndoLastDrawn}
                  disabled={hair.editableStrands.length === 0}
                  className="flex-1 rounded border border-slate-700 bg-slate-800/80 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                >
                  Undo Stroke
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateHair((prev) => ({ ...prev, editableStrands: [] }))}
                  disabled={hair.editableStrands.length === 0}
                  className="rounded border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-35"
                >
                  Clear Custom
                </button>
              </div>

              <p className="text-[10px] leading-relaxed text-slate-400">
                Use <span className="text-cyan-300 font-semibold">Draw Hair Stroke</span> in the top
                viewport bar to sketch spline strands over guides, or{" "}
                <span className="text-emerald-300 font-semibold">Edit Points</span> to drag 3D guide
                handles directly. Hold <kbd className="rounded bg-slate-800 px-1">Alt</kbd> or
                Right-Drag anytime to orbit.
              </p>
            </section>
          </>
        )}

        {/* ==================== TAB 3: SAVED HAIR SHAPE PRESETS ==================== */}
        {leftTab === "presets" && (
          <>
            {/* Save Current Hairstyle */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                Save Current Hairstyle
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="Preset name..."
                  className="flex-1 min-w-0 rounded border border-slate-700 bg-[#141926] px-2 py-1 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="save-hair-preset-btn"
                  onClick={() => onSaveUserPreset(newPresetName)}
                  className="inline-flex items-center gap-1 rounded bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => jsonFileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800/80 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-800"
                >
                  <Upload className="h-3 w-3 text-cyan-400" />
                  Import Preset JSON
                </button>
              </div>
              {importError && <div className="text-[10px] text-rose-400">{importError}</div>}
            </section>

            {/* Preset Library List */}
            <section className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Hairstyle Presets ({allPresets.length})
              </div>
              {allPresets.map((preset) => {
                const isActive = hair.activePresetId === preset.id;
                const isRenaming = renamingId === preset.id;
                return (
                  <div
                    key={preset.id}
                    data-testid={`hair-preset-card-${preset.id}`}
                    className={`rounded-lg border p-2.5 space-y-1.5 transition-colors ${
                      isActive
                        ? "border-cyan-400/70 bg-cyan-500/12"
                        : "border-slate-800 bg-[#0f131e] hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-3 w-3 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: preset.calibration.baseColor }}
                      />
                      {isRenaming ? (
                        <input
                          type="text"
                          value={renameDraft}
                          autoFocus
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              onRenameUserPreset(preset.id, renameDraft);
                              setRenamingId(null);
                            }
                          }}
                          className="flex-1 min-w-0 rounded border border-cyan-500 bg-[#141926] px-1.5 py-0.5 text-xs text-white"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onApplyPreset(preset)}
                          className="flex-1 text-left text-xs font-semibold text-slate-100 truncate hover:text-cyan-300"
                        >
                          {preset.name}
                        </button>
                      )}

                      {preset.isBuiltin ? (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-mono text-slate-400">
                          Built-in
                        </span>
                      ) : (
                        <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-mono text-indigo-300">
                          Saved
                        </span>
                      )}
                    </div>

                    <p className="text-[10px] text-slate-400 leading-snug">{preset.description}</p>

                    <div className="flex items-center gap-1 pt-0.5">
                      <button
                        type="button"
                        data-testid={`apply-hair-preset-${preset.id}`}
                        onClick={() => onApplyPreset(preset)}
                        className={`flex-1 rounded py-1 text-[10px] font-semibold transition-colors ${
                          isActive
                            ? "bg-cyan-500 text-slate-950"
                            : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                        }`}
                      >
                        {isActive ? "Active Style" : "Apply Preset"}
                      </button>

                      <button
                        type="button"
                        onClick={() => onExportPresetJson(preset)}
                        title="Export preset JSON"
                        className="rounded border border-slate-700 bg-slate-800/70 p-1 text-slate-300 hover:text-cyan-300"
                      >
                        <Download className="h-3 w-3" />
                      </button>

                      {!preset.isBuiltin && (
                        <>
                          {isRenaming ? (
                            <button
                              type="button"
                              onClick={() => {
                                onRenameUserPreset(preset.id, renameDraft);
                                setRenamingId(null);
                              }}
                              title="Confirm rename"
                              className="rounded border border-emerald-500/50 bg-emerald-500/20 p-1 text-emerald-300"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(preset.id);
                                setRenameDraft(preset.name);
                              }}
                              title="Rename preset"
                              className="rounded border border-slate-700 bg-slate-800/70 p-1 text-slate-300 hover:text-white"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onDeleteUserPreset(preset.id)}
                            title="Delete saved preset"
                            className="rounded border border-slate-700 bg-slate-800/70 p-1 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}

export interface HairRightSidebarProps {
  hair: HairProjectState;
  basePreviewCanvas: HTMLCanvasElement | null;
  highlightPreviewCanvas: HTMLCanvasElement | null;
  onUpdateHair: (updater: (prev: HairProjectState) => HairProjectState) => void;
  onResetPhysics: () => void;
}

const HEAD_MOTION_MODES: { id: HeadMotionTestMode; label: string }[] = [
  { id: "still", label: "Still" },
  { id: "turn", label: "Turn" },
  { id: "nod", label: "Nod" },
  { id: "shake", label: "Shake" },
];

export function HairRightSidebar({
  hair,
  basePreviewCanvas,
  highlightPreviewCanvas,
  onUpdateHair,
  onResetPhysics,
}: HairRightSidebarProps) {
  const [openMat, setOpenMat] = useState(true);
  const [openHl, setOpenHl] = useState(true);
  const [openPhys, setOpenPhys] = useState(true);
  const [colorTab, setColorTab] = useState<"hsl" | "rgb">("hsl");

  const baseThumbRef = useRef<HTMLCanvasElement | null>(null);
  const hlThumbRef = useRef<HTMLCanvasElement | null>(null);
  const baseImgInputRef = useRef<HTMLInputElement | null>(null);
  const hlImgInputRef = useRef<HTMLInputElement | null>(null);

  const cal = hair.calibration;
  const phys = hair.physics;
  const baseRgb = parseHexToRgb(cal.baseColor);
  const baseHsl = rgbToHsl(baseRgb.r, baseRgb.g, baseRgb.b);

  // Paint compact Base & Highlight texture thumbnails whenever calibration changes
  useEffect(() => {
    if (baseThumbRef.current && basePreviewCanvas) {
      const ctx = baseThumbRef.current.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 96, 64);
        ctx.drawImage(basePreviewCanvas, 0, 0, 96, 64);
      }
    }
    if (hlThumbRef.current && highlightPreviewCanvas) {
      const ctx = hlThumbRef.current.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 96, 64);
        ctx.drawImage(highlightPreviewCanvas, 0, 0, 96, 64);
      }
    }
  }, [cal, basePreviewCanvas, highlightPreviewCanvas]);

  const updateCal = (patch: Partial<HairColorCalibration>) => {
    onUpdateHair((prev) => ({
      ...prev,
      calibration: { ...prev.calibration, ...patch },
    }));
  };

  const updatePhys = (patch: Partial<HairPhysicsState>) => {
    onUpdateHair((prev) => ({
      ...prev,
      physics: { ...prev.physics, ...patch },
    }));
  };

  const handleUploadTexture = (
    target: "base" | "highlight",
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      if (target === "base") {
        updateCal({ customBaseImageDataUrl: reader.result });
      } else {
        updateCal({ customHighlightImageDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside className="w-[300px] xl:w-[325px] shrink-0 border-l border-slate-800 bg-[#121622] overflow-y-auto p-3 space-y-3">
      <input
        ref={baseImgInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={(e) => handleUploadTexture("base", e)}
      />
      <input
        ref={hlImgInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={(e) => handleUploadTexture("highlight", e)}
      />

      {/* ==================== 1. BASE HAIR TEXTURE & COLOR CALIBRATION ==================== */}
      <section className="rounded-lg border border-slate-800 bg-[#0f131e] overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenMat((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 bg-[#141926] text-xs font-semibold text-slate-100"
        >
          <span className="flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5 text-cyan-400" />
            Base Hair Color & Texture
          </span>
          {openMat ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        {openMat && (
          <div className="p-3 space-y-2.5">
            {/* Dual Live Base + Highlight Texture Strip */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>Base Texture</span>
                  <button
                    type="button"
                    onClick={() => baseImgInputRef.current?.click()}
                    className="text-cyan-300 hover:underline inline-flex items-center gap-0.5"
                  >
                    <ImagePlus className="h-2.5 w-2.5" /> PNG
                  </button>
                </div>
                <canvas
                  ref={baseThumbRef}
                  width={96}
                  height={64}
                  className="w-full h-12 rounded border border-slate-700 bg-[#090c12]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>Highlight Map</span>
                  <button
                    type="button"
                    onClick={() => hlImgInputRef.current?.click()}
                    className="text-amber-300 hover:underline inline-flex items-center gap-0.5"
                  >
                    <ImagePlus className="h-2.5 w-2.5" /> PNG
                  </button>
                </div>
                <canvas
                  ref={hlThumbRef}
                  width={96}
                  height={64}
                  className="w-full h-12 rounded border border-slate-700 bg-[#090c12]"
                />
              </div>
            </div>

            {/* Base Texture Preset Selector */}
            <div className="grid grid-cols-2 gap-1">
              {(Object.keys(HAIR_BASE_TEXTURE_LABELS) as HairBaseTexturePreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    updateCal({ baseTexturePreset: key, customBaseImageDataUrl: undefined })
                  }
                  className={`rounded px-2 py-1 text-[10px] font-semibold border truncate ${
                    cal.baseTexturePreset === key && !cal.customBaseImageDataUrl
                      ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                      : "border-slate-800 bg-[#141926] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {HAIR_BASE_TEXTURE_LABELS[key]}
                </button>
              ))}
            </div>

            {/* Color Picker + RGB/HSL Mode */}
            <div className="flex items-center gap-1.5">
              <label className="flex-1 flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2 py-1 text-[11px]">
                <span className="text-slate-300 font-medium">Base Color</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-slate-400 uppercase">
                    {cal.baseColor}
                  </span>
                  <input
                    type="color"
                    data-testid="hair-base-color-picker"
                    value={cal.baseColor}
                    onChange={(e) => updateCal({ baseColor: e.target.value })}
                    className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                  />
                </div>
              </label>

              <div className="flex rounded border border-slate-700 bg-[#0b0f17] p-0.5 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setColorTab("hsl")}
                  className={`rounded-xs px-1.5 py-0.5 ${
                    colorTab === "hsl" ? "bg-cyan-500 text-slate-950" : "text-slate-400"
                  }`}
                >
                  HSL
                </button>
                <button
                  type="button"
                  onClick={() => setColorTab("rgb")}
                  className={`rounded-xs px-1.5 py-0.5 ${
                    colorTab === "rgb" ? "bg-cyan-500 text-slate-950" : "text-slate-400"
                  }`}
                >
                  RGB
                </button>
              </div>
            </div>

            {colorTab === "hsl" ? (
              <div className="space-y-2">
                <HairSlider
                  label="Hue"
                  value={baseHsl.h}
                  min={0}
                  max={360}
                  step={1}
                  displayValue={`${baseHsl.h}°`}
                  onChange={(h) => {
                    const rgb = hslToRgb(h, baseHsl.s, baseHsl.l);
                    updateCal({ baseColor: rgbToHexString(rgb.r, rgb.g, rgb.b) });
                  }}
                />
                <HairSlider
                  label="Saturation"
                  value={baseHsl.s}
                  min={0}
                  max={100}
                  step={1}
                  displayValue={`${baseHsl.s}%`}
                  onChange={(s) => {
                    const rgb = hslToRgb(baseHsl.h, s, baseHsl.l);
                    updateCal({ baseColor: rgbToHexString(rgb.r, rgb.g, rgb.b) });
                  }}
                />
                <HairSlider
                  label="Lightness"
                  value={baseHsl.l}
                  min={5}
                  max={92}
                  step={1}
                  displayValue={`${baseHsl.l}%`}
                  onChange={(l) => {
                    const rgb = hslToRgb(baseHsl.h, baseHsl.s, l);
                    updateCal({ baseColor: rgbToHexString(rgb.r, rgb.g, rgb.b) });
                  }}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <HairSlider
                  label="Red"
                  value={baseRgb.r}
                  min={0}
                  max={255}
                  step={1}
                  accentClass="accent-rose-400"
                  displayValue={`${baseRgb.r}`}
                  onChange={(r) =>
                    updateCal({ baseColor: rgbToHexString(r, baseRgb.g, baseRgb.b) })
                  }
                />
                <HairSlider
                  label="Green"
                  value={baseRgb.g}
                  min={0}
                  max={255}
                  step={1}
                  accentClass="accent-emerald-400"
                  displayValue={`${baseRgb.g}`}
                  onChange={(g) =>
                    updateCal({ baseColor: rgbToHexString(baseRgb.r, g, baseRgb.b) })
                  }
                />
                <HairSlider
                  label="Blue"
                  value={baseRgb.b}
                  min={0}
                  max={255}
                  step={1}
                  accentClass="accent-sky-400"
                  displayValue={`${baseRgb.b}`}
                  onChange={(b) =>
                    updateCal({ baseColor: rgbToHexString(baseRgb.r, baseRgb.g, b) })
                  }
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80">
              <HairSlider
                label="Brightness"
                value={cal.baseBrightness}
                min={-0.35}
                max={0.35}
                step={0.01}
                onChange={(v) => updateCal({ baseBrightness: v })}
              />
              <HairSlider
                label="Contrast"
                value={cal.baseContrast}
                min={-0.35}
                max={0.45}
                step={0.01}
                onChange={(v) => updateCal({ baseContrast: v })}
              />
            </div>

            {/* Root Shadow + Scalp Cap */}
            <div className="flex items-center gap-2 pt-1 border-t border-slate-800/80">
              <label className="flex-1 flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2 py-1 text-[11px]">
                <span className="text-slate-300">Root Shadow</span>
                <input
                  type="color"
                  value={cal.shadowRootColor}
                  onChange={(e) => updateCal({ shadowRootColor: e.target.value })}
                  className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                />
              </label>

              <label className="inline-flex items-center gap-1.5 rounded border border-slate-800 bg-[#151b2a] px-2 py-1 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hair.showScalpCap}
                  onChange={(e) =>
                    onUpdateHair((prev) => ({ ...prev, showScalpCap: e.target.checked }))
                  }
                  className="h-3.5 w-3.5 accent-cyan-400"
                />
                Scalp Cap
              </label>
            </div>

            <HairSlider
              label="Root Shadow Depth"
              value={cal.rootShadowStrength}
              min={0}
              max={1}
              step={0.02}
              displayValue={`${Math.round(cal.rootShadowStrength * 100)}%`}
              onChange={(v) => updateCal({ rootShadowStrength: v })}
            />
          </div>
        )}
      </section>

      {/* ==================== 2. HIGHLIGHT CALIBRATION ==================== */}
      <section className="rounded-lg border border-slate-800 bg-[#0f131e] overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenHl((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 bg-[#141926] text-xs font-semibold text-slate-100"
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Hair Highlight Calibration
          </span>
          {openHl ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        {openHl && (
          <div className="p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-1">
              {(Object.keys(HAIR_HIGHLIGHT_PRESET_LABELS) as HairHighlightPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    updateCal({ highlightPreset: key, customHighlightImageDataUrl: undefined })
                  }
                  className={`rounded px-2 py-1 text-[10px] font-semibold border truncate ${
                    cal.highlightPreset === key && !cal.customHighlightImageDataUrl
                      ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                      : "border-slate-800 bg-[#141926] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {HAIR_HIGHLIGHT_PRESET_LABELS[key]}
                </button>
              ))}
            </div>

            <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1 text-[11px]">
              <span className="text-slate-300 font-medium">Highlight Color</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-slate-400 uppercase">
                  {cal.highlightColor}
                </span>
                <input
                  type="color"
                  data-testid="hair-highlight-color-picker"
                  value={cal.highlightColor}
                  onChange={(e) => updateCal({ highlightColor: e.target.value })}
                  className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                />
              </div>
            </label>

            <HairSlider
              label="Highlight Intensity"
              value={cal.highlightIntensity}
              min={0}
              max={1.6}
              step={0.02}
              accentClass="accent-amber-400"
              onChange={(v) => updateCal({ highlightIntensity: v })}
            />
            <div className="grid grid-cols-2 gap-2">
              <HairSlider
                label="Position"
                value={cal.highlightPosition}
                min={0.12}
                max={0.85}
                step={0.01}
                accentClass="accent-amber-400"
                onChange={(v) => updateCal({ highlightPosition: v })}
              />
              <HairSlider
                label="Band Width"
                value={cal.highlightWidth}
                min={0.05}
                max={0.4}
                step={0.01}
                accentClass="accent-amber-400"
                onChange={(v) => updateCal({ highlightWidth: v })}
              />
            </div>
            <HairSlider
              label="Strand Opacity"
              value={cal.strandOpacity}
              min={0.25}
              max={1}
              step={0.02}
              accentClass="accent-cyan-400"
              displayValue={`${Math.round(cal.strandOpacity * 100)}%`}
              onChange={(v) => updateCal({ strandOpacity: v })}
            />
          </div>
        )}
      </section>

      {/* ==================== 3. REAL-TIME SPRING & WIND PHYSICS ==================== */}
      <section className="rounded-lg border border-slate-800 bg-[#0f131e] overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenPhys((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 bg-[#141926] text-xs font-semibold text-slate-100"
        >
          <span className="flex items-center gap-1.5">
            <Wind className="h-3.5 w-3.5 text-emerald-400" />
            Spring & Wind Physics
          </span>
          {openPhys ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        {openPhys && (
          <div className="p-3 space-y-2.5">
            {/* Enable / Pause / Reset Bar */}
            <div className="flex items-center gap-1.5">
              <label className="inline-flex items-center gap-1.5 rounded border border-slate-800 bg-[#151b2a] px-2 py-1 text-[10px] font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={phys.enabled}
                  onChange={(e) => updatePhys({ enabled: e.target.checked })}
                  className="h-3.5 w-3.5 accent-emerald-400"
                />
                Sim On
              </label>

              <button
                type="button"
                data-testid="hair-physics-pause-btn"
                onClick={() => updatePhys({ paused: !phys.paused })}
                className={`flex-1 inline-flex items-center justify-center gap-1 rounded border py-1 text-[10px] font-semibold ${
                  phys.paused
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                    : "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                }`}
              >
                {phys.paused ? (
                  <>
                    <Play className="h-3 w-3" /> Resume
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3" /> Pause
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="hair-physics-reset-btn"
                onClick={() => {
                  onResetPhysics();
                  updatePhys({
                    headMotionMode: "still",
                    manualHeadYawDeg: 0,
                    manualHeadPitchDeg: 0,
                  });
                }}
                title="Snap hair back to rest shape"
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <HairSlider
                label="Gravity"
                value={phys.gravity}
                min={0}
                max={1.2}
                step={0.02}
                accentClass="accent-emerald-400"
                onChange={(v) => updatePhys({ gravity: v })}
              />
              <HairSlider
                label="Stiffness"
                value={phys.stiffness}
                min={0.15}
                max={1.0}
                step={0.02}
                accentClass="accent-emerald-400"
                onChange={(v) => updatePhys({ stiffness: v })}
              />
            </div>

            <HairSlider
              label="Damping"
              value={phys.damping}
              min={0.5}
              max={0.98}
              step={0.01}
              accentClass="accent-emerald-400"
              onChange={(v) => updatePhys({ damping: v })}
            />

            <div className="grid grid-cols-2 gap-2">
              <HairSlider
                label="Wind Strength"
                value={phys.windStrength}
                min={0}
                max={1.2}
                step={0.02}
                accentClass="accent-sky-400"
                testId="hair-wind-strength"
                onChange={(v) => updatePhys({ windStrength: v })}
              />
              <HairSlider
                label="Wind Dir"
                value={phys.windDirectionDeg}
                min={-180}
                max={180}
                step={5}
                accentClass="accent-sky-400"
                displayValue={`${Math.round(phys.windDirectionDeg)}°`}
                onChange={(v) => updatePhys({ windDirectionDeg: v })}
              />
            </div>

            <HairSlider
              label="Head-Motion Response"
              value={phys.headResponsiveness}
              min={0}
              max={1.5}
              step={0.05}
              accentClass="accent-emerald-400"
              onChange={(v) => updatePhys({ headResponsiveness: v })}
            />

            {/* Head Motion Test Controls */}
            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span className="flex items-center gap-1">
                  <Activity className="h-3 w-3 text-cyan-400" /> Head Motion Test
                </span>
                <button
                  type="button"
                  onClick={() => updatePhys({ ...DEFAULT_HAIR_PHYSICS })}
                  className="text-slate-400 hover:text-cyan-300"
                >
                  Defaults
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {HEAD_MOTION_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`head-motion-${m.id}`}
                    onClick={() => updatePhys({ headMotionMode: m.id })}
                    className={`rounded py-1 text-[10px] font-semibold border transition-colors ${
                      phys.headMotionMode === m.id
                        ? "border-cyan-400 bg-cyan-500 text-slate-950"
                        : "border-slate-800 bg-[#141926] text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <HairSlider
                  label="Test Yaw"
                  value={phys.manualHeadYawDeg}
                  min={-45}
                  max={45}
                  step={1}
                  displayValue={`${Math.round(phys.manualHeadYawDeg)}°`}
                  testId="head-test-yaw"
                  onChange={(v) => updatePhys({ manualHeadYawDeg: v })}
                />
                <HairSlider
                  label="Test Pitch"
                  value={phys.manualHeadPitchDeg}
                  min={-30}
                  max={30}
                  step={1}
                  displayValue={`${Math.round(phys.manualHeadPitchDeg)}°`}
                  testId="head-test-pitch"
                  onChange={(v) => updatePhys({ manualHeadPitchDeg: v })}
                />
              </div>
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}
