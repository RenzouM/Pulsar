import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://auth.privy.io https://www.googletagmanager.com https://www.google-analytics.com https://ssl.google-analytics.com; object-src 'none'; base-uri 'self';",
          },
        ],
      },
    ];
  },
  webpack: (config, { isServer }) => {
    // Ignore problematic files in node_modules using IgnorePlugin
    const webpack = require('webpack');
    config.plugins = config.plugins || [];
    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /^\.\/test$/,
        contextRegExp: /thread-stream$/,
      }),
      new webpack.IgnorePlugin({
        resourceRegExp: /^\.\/bench$/,
        contextRegExp: /thread-stream$/,
      }),
      new webpack.IgnorePlugin({
        resourceRegExp: /\.(test|spec)\.(js|ts|mjs)$/,
        contextRegExp: /thread-stream/,
      })
    );
    
    // Ignore problematic files using resolve alias
    config.resolve = config.resolve || {};
    config.resolve.alias = config.resolve.alias || {};
    
    // Ignore test directories and files
    config.resolve.alias['thread-stream/test'] = false;
    config.resolve.alias['thread-stream/bench'] = false;
    config.resolve.alias['thread-stream/LICENSE'] = false;
    config.resolve.alias['thread-stream/README.md'] = false;
    
    return config;
  },
};

export default nextConfig;
