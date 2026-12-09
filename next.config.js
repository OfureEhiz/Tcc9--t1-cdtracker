
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/donations/verify": [
      "./lib/generated/prisma/**/*",
    ],
  },
  webpack: (config) => {
    config.watchOptions = {
      ...config.watchOptions,
      ignored: ["**/data/**"],
    };
    return config;
  },
};

module.exports = nextConfig;
