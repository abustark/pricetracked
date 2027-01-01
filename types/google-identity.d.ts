interface GoogleIdentityPromptNotification {
  isNotDisplayed?: () => boolean;
  isSkippedMoment?: () => boolean;
  isDismissedMoment?: () => boolean;
}

interface GoogleIdentityIdConfig {
  client_id: string;
  callback: (response: { credential?: string }) => void;
  auto_select?: boolean;
  cancel_on_tap_outside?: boolean;
  itp_support?: boolean;
  use_fedcm_for_prompt?: boolean;
  context?: "signin" | "signup" | "use";
  nonce?: string;
}

interface GoogleIdentityServices {
  accounts?: {
    id?: {
      initialize: (config: GoogleIdentityIdConfig) => void;
      prompt: (callback?: (notification: GoogleIdentityPromptNotification) => void) => void;
      disableAutoSelect?: () => void;
      cancel?: () => void;
    };
  };
}

interface Window {
  google?: GoogleIdentityServices;
  IdentityCredential?: unknown;
}
