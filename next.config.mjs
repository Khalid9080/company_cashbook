/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,

  allowedDevOrigins: [
    "192.168.68.103",
    "192.168.68.118",
    "192.168.68.108",
    "192.168.68.127",
    "192.168.68.118",
    "192.168.68.119",
  ],

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;