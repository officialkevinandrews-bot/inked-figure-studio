import * as THREE from "three";

export type ShaderRenderMode = "studio" | "toon";
export type CelBandCount = 2 | 3 | 4;
export type StageThemeId = "bright-anime" | "studio-dark";

export interface RenderingSettings {
  shaderMode: ShaderRenderMode;
  stageTheme: StageThemeId;
  celBands: CelBandCount;
  shadowColor: string;
  shadowStrength: number;
  rimColor: string;
  rimIntensity: number;
  specularBoost: number;
  outlineEnabled: boolean;
  outlineWidth: number;
  outlineColor: string;
  /** Pixiv MToon body shading threshold shift (-0.5..0.5, default 0.05). */
  shadingShift: number;
  /** Pixiv MToon front-face shading threshold boost (-0.2..0.95, default 0.70 — keeps anime face flat & bright). */
  faceShadingShift: number;
  /** MToon transition sharpness (0.1..1.0, default 0.92). */
  shadingToony: number;
  /** GI ambient equalization factor flattening harsh dark bounce (0..1, default 0.88). */
  giEqualization: number;
}

/**
 * Calibrated directly against Pixiv VRoid Studio 2.x MToon parameters (`BaseModel.vrm`):
 * - `faceShadingShift: 0.70` keeps the anime face evenly lit without 3D nose/cheek shadows.
 * - Warm coral-peach shadow tint (`#e8a5b0`) replaces murky grey/purple shadows.
 * - Ultra-fine `1.1mm` warm espresso ink (`#3a2220`) gives crisp manga illustration lineweight.
 */
export const DEFAULT_RENDERING_SETTINGS: RenderingSettings = {
  shaderMode: "toon",
  stageTheme: "bright-anime",
  celBands: 3,
  shadowColor: "#e29ca8",
  shadowStrength: 0.44,
  rimColor: "#ffffff",
  rimIntensity: 0.14,
  specularBoost: 0.18,
  outlineEnabled: true,
  outlineWidth: 0.00095,
  outlineColor: "#3a2220",
  shadingShift: 0.05,
  faceShadingShift: 0.7,
  shadingToony: 0.92,
  giEqualization: 0.88,
};

interface ToonUniformSet {
  uShadowColor: { value: THREE.Color };
  uShadowStrength: { value: number };
  uRimColor: { value: THREE.Color };
  uRimIntensity: { value: number };
  uSpecularBoost: { value: number };
  uShadingShift: { value: number };
  uFaceShadingShift: { value: number };
  uShadingToony: { value: number };
  uGiEqualization: { value: number };
}

interface OutlineEntry {
  source: THREE.Mesh;
  outline: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  tintMixColor: THREE.Color | null;
  tintMixStrength: number;
  uniforms: { uOutlineThickness: { value: number } };
}

const celGradientCache = new Map<CelBandCount, THREE.DataTexture>();

