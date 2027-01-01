// Microsoft Entra ID sign-in for the admin page.
//
// Without VITE_ENTRA_CLIENT_ID (local development) there is no sign-in, and the
// backend decides whether to allow admin requests (see server/auth.ts). The
// Microsoft library is loaded only when the admin page needs it.

import type { PublicClientApplication } from '@azure/msal-browser'

const clientId = import.meta.env.VITE_ENTRA_CLIENT_ID
const tenantId = import.meta.env.VITE_ENTRA_TENANT_ID

export const signInEnabled = Boolean(clientId && tenantId)
const scopes = [`api://${clientId}/Admin.Access`]

let client: Promise<PublicClientApplication> | undefined
function getClient(): Promise<PublicClientApplication> {
  client ??= (async () => {
    const { PublicClientApplication } = await import('@azure/msal-browser')
    const app = new PublicClientApplication({
      auth: {
        clientId: clientId!,
        authority: `https://login.microsoftonline.com/${tenantId}`,
        redirectUri: `${window.location.origin}/admin`
      },
      cache: { cacheLocation: 'sessionStorage' }
    })
    await app.initialize()
    // Completes the sign-in when Microsoft has just sent the user back here.
    const result = await app.handleRedirectPromise()
    app.setActiveAccount(result?.account ?? app.getAllAccounts()[0] ?? null)
    return app
  })().catch((e) => {
    client = undefined
    throw e
  })
  return client
}

/** Returns an access token, or null if the user needs to sign in. */
export async function getAdminToken(): Promise<string | null> {
  const app = await getClient()
  const account = app.getActiveAccount()
  if (!account) return null
  const { InteractionRequiredAuthError } = await import('@azure/msal-browser')
  try {
    return (await app.acquireTokenSilent({ scopes, account })).accessToken
  } catch (e) {
    if (e instanceof InteractionRequiredAuthError) return null
    throw e
  }
}

export async function signIn(): Promise<void> {
  await (await getClient()).loginRedirect({ scopes, prompt: 'select_account' })
}

export async function signOut(): Promise<void> {
  const app = await getClient()
  await app.logoutRedirect({ account: app.getActiveAccount() })
}
