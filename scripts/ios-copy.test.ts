import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACCOUNT_NAME, LOADING_PRICES, PLANS_UNAVAILABLE, PRICES_PENDING, RETRY_LABEL, STORE_NAME, autoRenewCopy,
} from '../src/paywallCopy.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const FORBIDDEN = [/Google Play/i, /Play Store/i, /\bAndroid\b/i];

function iosUiFiles(): string[] {
  const src = readdirSync(join(root, 'src'))
    .filter((name) => /\.(ts|tsx)$/.test(name) && !name.endsWith('.android.ts') && !name.endsWith('.android.tsx'))
    .map((name) => `src/${name}`);
  return ['App.tsx', ...src];
}

function listingIosCopy(listing: string): string {
  const start = listing.indexOf('**Full description');
  const android = listing.indexOf('**Android short description');
  if (start < 0) throw new Error('listing.md is missing the full description');
  return listing.slice(0, android < 0 ? listing.length : android);
}

describe('iOS paywall and UI copy never mention Google Play or Android', () => {
  it('iOS paywall copy names the App Store and Apple ID only', () => {
    assert.equal(STORE_NAME, 'App Store');
    assert.equal(ACCOUNT_NAME, 'Apple ID');
    for (const text of [PRICES_PENDING, LOADING_PRICES, RETRY_LABEL, PLANS_UNAVAILABLE, autoRenewCopy(false), autoRenewCopy(true)]) {
      for (const re of FORBIDDEN) assert.doesNotMatch(text, re, text);
    }
    assert.match(PRICES_PENDING, /App Store/);
    assert.match(autoRenewCopy(false), /Apple ID/);
  });

  it('App.tsx and iOS source files contain no Google Play, Play Store, or Android strings', () => {
    for (const file of iosUiFiles()) {
      const text = read(file);
      for (const re of FORBIDDEN) {
        assert.doesNotMatch(text, re, `${file} must not mention ${re}`);
      }
    }
  });

  it('the iOS store listing description tells people to cancel in Apple ID settings', () => {
    const ios = listingIosCopy(read('store/listing.md'));
    for (const re of FORBIDDEN) assert.doesNotMatch(ios, re, `iOS listing copy must not mention ${re}`);
    assert.match(ios, /Apple ID settings/);
  });

  it('the paywall uses platform copy helpers instead of inline store names', () => {
    const app = read('App.tsx');
    assert.match(app, /from '\.\/src\/paywallCopy'/);
    assert.match(app, /PRICES_PENDING/);
    assert.match(app, /autoRenewCopy\(/);
    assert.doesNotMatch(app, /App Store or Google Play/);
  });
});
