/** @type {import('next').NextConfig} */
// Pages may load only their own files; nothing may frame them, and forms may not send anywhere else.
const policy = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline' https://*.netlify.com", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self' https://*.netlify.com", "frame-src 'self' https://*.netlify.com https://*.netlify.app", "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'",
].join("; ");
const live = process.env.CONTEXT === "production";

export default {
  poweredByHeader: false,
  // Netlify names the kind of deploy only while building.
  env: { HALVER_CONTEXT: process.env.CONTEXT ?? "" },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: policy },
        // Test versions stay out of search engines.
        ...(live ? [] : [{ key: "X-Robots-Tag", value: "noindex" }]),
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }, { source: "/fonts/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};
