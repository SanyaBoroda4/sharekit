import type { NextConfig } from 'next'
const config: NextConfig = {
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  async rewrites() {
    return [{ source: '/favicon.ico', destination: '/sharekit-192.png' }]
  },
  serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node'],
  outputFileTracingExcludes: { '/*': ['./.models/**/*'] },
  turbopack: { root: process.cwd() },
}
export default config
