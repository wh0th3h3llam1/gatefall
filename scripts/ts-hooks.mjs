// Node resolve hook for `node --experimental-strip-types`.
// Our .ts sources use extensionless imports (what tsc and Next's bundler want), but Node's ESM
// resolver needs the extension. This retries a failed relative or `@/` import with `.ts`/`.tsx`.
// Register it before importing project modules:
//   import { register } from 'node:module';
//   register('<relative path to>/scripts/ts-hooks.mjs', import.meta.url);
//   const mod = await import('../thing');   // dynamic, so it runs after register()
const SRC = new URL('../src/', import.meta.url);

export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (err) {
    let base = specifier;
    if (specifier.startsWith('@/')) base = new URL(specifier.slice(2), SRC).href;
    else if (!/^(\.{1,2}\/|\/|file:)/.test(specifier)) throw err;
    for (const suffix of ['.ts', '.tsx', '/index.ts']) {
      try {
        return await next(base + suffix, context);
      } catch {
        // try the next suffix
      }
    }
    throw err;
  }
}
