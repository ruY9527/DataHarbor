import type { DataHarborApi } from '@shared/types'

declare global {
  interface Window {
    api: DataHarborApi
  }
}

export {}
