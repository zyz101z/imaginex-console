import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cycletls spawns a Go binary from a path relative to its own __dirname —
  // it must stay an unbundled runtime require, and tracing can't see the
  // binary, so force it into the /api/kyootbot function bundle.
  serverExternalPackages: ["cycletls"],
  outputFileTracingIncludes: {
    "/api/kyootbot": ["./node_modules/cycletls/dist/index"],
  },
  async redirects() {
    return [
      // Unlisted game: reachable only by URL (not on the shelf).
      { source: "/the-grump", destination: "/games/the-grump/index.html", permanent: false },
      { source: "/the_grump", destination: "/games/the-grump/index.html", permanent: false },
      { source: "/thegrump", destination: "/games/the-grump/index.html", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'",
          },
        ],
      },
      {
        // Raw game files (loaded inside the player) are reachable at several
        // addresses each. Keep them out of search: the /play/<id> pages are
        // the ones to index. Does not match the /games list page itself.
        source: "/games/:id",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        // Same for the explicit file name. Cover images are left indexable.
        source: "/games/:id/index.html",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },
};

export default nextConfig;
