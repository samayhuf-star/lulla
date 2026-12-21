import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  findPackageForProduct, packagesForOffering, usablePrice, withTimeout,
} from '../src/offerings.ts';
import { PLANS_UNAVAILABLE, PRICES_PENDING, RETRY_LABEL } from '../src/paywallCopy.ts';
import {
  paywallPlansPhase, purchaseFeedback, restoreEmptyAlert, restoreFailedAlert,
  shouldShowPlanButtons, shouldShowRetry,
} from '../src/paywallUi.ts';
import { classifyPurchaseError } from '../src/purchaseErrors.ts';
import { PRODUCT_CATALOG } from '../src/config.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const yearly = {
  identifier: '$rc_annual',
  product: { identifier: 'lulla_premium_yearly', priceString: '$29.99' },
};
const monthlyCustom = {
  identifier: 'monthly_custom',
  product: { identifier: 'lulla_premium_monthly', priceString: '$5.99' },
};

describe('paywall loading, retry, error, and cancel states', () => {
  it('shows a loading state before offerings arrive', () => {
    assert.equal(paywallPlansPhase({ loading: true, planCount: 0, error: null }), 'loading');
    assert.equal(shouldShowPlanButtons('loading', 0), false);
    assert.equal(shouldShowRetry('loading'), false);
  });

  it('shows priced plans only after a successful load', () => {
    assert.equal(paywallPlansPhase({ loading: false, planCount: 4, error: null }), 'ready');
    assert.equal(shouldShowPlanButtons('ready', 4), true);
    assert.equal(shouldShowRetry('ready'), false);
  });

  it('shows an error and Retry when offerings are missing or fail', () => {
    assert.equal(paywallPlansPhase({ loading: false, planCount: 0, error: PLANS_UNAVAILABLE }), 'error');
    assert.equal(shouldShowPlanButtons('error', 0), false);
    assert.equal(shouldShowRetry('error'), true);
    assert.match(PLANS_UNAVAILABLE, /try again/i);
    assert.equal(RETRY_LABEL, 'Retry');
    assert.match(PRICES_PENDING, /App Store/);
  });

  it('treats a user cancellation as silent and a real failure as an alert', () => {
    assert.deepEqual(purchaseFeedback('cancelled'), { kind: 'silent' });
    assert.deepEqual(purchaseFeedback('purchased'), { kind: 'unlock' });
    assert.equal(purchaseFeedback('pending').kind, 'alert');
    assert.equal(purchaseFeedback('error').kind, 'alert');
    assert.equal(classifyPurchaseError({ userCancelled: true }), 'cancelled');
    assert.equal(classifyPurchaseError({ code: '1' }), 'cancelled');
    assert.equal(classifyPurchaseError({ code: 1 }), 'cancelled');
    assert.equal(classifyPurchaseError({ code: '20' }), 'pending');
    assert.equal(classifyPurchaseError({ code: '2', userCancelled: false }), 'error');
    assert.equal(classifyPurchaseError(null), 'error');
  });

  it('keeps Restore Purchases outcomes distinct from a missing store', () => {
    assert.equal(restoreEmptyAlert().title, 'Nothing to restore');
    assert.equal(restoreFailedAlert('Purchases are unavailable right now. Please try again shortly.').title, 'Restore failed');
  });

  it('maps current or default offerings and skips packages with no store price', () => {
    const current = packagesForOffering({ current: { availablePackages: [yearly] }, all: { default: { availablePackages: [monthlyCustom] } } });
    assert.equal(current[0].identifier, '$rc_annual');
    const fallback = packagesForOffering({ current: { availablePackages: [] }, all: { default: { availablePackages: [monthlyCustom] } } });
    assert.equal(fallback[0].product.identifier, 'lulla_premium_monthly');
    assert.equal(findPackageForProduct([yearly, monthlyCustom], PRODUCT_CATALOG[0])?.identifier, '$rc_annual');
    assert.equal(findPackageForProduct([yearly, monthlyCustom], PRODUCT_CATALOG[1])?.product.identifier, 'lulla_premium_monthly');
    assert.equal(usablePrice('$29.99'), true);
    assert.equal(usablePrice(''), false);
    assert.equal(usablePrice('   '), false);
    assert.equal(usablePrice(null), false);
  });

  it('times out a hung offerings request so the paywall can offer Retry', async () => {
    await assert.rejects(
      () => withTimeout(new Promise(() => {}), 20, 'getOfferings'),
      /getOfferings timed out/,
    );
    assert.equal(await withTimeout(Promise.resolve('ok'), 50, 'getOfferings'), 'ok');
  });

  it('the paywall UI wires loading, Retry, cancel silence, and Restore', () => {
    const app = read('App.tsx');
    const purchases = read('src/purchases.ts');
    assert.match(app, /testID="paywall-loading"/);
    assert.match(app, /testID="paywall-retry"/);
    assert.match(app, /testID="paywall-error"/);
    assert.match(app, /LOADING_PRICES/);
    assert.match(app, /retryPlans/);
    assert.match(app, /purchaseFeedback\(result\)/);
    assert.match(app, /Restore purchases/);
    assert.match(purchases, /withTimeout\(Purchases\.getOfferings\(\)/);
    assert.match(purchases, /packagesForOffering/);
    assert.match(purchases, /usablePrice/);
    assert.match(purchases, /classifyPurchaseError/);
    assert.match(purchases, /RESTORE_UNAVAILABLE/);
    assert.doesNotMatch(app, /\$\d+\.\d\d/);
  });
});
