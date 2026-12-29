import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const apiOrigin = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "";
const connectSrc = [
  "'self'",
  apiOrigin,
  ...(isProd ? [] : ["http://localhost:8000", "http://127.0.0.1:8000", "ws://localhost:3000", "ws://127.0.0.1:3000"]),
]
  .filter(Boolean)
  .join(" ");

const gis = "https://accounts.google.com/gsi/";
const contentSecurityPolicy = (google = false) => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}${google ? " " + gis + "client" : ""}`,
  `style-src 'self' 'unsafe-inline'${google ? " " + gis + "style" : ""}`,
  ...(google ? [`frame-src 'self' ${gis}`] : []),
  `img-src 'self' blob: data: https:${apiOrigin ? ` ${apiOrigin}` : ""}`,
  "font-src 'self' data:",
  `connect-src ${connectSrc}${google ? " " + gis : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
  ...(isProd
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/:page(login|register)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy(true) },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        ],
      },
    ];
  },
};

export default nextConfig;
