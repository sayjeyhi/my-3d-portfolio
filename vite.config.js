import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdir, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { URL, fileURLToPath } from 'node:url'

/** Takes the `.fbx` sources of the baked clips out of the build folder. `public` does not change. */
function leaveOutSources() {
  let folder
  return {
    name: 'leave-out-sources',
    apply: 'build',
    configResolved(config) {
      folder = resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      const clips = resolve(folder, 'animations')
      const names = await readdir(clips).catch(() => [])
      await Promise.all(
        names.filter(name => name.endsWith('.fbx')).map(name => rm(resolve(clips, name)))
      )
    }
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), leaveOutSources()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  }
})
