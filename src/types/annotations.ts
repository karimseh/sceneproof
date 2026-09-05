export type ModelAnnotation = {
  id: string;
  body: string;
  meshName: string | null;
  gltfNodeIndex: number | null;

  position: {
    x: number;
    y: number;
    z: number;
  };

  status: "open" | "resolved";
  createdAt: string;

  author: {
    name: string;
    image: string | null;
  } | null;
};

export type AnnotationDraft = {
  meshName: string | null;
  gltfNodeIndex: number | null;

  position: {
    x: number;
    y: number;
    z: number;
  };
};
