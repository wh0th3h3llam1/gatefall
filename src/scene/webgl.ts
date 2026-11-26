// WebGL detection. Owner: Agent A.
let cached: boolean | null = null;

export function canUseWebGL(): boolean {
  if (cached !== null) return cached;
  if (typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('webgl') === '0') return (cached = false); // QA switch
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    cached = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}
