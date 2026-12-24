import type { NextConfig } from 'next'
const config: NextConfig = {
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node'],
  outputFileTracingExcludes: { '/*': ['./.models/**/*'] },
  turbopack: { root: process.cwd() },
}
export default config
