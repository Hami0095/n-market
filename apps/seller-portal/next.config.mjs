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
      // Seller-uploaded logos and covers, served by the API itself. In
      // development that is localhost; in production API_PUBLIC_URL points at
      // real storage and this entry does nothing.
      {
        protocol: "http",
        hostname: "localhost",
        port: "3001",
        pathname: "/uploads/**",
      },
      // Supabase Storage — product images uploaded from the seller portal.
      { protocol: "https", hostname: "*.supabase.co" },
    ],
  },
};

export default nextConfig;