/** Creates and caches a nearest-filtered quantized gradient ramp for MeshToonMaterial. */
export function createCelGradientTexture(bands: CelBandCount): THREE.DataTexture {
  const cached = celGradientCache.get(bands);
  if (cached) return cached;

  const width = bands;
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const lum =
      width === 2
        ? i === 0
          ? 168
          : 255
        : width === 3
          ? [150, 214, 255][i]
          : [135, 185, 224, 255][i];
    data[i * 4 + 0] = lum;
    data[i * 4 + 1] = lum;
    data[i * 4 + 2] = lum;
    data[i * 4 + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  celGradientCache.set(bands, tex);
  return tex;
}

function isNativeMToonMaterial(mat: THREE.Material | undefined | null): boolean {
  if (!mat) return false;
  return Boolean(
    (mat as { isMToonMaterial?: boolean }).isMToonMaterial || mat.type === "MToonMaterial",
  );
}

function isShaderCandidateMesh(obj: THREE.Object3D): obj is THREE.Mesh {
  if (!(obj instanceof THREE.Mesh)) return false;
  if (obj.userData?.noToonShader === true) return false;
  if (obj.userData?.isOutlineMesh === true) return false;
  if (obj.userData?.isCulledPreview === true) return false;
  if (obj.userData?.hairRole === "sculpt-handle") return false;
  if (obj.userData?.hairRole === "guide-point") return false;
  return true;
}

function isOutlineCandidateMesh(obj: THREE.Object3D): obj is THREE.Mesh {
  if (!isShaderCandidateMesh(obj)) return false;
  if (obj.userData?.noOutline === true) return false;
  const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
  if (isNativeMToonMaterial(mat)) return false;
  if (
    mat &&
    "transparent" in mat &&
    mat.transparent &&
    (!("alphaTest" in mat) || mat.alphaTest < 0.1)
  ) {
    return false;
  }
  return true;
}

function createPairedToonMaterial(
  sourceMat: THREE.Material,
  hasFaceMaskAttr: boolean,
  settings: RenderingSettings,
  uniformPool: ToonUniformSet[],
): THREE.Material {
  if (isNativeMToonMaterial(sourceMat)) {
    return sourceMat;
  }

  const std = sourceMat as THREE.MeshStandardMaterial;
  const toon = new THREE.MeshToonMaterial({
    color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
    map: std.map ?? null,
    gradientMap: createCelGradientTexture(settings.celBands),
    emissive: std.emissive ? std.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: std.emissiveMap ?? null,
    emissiveIntensity: typeof std.emissiveIntensity === "number" ? std.emissiveIntensity : 1,
    alphaMap: std.alphaMap ?? null,
    alphaTest: typeof std.alphaTest === "number" ? std.alphaTest : 0,
    transparent: Boolean(std.transparent),
    opacity: typeof std.opacity === "number" ? std.opacity : 1,
    side: std.side ?? THREE.FrontSide,
    vertexColors: Boolean(std.vertexColors),
    depthWrite: typeof std.depthWrite === "boolean" ? std.depthWrite : true,
  });

  const uniforms: ToonUniformSet = {
    uShadowColor: { value: new THREE.Color(settings.shadowColor) },
    uShadowStrength: { value: settings.shadowStrength },
    uRimColor: { value: new THREE.Color(settings.rimColor) },
    uRimIntensity: { value: settings.rimIntensity },
    uSpecularBoost: { value: settings.specularBoost },
    uShadingShift: { value: settings.shadingShift },
    uFaceShadingShift: { value: settings.faceShadingShift },
    uShadingToony: { value: settings.shadingToony },
    uGiEqualization: { value: settings.giEqualization },
  };
  uniformPool.push(uniforms);

  toon.customProgramCacheKey = () =>
    `vroid3d-anime-mtoon-v2-${hasFaceMaskAttr ? "facemask" : "std"}`;
  toon.onBeforeCompile = (shader) => {
    shader.uniforms.uShadowColor = uniforms.uShadowColor;
    shader.uniforms.uShadowStrength = uniforms.uShadowStrength;
    shader.uniforms.uRimColor = uniforms.uRimColor;
    shader.uniforms.uRimIntensity = uniforms.uRimIntensity;
    shader.uniforms.uSpecularBoost = uniforms.uSpecularBoost;
    shader.uniforms.uShadingShift = uniforms.uShadingShift;
    shader.uniforms.uFaceShadingShift = uniforms.uFaceShadingShift;
    shader.uniforms.uShadingToony = uniforms.uShadingToony;
    shader.uniforms.uGiEqualization = uniforms.uGiEqualization;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
${hasFaceMaskAttr ? "attribute float aFaceMask;" : ""}
varying float vMtoonFaceMask;
`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vMtoonFaceMask = ${hasFaceMaskAttr ? "clamp( aFaceMask, 0.0, 1.0 )" : "0.0"};
`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vMtoonFaceMask;
uniform vec3 uShadowColor;
uniform float uShadowStrength;
uniform vec3 uRimColor;
uniform float uRimIntensity;
uniform float uSpecularBoost;
uniform float uShadingShift;
uniform float uFaceShadingShift;
uniform float uShadingToony;
uniform float uGiEqualization;
`,
      )
      .replace(
        "#include <opaque_fragment>",
        `
vec3 toonViewDir = normalize( vViewPosition );
float toonNdotV = clamp( dot( normal, toonViewDir ), 0.0, 1.0 );
float toonRim = smoothstep( 0.56, 0.92, 1.0 - toonNdotV ) * uRimIntensity;
float toonDiffLum = clamp( dot( reflectedLight.directDiffuse, vec3( 0.299, 0.587, 0.114 ) ), 0.0, 1.0 );

// MToon-style shift: boosts front-face lighting threshold (+0.70) to erase harsh 3D cheek/nose shadows
float activeShift = mix( uShadingShift, uFaceShadingShift, vMtoonFaceMask );
float shiftedLum = clamp( toonDiffLum + activeShift, 0.0, 1.0 );
float halfSoft = mix( 0.42, 0.04, clamp( uShadingToony, 0.0, 1.0 ) );
float litBand = smoothstep( 0.5 - halfSoft, 0.5 + halfSoft, shiftedLum );

// Flatten muddy ambient contrast via GI equalization + warm coral/peach anime shadow tint
vec3 giFlatBase = mix( outgoingLight, diffuseColor.rgb * 0.96 + totalEmissiveRadiance, uGiEqualization * 0.65 );
vec3 warmShade = diffuseColor.rgb * uShadowColor;
vec3 shadedTone = mix( giFlatBase, warmShade, uShadowStrength * 0.72 );
outgoingLight = mix( shadedTone, giFlatBase, litBand );

// Keep hair/cloth specular sharp without shiny plastic plastic-doll glow
float toonSpecBand = smoothstep( 0.88, 0.95, toonDiffLum ) * uSpecularBoost * 0.36;
outgoingLight += uRimColor * toonRim * ( 0.35 + 0.65 * litBand ) + vec3( toonSpecBand );
#include <opaque_fragment>`,
      );
  };

  toon.needsUpdate = true;
  return toon;
}

