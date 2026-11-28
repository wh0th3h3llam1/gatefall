// Materials. Owner: Agent A. UI_SPEC §6, retinted for M7 "Graphite + signal orange" (dark only).
// enamel = gunmetal MeshPhysicalMaterial (clearcoat 1, clearcoatRoughness 0.15, roughness 0.45)
// steel  = brushed steel MeshPhysicalMaterial (metalness 1, roughness 0.3, anisotropy 0.55); the warm edge
//          comes from the warm rim card in lighting.tsx. The keys keep their M1 names (`brass`, `brassDark`).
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
  ground: '#111315',
  surface: '#1b1e22',
  ink: '#edeef0',
  mid: '#23272c',
  accent: '#ff7a1a',
  signal: '#e5484d',
  control: '#7d8791',
  /** brushed steel (the M1 `brass` key) */
  brass: '#a3a9af',
  /** gunmetal enamel panels: hopper, bins, gate housings (the M1 `enamel` key) */
  enamel: '#3a3f45',
  /** the turntable disc: a step darker than the panels, a step lighter than the page */
  disc: '#1f2327',
  /** deep parts: plinths, cam feet */
  deep: '#1a1d21',
  /** the light marble (game bin "white") */
  enamelMarble: '#e4e6e9',
  /** the band and glyph ink on light marbles and the gate face */
  marbleInk: '#1a1d21',
  glassTint: '#c9d1d8',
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

function steel(extra: Partial<MeshPhysicalMaterial> = {}) {
  // anisotropy streaks the highlights along the parts (brushed); tangents come from the UVs
  return new MeshPhysicalMaterial({ color: COLORS.brass, metalness: 1, roughness: 0.3, anisotropy: 0.55, ...extra });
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
      outgoingLight = mix(outgoingLight, vec3(0.86, 0.89, 0.92), gfRim * 0.7);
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
  /** brushed steel (M1 name) */
  brass: MeshPhysicalMaterial;
  /** darker, rougher steel for ties, posts and spindles (M1 name) */
  brassDark: MeshPhysicalMaterial;
  glass: Material;
}

const sets: Partial<Record<Quality, MaterialSet>> = {};

export function getMaterials(q: Quality): MaterialSet {
  const hit = sets[q];
  if (hit) return hit;
  const shared = sets.high ?? sets.low;
  const set: MaterialSet = {
    enamel: shared?.enamel ?? enamel(COLORS.enamel),
    disc: shared?.disc ?? enamel(COLORS.disc, { roughness: 0.7, clearcoat: 0, envMapIntensity: 0.55 }),
    inkEnamel: shared?.inkEnamel ?? enamel(COLORS.deep, { roughness: 0.5 }),
    accentEnamel: shared?.accentEnamel ?? enamel(COLORS.accent, { roughness: 0.4 }),
    brass: shared?.brass ?? steel(),
    brassDark: shared?.brassDark ?? steel({ roughness: 0.45, anisotropy: 0.3, color: new Color(COLORS.brass).multiplyScalar(0.62) }),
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
