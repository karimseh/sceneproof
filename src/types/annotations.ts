export type AnnotationReply = {
  id: string;
  body: string;
  createdAt: string;
  authorUserId: string | null;
  author: {
    name: string;
    image: string | null;
  } | null;
};

export type ModelAnnotation = {
  id: string;
  body: string;
  meshName: string | null;
  gltfNodeIndex: number | null;
  authorUserId: string | null;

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

  replies: AnnotationReply[];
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
