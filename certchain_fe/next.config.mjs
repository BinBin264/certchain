import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js"

/** @type {import('next').NextConfig} */
const nextConfig = (phase) => {
  const isDevServer = phase === PHASE_DEVELOPMENT_SERVER

  return {
    reactStrictMode: true,
    // Keep dev and prod artifacts separate to avoid chunk/runtime corruption.
    distDir: isDevServer ? ".next-dev" : ".next",
    webpack(config, { dev }) {
      // Workaround for flaky webpack filesystem cache causing missing server chunks in dev.
      if (dev) {
        config.cache = false
      }

      config.module.rules.push({
        test: /\\.svg$/,
        use: ["@svgr/webpack"],
      })
      return config
    },
  }
}

export default nextConfig
