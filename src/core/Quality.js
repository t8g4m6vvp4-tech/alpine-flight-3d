/** Préréglages graphiques. L'agent performance en est propriétaire. */
export const QUALITY = {
  eco: {
    id: 'eco', label: 'Économique', pixelRatioMax: 1.25, pixelRatioMin: 0.75,
    terrainDetail: 0.55, viewDistance: 32000, textureSize: 512, anisotropy: 2,
    shadows: false, shadowMapSize: 1024, shadowDistance: 300,
    treeDensity: 0.35, treeDistance: 2500, grass: false,
    clouds: 'sprites', cloudSteps: 0, cloudScale: 0.25,
    post: false, bloom: false, godrays: false, heatHaze: false, antialias: 'none',
    waterReflection: 'sky', particles: 0.4, envMapSize: 64,
  },
  balanced: {
    id: 'balanced', label: 'Équilibré', pixelRatioMax: 1.6, pixelRatioMin: 1,
    terrainDetail: 0.8, viewDistance: 45000, textureSize: 1024, anisotropy: 4,
    shadows: true, shadowMapSize: 1024, shadowDistance: 500,
    treeDensity: 0.6, treeDistance: 4500, grass: false,
    clouds: 'volumetric', cloudSteps: 20, cloudScale: 0.25,
    post: true, bloom: true, godrays: false, heatHaze: false, antialias: 'fxaa',
    waterReflection: 'sky', particles: 0.7, envMapSize: 128,
  },
  high: {
    id: 'high', label: 'Élevé', pixelRatioMax: 2, pixelRatioMin: 1.2,
    terrainDetail: 1, viewDistance: 60000, textureSize: 1024, anisotropy: 8,
    shadows: true, shadowMapSize: 2048, shadowDistance: 800,
    treeDensity: 0.85, treeDistance: 6500, grass: true,
    clouds: 'volumetric', cloudSteps: 32, cloudScale: 0.33,
    post: true, bloom: true, godrays: true, heatHaze: true, antialias: 'fxaa',
    waterReflection: 'sky', particles: 1, envMapSize: 128,
  },
  ultra: {
    id: 'ultra', label: 'Ultra', pixelRatioMax: 3, pixelRatioMin: 1.5,
    terrainDetail: 1.35, viewDistance: 80000, textureSize: 2048, anisotropy: 16,
    shadows: true, shadowMapSize: 4096, shadowDistance: 1200,
    treeDensity: 1, treeDistance: 9000, grass: true,
    clouds: 'volumetric', cloudSteps: 48, cloudScale: 0.5,
    post: true, bloom: true, godrays: true, heatHaze: true, antialias: 'fxaa',
    waterReflection: 'planar', particles: 1.3, envMapSize: 256,
  },
};
