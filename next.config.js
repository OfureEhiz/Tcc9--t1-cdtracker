const nextConfig = {
  webpack: (config) => {
    config.watchOptions = {
      ...config.watchOptions,
      ignored: ['**/data/**'],
    };
    return config;
  },
};

module.exports = nextConfig;

