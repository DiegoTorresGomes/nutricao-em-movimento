/** @type {import("next").NextConfig} */
const nextConfig = {
  // Let middleware combine the slash and canonical host in one redirect.
  skipTrailingSlashRedirect: true,
  experimental: {
    globalNotFound: true,
  },
  images: {
    // Allow Cloudinary-hosted assets so they can be served through
    // next/image (optimized WebP/AVIF, responsive srcset) where desired.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
};

export default nextConfig;
