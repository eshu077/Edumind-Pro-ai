/** @type {import('next').NextConfig} */
const backend = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");

const nextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  // Auth calls go through this rewrite so the refresh-token cookie is set on the
  // frontend's own domain (first-party). Cross-site cookies between *.vercel.app
  // and *.onrender.com get blocked by Safari/Brave and some Chrome settings.
  async rewrites() {
    return [{ source: "/api/auth/:path*", destination: `${backend}/api/auth/:path*` }];
  },
};

module.exports = nextConfig;
