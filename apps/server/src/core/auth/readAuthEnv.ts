/** The environment the accounts read, once, at boot. */
export type AuthEnv = {
  /** Whether NODE_ENV is set to production. */
  production: boolean;
  /** BETTER_AUTH_SECRET: signs session cookies, encrypts Google tokens. */
  secret?: string;
  /** BETTER_AUTH_URL, without a trailing slash. */
  baseURL?: string;
  /** Optional cookie domain. Standalone installations leave it unset. */
  cookieDomain?: string;
  /** GOOGLE_CLIENT_ID */
  googleClientId?: string;
  /** GOOGLE_CLIENT_SECRET */
  googleClientSecret?: string;
  /** SPLAYFLO_DEV_IDENTITY === "1": every request is the development person. */
  devIdentity: boolean;
};

/** A value that is missing, empty or only spaces counts as unset. */
function presentValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === "" ? undefined : trimmed;
}

export function readAuthEnv(env: Record<string, string | undefined>): AuthEnv {
  return {
    production: env.NODE_ENV === "production",
    secret: presentValue(env.BETTER_AUTH_SECRET),
    baseURL: presentValue(env.BETTER_AUTH_URL)?.replace(/\/+$/, ""),
    cookieDomain: presentValue(env.AUTH_COOKIE_DOMAIN),
    googleClientId: presentValue(env.GOOGLE_CLIENT_ID),
    googleClientSecret: presentValue(env.GOOGLE_CLIENT_SECRET),
    devIdentity: env.SPLAYFLO_DEV_IDENTITY === "1",
  };
}
