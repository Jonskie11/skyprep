/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

declare module '*?url' {
  const src: string;
  export default src;
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_SKYCHAT_URL?: string;
  readonly VITE_SKYCHAT_AUTH_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