function createOutlineMaterial(
  outlineColor: THREE.Color,
  uniforms: { uOutlineThickness: { value: number } },
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: outlineColor.clone(),
    side: THREE.BackSide,
    depthWrite: true,
    toneMapped: false,
  });

  mat.customProgramCacheKey = () => "vroid3d-inverted-hull-outline-v1";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineThickness = uniforms.uOutlineThickness;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uOutlineThickness;
`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
#if !defined( USE_ENVMAP ) && !defined( USE_SKINNING )
vec3 objectNormal = vec3( normal );
#endif
`,
      )
      .replace(
        "#include <skinning_vertex>",
        `#include <skinning_vertex>
float outlineLenN = length( objectNormal );
if ( outlineLenN > 1e-5 ) {
  transformed += ( objectNormal / outlineLenN ) * uOutlineThickness;
}
`,
      );
  };

  mat.needsUpdate = true;
  return mat;
}

const _vColX = new THREE.Vector3();
const _vColY = new THREE.Vector3();
const _vColZ = new THREE.Vector3();

function getAverageMatrixScale(matrix: THREE.Matrix4): number {
  _vColX.setFromMatrixColumn(matrix, 0);
  _vColY.setFromMatrixColumn(matrix, 1);
  _vColZ.setFromMatrixColumn(matrix, 2);
  const avg = (_vColX.length() + _vColY.length() + _vColZ.length()) / 3;
  return Math.max(0.001, avg);
}

export class ToonShaderController {
  readonly outlineGroup: THREE.Group;
  private originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private toonMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private uniformPool: ToonUniformSet[] = [];
  private outlines = new Map<THREE.Mesh, OutlineEntry>();
  private currentSettings: RenderingSettings = { ...DEFAULT_RENDERING_SETTINGS };
  private currentRoots: THREE.Object3D[] = [];

  constructor(scene: THREE.Scene) {
    this.outlineGroup = new THREE.Group();
    this.outlineGroup.name = "toonOutlineGroup";
    this.outlineGroup.userData = { noToonShader: true, noOutline: true };
    scene.add(this.outlineGroup);
  }

