
const nextConfig = {
  outputFileTracingIncludes: {
    '/api/charity/withdrawals': [
      './lib/generated/prisma/libquery_engine-rhel-openssl-3.0.x.so.node',
    ],
    '/api/donations/verify': [
      './lib/generated/prisma/libquery_engine-rhel-openssl-3.0.x.so.node',
    ],
  },

  webpack: (config) => {
    config.watchOptions = {
      ...config.watchOptions,
      ignored: ['**/data/**'],
    };

    return config;
  },
};

module.exports = nextConfig;
