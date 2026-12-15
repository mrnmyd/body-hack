/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The Dexie Cloud database URL (from dexie-cloud.json). Empty: sync is off and the app is local-only. */
  readonly VITE_DEXIE_CLOUD_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