  /** Re-scans target groups, swaps Studio vs Toon materials, and reconciles BackSide outlines. */
  applyToScene(roots: THREE.Object3D[], settings: RenderingSettings): void {
    this.currentSettings = { ...settings };
    this.currentRoots = roots;

    const liveMeshes = new Set<THREE.Mesh>();
    const visit = (obj: THREE.Object3D) => {
      if (
        obj.userData?.noToonShader === true ||
        obj.userData?.isOutlineMesh === true ||
        obj.userData?.isCulledPreview === true
      ) {
        return;
      }
      if (isShaderCandidateMesh(obj)) {
        liveMeshes.add(obj);
      }
      for (const ch of obj.children) {
        visit(ch);
      }
    };
    for (const root of roots) {
      visit(root);
    }

    // Prune stale meshes removed when outfits/hair/accessories rebuild.
    for (const mesh of Array.from(this.originalMaterials.keys())) {
      if (!liveMeshes.has(mesh)) {
        this.disposeMeshEntry(mesh);
      }
    }

    // Sync material mode per candidate mesh.
    for (const mesh of liveMeshes) {
      this.syncMeshMaterial(mesh, settings);
    }

    // Sync inverted-hull outline meshes.
    const wantOutlines =
      settings.shaderMode === "toon" && settings.outlineEnabled && settings.outlineWidth > 0.0001;
    this.outlineGroup.visible = wantOutlines;

    if (wantOutlines) {
      for (const mesh of liveMeshes) {
        if (isOutlineCandidateMesh(mesh)) {
          this.ensureOutlineForMesh(mesh, settings);
        } else {
          this.removeOutlineForMesh(mesh);
        }
      }
    } else {
      for (const mesh of Array.from(this.outlines.keys())) {
        if (!liveMeshes.has(mesh)) {
          this.removeOutlineForMesh(mesh);
        }
      }
    }

    this.updateUniforms(settings);
    this.syncOutlines();
  }

  /** Updates toon shader colors/ramps and outline uniforms live without rebuilding geometry. */
  updateUniforms(settings: RenderingSettings): void {
    const bandsChanged = this.currentSettings.celBands !== settings.celBands;
    const modeChanged = this.currentSettings.shaderMode !== settings.shaderMode;
    const outlineToggled = this.currentSettings.outlineEnabled !== settings.outlineEnabled;
    this.currentSettings = { ...settings };

    if (modeChanged || outlineToggled) {
      if (this.currentRoots.length > 0) {
        this.applyToScene(this.currentRoots, settings);
        return;
      }
    }

    const grad = createCelGradientTexture(settings.celBands);
    for (const u of this.uniformPool) {
      u.uShadowColor.value.set(settings.shadowColor);
      u.uShadowStrength.value = settings.shadowStrength;
      u.uRimColor.value.set(settings.rimColor);
      u.uRimIntensity.value = settings.rimIntensity;
      u.uSpecularBoost.value = settings.specularBoost;
      u.uShadingShift.value = settings.shadingShift;
      u.uFaceShadingShift.value = settings.faceShadingShift;
      u.uShadingToony.value = settings.shadingToony;
      u.uGiEqualization.value = settings.giEqualization;
    }

    if (bandsChanged) {
      for (const matOrArr of this.toonMaterials.values()) {
        const list = Array.isArray(matOrArr) ? matOrArr : [matOrArr];
        for (const m of list) {
          if (m instanceof THREE.MeshToonMaterial) {
            m.gradientMap = grad;
            m.needsUpdate = true;
          }
        }
      }
    }

    const outlineCol = new THREE.Color(settings.outlineColor);
    for (const entry of this.outlines.values()) {
      if (entry.tintMixColor) {
        entry.material.color.copy(outlineCol).lerp(entry.tintMixColor, entry.tintMixStrength);
      } else {
        entry.material.color.copy(outlineCol);
      }
    }

    const wantOutlines =
      settings.shaderMode === "toon" && settings.outlineEnabled && settings.outlineWidth > 0.0001;
    this.outlineGroup.visible = wantOutlines;
  }

