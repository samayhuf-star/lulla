import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ads = readFileSync(new URL('../src/ads.android.tsx', import.meta.url), 'utf8');
const cfg = readFileSync(new URL('../app.config.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const purchases = readFileSync(new URL('../src/purchases.ts', import.meta.url), 'utf8');

test('Android AdMob IDs are real units under the Krosz publisher (no Google test IDs in source)', () => {
  for (const id of ['~8629179808', '/9334535629', '/4642988284', '/5298022039', '/8928651993', '/1358777024']) assert.ok(ads.includes(id), id);
  assert.ok(ads.includes('ca-app-pub-1744216572388334'));
  assert.equal(ads.includes('3940256099942544'), false);
  assert.ok(cfg.includes('ca-app-pub-1744216572388334~8629179808'));
  assert.equal(cfg.includes('3940256099942544'), false);
});

test('Android is free with ads; real Premium (RevenueCat) stays and stops all ads', () => {
  assert.ok(ads.includes('export const shouldHideAds = (isPro: boolean): boolean => isPro;'));
  assert.ok(app.includes('setAdsHidden(shouldHideAds(premium))'));
  assert.ok(app.includes('const unlocked = hasAllFeatures(premium);'));
  assert.ok(purchases.includes('Purchases.configure({ apiKey: KEY })'));
});

test('AdMob plugin is skipped for iOS builds', () => {
  assert.ok(cfg.includes("EAS_BUILD_PLATFORM === 'ios'"));
});

test('no ad sound, and no full-screen ad while sounds play', () => {
  assert.match(ads, /initialize\(\);\s*m\.default\(\)\.setAppMuted\(true\)/);
  assert.match(ads, /if \(!ready \|\| adsHidden \|\| mixer\.playing\) return/);
  assert.match(ads, /appOpenLoaded && !adsHidden && !mixer\.playing/);
});

test('ads need consent, and the choice can be changed in Settings', () => {
  assert.ok(ads.indexOf('if (!info.canRequestAds) return;') > 0);
  assert.ok(ads.indexOf('if (!info.canRequestAds) return;') < ads.indexOf('.initialize()'));
  assert.match(app, /Ad privacy choices/);
});

test('AdMob and Firebase are not linked into the iOS app', () => {
  const rn = readFileSync(new URL('../react-native.config.js', import.meta.url), 'utf8');
  for (const p of ['react-native-google-mobile-ads', '@react-native-firebase/app', '@react-native-firebase/analytics']) {
    assert.ok(rn.includes(`'${p}': { platforms: { ios: null } }`), p);
  }
});
