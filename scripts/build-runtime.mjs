import { build } from 'tsdown'
import { promptDefines } from './prompt-markdown.mjs'
import { rmSync } from 'node:fs'

// Only this package's generated runtime directory is owned by this build.
rmSync('lib', { recursive: true, force: true })
await build({
  define: promptDefines(),
  entry: ["src/index.ts", "src/profile-core.ts", "src/profile-runtime.ts", "src/profile-store.ts", "src/policy-store.ts", "src/profile-settings.ts", "src/settings-protocol.ts"], outDir: 'lib', root: 'src', unbundle: true,
  platform: 'node', format: 'esm', outExtensions: () => ({ js: '.js' }), target: 'node22', sourcemap: true,
  clean: false, dts: false, deps: { neverBundle: [/.*/] },
})
await build({
  entry: ['src/client.tsx'], outDir: 'lib', platform: 'browser', format: 'cjs',
  target: 'es2022', sourcemap: true, clean: false, dts: false,
  deps: { neverBundle: ['@deepseek-ai/dsh-client-ui-primitives','react', 'react/jsx-runtime'] },
  outputOptions: {
    entryFileNames: 'client.js',
    banner: 'window.__ModuleLoader__.load({ id: "dsh-subagent", factory: (require) => {',
    intro: 'var module = { exports: {} }; var exports = module.exports;',
    footer: 'return module.exports; } });',
  },
})
