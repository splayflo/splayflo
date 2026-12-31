import {
  DEFAULT_ALLOWED_ORIGINS,
  LOCAL_DEV_ORIGIN_PATTERN,
} from "@/constants/server";

/**
 * The origins whose pages may read the server's answers. Outside production,
 * as before: the named origins or the defaults, plus any local port. In
 * production only the origins `ALLOWED_ORIGINS` names, so a local page is
 * never let in. Always an array: `cors()` given no `origin` reflects every
 * origin.
 */
export function resolveCorsOrigins(options: {
  production: boolean;
  allowedOrigins: readonly string[] | undefined;
}): (string | RegExp)[] {
  if (options.production) {
    return [...(options.allowedOrigins ?? [])];
  }
  return [
    ...(options.allowedOrigins ?? DEFAULT_ALLOWED_ORIGINS),
    LOCAL_DEV_ORIGIN_PATTERN,
  ];
}
