interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv {
  readonly VITE_IDENTITY_URL?: string;
  readonly VITE_PROPERTY_URL?: string;
  readonly VITE_MAINTENANCE_URL?: string;
  readonly VITE_NOTIFICATIONS_URL?: string;
  readonly VITE_API_URL?: string;
}
