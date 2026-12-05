import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { CameraPresetId } from "./projectState";

export type ViewportInteractionMode = "orbit" | "select-edit" | "draw-brush" | "guide-sculpt";

export interface ViewportPointerHandlers {
  onPointerDown?: (ndc: THREE.Vector2, event: PointerEvent) => boolean;
  onPointerMove?: (ndc: THREE.Vector2, event: PointerEvent) => void;
  onPointerHover?: (ndc: THREE.Vector2, event: PointerEvent) => void;
  onPointerUp?: (ndc: THREE.Vector2, event: PointerEvent) => void;
}

interface CameraGoal {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/**
 * Interactive Three.js VRoid-Style Studio Viewport Controller.
 *
 * Maintains structured scene groups (`characterRoot`, `hairGroup`, `outfitGroup`,
 * `accessoryGroup`) so Phase 2 (3D hair guides/splines) and Phase 3 (modular outfits,
 * accessories, toon shader, animation player, export) attach cleanly with zero refactoring.
 */
export class VroidViewportController {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly controls: OrbitControls;

  /** Structured character hierarchy for Phase 1 + Phase 2 & 3 plug-in points. */
  public readonly characterRoot: THREE.Group;
  public readonly hairGroup: THREE.Group;
  public readonly outfitGroup: THREE.Group;
  public readonly accessoryGroup: THREE.Group;

