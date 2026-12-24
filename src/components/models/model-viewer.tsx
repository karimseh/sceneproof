"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { refreshModelDownloadUrl } from "@/app/(dashboard)/projects/[projectId]/model-actions";
import {
  getModelStatistics,
  type ModelStatistics,
} from "@/lib/three/model-statistics";
import { CreateAnnotationForm } from "@/components/annotations/create-annotation-form";
import type { AnnotationDraft, ModelAnnotation } from "@/types/annotations";

type ModelViewerProps = {
  modelVersionId: string;
  modelUrl: string;
  modelName: string;
  annotations: readonly ModelAnnotation[];
  canAnnotate: boolean;
  selectedAnnotationId: string | null;
  focusRequest?: {
    annotationId: string;
    nonce: number;
  } | null;
  onAnnotationSelect: (annotationId: string | null) => void;
};

function frameModel(
  model: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
): THREE.Box3 | null {
  const boundingBox = new THREE.Box3().setFromObject(model);
  if (boundingBox.isEmpty()) {
    return null;
  }
  const boundingSphere = boundingBox.getBoundingSphere(new THREE.Sphere());
  const verticalFov = THREE.MathUtils.degToRad(camera.fov);
  const horizontalFov =
    2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
  const limitingFov = Math.min(verticalFov, horizontalFov);
  const distance = (boundingSphere.radius / Math.sin(limitingFov / 2)) * 1.2;
  const cameraDirection = new THREE.Vector3(1, 0.6, 1).normalize();
  camera.position
    .copy(boundingSphere.center)
    .addScaledVector(cameraDirection, distance);

  camera.near = Math.max(boundingSphere.radius / 100, 0.001);
  camera.far = Math.max(boundingSphere.radius * 100, 100);
  camera.updateProjectionMatrix();

  controls.target.copy(boundingSphere.center);
  controls.minDistance = boundingSphere.radius * 0.1;
  controls.maxDistance = boundingSphere.radius * 20;
  controls.update();

  return boundingBox;
}

function createModelGrid(bounds: THREE.Box3) {
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const largestDimension = Math.max(size.x, size.y, size.z);

  if (largestDimension <= 0) {
    return null;
  }

  const gridSize = largestDimension * 2;
  const grid = new THREE.GridHelper(gridSize, 20, 0x71717a, 0x3f3f46);

  grid.position.set(center.x, bounds.min.y - gridSize * 0.002, center.z);

  grid.material.transparent = true;
  grid.material.opacity = 0.4;
  grid.material.depthWrite = false;
  grid.visible = false;

  return grid;
}

type WireframeMaterial = THREE.Material & {
  wireframe: boolean;
};

function supportsWireframe(
  material: THREE.Material,
): material is WireframeMaterial {
  return "wireframe" in material;
}

function setModelWireframe(model: THREE.Object3D, enabled: boolean) {
  const materials = new Set<THREE.Material>();

  model.traverse((object) => {
    if (
      !(object instanceof THREE.Mesh) ||
      object.userData.isAnnotationPin === true
    ) {
      return;
    }

    const objectMaterials = Array.isArray(object.material)
      ? object.material
      : [object.material];

    for (const material of objectMaterials) {
      materials.add(material);
    }
  });

  for (const material of materials) {
    if (supportsWireframe(material)) {
      material.wireframe = enabled;
      material.needsUpdate = true;
    }
  }
}

function getObjectDisplayName(object: THREE.Object3D) {
  let current: THREE.Object3D | null = object;

  while (current) {
    const name = current.name.trim();

    if (name) {
      return name;
    }

    current = current.parent;
  }

  return "Unnamed mesh";
}

