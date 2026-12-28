export interface BbElement { name?: string; from?: number[]; to?: number[]; color?: number; }
export interface BbTexture { name?: string; source?: string; width?: number; height?: number; }
export interface BbModel { name?: string; model_identifier?: string; resolution?: { width?: number; height?: number }; elements?: BbElement[]; outliner?: unknown[]; animations?: Record<string, unknown> | unknown[]; textures?: BbTexture[]; }

export function isBbObject(value: unknown): value is Record<string, unknown> { return !!value && typeof value === "object" && !Array.isArray(value); }

export function parseBbModel(text: string): BbModel {
  const value: unknown = JSON.parse(text);
  if (!isBbObject(value)) throw new Error("The file root is not a JSON object.");
  if (value.elements !== undefined && !Array.isArray(value.elements)) throw new Error("The bbmodel elements field must be an array.");
  return value as BbModel;
}

export function bbAnimationNames(model: BbModel): string[] {
  if (Array.isArray(model.animations)) return model.animations.map((item, index) => isBbObject(item) && typeof item.name === "string" ? item.name : `Animation ${index + 1}`);
  return isBbObject(model.animations) ? Object.keys(model.animations) : [];
}

export function bbModelBounds(elements: BbElement[]) {
  const points = elements.flatMap((element) => [element.from ?? [], element.to ?? []]).filter((point) => point.length >= 3);
  if (!points.length) return { min: [-16, -16, -16], max: [16, 16, 16] };
  return {
    min: [0, 1, 2].map((axis) => Math.min(...points.map((point) => point[axis]))),
    max: [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis])))
  };
}

export function embeddedBbTextures(model: BbModel): BbTexture[] {
  return Array.isArray(model.textures) ? model.textures.filter((texture) => typeof texture.source === "string" && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(texture.source)) : [];
}