  private activeModelRoot: THREE.Object3D | null = null;
  private skeletonHelper: THREE.SkeletonHelper | null = null;
  private showSkeleton = false;
  private wireframeEnabled = false;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private gridDark: THREE.GridHelper;
  private gridLight: THREE.GridHelper;
  private shadowFloorMat: THREE.ShadowMaterial;
  private cameraGoal: CameraGoal | null = null;
  private rafId = 0;
  private lastTimeMs = 0;
  private startTimeMs = 0;
  private frameCallback: ((dt: number, elapsedSec: number) => void) | null = null;
  private interactionMode: ViewportInteractionMode = "orbit";
  private pointerHandlers: ViewportPointerHandlers = {};
  private activePointerCapture = false;
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private readonly ndcTmp = new THREE.Vector2();

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x111520);
    this.scene.fog = new THREE.Fog(0x111520, 9, 22);

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.05, 50);
    this.camera.position.set(0, 1.08, 3.05);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.display = "block";
    container.appendChild(this.renderer.domElement);

    // OrbitControls with smooth studio damping
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.28;
    this.controls.maxDistance = 8.0;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.target.set(0, 0.96, 0);
    this.controls.addEventListener("start", () => {
      // Cancel preset lerp immediately when the user orbits manually
      this.cameraGoal = null;
    });
    this.controls.update();

    // Three-point + hemisphere studio lighting (default Bright Anime Stage matching VRoid Studio / turnaround)
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdce4f2, 1.38);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf6, 1.05);
    keyLight.position.set(1.8, 3.2, 3.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -2;
    keyLight.shadow.camera.right = 2;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -0.6;
    keyLight.shadow.bias = -0.0004;
    this.keyLight = keyLight;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xf8fafc, 0.55);
    fillLight.position.set(-2.4, 1.8, 2.6);
    this.fillLight = fillLight;
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.35);
    rimLight.position.set(-1.4, 2.6, -2.8);
    this.rimLight = rimLight;
    this.scene.add(rimLight);

    // Subtle studio stage floor + dark/light ground grids
    const floorGeo = new THREE.CircleGeometry(3.8, 64);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.14 });
    this.shadowFloorMat = floorMat;
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const gridDark = new THREE.GridHelper(8, 32, 0x3b82f6, 0x1f2738);
    gridDark.position.y = 0.001;
    (Array.isArray(gridDark.material) ? gridDark.material : [gridDark.material]).forEach((m) => {
      m.transparent = true;
      m.opacity = 0.55;
    });
    this.gridDark = gridDark;
    this.scene.add(gridDark);

    const gridLight = new THREE.GridHelper(8, 32, 0xcbd5e1, 0xe2e8f0);
    gridLight.position.y = 0.001;
    (Array.isArray(gridLight.material) ? gridLight.material : [gridLight.material]).forEach((m) => {
      m.transparent = true;
      m.opacity = 0.65;
    });
    this.gridLight = gridLight;
    this.scene.add(gridLight);

    this.setStageTheme("bright-anime");

    // Structured character groups
    this.characterRoot = new THREE.Group();
    this.characterRoot.name = "characterRoot";

    this.hairGroup = new THREE.Group();
    this.hairGroup.name = "hairGroup";
    this.outfitGroup = new THREE.Group();
    this.outfitGroup.name = "outfitGroup";
    this.accessoryGroup = new THREE.Group();
    this.accessoryGroup.name = "accessoryGroup";

    this.characterRoot.add(this.hairGroup, this.outfitGroup, this.accessoryGroup);
    this.scene.add(this.characterRoot);

    this.renderer.domElement.addEventListener("pointerdown", this.handlePointerDown, true);
    this.renderer.domElement.addEventListener("pointermove", this.handlePointerMove);
    window.addEventListener("pointerup", this.handlePointerUp);
    window.addEventListener("pointercancel", this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    const now = performance.now();
    this.startTimeMs = now;
    this.lastTimeMs = now;
    this.animate();
  }

  private computeNdc(event: PointerEvent): THREE.Vector2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const y = -(((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    return this.ndcTmp.set(x, y);
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (this.interactionMode === "orbit" || event.button !== 0 || event.altKey) {
      return;
    }
    const ndc = this.computeNdc(event);
    const captured = this.pointerHandlers.onPointerDown?.(ndc, event) ?? false;
    if (captured) {
      this.activePointerCapture = true;
      this.controls.enabled = false;
      event.stopPropagation();
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    const ndc = this.computeNdc(event);
    if (this.activePointerCapture) {
      this.pointerHandlers.onPointerMove?.(ndc, event);
      return;
    }
    if (this.interactionMode !== "orbit") {
      this.pointerHandlers.onPointerHover?.(ndc, event);
    }
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (!this.activePointerCapture) return;
    const ndc = this.computeNdc(event);
    this.pointerHandlers.onPointerUp?.(ndc, event);
    this.activePointerCapture = false;
    this.controls.enabled = true;
  };

  public setStageTheme(theme: "bright-anime" | "studio-dark"): void {
    if (theme === "bright-anime") {
      this.scene.background = new THREE.Color(0xedf0f7);
      this.scene.fog = new THREE.Fog(0xedf0f7, 10, 24);
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.renderer.toneMappingExposure = 1.0;
      this.hemiLight.color.setHex(0xffffff);
      this.hemiLight.groundColor.setHex(0xdce4f2);
      this.hemiLight.intensity = 1.38;
      this.keyLight.color.setHex(0xfffaf6);
      this.keyLight.intensity = 1.05;
      this.fillLight.color.setHex(0xf8fafc);
      this.fillLight.intensity = 0.55;
      this.rimLight.color.setHex(0xffffff);
      this.rimLight.intensity = 0.35;
      this.shadowFloorMat.opacity = 0.14;
      this.gridLight.visible = true;
      this.gridDark.visible = false;
    } else {
      this.scene.background = new THREE.Color(0x111520);
      this.scene.fog = new THREE.Fog(0x111520, 9, 22);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;
      this.hemiLight.color.setHex(0xf8fbff);
      this.hemiLight.groundColor.setHex(0x283044);
      this.hemiLight.intensity = 0.95;
      this.keyLight.color.setHex(0xfff7ee);
      this.keyLight.intensity = 1.85;
      this.fillLight.color.setHex(0xdbeafe);
      this.fillLight.intensity = 0.8;
      this.rimLight.color.setHex(0x93c5fd);
      this.rimLight.intensity = 1.05;
      this.shadowFloorMat.opacity = 0.32;
      this.gridLight.visible = false;
      this.gridDark.visible = true;
    }
  }

  public setCursor(cursor: string): void {
    this.renderer.domElement.style.cursor = cursor;
  }

  public setInteractionMode(mode: ViewportInteractionMode): void {
    this.interactionMode = mode;
    if (!this.activePointerCapture) {
      this.controls.enabled = true;
    }
    this.renderer.domElement.style.cursor =
      mode === "draw-brush"
        ? "crosshair"
        : mode === "select-edit" || mode === "guide-sculpt"
          ? "default"
          : "grab";
  }

  public setPointerHandlers(handlers: ViewportPointerHandlers): void {
    this.pointerHandlers = handlers;
  }

  public setFrameCallback(cb: ((dt: number, elapsedSec: number) => void) | null): void {
    this.frameCallback = cb;
  }

  /** Returns extruded hair strand meshes inside `hairGroup` (reusable hook for Phase 3 shader/export). */
  public getHairMeshes(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    this.hairGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.userData?.kind === "hair-strand") {
        out.push(m);
      }
    });
    return out;
  }

  public getMaxAnisotropy(): number {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  public setCharacterModel(modelRoot: THREE.Object3D | null): void {
    if (this.skeletonHelper) {
      this.scene.remove(this.skeletonHelper);
      this.skeletonHelper.dispose();
      this.skeletonHelper = null;
    }

    if (this.activeModelRoot) {
      this.characterRoot.remove(this.activeModelRoot);
      this.activeModelRoot = null;
    }

    if (!modelRoot) return;
    this.activeModelRoot = modelRoot;
    this.characterRoot.add(modelRoot);

    this.setWireframe(this.wireframeEnabled);
    if (this.showSkeleton) {
      this.rebuildSkeletonHelper();
    }
  }

  private rebuildSkeletonHelper(): void {
    if (this.skeletonHelper) {
      this.scene.remove(this.skeletonHelper);
      this.skeletonHelper.dispose();
      this.skeletonHelper = null;
    }
    if (!this.showSkeleton || !this.activeModelRoot) return;
    let hasBone = false;
    this.activeModelRoot.traverse((o) => {
      if ((o as THREE.Bone).isBone) hasBone = true;
    });
    if (!hasBone) return;
    const helper = new THREE.SkeletonHelper(this.activeModelRoot);
    const mat = helper.material as THREE.LineBasicMaterial;
    mat.depthTest = false;
    mat.transparent = true;
    mat.opacity = 0.85;
    helper.renderOrder = 10;
    this.skeletonHelper = helper;
    this.scene.add(helper);
  }

  public setShowSkeleton(enabled: boolean): void {
    this.showSkeleton = enabled;
    this.rebuildSkeletonHelper();
  }

  public setWireframe(enabled: boolean): void {
    this.wireframeEnabled = enabled;
    if (!this.activeModelRoot) return;
    this.activeModelRoot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.material) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if ("wireframe" in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = enabled;
        }
      }
    });
  }

  /** Smoothly eases (or immediately snaps) the camera to Full Body, Head/Face, or Head/Hair preset. */
  public setCameraPreset(preset: CameraPresetId, instant = false): void {
    const targetPos = new THREE.Vector3(0, 0.96, 0);
    const camPos = new THREE.Vector3(0, 1.08, 3.05);

    if (this.activeModelRoot) {
      this.activeModelRoot.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(this.activeModelRoot);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const h = Math.max(0.5, size.y);

      if (preset === "full-body") {
        targetPos.set(center.x, box.min.y + h * 0.5, center.z);
        camPos.set(center.x, box.min.y + h * 0.53, center.z + h * 2.08);
      } else {
        let headBone: THREE.Bone | null = null;
        this.activeModelRoot.traverse((o) => {
          if ((o as THREE.Bone).isBone && !headBone && /head$/i.test(o.name)) {
            headBone = o as THREE.Bone;
          }
        });
        const distMul = preset === "head-hair" ? 0.42 : 0.31;
        const liftBias = preset === "head-hair" ? 0.13 : 0.11;
        if (headBone) {
          const hp = (headBone as THREE.Bone).getWorldPosition(new THREE.Vector3());
          const headCenterY = hp.y + Math.min(liftBias, h * 0.065);
          targetPos.set(hp.x, headCenterY, hp.z + 0.02);
          camPos.set(hp.x, headCenterY + 0.03, hp.z + Math.max(0.46, h * distMul));
        } else {
          const headY = box.max.y - h * (preset === "head-hair" ? 0.08 : 0.09);
          targetPos.set(center.x, headY, center.z + 0.02);
          camPos.set(center.x, headY + 0.03, center.z + Math.max(0.48, h * distMul));
        }
      }
    }

    if (instant) {
      this.cameraGoal = null;
      this.camera.position.copy(camPos);
      this.controls.target.copy(targetPos);
      this.controls.update();
    } else {
      this.cameraGoal = { position: camPos, target: targetPos };
    }
  }

  public renderOnce(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimeMs) / 1000));
    const elapsedSec = (now - this.startTimeMs) / 1000;
    this.lastTimeMs = now;

    if (this.cameraGoal) {
      const lerpAlpha = Math.min(0.55, Math.max(0.16, 1 - Math.exp(-10 * dt)));
      this.camera.position.lerp(this.cameraGoal.position, lerpAlpha);
      this.controls.target.lerp(this.cameraGoal.target, lerpAlpha);
      if (
        this.camera.position.distanceToSquared(this.cameraGoal.position) < 1e-5 &&
        this.controls.target.distanceToSquared(this.cameraGoal.target) < 1e-5
      ) {
        this.camera.position.copy(this.cameraGoal.position);
        this.controls.target.copy(this.cameraGoal.target);
        this.cameraGoal = null;
      }
    }

    this.controls.update();
    this.frameCallback?.(dt, elapsedSec);
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.renderer.domElement.removeEventListener("pointerdown", this.handlePointerDown, true);
    this.renderer.domElement.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerup", this.handlePointerUp);
    window.removeEventListener("pointercancel", this.handlePointerUp);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    if (this.skeletonHelper) {
      this.skeletonHelper.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
