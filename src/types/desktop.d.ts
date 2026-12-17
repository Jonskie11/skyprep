export {};

declare global {
  interface Window {
    skyprepDesktop?: {
      isDesktop: true;
      platform: string;
      openMessenger: () => Promise<boolean>;
      closeMessenger: () => Promise<boolean>;
      googleAuth: (skyChatUrl: string) => Promise<{ ok: boolean; error?: string }>;
      getPendingAuth: () => Promise<{ token: string; refreshToken?: string; user: { id: string; name: string; email: string; buddyCode?: string; avatarUrl?: string } } | null>;
      onAuthComplete: (callback: (payload: { token: string; refreshToken?: string; user: { id: string; name: string; email: string; buddyCode?: string; avatarUrl?: string } }) => void) => () => void;
      onAuthError: (callback: (payload: { error: string }) => void) => () => void;
    };
  }
}
