// Password-reset emails open the web app, even when requested from the iPhone
// or Android app, so native never starts from one. Web resolves
// recovery-link.web.ts.
export const openedFromRecoveryLink = false;

// undefined = Supabase uses the project's Site URL, which is the web app.
export function getPasswordResetRedirectUrl(): string | undefined {
  return undefined;
}
