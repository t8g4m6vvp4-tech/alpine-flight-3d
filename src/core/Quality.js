/** Allégement en vol, partagé par tous les préréglages (0..1, 1 = complet). Écrit par Performance, sans recompilation. */
export const ADAPT = { trees: 1, clouds: 1 };

/**
 * Préréglages graphiques. L'agent performance en est propriétaire.
 * pixelRatioMax : inutile d'approcher 3 (3,8 Mpx sur iPhone 16 Pro Max) ; le coût GPU suit le nombre de pixels.
 * Budget par passe : `node tools/perf.mjs --scenario gpu` (estimation, pas une mesure).
 */
export const QUALITY = {
  eco: {
    id: 'eco', label: 'Économique', pixelRatioMax: 1.25, pixelRatioMin: 0.75,
    terrainDetail: 0.55, viewDistance: 32000, textureSize: 512, anisotropy: 2,
    shadows: false, shadowMapSize: 1024, shadowDistance: 300,
    treeDensity: 0.35, treeDistance: 2500, grass: false,
    clouds: 'sprites', cloudSteps: 0, cloudScale: 0.25,
    post: false, bloom: false, godrays: false, heatHaze: false, antialias: 'none',
    waterReflection: 'sky', particles: 0.4, envMapSize: 64, adapt: ADAPT,
  },
  balanced: {
    id: 'balanced', label: 'Équilibré', pixelRatioMax: 1.5, pixelRatioMin: 0.95,
    terrainDetail: 0.8, viewDistance: 45000, textureSize: 1024, anisotropy: 4,
    shadows: true, shadowMapSize: 1024, shadowDistance: 500,
    treeDensity: 0.6, treeDistance: 4500, grass: false,
    clouds: 'volumetric', cloudSteps: 20, cloudScale: 0.25,
    post: true, bloom: true, godrays: false, heatHaze: false, antialias: 'fxaa',
    waterReflection: 'sky', particles: 0.7, envMapSize: 128, adapt: ADAPT,
  },
  high: {
    id: 'high', label: 'Élevé', pixelRatioMax: 1.8, pixelRatioMin: 1.1,
    terrainDetail: 1, viewDistance: 60000, textureSize: 1024, anisotropy: 8,
    shadows: true, shadowMapSize: 2048, shadowDistance: 800,
    treeDensity: 0.85, treeDistance: 6500, grass: true,
    clouds: 'volumetric', cloudSteps: 32, cloudScale: 0.3,
    post: true, bloom: true, godrays: true, heatHaze: true, antialias: 'fxaa',
    waterReflection: 'sky', particles: 1, envMapSize: 128, adapt: ADAPT,
  },
  ultra: {
    id: 'ultra', label: 'Ultra', pixelRatioMax: 2.1, pixelRatioMin: 1.3,
    terrainDetail: 1.35, viewDistance: 80000, textureSize: 2048, anisotropy: 16,
    shadows: true, shadowMapSize: 3072, shadowDistance: 1200,
    treeDensity: 1, treeDistance: 9000, grass: true,
    clouds: 'volumetric', cloudSteps: 40, cloudScale: 0.35,
    post: true, bloom: true, godrays: true, heatHaze: true, antialias: 'fxaa',
    waterReflection: 'planar', particles: 1.3, envMapSize: 256, adapt: ADAPT,
  },
};
