// Paywall view-state helpers. Pure, no native imports, so they can be unit tested.

export type BuyResult = 'purchased' | 'cancelled' | 'pending' | 'error';

export type PaywallPlansPhase = 'loading' | 'ready' | 'error';

export type PurchaseFeedback =
  | { kind: 'unlock' }
  | { kind: 'silent' }
  | { kind: 'alert'; title: string; message: string };

/** How long the paywall waits for RevenueCat offerings before showing Retry. */
export const PLANS_LOAD_TIMEOUT_MS = 15_000;

export function paywallPlansPhase(input: {
  loading: boolean;
  planCount: number;
  error: string | null;
}): PaywallPlansPhase {
  if (input.loading) return 'loading';
  if (input.planCount > 0) return 'ready';
  return 'error';
}

/** Plan buttons appear only after the store returns at least one priced package. */
export function shouldShowPlanButtons(phase: PaywallPlansPhase, planCount: number): boolean {
  return phase === 'ready' && planCount > 0;
}

export function shouldShowRetry(phase: PaywallPlansPhase): boolean {
  return phase === 'error';
}

/** User cancellations stay silent. Real failures and pending Ask-to-Buy get an alert. */
export function purchaseFeedback(result: BuyResult): PurchaseFeedback {
  if (result === 'purchased') return { kind: 'unlock' };
  if (result === 'cancelled') return { kind: 'silent' };
  if (result === 'pending') {
    return { kind: 'alert', title: 'Purchase pending', message: 'This purchase is waiting for approval.' };
  }
  return { kind: 'alert', title: 'Purchase failed', message: 'Please try again.' };
}

export function restoreEmptyAlert(): { title: string; message: string } {
  return { title: 'Nothing to restore', message: 'No active subscription was found for this account.' };
}

export function restoreFailedAlert(message?: string): { title: string; message: string } {
  return { title: 'Restore failed', message: message || 'Please try again.' };
}
