import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      exportPng: () => Promise<{ canceled: boolean; filePath?: string }>
    }
  }
}
