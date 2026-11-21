import type { NextConfig } from "next";

const config: NextConfig = {
  // The shared config package ships TypeScript source.
  transpilePackages: ["@aevum-kit/aevum", "@privy-io/react-auth"],
  // Allow importing enterprise markdown from the monorepo /docs folder.
  experimental: {
    externalDir: true,
  },
  webpack: (webpackConfig) => {
    webpackConfig.module.rules.push({
      test: /\.md$/,
      type: "asset/source",
    });
    return webpackConfig;
  },
  async redirects() {
    return [
      { source: "/pay", destination: "/app/agreements", permanent: false },
      { source: "/app/pay", destination: "/app/agreements", permanent: false },
      { source: "/inbox", destination: "/app/inbox", permanent: false },
      { source: "/approvals", destination: "/app/approvals", permanent: false },
      { source: "/controls", destination: "/app/controls", permanent: false },
      { source: "/payee", destination: "/app/payees", permanent: false },
      { source: "/app/payee", destination: "/app/payees", permanent: false },
      { source: "/activity", destination: "/app/activity", permanent: false },
      { source: "/payments/:id", destination: "/app/payments/:id", permanent: false },
      { source: "/payouts", destination: "/app/payouts", permanent: false },
      { source: "/payroll", destination: "/app/payroll", permanent: false },
      { source: "/distribute", destination: "/app/distribute", permanent: false },
    ];
  },
};

export default config;
// tune-25
