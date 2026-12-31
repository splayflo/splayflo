import { AsyncLocalStorage } from "node:async_hooks";
import { oauthProvider } from "@better-auth/oauth-provider";
import type { BetterAuthOptions } from "better-auth";
import { APIError } from "better-auth/api";
import { AGENT_CONSENT_PATH } from "@/constants/agentHttp";
import {
  AGENT_ACCESS_PREFIX,
  AGENT_CODE_LIFETIME_SECONDS,
  AGENT_GRANT_TYPES,
  AGENT_REFRESH_PREFIX,
  AGENT_SCOPES,
  type AgentOAuthOptions,
  agentOAuthOrigin,
  agentOAuthResource,
  hashAgentOAuthValue,
} from "./agentOAuthConfig";

type Consent = {
  personId: string;
  sessionId: string;
  reference: string;
};

type Exchange = {
  confirm(personId: string, reference: string): boolean;
};

type ProviderRequest = { consent: Consent } | { exchange: Exchange };

type DatabaseAdapter = Extract<
  NonNullable<BetterAuthOptions["database"]>,
  (options: BetterAuthOptions) => unknown
>;

export function createAgentOAuthProvider({
  baseURL,
  options,
}: {
  baseURL: string;
  options: AgentOAuthOptions;
}) {
  const origin = agentOAuthOrigin(baseURL);
  const resource = agentOAuthResource(origin);
  const request = new AsyncLocalStorage<ProviderRequest>();
  const plugin = oauthProvider({
    loginPage: AGENT_CONSENT_PATH,
    consentPage: AGENT_CONSENT_PATH,
    grantTypes: AGENT_GRANT_TYPES,
    scopes: AGENT_SCOPES,
    resources: [resource],
    disableJwtPlugin: true,
    allowDynamicClientRegistration: false,
    storeTokens: { hash: hashAgentOAuthValue },
    prefix: {
      opaqueAccessToken: AGENT_ACCESS_PREFIX,
      refreshToken: AGENT_REFRESH_PREFIX,
    },
    codeExpiresIn: AGENT_CODE_LIFETIME_SECONDS,
    accessTokenExpiresIn:
      (options === true ? undefined : options.accessTokenExpiresIn) ?? 900,
    postLogin: {
      page: AGENT_CONSENT_PATH,
      shouldRedirect: () => false,
      consentReferenceId: ({ user, session }) => {
        const flow = request.getStore();
        const consent = flow && "consent" in flow ? flow.consent : undefined;
        if (
          consent === undefined ||
          consent.personId !== user.id ||
          consent.sessionId !== session.id
        ) {
          throw new APIError("FORBIDDEN", { error: "access_denied" });
        }
        return consent.reference;
      },
    },
    customTokenResponseFields: ({ grantType, user, verificationValue }) => {
      if (grantType !== "authorization_code") {
        return {};
      }
      const flow = request.getStore();
      const reference = verificationValue?.referenceId;
      if (
        flow === undefined ||
        !("exchange" in flow) ||
        !reference ||
        !user ||
        !flow.exchange.confirm(user.id, reference)
      ) {
        throw new APIError("BAD_REQUEST", { error: "invalid_grant" });
      }
      return {};
    },
  });

  return {
    plugin,
    origin,
    resource,
    withConsent<T>(consent: Consent, run: () => T): T {
      return request.run({ consent }, run);
    },
    withExchange<T>(exchange: Exchange, run: () => T): T {
      return request.run({ exchange }, run);
    },
    wrapAdapter(factory: DatabaseAdapter): DatabaseAdapter {
      return (authOptions) => {
        const adapter = factory(authOptions);
        const { create: originalCreate, findOne: originalFindOne } = adapter;
        const create: typeof adapter.create = (query) => {
          if (
            query.model !== "oauthAccessToken" &&
            query.model !== "oauthRefreshToken"
          ) {
            return originalCreate(query);
          }
          // The code exchange uses the real browser session. Its credentials
          // belong to the independently revocable consent from then on.
          return originalCreate({
            ...query,
            data: { ...query.data, sessionId: null },
          });
        };
        const findOne: typeof adapter.findOne = (query) => {
          if (query.model !== "oauthRefreshToken") {
            return originalFindOne(query);
          }
          // The provider CAS rotates active tokens. Hide retired ones so
          // replay cannot trigger its owner+client-wide family invalidation.
          return originalFindOne({
            ...query,
            where: [...query.where, { field: "revoked", value: null }],
          });
        };
        // Keep the installed adapter's registered schema checks.
        return Object.assign(adapter, { create, findOne });
      };
    },
  };
}
