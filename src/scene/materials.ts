// Materials. Owner: Agent A. UI_SPEC §6.
// enamel = MeshPhysicalMaterial (clearcoat 1, clearcoatRoughness 0.15, roughness 0.45)
// brass  = MeshStandardMaterial (metalness 1, roughness 0.28)
// glass  = high: transmission 1, thickness 0.4, roughness 0.05, ior 1.45 · low: opacity 0.22 + fresnel rim
import {
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';

/** Mirrors src/styles/tokens.css. 3D only; never UI fills. */
export const COLORS = {
  ground: '#f7f7f7',
  surface: '#ebebeb',
  ink: '#0d2a1c',
  mid: '#2f5d47',
  accent: '#f6e016',
  signal: '#e5482d',
  brass: '#b08d57',
  enamel: '#f2f0ea',
  enamelMarble: '#f7f7f4',
  glassTint: '#dfe9e3',
} as const;

export type Quality = 'high' | 'low';

function enamel(color: string, extra: Partial<MeshPhysicalMaterial> = {}) {
  return new MeshPhysicalMaterial({
    color,
    roughness: 0.45,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.15,
    ...extra,
  });
}

function brass(extra: Partial<MeshStandardMaterial> = {}) {
  return new MeshStandardMaterial({ color: COLORS.brass, metalness: 1, roughness: 0.28, ...extra });
}

function glassHigh() {
  return new MeshPhysicalMaterial({
    color: COLORS.glassTint,
    transmission: 1,
    thickness: 0.4,
    roughness: 0.05,
    ior: 1.45,
    metalness: 0,
    clearcoat: 0.6,
    clearcoatRoughness: 0.05,
    side: DoubleSide,
    transparent: false,
  });
}

/** Low tier: plain opacity plus a fresnel rim, so the tower edge still reads without a transmission pass. */
function glassLow() {
  const m = new MeshStandardMaterial({
    color: COLORS.glassTint,
    roughness: 0.1,
    metalness: 0,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: DoubleSide,
  });
  m.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float gfRim = 1.0 - abs(dot(normalize(vViewPosition), normal));
      gfRim = pow(clamp(gfRim, 0.0, 1.0), 2.5);
      outgoingLight = mix(outgoingLight, vec3(0.93, 0.95, 0.94), gfRim * 0.7);
      diffuseColor.a = clamp(diffuseColor.a + gfRim * 0.55, 0.0, 1.0);
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'gf-glass-low';
  return m;
}

export interface MaterialSet {
  enamel: MeshPhysicalMaterial;
  disc: MeshPhysicalMaterial;
  inkEnamel: MeshPhysicalMaterial;
  accentEnamel: MeshPhysicalMaterial;
  brass: MeshStandardMaterial;
  brassDark: MeshStandardMaterial;
  glass: Material;
}

const sets: Partial<Record<Quality, MaterialSet>> = {};

export function getMaterials(q: Quality): MaterialSet {
  const hit = sets[q];
  if (hit) return hit;
  const shared = sets.high ?? sets.low;
  const set: MaterialSet = {
    enamel: shared?.enamel ?? enamel(COLORS.enamel),
    disc: shared?.disc ?? enamel(COLORS.surface, { roughness: 0.55, clearcoatRoughness: 0.22 }),
    inkEnamel: shared?.inkEnamel ?? enamel(COLORS.ink, { roughness: 0.5 }),
    accentEnamel: shared?.accentEnamel ?? enamel(COLORS.accent),
    brass: shared?.brass ?? brass(),
    brassDark: shared?.brassDark ?? brass({ roughness: 0.42, color: new Color(COLORS.brass).multiplyScalar(0.72) }),
    glass: q === 'high' ? glassHigh() : glassLow(),
  };
  sets[q] = set;
  return set;
}

/** A per-object enamel, for parts whose colour changes (bin flash, winning plate). */
export function makeEnamel(color: string, extra: Partial<MeshPhysicalMaterial> = {}) {
  return enamel(color, extra);
}

/** Marble skin: clearcoat physical material with the pattern map. */
export function makeMarbleMaterial(map: MeshPhysicalMaterial['map']) {
  return new MeshPhysicalMaterial({
    map,
    roughness: 0.32,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
}
