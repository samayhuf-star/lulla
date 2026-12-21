// Classify RevenueCat / StoreKit purchase errors. Pure, so cancel vs failure can be unit tested.

export type ClassifiedBuyResult = 'cancelled' | 'pending' | 'error';

export const PURCHASE_CANCELLED_CODE = '1';
export const PAYMENT_PENDING_CODE = '20';

export function classifyPurchaseError(
  err: { userCancelled?: boolean | null; code?: string | number | null } | null | undefined,
): ClassifiedBuyResult {
  if (!err) return 'error';
  if (err.userCancelled) return 'cancelled';
  const code = err.code == null ? '' : String(err.code);
  if (code === PURCHASE_CANCELLED_CODE) return 'cancelled';
  if (code === PAYMENT_PENDING_CODE) return 'pending';
  return 'error';
}