function createAnnotationPins(
  annotations: readonly ModelAnnotation[],
  modelBounds: THREE.Box3,
) {
  if (annotations.length === 0) {
    return null;
  }

  const size = modelBounds.getSize(new THREE.Vector3());
  const largestDimension = Math.max(size.x, size.y, size.z);

  if (largestDimension <= 0) {
    return null;
  }

  const group = new THREE.Group();
  group.name = "Annotation pins";

  const geometry = new THREE.SphereGeometry(largestDimension * 0.012, 16, 16);

  for (const [index, annotation] of annotations.entries()) {
    const annotationColor =
      annotation.status === "resolved" ? 0x34d399 : 0xfacc15;

    const material = new THREE.MeshBasicMaterial({
      color: annotationColor,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const pin = new THREE.Mesh(geometry, material);

    pin.name = `Annotation ${index + 1}`;
    pin.position.set(
      annotation.position.x,
      annotation.position.y,
      annotation.position.z,
    );

    pin.renderOrder = 100;
    pin.userData.isAnnotationPin = true;
    pin.userData.annotationId = annotation.id;
    pin.userData.annotationColor = annotationColor;

    group.add(pin);
  }

  return group;
}

function disposeAnnotationPins(group: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }

    geometries.add(object.geometry);

    const objectMaterials = Array.isArray(object.material)
      ? object.material
      : [object.material];

    for (const material of objectMaterials) {
      materials.add(material);
    }
  });

  for (const material of materials) {
    material.dispose();
  }

  for (const geometry of geometries) {
    geometry.dispose();
  }
}

function updateAnnotationPinSelection(
  group: THREE.Group | null,
  selectedAnnotationId: string | null,
) {
  if (!group) {
    return;
  }

  group.traverse((object) => {
    if (
      !(object instanceof THREE.Mesh) ||
      object.userData.isAnnotationPin !== true ||
      !(object.material instanceof THREE.MeshBasicMaterial)
    ) {
      return;
    }

    const isSelected = object.userData.annotationId === selectedAnnotationId;

    const normalColor =
      typeof object.userData.annotationColor === "number"
        ? object.userData.annotationColor
        : 0xfacc15;

    object.scale.setScalar(isSelected ? 1.75 : 1);
    object.material.color.setHex(isSelected ? 0xffffff : normalColor);
  });
}
function disposeModel(model: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }

    geometries.add(object.geometry);
    const objectMaterials = Array.isArray(object.material)
      ? object.material
      : [object.material];

    for (const material of objectMaterials) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          textures.add(value);
        }
      }
    }
  });

  for (const texture of textures) {
    texture.dispose();
  }

  for (const material of materials) {
    material.dispose();
  }

  for (const geometry of geometries) {
    geometry.dispose();
  }
}

