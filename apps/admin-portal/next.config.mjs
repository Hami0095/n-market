/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript source rather than built output.
  transpilePackages: [
    "@marketplace/ui",
    "@marketplace/types",
    "@marketplace/api-client",
    "@marketplace/design-tokens",
    "@marketplace/validation",
  ],
  images: {
    remotePatterns: [
      // Development placeholder imagery. Remove once seller-uploaded media is
      // served from the platform's own image storage.
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "fastly.picsum.photos" },
      // Instagram CDN, for imported post media.
      { protocol: "https", hostname: "scontent.cdninstagram.com" },
      { protocol: "https", hostname: "*.cdninstagram.com" },
    ],
  },
};

export default nextConfig;
