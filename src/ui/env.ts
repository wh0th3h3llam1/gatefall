import type { EnvLabel } from '../contracts/types';

export const ENV_LABEL = (process.env.NEXT_PUBLIC_GF_ENV_LABEL ?? 'development') as EnvLabel;
/** Dev-only hooks (?speed, ?as, window.__gf, the debug chip) exist only here. */
export const IS_DEV_ENV = ENV_LABEL === 'development';
