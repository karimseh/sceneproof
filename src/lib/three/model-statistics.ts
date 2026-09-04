import * as THREE from "three";

export type ModelStatistics = {
  meshes: number;
  vertices: number;
  triangles: number;
  materials: number;
  textures: number;
  animations: number;
};

export function getModelStatistics(
  model: THREE.Object3D,
  animationCount: number,
): ModelStatistics {
  let meshes = 0;
  let vertices = 0;
  let triangles = 0;

  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }

    meshes += 1;

    const positionAttribute = object.geometry.getAttribute("position");

    if (positionAttribute) {
      vertices += positionAttribute.count;

      const elementCount =
        object.geometry.index?.count ?? positionAttribute.count;

      triangles += Math.floor(elementCount / 3);
    }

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

  return {
    meshes,
    vertices,
    triangles,
    materials: materials.size,
    textures: textures.size,
    animations: animationCount,
  };
}
