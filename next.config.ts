import type { NextConfig } from "next";
const securityHeaders=[
  {key:"X-Content-Type-Options",value:"nosniff"},
  {key:"X-Frame-Options",value:"DENY"},
  {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
  {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"},
  {key:"Cross-Origin-Opener-Policy",value:"same-origin"}
];
const previewOrigins=(process.env.RPOS_DEV_ORIGINS ?? "127.0.0.1,192.168.1.93")
  .split(",")
  .map(origin=>origin.trim())
  .filter(Boolean);
const config: NextConfig = {
  output: "standalone",
  // Next 16's standalone server imports this internal module at runtime, but
  // its output trace can omit it. Keep the complete logger module in the
  // deployable artifact so the generated server can always boot.
  outputFileTracingIncludes: {
    "/*": ["node_modules/next/dist/build/output/**/*"],
  },
  distDir: process.env.RPOS_NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // The managed preview is bound to 0.0.0.0 and is opened through loopback or
  // the workstation LAN address. Next otherwise blocks its client bundles,
  // leaving the login form as non-interactive HTML.
  allowedDevOrigins: previewOrigins,
  turbopack:{root:process.cwd()},
  typescript:{tsconfigPath:"tsconfig.build.json"},
  async headers(){return [{source:"/:path*",headers:securityHeaders}]}
};
export default config;
