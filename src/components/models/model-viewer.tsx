"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

type ModelViewerProps = {
  modelUrl: string;
  modelName: string;
};

function frameModel(
  model: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
) {
  const boundingBox = new THREE.Box3().setFromObject(model);
  if (boundingBox.isEmpty()) {
    return;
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

export function ModelViewer({ modelUrl, modelName }: ModelViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return;
    }
    const viewerContainer = container;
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

    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) {
          disposeModel(gltf.scene);
          return;
        }

        loadedModel = gltf.scene;
        scene.add(loadedModel);
        frameModel(loadedModel, camera, controls);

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
      animationMixer?.update(deltaSeconds);
      controls.update();
      renderer.render(scene, camera);
    });

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      controls.dispose();

      if (loadedModel) {
        animationMixer?.stopAllAction();
        animationMixer?.uncacheRoot(loadedModel);

        scene.remove(loadedModel);
        disposeModel(loadedModel);
      }

      environmentRenderTarget.dispose();
      renderer.dispose();
    };
  }, [modelUrl]);

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        aria-label={`Interactive 3D viewer showing ${modelName}`}
      />

      {status === "loading" && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/40">
          <p className="text-sm text-zinc-400">Loading model...</p>
        </div>
      )}

      {status === "error" && (
        <div className="absolute inset-0 grid place-items-center bg-black/70">
          <p className="text-sm text-red-400">The model could not be loaded.</p>
        </div>
      )}
    </div>
  );
}
