import type { NextConfig } from "next";
const config: NextConfig = { agentRules: false, transpilePackages: ["@rezerwo/ui", "@rezerwo/api-client", "@rezerwo/date-utils"] };
export default config;
