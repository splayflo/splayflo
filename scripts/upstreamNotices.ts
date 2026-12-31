// Documents copied verbatim. Keep the package reports separate from these sources.
const apache = {
  file: "licenses/Apache-2.0.txt",
  sha256: "c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4",
};
const ai = {
  file: "licenses/ai-sdk.txt",
  sha256: "b4f9adb7c568904834d0dd6cc98d16c390d21ca32fc17ae7a267715269bd5529",
};
const auth = {
  file: "licenses/better-auth-utils.txt",
  sha256: "b5052b5db9a8720634e5243aaf019269ddd93c2e43f46a09f72b99e0004c8680",
};
const embla = {
  file: "licenses/embla-carousel.txt",
  sha256: "992490064b90ec94c302fe5f29dcc14cb44145857064e46f9ffe6c8f511c1093",
};
const mcp = {
  file: "licenses/mcp-lite.txt",
  sha256: "179909d03e792a67e8b8c9967aa76fd55ab133ee7caa12208a8b86ab8ceff92c",
};

// The release URL identifies the version. Each notice links to its own source.
export const upstreamNotices = [
  {
    name: "embla-carousel",
    version: "8.6.0",
    integrity:
      "sha512-SjWyZBHJPbqxHOzckOfo8lHisEaJWmwd23XppYFYVh10bU66/Pn5tkVkbkCMZVdbUE5eTCI2nD8OyIP4Z+uwkA==",
    identifier: "MIT",
    release:
      "https://github.com/davidjerleke/embla-carousel/blob/0fe65834136f1aa35e4c1a4a477e5ccb4bb5ee54/packages/embla-carousel/package.json",

    notices: [
      {
        ...embla,
        source:
          "https://github.com/davidjerleke/embla-carousel/blob/0fe65834136f1aa35e4c1a4a477e5ccb4bb5ee54/LICENSE",
      },
    ],
  },
  {
    name: "embla-carousel-react",
    version: "8.6.0",
    integrity:
      "sha512-0/PjqU7geVmo6F734pmPqpyHqiM99olvyecY7zdweCw+6tKEXnrE90pBiBbMMU8s5tICemzpQ3hi5EpxzGW+JA==",
    identifier: "MIT",
    release:
      "https://github.com/davidjerleke/embla-carousel/blob/0fe65834136f1aa35e4c1a4a477e5ccb4bb5ee54/packages/embla-carousel-react/package.json",

    notices: [
      {
        ...embla,
        source:
          "https://github.com/davidjerleke/embla-carousel/blob/0fe65834136f1aa35e4c1a4a477e5ccb4bb5ee54/LICENSE",
      },
    ],
  },
  {
    name: "embla-carousel-reactive-utils",
    version: "8.6.0",
    integrity:
      "sha512-fMVUDUEx0/uIEDM0Mz3dHznDhfX+znCCDCeIophYb1QGVM7YThSWX+wz11zlYwWFOr74b4QLGg0hrGPJeG2s4A==",
    identifier: "MIT",
    release:
      "https://github.com/davidjerleke/embla-carousel/blob/0fe65834136f1aa35e4c1a4a477e5ccb4bb5ee54/packages/embla-carousel-reactive-utils/package.json",

    notices: [
      {
        ...embla,
        source:
          "https://github.com/davidjerleke/embla-carousel/blob/0fe65834136f1aa35e4c1a4a477e5ccb4bb5ee54/LICENSE",
      },
    ],
  },
  {
    name: "@ai-sdk/provider-utils",
    version: "4.0.20",
    integrity:
      "sha512-gpUIj9uDhIGbuo9afKEgQ074BWmhvK4THJAAeBjRnroTy2yQYo6rbtGD7pQDMZM8ouXPYmT/SCdkWVJ0KcpX8A==",
    identifier: "Apache-2.0",
    release:
      "https://github.com/vercel/ai/blob/4c1613ac8ff9f638da3a25fa6a1aa40362eb0e7c/packages/provider-utils/package.json",
    note: "The 4.0.20 source link follows the publisher's release tag. The npm record omits the Git revision. The notices include Vercel's statement and the full Apache License 2.0.",
    notices: [
      {
        ...ai,
        source:
          "https://github.com/vercel/ai/blob/4c1613ac8ff9f638da3a25fa6a1aa40362eb0e7c/LICENSE",
      },
      {
        ...apache,
        source:
          "https://github.com/drizzle-team/drizzle-orm/blob/273c78071d4841b497f5144734b38294df7ec64b/LICENSE",
      },
    ],
  },
  {
    name: "@ai-sdk/provider-utils",
    version: "4.0.46",
    integrity:
      "sha512-tEtld97plCFiYevsJuOkGkeuhQndeMWFBVrJS4AjnbD5AqrNSXRCe0p+BZ3Cju/sxDeeZ9ym3q9YUV8fASA7aQ==",
    identifier: "Apache-2.0",
    release:
      "https://github.com/vercel/ai/blob/85464f4e2026d9fc0274424c0171a25742836411/packages/provider-utils/package.json",
    note: "The repository credits Vercel. The second document provides the full Apache License 2.0.",
    notices: [
      {
        ...ai,
        source:
          "https://github.com/vercel/ai/blob/85464f4e2026d9fc0274424c0171a25742836411/LICENSE",
      },
      {
        ...apache,
        source:
          "https://github.com/drizzle-team/drizzle-orm/blob/273c78071d4841b497f5144734b38294df7ec64b/LICENSE",
      },
    ],
  },
  {
    name: "@ai-sdk/provider-utils",
    version: "4.0.60",
    integrity:
      "sha512-Gcz4TiHMtSn2fQtAMFKtIXb9WCeqXV3j7MhHvb4qG5yjWPB6w60WF0db6U9hMCGE3RoUb4w7sLVGMpOloDj+Rg==",
    identifier: "Apache-2.0",
    release:
      "https://github.com/vercel/ai/blob/68ad66ceb983078e6e3e3d8ce1442c111cb15c42/packages/provider-utils/package.json",
    note: "The repository credits Vercel. The second document provides the full Apache License 2.0.",
    notices: [
      {
        ...ai,
        source:
          "https://github.com/vercel/ai/blob/68ad66ceb983078e6e3e3d8ce1442c111cb15c42/LICENSE",
      },
      {
        ...apache,
        source:
          "https://github.com/drizzle-team/drizzle-orm/blob/273c78071d4841b497f5144734b38294df7ec64b/LICENSE",
      },
    ],
  },
  {
    name: "@better-auth/utils",
    version: "0.4.2",
    integrity:
      "sha512-AUxrvu+HaaODsUyzDxFgwd/8RZ1yZaYo42LXKSrU2oGgR38pS1ij8nqQKNgtTWoYGpNevNXtCfgTy6loHveW9A==",
    identifier: "MIT",
    release:
      "https://github.com/better-auth/utils/blob/b20329a32d78f1f9bcc088bbd6f982b28c4192f1/package.json",
    note: "This release names Bereket Engida as author and declares MIT. The publisher added the license file later.",
    notices: [
      {
        ...auth,
        source:
          "https://github.com/better-auth/utils/blob/ef522888b7b2ff77ca13f0afb476dfae8f297862/LICENSE",
      },
    ],
  },
  {
    name: "@better-auth/utils",
    version: "0.5.0",
    integrity:
      "sha512-BL8W4EfIZFwlu0r54m3v1ztjDhu6dDe/amLTm0xybmbZaNgYUqhD3SjpAsnq0q8YD6/ki4iwIgxJNLP/N3TxiA==",
    identifier: "MIT",
    release:
      "https://github.com/better-auth/utils/blob/f03c1c76aff7bfa3f4de4af47b112315c770a0d1/package.json",
    note: "This release names Bereket Engida as author and declares MIT. The publisher added the license file later.",
    notices: [
      {
        ...auth,
        source:
          "https://github.com/better-auth/utils/blob/ef522888b7b2ff77ca13f0afb476dfae8f297862/LICENSE",
      },
    ],
  },
  {
    name: "drizzle-orm",
    version: "0.45.2",
    integrity:
      "sha512-kY0BSaTNYWnoDMVoyY8uxmyHjpJW1geOmBMdSSicKo9CIIWkSxMIj2rkeSR51b8KAPB7m+qysjuHme5nKP+E5Q==",
    identifier: "Apache-2.0",
    release:
      "https://github.com/drizzle-team/drizzle-orm/blob/273c78071d4841b497f5144734b38294df7ec64b/drizzle-orm/package.json",

    notices: [
      {
        ...apache,
        source:
          "https://github.com/drizzle-team/drizzle-orm/blob/273c78071d4841b497f5144734b38294df7ec64b/LICENSE",
      },
    ],
  },
  {
    name: "mcp-lite",
    version: "0.10.0",
    integrity:
      "sha512-ts1PgXO5+MER3W77YjYUMqngF45l6eyh2V4Vc0O4S+oKU55ghvd3Q+/XpA4kqtMISqI9v5s1E8pChDICudxwXQ==",
    identifier: "MIT",
    undeclared: true,
    release:
      "https://github.com/fiberplane/mcp-lite/blob/80cac3d5c696eb950247eb4ac4f9c2a04dfd2b72/packages/core/package.json",
    note: "The npm manifest omits the license. The MIT notice comes from the repository root at the recorded release commit.",
    notices: [
      {
        ...mcp,
        source:
          "https://github.com/fiberplane/mcp-lite/blob/80cac3d5c696eb950247eb4ac4f9c2a04dfd2b72/LICENSE",
      },
    ],
  },
];
