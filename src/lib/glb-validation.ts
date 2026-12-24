export const GLB_HEADER_READ_BYTES = 20;

const GLB_MAGIC = 0x46546c67; // "glTF" in little-endian ASCII
const GLB_SUPPORTED_VERSION = 2;
const GLB_JSON_CHUNK_TYPE = 0x4e4f534a; // "JSON" in little-endian ASCII

export type GlbHeaderValidationResult =
  { valid: true } | { valid: false; reason: string };

export function validateGlbHeader(
  bytes: Uint8Array,
  expectedFileSizeBytes: number,
): GlbHeaderValidationResult {
  if (
    expectedFileSizeBytes < GLB_HEADER_READ_BYTES ||
    bytes.byteLength < GLB_HEADER_READ_BYTES
  ) {
    return {
      valid: false,
      reason: "File is too small to be a valid binary glTF (.glb) model.",
    };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);

  if (magic !== GLB_MAGIC) {
    return {
      valid: false,
      reason: "File is not a valid binary glTF (.glb) model.",
    };
  }

  const version = view.getUint32(4, true);

  if (version !== GLB_SUPPORTED_VERSION) {
    return {
      valid: false,
      reason: "Only glTF 2.0 binary (.glb) models are supported.",
    };
  }

  const declaredLength = view.getUint32(8, true);

  if (declaredLength !== expectedFileSizeBytes) {
    return {
      valid: false,
      reason: "GLB header length does not match the uploaded file size.",
    };
  }

  const firstChunkLength = view.getUint32(12, true);
  const firstChunkType = view.getUint32(16, true);

  if (
    firstChunkType !== GLB_JSON_CHUNK_TYPE ||
    firstChunkLength === 0 ||
    GLB_HEADER_READ_BYTES + firstChunkLength > declaredLength
  ) {
    return {
      valid: false,
      reason: "GLB file is missing a valid JSON header chunk.",
    };
  }

  return { valid: true };
}
