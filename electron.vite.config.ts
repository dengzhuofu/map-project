import { resolve } from 'path'
import { existsSync, readdirSync } from 'fs'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import cesium from 'vite-plugin-cesium-next'

function resolveCesiumBuildPaths() {
  const defaultRoot = resolve('node_modules/cesium/Build')
  const defaultCesium = resolve('node_modules/cesium/Build/Cesium')
  if (existsSync(defaultCesium)) {
    const cesiumRootPath = resolve(defaultRoot, '..')
    return { cesiumBuildRootPath: defaultRoot, cesiumBuildPath: defaultCesium, cesiumRootPath }
  }

  const pnpmDir = resolve('node_modules/.pnpm')
  if (!existsSync(pnpmDir)) {
    const cesiumRootPath = resolve(defaultRoot, '..')
    return { cesiumBuildRootPath: defaultRoot, cesiumBuildPath: defaultCesium, cesiumRootPath }
  }

  const candidates = readdirSync(pnpmDir)
    .filter((name) => name.startsWith('cesium@'))
    .map((name) => resolve(pnpmDir, name, 'node_modules/cesium/Build'))

  for (const buildRoot of candidates) {
    const buildCesium = resolve(buildRoot, 'Cesium')
    if (existsSync(resolve(buildCesium, 'Assets')) && existsSync(resolve(buildCesium, 'Workers'))) {
      const cesiumRootPath = resolve(buildRoot, '..')
      return { cesiumBuildRootPath: buildRoot, cesiumBuildPath: buildCesium, cesiumRootPath }
    }
  }

  const cesiumRootPath = resolve(defaultRoot, '..')
  return { cesiumBuildRootPath: defaultRoot, cesiumBuildPath: defaultCesium, cesiumRootPath }
}

const { cesiumBuildRootPath, cesiumBuildPath, cesiumRootPath } = resolveCesiumBuildPaths()
const cesiumModuleEntry = existsSync(resolve(cesiumRootPath, 'Source/Cesium.js'))
  ? resolve(cesiumRootPath, 'Source/Cesium.js')
  : resolve('node_modules/cesium/Source/Cesium.js')

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        cesium: cesiumModuleEntry
      }
    },
    plugins: [
      vue(),
      cesium({
        cesiumBuildRootPath,
        cesiumBuildPath
      })
    ]
  }
})
