// Store-facing paywall copy for Android builds only. iOS uses paywallCopy.ts.

export const STORE_NAME = 'Google Play';
export const ACCOUNT_NAME = 'Google Play';

export const PRICES_PENDING =
  'Subscription prices come from Google Play and will show here once they load.';

export const LOADING_PRICES = 'Loading subscription prices';

export const RETRY_LABEL = 'Retry';

export const PLANS_UNAVAILABLE = 'Plans unavailable right now. Please try again shortly.';

export const RESTORE_UNAVAILABLE = 'Purchases are unavailable right now. Please try again shortly.';

/** Auto-renew disclosure shown once real store prices are on screen. */
export function autoRenewCopy(hasTrial: boolean): string {
  const trial = hasTrial
    ? 'After the free trial, the subscription starts automatically unless you cancel at least 24 hours before it ends. '
    : '';
  return `${trial}Subscriptions auto-renew until cancelled. Cancel anytime in your ${ACCOUNT_NAME} subscription settings.`;
}
