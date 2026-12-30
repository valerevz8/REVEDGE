/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  // Netlify names the kind of deploy only while building.
  env: { HALVER_CONTEXT: process.env.CONTEXT ?? "" },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};
