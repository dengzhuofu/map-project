import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      exportPng: () => Promise<{ canceled: boolean; filePath?: string }>
      tdtWfs: (params: {
        typeName: string
        bbox: string
        maxFeatures?: number
      }) => Promise<{ ok: boolean; status: number; json?: any; error?: string }>
    }
  }
}
