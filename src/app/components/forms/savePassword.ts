// Asks the browser to offer "Save password?" after a successful manual login / sign-up, so next
// time the login form fills itself in. Needed because these forms never reload the page, which is
// what browsers normally watch for. Chrome / Edge / Android Chrome support it; elsewhere it does
// nothing and the autocomplete="username" / "current-password" fields still let the browser offer it.
// Waits at most ~1 s so the redirect that follows is never held up.
export async function offerToSavePassword(id: string | undefined, password: string | undefined, name?: string) {
  if (!id || !password || typeof window === "undefined") return;
  try {
    const PasswordCredentialCtor = (window as unknown as {
      PasswordCredential?: new (data: { id: string; password: string; name?: string }) => Credential;
    }).PasswordCredential;
    if (!PasswordCredentialCtor || !navigator.credentials?.store) return;
    const credential = new PasswordCredentialCtor({ id: id.trim(), password, name: name?.trim() || id.trim() });
    await Promise.race([
      navigator.credentials.store(credential).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 1000)),
    ]);
  } catch {
    // Never block a login over this
  }
}