  /** Synchronizes paired toon textures/colors from source studio materials (after decal redraw, hair color, or skin tint). */
  syncMaterialTexturesFromSource(): void {
    for (const mesh of this.originalMaterials.keys()) {
      this.syncMeshToonFromSource(mesh);
    }
  }

  private syncMeshToonFromSource(mesh: THREE.Mesh): void {
    const orig = this.originalMaterials.get(mesh);
    const toon = this.toonMaterials.get(mesh);
    if (!orig || !toon) return;
    const origArr = Array.isArray(orig) ? orig : [orig];
    const toonArr = Array.isArray(toon) ? toon : [toon];
    for (let i = 0; i < Math.min(origArr.length, toonArr.length); i++) {
      const s = origArr[i] as THREE.MeshStandardMaterial;
      const t = toonArr[i] as THREE.MeshToonMaterial;
      if (isNativeMToonMaterial(s) || t === (s as unknown as THREE.Material)) continue;
      if (s.color && t.color) t.color.copy(s.color);
      if (t.map !== (s.map ?? null)) {
        t.map = s.map ?? null;
        t.needsUpdate = true;
      }
      if (s.emissive && t.emissive) t.emissive.copy(s.emissive);
      t.emissiveIntensity = typeof s.emissiveIntensity === "number" ? s.emissiveIntensity : 1;
      t.opacity = typeof s.opacity === "number" ? s.opacity : t.opacity;
      if (typeof s.transparent === "boolean") t.transparent = s.transparent;
      if (typeof s.depthWrite === "boolean") t.depthWrite = s.depthWrite;
    }
  }

  /** Updates outline transforms, visibility, morph targets, and world-unit thickness each frame. */
  syncOutlines(): void {
    if (!this.outlineGroup.visible) return;
    const widthMetres = this.currentSettings.outlineWidth;
    for (const entry of this.outlines.values()) {
      const src = entry.source;
      const out = entry.outline;

      let vis = src.visible;
      let p: THREE.Object3D | null = src.parent;
      while (vis && p) {
        if (!p.visible) vis = false;
        p = p.parent;
      }
      out.visible = vis;
      if (!vis) continue;

      src.updateWorldMatrix(true, false);
      out.matrix.copy(src.matrixWorld);
      out.matrixWorld.copy(src.matrixWorld);

      const scale = getAverageMatrixScale(src.matrixWorld);
      entry.uniforms.uOutlineThickness.value = widthMetres / scale;

      if (src instanceof THREE.SkinnedMesh && out instanceof THREE.SkinnedMesh) {
        if (out.skeleton !== src.skeleton) {
          out.bind(src.skeleton, src.bindMatrix);
        }
        if (src.morphTargetInfluences && out.morphTargetInfluences) {
          const n = Math.min(src.morphTargetInfluences.length, out.morphTargetInfluences.length);
          for (let i = 0; i < n; i++) {
            out.morphTargetInfluences[i] = src.morphTargetInfluences[i];
          }
        }
      }
    }
  }

  private syncMeshMaterial(mesh: THREE.Mesh, settings: RenderingSettings): void {
    const currentlyActive = mesh.material;
    const existingToon = this.toonMaterials.get(mesh);
    const isCurrentlyUsingToon =
      existingToon !== undefined &&
      (currentlyActive === existingToon ||
        (Array.isArray(currentlyActive) &&
          Array.isArray(existingToon) &&
          currentlyActive[0] === existingToon[0]));

    if (!this.originalMaterials.has(mesh)) {
      this.originalMaterials.set(mesh, currentlyActive);
    } else if (!isCurrentlyUsingToon && this.originalMaterials.get(mesh) !== currentlyActive) {
      // Underlying Studio material was replaced (e.g. hair or outfit rebuild): dispose old toon clone.
      this.disposeToonForMesh(mesh);
      this.originalMaterials.set(mesh, currentlyActive);
    }

    if (settings.shaderMode === "toon") {
      const hasFaceMaskAttr = Boolean(mesh.geometry?.attributes?.aFaceMask);
      let toonMat = this.toonMaterials.get(mesh);
      if (!toonMat) {
        const orig = this.originalMaterials.get(mesh)!;
        toonMat = Array.isArray(orig)
          ? orig.map((m) =>
              createPairedToonMaterial(m, hasFaceMaskAttr, settings, this.uniformPool),
            )
          : createPairedToonMaterial(orig, hasFaceMaskAttr, settings, this.uniformPool);
        this.toonMaterials.set(mesh, toonMat);
      }
      this.syncMeshToonFromSource(mesh);
      mesh.material = toonMat;
    } else {
      const orig = this.originalMaterials.get(mesh);
      if (orig) mesh.material = orig;
    }
  }

