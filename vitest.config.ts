import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@shudan/go-engine': fileURLToPath(new URL('./packages/go-engine/src/index.ts', import.meta.url)) } },
  test: { include: ['packages/*/tests/*.test.ts', 'apps/*/tests/*.test.ts'] },
})