export function ModelViewer({
  modelVersionId,
  modelUrl,
  modelName,
  annotations,
  canAnnotate,
  selectedAnnotationId,
  focusRequest = null,
  onAnnotationSelect,
}: ModelViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resetCameraRef = useRef<(() => void) | null>(null);
  const toggleGridRef = useRef<(() => void) | null>(null);
  const [isGridVisible, setIsGridVisible] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const toggleWireframeRef = useRef<(() => void) | null>(null);
  const [isWireframeEnabled, setIsWireframeEnabled] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [statistics, setStatistics] = useState<ModelStatistics | null>(null);

  const [isStatisticsVisible, setIsStatisticsVisible] = useState(false);
  const [selectedMeshName, setSelectedMeshName] = useState<string | null>(null);
  const clearSelectionRef = useRef<(() => void) | null>(null);

  const [annotationDraft, setAnnotationDraft] =
    useState<AnnotationDraft | null>(null);
  const [reloadAttempt, setReloadAttempt] = useState(0);
  const [isRetrying, setIsRetrying] = useState(false);

  const loadedModelRef = useRef<THREE.Object3D | null>(null);
  const modelBoundsRef = useRef<THREE.Box3 | null>(null);
  const annotationPinsRef = useRef<THREE.Group | null>(null);
  const focusCameraOnPointRef = useRef<
    ((position: { x: number; y: number; z: number }) => void) | null
  >(null);
  const annotationsRef = useRef(annotations);
  const canAnnotateRef = useRef(canAnnotate);
  const loadUrlRef = useRef(modelUrl);
  const selectedAnnotationIdRef = useRef(selectedAnnotationId);
  const onAnnotationSelectRef = useRef(onAnnotationSelect);

  useEffect(() => {
    loadUrlRef.current = modelUrl;
  }, [modelUrl]);

  useEffect(() => {
    canAnnotateRef.current = canAnnotate;
  }, [canAnnotate]);

  useEffect(() => {
    annotationsRef.current = annotations;

    const loadedModel = loadedModelRef.current;
    const modelBounds = modelBoundsRef.current;

    if (!loadedModel || !modelBounds) {
      return;
    }

    if (annotationPinsRef.current) {
      loadedModel.remove(annotationPinsRef.current);
      disposeAnnotationPins(annotationPinsRef.current);
      annotationPinsRef.current = null;
    }

    const annotationPins = createAnnotationPins(annotations, modelBounds);

    if (annotationPins) {
      annotationPinsRef.current = annotationPins;
      updateAnnotationPinSelection(
        annotationPins,
        selectedAnnotationIdRef.current,
      );
      loadedModel.add(annotationPins);
    }
  }, [annotations]);

  useEffect(() => {
    selectedAnnotationIdRef.current = selectedAnnotationId;

    updateAnnotationPinSelection(
      annotationPinsRef.current,
      selectedAnnotationId,
    );
  }, [selectedAnnotationId]);

  useEffect(() => {
    if (!focusRequest) {
      return;
    }

    const annotation = annotationsRef.current.find(
      (item) => item.id === focusRequest.annotationId,
    );

    if (!annotation) {
      return;
    }

    focusCameraOnPointRef.current?.(annotation.position);
  }, [focusRequest]);

  useEffect(() => {
    onAnnotationSelectRef.current = onAnnotationSelect;
  }, [onAnnotationSelect]);
  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    let gridHelper: THREE.GridHelper | null = null;
    let wireframeEnabled = false;
    let selectionHelper: THREE.BoxHelper | null = null;
    let getGltfNodeIndex: ((object: THREE.Object3D) => number | null) | null =
      null;

    if (!container || !canvas) {
      return;
    }
    const viewerContainer = container;
    const viewerCanvas = canvas;
    let disposed = false;
    let loadedModel: THREE.Object3D | null = null;
    let animationMixer: THREE.AnimationMixer | null = null;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x09090b);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.001, 1000);
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.screenSpacePanning = true;

    let cameraTransition: {
      startTime: number;
      durationMs: number;
      fromPosition: THREE.Vector3;
      toPosition: THREE.Vector3;
      fromTarget: THREE.Vector3;
      toTarget: THREE.Vector3;
    } | null = null;

    function cancelCameraTransition() {
      cameraTransition = null;
    }

    controls.addEventListener("start", cancelCameraTransition);

    const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x222233, 1.5);
    scene.add(hemisphereLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2);
    keyLight.position.set(5, 8, 5);
    scene.add(keyLight);

    const roomEnvironment = new RoomEnvironment();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const environmentRenderTarget = pmremGenerator.fromScene(roomEnvironment);

    scene.environment = environmentRenderTarget.texture;

    roomEnvironment.dispose();
    pmremGenerator.dispose();

    function resizeViewer() {
      const width = viewerContainer.clientWidth;
      const height = viewerContainer.clientHeight;

      if (width === 0 || height === 0) {
        return;
      }

      renderer.setSize(width, height, false);

      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    resizeViewer();

    const resizeObserver = new ResizeObserver(resizeViewer);
    resizeObserver.observe(viewerContainer);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    let pointerDown: {
      id: number;
      x: number;
      y: number;
    } | null = null;

    function clearModelSelection() {
      if (selectionHelper) {
        scene.remove(selectionHelper);
        selectionHelper.dispose();
        selectionHelper = null;
      }

      setSelectedMeshName(null);
      setAnnotationDraft(null);
    }

    function clearSelection() {
      clearModelSelection();
      onAnnotationSelectRef.current(null);
    }

    clearSelectionRef.current = clearSelection;

    function selectObject(object: THREE.Object3D) {
      if (selectionHelper) {
        scene.remove(selectionHelper);
        selectionHelper.dispose();
      }

      selectionHelper = new THREE.BoxHelper(object, 0xfacc15);
      selectionHelper.material.depthTest = false;
      selectionHelper.material.transparent = true;
      selectionHelper.material.opacity = 0.9;
      selectionHelper.renderOrder = 10;

      scene.add(selectionHelper);
      setSelectedMeshName(getObjectDisplayName(object));
    }

    function handlePointerDown(event: PointerEvent) {
      if (event.button !== 0) {
        return;
      }

      pointerDown = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
    }

    function handlePointerUp(event: PointerEvent) {
      if (
        !pointerDown ||
        pointerDown.id !== event.pointerId ||
        event.button !== 0
      ) {
        return;
      }

      const movement = Math.hypot(
        event.clientX - pointerDown.x,
        event.clientY - pointerDown.y,
      );

      pointerDown = null;

      // Orbiting the camera should not select a mesh.
      if (movement > 5 || !loadedModel) {
        return;
      }

      const bounds = viewerCanvas.getBoundingClientRect();

      if (bounds.width === 0 || bounds.height === 0) {
        return;
      }

      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      );

      raycaster.setFromCamera(pointer, camera);

      const intersections = raycaster.intersectObject(loadedModel, true);

      const pinIntersection = intersections.find(
        (result) =>
          result.object instanceof THREE.Mesh &&
          result.object.userData.isAnnotationPin === true,
      );

      if (pinIntersection) {
        const annotationId = pinIntersection.object.userData.annotationId;

        if (typeof annotationId === "string") {
          clearModelSelection();

          const nextAnnotationId =
            selectedAnnotationIdRef.current === annotationId
              ? null
              : annotationId;

          onAnnotationSelectRef.current(nextAnnotationId);
          return;
        }
      }

      const intersection = intersections.find(
        (result) =>
          result.object instanceof THREE.Mesh &&
          result.object.userData.isAnnotationPin !== true,
      );

      if (!intersection || !(intersection.object instanceof THREE.Mesh)) {
        clearSelection();
        return;
      }

      onAnnotationSelectRef.current(null);
      selectObject(intersection.object);
      if (canAnnotateRef.current) {
        loadedModel.updateWorldMatrix(true, false);

        const modelPosition = loadedModel.worldToLocal(
          intersection.point.clone(),
        );

        setAnnotationDraft({
          meshName: getObjectDisplayName(intersection.object).slice(0, 255),
          gltfNodeIndex: getGltfNodeIndex?.(intersection.object) ?? null,
          position: {
            x: modelPosition.x,
            y: modelPosition.y,
            z: modelPosition.z,
          },
        });
      }
    }

    function handlePointerCancel() {
      pointerDown = null;
    }

    viewerCanvas.addEventListener("pointerdown", handlePointerDown);
    viewerCanvas.addEventListener("pointerup", handlePointerUp);
    viewerCanvas.addEventListener("pointercancel", handlePointerCancel);

    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath("/decoders/draco/");
    loader.setDRACOLoader(dracoLoader);

    const ktx2Loader = new KTX2Loader();
    ktx2Loader.setTranscoderPath("/decoders/basis/");
    ktx2Loader.detectSupport(renderer);
    loader.setKTX2Loader(ktx2Loader);

    loader.setMeshoptDecoder(MeshoptDecoder);

    loader.load(
      loadUrlRef.current,
      (gltf) => {
        if (disposed) {
          disposeModel(gltf.scene);
          return;
        }

        loadedModel = gltf.scene;
        loadedModelRef.current = loadedModel;
        getGltfNodeIndex = (object) => {
          let current: THREE.Object3D | null = object;

          while (current) {
            const nodeIndex = gltf.parser.associations.get(current)?.nodes;

            if (nodeIndex !== undefined) {
              return nodeIndex;
            }

            if (current === loadedModel) {
              break;
            }

            current = current.parent;
          }

          return null;
        };
        setStatistics(getModelStatistics(loadedModel, gltf.animations.length));
        scene.add(loadedModel);
        toggleWireframeRef.current = () => {
          if (!loadedModel) {
            return;
          }

          wireframeEnabled = !wireframeEnabled;

          setModelWireframe(loadedModel, wireframeEnabled);
          setIsWireframeEnabled(wireframeEnabled);
        };
        const modelBounds = frameModel(loadedModel, camera, controls);
        modelBoundsRef.current = modelBounds;

        if (modelBounds) {
          const grid = createModelGrid(modelBounds);
          const annotationPins = createAnnotationPins(
            annotationsRef.current,
            modelBounds,
          );
          if (annotationPins) {
            annotationPinsRef.current = annotationPins;

            updateAnnotationPinSelection(
              annotationPins,
              selectedAnnotationIdRef.current,
            );

            loadedModel.add(annotationPins);
          }
          if (grid) {
            gridHelper = grid;
            scene.add(grid);

            toggleGridRef.current = () => {
              grid.visible = !grid.visible;
              setIsGridVisible(grid.visible);
            };
          }
        }
        controls.saveState();
        resetCameraRef.current = () => {
          cancelCameraTransition();
          controls.reset();
        };

        focusCameraOnPointRef.current = (localPos) => {
          if (!loadedModel || !modelBounds) {
            return;
          }

          loadedModel.updateWorldMatrix(true, false);
          const worldTarget = loadedModel.localToWorld(
            new THREE.Vector3(localPos.x, localPos.y, localPos.z),
          );

          const sphere = modelBounds.getBoundingSphere(new THREE.Sphere());
          const offsetDirection = camera.position.clone().sub(worldTarget);

          if (offsetDirection.lengthSq() < 1e-6) {
            offsetDirection.set(1, 0.6, 1);
          }
          offsetDirection.normalize();

          const desiredDistance = THREE.MathUtils.clamp(
            sphere.radius * 0.9,
            controls.minDistance * 2.5,
            controls.maxDistance * 0.8,
          );

          const toPosition = worldTarget
            .clone()
            .addScaledVector(offsetDirection, desiredDistance);

          cameraTransition = {
            startTime: performance.now(),
            durationMs: 450,
            fromPosition: camera.position.clone(),
            toPosition,
            fromTarget: controls.target.clone(),
            toTarget: worldTarget,
          };
        };

        if (gltf.animations.length > 0) {
          animationMixer = new THREE.AnimationMixer(loadedModel);
          for (const animation of gltf.animations) {
            animationMixer.clipAction(animation).play();
          }
        }

        setStatus("ready");
      },
      undefined,
      (error) => {
        if (disposed) {
          return;
        }

        console.error("Error loading model:", error);
        setStatus("error");
      },
    );

    let previousTime = performance.now();
    renderer.setAnimationLoop((time) => {
      const deltaSeconds = Math.min((time - previousTime) / 1000, 0.1);
      previousTime = time;

      if (cameraTransition) {
        const elapsed = time - cameraTransition.startTime;
        const progress = Math.min(elapsed / cameraTransition.durationMs, 1);
        const eased = 1 - Math.pow(1 - progress, 3);

        camera.position.lerpVectors(
          cameraTransition.fromPosition,
          cameraTransition.toPosition,
          eased,
        );
        controls.target.lerpVectors(
          cameraTransition.fromTarget,
          cameraTransition.toTarget,
          eased,
        );

        if (progress >= 1) {
          cameraTransition = null;
        }
      }

      animationMixer?.update(deltaSeconds);
      controls.update();
      selectionHelper?.update();
      renderer.render(scene, camera);
    });

    return () => {
      disposed = true;
      cancelCameraTransition();
      resetCameraRef.current = null;
      focusCameraOnPointRef.current = null;
      toggleGridRef.current = null;
      toggleWireframeRef.current = null;
      clearSelectionRef.current = null;
      loadedModelRef.current = null;
      modelBoundsRef.current = null;
      dracoLoader.dispose();
      ktx2Loader.dispose();
      resizeObserver.disconnect();
      controls.removeEventListener("start", cancelCameraTransition);
      controls.dispose();
      viewerCanvas.removeEventListener("pointerdown", handlePointerDown);
      viewerCanvas.removeEventListener("pointerup", handlePointerUp);
      viewerCanvas.removeEventListener("pointercancel", handlePointerCancel);

      if (selectionHelper) {
        scene.remove(selectionHelper);
        selectionHelper.dispose();
      }

      if (loadedModel) {
        if (annotationPinsRef.current) {
          loadedModel.remove(annotationPinsRef.current);
          disposeAnnotationPins(annotationPinsRef.current);
          annotationPinsRef.current = null;
        }

        animationMixer?.stopAllAction();
        animationMixer?.uncacheRoot(loadedModel);

        scene.remove(loadedModel);
        disposeModel(loadedModel);
      } else if (annotationPinsRef.current) {
        disposeAnnotationPins(annotationPinsRef.current);
        annotationPinsRef.current = null;
      }

      environmentRenderTarget.dispose();
      if (gridHelper) {
        scene.remove(gridHelper);
        gridHelper.dispose();
      }
      renderer.dispose();
    };
  }, [modelVersionId, reloadAttempt]);

  async function handleRetryLoad() {
    setIsRetrying(true);
    setStatus("loading");

    try {
      const refreshed = await refreshModelDownloadUrl(modelVersionId);

      if (refreshed.success) {
        loadUrlRef.current = refreshed.downloadUrl;
      }
    } catch (error) {
      console.error("Could not refresh download URL before retrying:", error);
    } finally {
      setIsRetrying(false);
      setReloadAttempt((attempt) => attempt + 1);
    }
  }

  async function toggleFullscreen() {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    try {
      if (document.fullscreenElement === container) {
        await document.exitFullscreen();
        return;
      }

      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }

      await container.requestFullscreen();
    } catch (error) {
      console.error("Could not change fullscreen mode:", error);
    }
  }

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        aria-label={`Interactive 3D viewer showing ${modelName}`}
      />
      {status === "ready" && (
        <div className="absolute left-3 top-3 z-10 flex gap-2">
          <button
            type="button"
            onClick={() => resetCameraRef.current?.()}
            aria-label="Reset camera"
            title="Reset camera"
            className="grid size-10 place-items-center rounded-lg border border-white/10 bg-black/60 text-white backdrop-blur transition hover:bg-white/15"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7" />
              <path d="M3 4v6h6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => toggleGridRef.current?.()}
            aria-label={isGridVisible ? "Hide grid" : "Show grid"}
            aria-pressed={isGridVisible}
            title={isGridVisible ? "Hide grid" : "Show grid"}
            className={`grid size-10 place-items-center rounded-lg border border-white/10 text-white backdrop-blur transition hover:bg-white/15 ${
              isGridVisible ? "bg-white/20" : "bg-black/60"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 3h18v18H3z" />
              <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => toggleWireframeRef.current?.()}
            aria-label={
              isWireframeEnabled ? "Disable wireframe" : "Enable wireframe"
            }
            aria-pressed={isWireframeEnabled}
            title={
              isWireframeEnabled ? "Disable wireframe" : "Enable wireframe"
            }
            className={`grid size-10 place-items-center rounded-lg border border-white/10 text-white backdrop-blur transition hover:bg-white/15 ${
              isWireframeEnabled ? "bg-white/20" : "bg-black/60"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m12 3 9 18H3L12 3Z" />
              <path d="M12 3v18" />
              <path d="m3 21 14-9" />
            </svg>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            aria-pressed={isFullscreen}
            title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className={`grid size-10 place-items-center rounded-lg border border-white/10 text-white backdrop-blur transition hover:bg-white/15 ${
              isFullscreen ? "bg-white/20" : "bg-black/60"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {isFullscreen ? (
                <>
                  <path d="M3 8h5V3" />
                  <path d="M21 8h-5V3" />
                  <path d="M3 16h5v5" />
                  <path d="M21 16h-5v5" />
                </>
              ) : (
                <>
                  <path d="M8 3H3v5" />
                  <path d="M16 3h5v5" />
                  <path d="M8 21H3v-5" />
                  <path d="M16 21h5v-5" />
                </>
              )}
            </svg>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsStatisticsVisible((visible) => !visible);
            }}
            aria-label={
              isStatisticsVisible
                ? "Hide model statistics"
                : "Show model statistics"
            }
            aria-expanded={isStatisticsVisible}
            title={
              isStatisticsVisible
                ? "Hide model statistics"
                : "Show model statistics"
            }
            className={`grid size-10 place-items-center rounded-lg border border-white/10 text-white backdrop-blur transition hover:bg-white/15 ${
              isStatisticsVisible ? "bg-white/20" : "bg-black/60"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 20V10" />
              <path d="M10 20V4" />
              <path d="M16 20v-7" />
              <path d="M22 20H2" />
            </svg>
          </button>
        </div>
      )}
      {status === "ready" && annotationDraft && (
        <div className="absolute bottom-3 right-3 z-20 max-w-[calc(100%-1.5rem)]">
          <CreateAnnotationForm
            modelVersionId={modelVersionId}
            draft={annotationDraft}
            onCancel={() => clearSelectionRef.current?.()}
            onCreated={() => clearSelectionRef.current?.()}
          />
        </div>
      )}
      {status === "ready" && selectedMeshName && !annotationDraft && (
        <div className="absolute bottom-3 right-3 z-10 max-w-60 rounded-xl border border-yellow-400/30 bg-black/70 px-4 py-3 text-sm text-white shadow-xl backdrop-blur">
          <p className="text-xs font-medium uppercase tracking-wide text-yellow-400">
            Selected mesh
          </p>

          <p className="mt-1 truncate font-medium">{selectedMeshName}</p>

          <p className="mt-1 text-xs text-zinc-400">
            Click empty space to clear.
          </p>
        </div>
      )}
      {status === "ready" && isStatisticsVisible && statistics && (
        <div className="absolute bottom-3 left-3 z-10 w-60 rounded-xl border border-white/10 bg-black/70 p-4 text-sm text-white shadow-xl backdrop-blur">
          <p className="font-medium">Model statistics</p>

          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
            <div>
              <dt className="text-xs text-zinc-400">Meshes</dt>
              <dd>{statistics.meshes.toLocaleString()}</dd>
            </div>

            <div>
              <dt className="text-xs text-zinc-400">Vertices</dt>
              <dd>{statistics.vertices.toLocaleString()}</dd>
            </div>

            <div>
              <dt className="text-xs text-zinc-400">Triangles</dt>
              <dd>{statistics.triangles.toLocaleString()}</dd>
            </div>

            <div>
              <dt className="text-xs text-zinc-400">Materials</dt>
              <dd>{statistics.materials.toLocaleString()}</dd>
            </div>

            <div>
              <dt className="text-xs text-zinc-400">Textures</dt>
              <dd>{statistics.textures.toLocaleString()}</dd>
            </div>

            <div>
              <dt className="text-xs text-zinc-400">Animations</dt>
              <dd>{statistics.animations.toLocaleString()}</dd>
            </div>
          </dl>
        </div>
      )}

      {status === "loading" && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/40">
          <p className="text-sm text-zinc-400">Loading model...</p>
        </div>
      )}

      {status === "error" && (
        <div className="absolute inset-0 grid place-items-center bg-black/70 p-6 text-center">
          <div className="space-y-3">
            <p className="text-sm text-red-400">
              The model could not be loaded.
            </p>

            <button
              type="button"
              onClick={handleRetryLoad}
              disabled={isRetrying}
              className="rounded-lg border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isRetrying ? "Retrying..." : "Retry"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
