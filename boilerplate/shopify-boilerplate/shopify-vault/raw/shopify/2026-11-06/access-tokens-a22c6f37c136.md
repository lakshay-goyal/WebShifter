---
title: Access tokens
description: >-
  What an access token is, how it authenticates your app and carries access
  scopes, and how the GraphQL Admin API's token types and grants work.
source_url:
  html: >-
    https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens
  md: >-
    https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens.md
---

# Access tokens

An access token is a credential your app sends with each API request. It authenticates your app to the API and carries a set of [access scopes](https://shopify.dev/docs/api/usage/access-scopes) that authorize what your app can access. Shopify enforces those scopes on every request, returning only the data they allow.

Your app obtains a token through an authorization flow called a grant, such as [token exchange](#token-exchange-grant), then includes it in a request header on each call. Because a token is scoped to a specific set of permissions and can expire or be revoked, a leaked token exposes only what it was granted, and you can revoke access without rotating your app's core credentials.

This page covers access tokens for the [GraphQL Admin API](https://shopify.dev/docs/api/admin-graphql), which authenticates requests with a token sent in the `X-Shopify-Access-Token` header. Other Shopify APIs issue their own token types and use their own headers. For which token and header each API expects, see [Shopify API authentication](https://shopify.dev/docs/api/usage/authentication). If you're setting up authentication for an app, start with [About app authentication](https://shopify.dev/docs/apps/build/authentication-authorization), which guides you to the flow for your app type. This page is the reference for the token types and grants themselves.

***

## Access tokens and ID tokens

An access token and an ID token do two different jobs:

* **Access token**: Authenticates your app. It proves your app is allowed to call the API, and its [access scopes](https://shopify.dev/docs/api/usage/access-scopes) determine what your app can read and write.
* [**ID token**](https://shopify.dev/docs/apps/build/authentication-authorization/id-tokens): Authenticates the user. It proves that a logged-in Shopify user is making the request from a specific store. It carries no permissions, and you can't use it to call a Shopify API.

Your app gets the ID token first, then exchanges it for an access token. The ID token is how Shopify vouches for the user, and the access token is what your app sends on every [GraphQL Admin API](https://shopify.dev/docs/api/admin-graphql) request.

***

## Access token types

The token type sets a token's lifetime and scope. Match it to what your app does:

* [**Offline access tokens**](#offline-access-tokens): These are the default. They persist across sessions and cover the work your app does on its own authority, with no user session behind it, such as webhooks, scheduled jobs, and other background tasks.
* [**Online access tokens**](#online-access-tokens): Your app requests these explicitly. Use them for interactive workflows during a staff member's active session, so requests respect that user's permissions and are attributed to them.
* [**Delegate access tokens**](#delegate-access-tokens): These are optional. Use them to give a subsystem scoped, limited access without sharing your app's full credentials.

Use an online access token when a staff member views or updates store data through your app during an active session. For background processing and server-to-server operations that run independently of a user session, use an offline access token or, when your app and store are eligible, the [client credentials grant](#client-credentials-grant).

Offline and online access tokens are opaque strings that begin with `shpat_`, whichever grant produced them. Delegate access tokens begin with `shppa_`.

### Offline access tokens

Offline access tokens persist beyond a merchant's session, and are what your app gets by default. In an embedded app, the app template sets one up for you. See [Authentication for apps built with Shopify CLI](https://shopify.dev/docs/apps/build/authentication-authorization/cli-app-authentication#offline-access-tokens).

Use expiring offline access tokens for public apps that call the GraphQL Admin API. Shopify keeps one current expiring offline token per app and store: when your app acquires a new one through token exchange or the authorization code grant, older expiring offline tokens for the same app and store are retired. Retired access tokens stay valid until their `expires_in` duration ends so in-progress requests can complete. Refreshing a token follows its own rules. See [Token refresh](#token-refresh).

Non-expiring offline tokens grant permanent access until the app is uninstalled or the secret is revoked. New public apps already can't use them for GraphQL Admin API requests. See [Migrate to expiring offline access tokens](https://shopify.dev/docs/apps/build/authentication-authorization/migrate-to-expiring-offline-access-tokens).

**Caution:**

Public apps that still use non-expiring offline access tokens are delisted and blocked from new installs on January 1, 2027. Their GraphQL Admin API and REST Admin API requests are rejected from April 1, 2027. This doesn't apply to custom apps or apps created by merchants. If your app still requests non-expiring tokens, see [Migrate to expiring offline access tokens](https://shopify.dev/docs/apps/build/authentication-authorization/migrate-to-expiring-offline-access-tokens).

### Online access tokens

Online access tokens are tied to the staff member who opened your app, and their lifespan matches that user's web session. Use one for interactive workflows during that user's active session, so requests respect their permission level and are attributed to them. How you request one depends on how your app authenticates: apps built with Shopify CLI declare it in their configuration, and apps running their own authorization code grant add a parameter to the authorization URL. See [Authentication for apps built with Shopify CLI](https://shopify.dev/docs/apps/build/authentication-authorization/cli-app-authentication#online-access-tokens) or [Request an online access token](https://shopify.dev/docs/apps/build/authentication-authorization/authenticate-standalone-apps#optional-request-an-online-access-token).

An online token expires after 24 hours or when the user logs out of the Shopify admin, whichever comes first. Logging out revokes every online token minted during that web session, not just the current one. A user can also revoke their own access to your app at any time, which doesn't affect other users' tokens.

Because each online token is evaluated against one user's permissions, a GraphQL Admin API request returns `ACCESS_DENIED` in `errors[n].extensions.code` when the token is valid but the user lacks access, and `401 Unauthorized` after the token expires. If your app caches data, scope the cache per user.

The online token response includes an `associated_user` object describing the staff member who authorized it, alongside `associated_user_scope` (the intersection of your app's scopes and that user's permissions):

* `id`: Uniquely identifies the user. Use it to key per-user data.
* `account_owner`: `true` when the user owns the Shopify account.
* `collaborator`: `true` when the user is a collaborator rather than a staff member.
* `email_verified`: Whether the user's email is verified. The `email` field is always present, so trust it only when `email_verified` is `true`.

This intersection applies to users who sign in after the app is installed. Installation itself is stricter: if your app requests online access and isn't yet installed on the store, the user installing it must have every scope your app requires, or the installation fails.

### Delegate access tokens

A delegate access token derives from your app's offline access token and carries only the scopes you specify. Use one when your app is split across server-side subsystems, so each one holds only what it needs. For example, a background job that processes orders doesn't need read access to products. See [Delegate API access](https://shopify.dev/docs/apps/build/authentication-authorization/delegate-api-access).

***

## Token lifetimes

Some access tokens expire and some don't. A non-expiring token stays valid until the app is uninstalled or its credentials are revoked. Expiring offline access tokens come with a `refresh_token` that your app uses to get a new access token before the current one expires, without user interaction. The other expiring tokens have no refresh token: your app renews an online access token by re-running token exchange, and a client credentials token by requesting a new one with the same grant.

Expiring tokens limit the damage of a leak, because a stolen token stops working on its own. An [IP allowlist](https://shopify.dev/docs/apps/build/dev-dashboard/ip-allowlist) limits it further. With one in place, your tokens only work for GraphQL and REST Admin API requests from the addresses you list. Use [expiring offline access tokens](#offline-access-tokens) for public apps calling the GraphQL Admin API. For how refresh works, see [Token refresh](#token-refresh).

The following table lists how long each token lasts.

**Info:** Read the `expires_in` value from the token response rather than hard-coding a duration, so your app keeps working if a lifetime changes.

| Token | Lifetime |
| - | - |
| [Expiring offline access token](#offline-access-tokens) | 1 hour (`expires_in` is `3600`) |
| Refresh token for an expiring offline access token | 90 days (`refresh_token_expires_in` is `7776000`) when issued. Using it to refresh can shorten it. See [Token refresh](#token-refresh). |
| Non-expiring offline access token | No expiry. Valid until the app is uninstalled or its client secret is revoked. |
| [Online access token](#online-access-tokens) | 24 hours, or until the user logs out of the Shopify admin, whichever comes first |
| Access token from the [client credentials grant](#client-credentials-grant) for a store in your organization | 24 hours (`expires_in` is `86399`) |
| [Application-only access token](https://shopify.dev/docs/apps/build/authentication-authorization/application-only-access-tokens) from the client credentials grant with a client assertion | Up to 1 hour (`expires_in` is at most `3600`) for an app with public distribution. 24 hours for other apps. |
| [Delegate access token](https://shopify.dev/docs/apps/build/authentication-authorization/delegate-api-access) | Inherits the parent token's remaining lifetime, or the shorter `expiresIn` you request |

***

## Refresh, rotation, and revocation

Several actions and events renew or end an access token or the credentials behind it. They're easy to confuse, so the following table describes how each one works, including who triggers it, and where to learn more.

| Operation | How it works | Learn more |
| - | - | - |
| Token refresh | A [Shopify app template](https://shopify.dev/docs/api/libraries-and-templates#app-templates) refreshes an access token before it expires so your app keeps working without re-authenticating. If your app doesn't use a template, it refreshes tokens itself. | [How token refresh works](#token-refresh) |
| Token retirement | Shopify automatically retires your previous expiring offline token as your app acquires or refreshes tokens. On a refresh, the previous refresh token remains usable until your app uses the new refresh token, or until 30 days after its first use or its original expiry, whichever comes first. | [Token refresh](#token-refresh) |
| Secret rotation | You can rotate your app's client secret, which invalidates access tokens tied to the old secret and requires every store's token to be refreshed. It's a deliberate operation, not part of normal token renewal. Application-only access tokens aren't tied to the client secret, so rotation doesn't affect them. | [Rotate your client secret](https://shopify.dev/docs/apps/build/authentication-authorization/manage-credentials#rotate-your-client-secret) |
| Public key revocation | You can revoke one of your app's public keys. Shopify starts rejecting client assertions signed with it, and the application-only access tokens issued with it, shortly after you revoke it. Tokens issued with your app's other public key or with its client secret aren't affected. | [Manage public keys](https://shopify.dev/docs/apps/build/authentication-authorization/manage-credentials#manage-public-keys) |
| Scope revocation | Your app can give back optional access scopes it no longer needs, or a merchant can revoke ones they granted, narrowing what a token can do without ending access. Only [optional scopes](https://shopify.dev/docs/apps/build/authentication-authorization/manage-access-scopes#optional_scopes) that were [dynamically granted](https://shopify.dev/docs/apps/build/authentication-authorization/manage-access-scopes#request-new-access-scopes-dynamically) qualify. | [Revoke granted scopes dynamically](https://shopify.dev/docs/apps/build/authentication-authorization/manage-access-scopes#revoke-granted-scopes-dynamically) |
| Token revocation | A merchant uninstalling your app ends the access of all your app's tokens for that store. Revoking your client secret ends the access of the tokens your app got with that secret, and revoking a public key does the same for the tokens issued with that key. Requests then return `401`. Your app must obtain a new valid access token before making further requests. | [Response and error codes](https://shopify.dev/docs/api/usage/response-codes#401-unauthorized) |

### Token refresh

Apps built from a Shopify app template refresh access tokens automatically, so most apps never refresh tokens themselves. You only implement refresh if your app doesn't use a template, and how you do it depends on context:

* When no merchant session is active, such as for background jobs and webhooks, use the stored `refresh_token` to renew an expiring offline token server-side, without user interaction. See [Refresh an expiring offline token](https://shopify.dev/docs/apps/build/authentication-authorization/implement-token-exchange#refresh-an-expiring-offline-token).
* When a token expires during an active merchant session, or when your app uses session-bound online tokens, acquire a new token instead of refreshing one. Re-run [token exchange](#token-exchange-grant) with the ID token from the current request, or send the merchant through the [authorization code grant](#authorization-code-grant) if your app isn't embedded.
* For a store with no API work, such as a dormant or frozen store, you don't need to refresh every hour. Refresh at least once before the refresh token's 90-day expiry to keep access without the merchant reopening your app.
* Don't do the two at the same time for the same store. Acquiring a token and refreshing one each retire the other's result, so one of the two tokens your app receives is already invalid when it arrives.

#### How refresh token rotation works

Every refresh returns a new access token and a new refresh token. Store both securely, and use the new refresh token in the next refresh request.

Shopify doesn't invalidate the refresh token your app presented at the moment it issues the replacement. The presented refresh token stays usable until the earliest of the following:

* **Your app uses the newer refresh token.** Presenting it proves your app received it, so Shopify retires the previous one immediately. This is the normal case, and it happens on your app's next refresh.
* **Your app acquires a new token.** Token exchange and the authorization code grant retire every other refresh token for the app on the store right away.
* **30 days after your app first used that token to refresh.** This caps how long an app that ignores the tokens it receives can keep refreshing from the same one.
* **The original 90-day expiry.**

***

## Get an access token

Which grant you use depends on where your app runs and whose stores it acts on. All grants exchange their inputs for an access token at the same OAuth token endpoint:

```http
POST https://{shop}.myshopify.com/admin/oauth/access_token
```

**Info:** Apps created directly in the Shopify admin don't use a grant. Shopify pre-generates the access token when the merchant installs the app. You can no longer create these apps, but if you maintain one, see [Generate access tokens for admin-created custom apps](https://shopify.dev/docs/apps/build/authentication-authorization/legacy/admin-custom-apps).

### Token exchange grant

Embedded apps, running inside the Shopify admin, use this grant to exchange an [ID token](https://shopify.dev/docs/apps/build/authentication-authorization/id-tokens) for an access token, without redirecting the merchant, either through an app template or directly.

Send a `POST` request to the token endpoint with the following parameters in the body. For a walkthrough, see [Authentication for apps built with Shopify CLI](https://shopify.dev/docs/apps/build/authentication-authorization/cli-app-authentication).

| Parameter | Description |
| - | - |
| `client_id`required | The client ID for the app. |
| `client_secret`required | The client secret for the app. |
| `grant_type`required | The value `urn:ietf:params:oauth:grant-type:token-exchange` indicates that token exchange is being performed. |
| `subject_token`required | The ID token that represents the identity and active session of the merchant using the app. |
| `subject_token_type`required | The value `urn:ietf:params:oauth:token-type:id_token` indicates that the subject token is an ID token. |
| `requested_token_type` | * `urn:shopify:params:oauth:token-type:offline-access-token` (default) for an offline access token.
* `urn:shopify:params:oauth:token-type:online-access-token` for an online access token. |
| `expiring` | Only applies when `requested_token_type` is offline. Set to `1` for an expiring offline token, or `0` (default) for a non-expiring one. |

If the ID token is expired or otherwise invalid, then the request fails with `400 Bad Request`. Get a fresh ID token from App Bridge and retry the exchange. ID tokens are short-lived, so request one per exchange instead of caching it. See [ID token claims](https://shopify.dev/docs/apps/build/authentication-authorization/id-tokens#id-token-claims).

### Authorization code grant

Standalone apps, running outside the Shopify admin, use this grant to exchange an authorization code for an access token: the app redirects the merchant to Shopify, then exchanges the returned code.

Send a `POST` request to the token endpoint with the following parameters in the body. For the full flow, including the authorization redirect and security checks, see [Authenticate a standalone or API-only app](https://shopify.dev/docs/apps/build/authentication-authorization/authenticate-standalone-apps).

| Parameter | Description |
| - | - |
| `client_id`required | The client ID for the app. |
| `client_secret`required | The client secret for the app. |
| `code`required | The authorization code provided in the redirect. |
| `expiring` | Only applies when the initial authorization request was for an offline token. Set to `1` for an expiring offline token, or `0` (default) for a non-expiring one. |

### Client credentials grant

Server-side integrations acting on your own stores use this grant to exchange your app's own credentials for an access token, with no merchant interaction.

Instead of its client secret, an app can authenticate with a client assertion: a short-lived JWT that it signs with its own private key. An app with [public distribution](https://shopify.dev/docs/apps/launch/distribution/select-distribution-method) can then also get an application-only access token for any store that has installed it, without a merchant session. See [Authenticate with a client assertion](#authenticate-with-a-client-assertion).

To authenticate with your client secret, send a `POST` request to the token endpoint with the following parameters in the body. For the setup steps, see [Authenticate an app for stores in your organization](https://shopify.dev/docs/apps/build/authentication-authorization/client-credentials-grant).

| Parameter | Description |
| - | - |
| `client_id`required | The client ID for the app. |
| `client_secret`required | The client secret for the app. |
| `grant_type`required | Must be set to `client_credentials`. |

Shopify ignores a `scope` parameter in this request. The token carries all the access scopes that the store granted to your app installation, which might be broader than the scopes you send. The `scope` field in the response reports what the token carries.

For a store in your organization, the access token from this grant is valid for 24 hours (`expires_in` is `86399`). To refresh it, send the same request again.

#### Authenticate with a client assertion

To get an [application-only access token](https://shopify.dev/docs/apps/build/authentication-authorization/application-only-access-tokens), send a `POST` request to the token endpoint with the following form-encoded parameters in the body.

| Parameter | Description |
| - | - |
| `client_assertion`required | A new JWT for this request, signed with the private key that matches one of your app's active [public keys](https://shopify.dev/docs/apps/build/authentication-authorization/manage-credentials#manage-public-keys). For the required header and claims, see [Create a client assertion](https://shopify.dev/docs/apps/build/authentication-authorization/application-only-access-tokens#step-4-create-a-client-assertion). |
| `client_assertion_type`required | Must be set to `urn:ietf:params:oauth:client-assertion-type:jwt-bearer`. |
| `client_id`required | The client ID for the app. |
| `grant_type`required | Must be set to `client_credentials`. |

As with a client secret, Shopify ignores a `scope` parameter, and the token carries all the access scopes that the store granted to your app installation.

The response contains `access_token`, `scope`, and `expires_in`, with no refresh token. The access token is valid for up to one hour for an app with public distribution, and 24 hours for other apps. Read `expires_in` instead of assuming a lifetime, and sign a new assertion to request a new token. Shopify can return the token it already issued for the same store in the same minute, with its original expiry.

***

## Next steps

* Learn what [ID tokens](https://shopify.dev/docs/apps/build/authentication-authorization/id-tokens) are, the claims your app validates, and how they're exchanged for access tokens.
* Understand the [access scopes](https://shopify.dev/docs/api/usage/access-scopes) you request and what each one grants.
* Keep the [client ID and client secret](https://shopify.dev/docs/apps/build/authentication-authorization/manage-credentials) behind your tokens secure, and learn what rotating the secret does to tokens already in use.

***