  private ensureOutlineForMesh(source: THREE.Mesh, settings: RenderingSettings): void {
    const existing = this.outlines.get(source);
    if (existing) {
      if (existing.outline.geometry !== source.geometry) {
        existing.outline.geometry = source.geometry;
      }
      return;
    }

    const baseOutline = new THREE.Color(settings.outlineColor);
    const srcMat = (Array.isArray(source.material) ? source.material[0] : source.material) as
      THREE.MeshStandardMaterial | undefined;
    const isFaceSkinMesh = Boolean(source.geometry?.attributes?.aFaceMask);
    let tintMixColor: THREE.Color | null = null;
    let tintMixStrength = 0.25;
    if (isFaceSkinMesh) {
      tintMixColor = new THREE.Color("#8a574b");
      tintMixStrength = 0.42;
    } else if (
      srcMat?.color &&
      (srcMat.color.r < 0.94 || srcMat.color.g < 0.94 || srcMat.color.b < 0.94)
    ) {
      tintMixColor = srcMat.color.clone();
    }
    const resolvedCol = tintMixColor
      ? baseOutline.clone().lerp(tintMixColor, tintMixStrength)
      : baseOutline;

    const uniforms = { uOutlineThickness: { value: settings.outlineWidth } };
    const mat = createOutlineMaterial(resolvedCol, uniforms);
    let outline: THREE.Mesh;
    if (source instanceof THREE.SkinnedMesh) {
      const sk = new THREE.SkinnedMesh(source.geometry, mat);
      sk.bind(source.skeleton, source.bindMatrix.clone());
      if (source.morphTargetInfluences) {
        sk.morphTargetInfluences = [...source.morphTargetInfluences];
      }
      outline = sk;
    } else {
      outline = new THREE.Mesh(source.geometry, mat);
    }
    outline.name = `${source.name || "mesh"}__outline`;
    outline.matrixAutoUpdate = false;
    outline.frustumCulled = false;
    outline.castShadow = false;
    outline.receiveShadow = false;
    outline.userData = { isOutlineMesh: true, noToonShader: true, noOutline: true };

    this.outlineGroup.add(outline);
    this.outlines.set(source, {
      source,
      outline,
      material: mat,
      tintMixColor,
      tintMixStrength,
      uniforms,
    });
  }

  private removeOutlineForMesh(source: THREE.Mesh): void {
    const entry = this.outlines.get(source);
    if (!entry) return;
    this.outlineGroup.remove(entry.outline);
    entry.material.dispose();
    this.outlines.delete(source);
  }

  private disposeToonForMesh(mesh: THREE.Mesh): void {
    const toon = this.toonMaterials.get(mesh);
    if (!toon) return;
    const orig = this.originalMaterials.get(mesh);
    const list = Array.isArray(toon) ? toon : [toon];
    const origList = orig ? (Array.isArray(orig) ? orig : [orig]) : [];
    for (const m of list) {
      if (!origList.includes(m)) m.dispose();
    }
    this.toonMaterials.delete(mesh);
  }

  private disposeMeshEntry(mesh: THREE.Mesh): void {
    this.disposeToonForMesh(mesh);
    this.originalMaterials.delete(mesh);
    this.removeOutlineForMesh(mesh);
  }

  dispose(): void {
    for (const mesh of Array.from(this.originalMaterials.keys())) {
      const orig = this.originalMaterials.get(mesh);
      if (orig) mesh.material = orig;
      this.disposeMeshEntry(mesh);
    }
    this.uniformPool = [];
    this.outlineGroup.removeFromParent();
  }
}
