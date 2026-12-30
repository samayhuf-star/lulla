import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { timerFromAnswer } from '../src/timer.ts';

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const pkg = JSON.parse(read('package.json'));
const app = JSON.parse(read('app.json')).expo;
const eas = JSON.parse(read('eas.json'));

describe('release settings', () => {
  it('React Native has the iOS start-up crash fix (issue 60014)', () => {
    const [, minor, patch] = pkg.dependencies['react-native'].split('.').map(Number);
    assert.ok(minor > 88 || (minor === 88 && patch >= 2));
  });
  it('RevenueCat stays on 11.x: 12 has no CocoaPods release, so the iOS build stops at pod install', () => {
    assert.match(pkg.dependencies['react-native-purchases'], /^11\./);
  });
  it('EAS uses the owning account and build numbers above those already used', () => {
    assert.equal(app.owner, 'krosz-3');
    assert.equal(eas.cli.appVersionSource, 'local');
    assert.equal(eas.build.production.autoIncrement, false);
    assert.ok(Number(app.ios.buildNumber) > 11);
    assert.ok(app.android.versionCode > 7);
  });
  it('does not ask for the microphone', () => {
    const audio = app.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-audio');
    assert.equal(audio[1].recordAudioAndroid, false);
    assert.match(audio[1].microphonePermission, /never records/);
    assert.equal(app.android.permissions.some((p: string) => /RECORD_AUDIO/.test(p)), false);
  });
  it('has one privacy manifest, in app.json', () => {
    assert.equal(existsSync(new URL('../PrivacyInfo.xcprivacy', import.meta.url)), false);
    assert.ok(app.ios.privacyManifests.NSPrivacyCollectedDataTypes.length > 0);
  });
});

describe('store listing', () => {
  const listing = read('store/listing.md');
  it('makes no medical claim', () => {
    assert.doesNotMatch(listing, /tinnitus|insomnia|cure|treat|therap|relief|heal\b|fall asleep faster/i);
  });
  it('states the real number of sounds', () => {
    assert.ok(listing.includes(`${(read('src/catalog.ts').match(/source: require/g) ?? []).length} calming sounds`));
  });
});

describe('screens', () => {
  const ui = read('App.tsx');
  it('the onboarding timer answer is used', () => {
    assert.equal(timerFromAnswer('30 minutes'), 30);
    assert.equal(timerFromAnswer('1 hour'), 60);
    assert.equal(timerFromAnswer('2 hours'), 120);
    assert.equal(timerFromAnswer('All night'), null);
    assert.equal(timerFromAnswer(undefined), undefined);
    assert.match(ui, /applyTimer\(usualTimer\.current\)/);
    const options = /How long should sounds play\?.*options: \[(.*?)\]/.exec(read('src/Onboarding.tsx'))![1];
    for (const o of options.split(',')) assert.notEqual(timerFromAnswer(o.trim().replace(/'/g, '')), undefined, o);
  });
  it('the paywall scrolls, and never opens over another sheet', () => {
    assert.match(ui.slice(ui.indexOf('function Paywall(')), /<ScrollView/);
    assert.match(ui, /mixer\.pause\(\);\s*openPaywall\(\)/);
  });
  it('Android screens leave room for the system bars', () => {
    assert.match(read('src/Screen.android.tsx'), /StatusBar\.currentHeight/);
    assert.doesNotMatch(ui, /SafeAreaView,[^;]*from 'react-native'/);
  });
  it('a slow trial check cannot hide the prices', () => {
    assert.match(read('src/purchases.ts'), /withTimeout\(\s*Purchases\.checkTrialOrIntroductoryPriceEligibility/);
  });
  it('an unknown purchase status never removes Premium', () => {
    const body = read('src/purchases.ts').split('export async function refreshEntitlements')[1].split('export function')[0];
    assert.doesNotMatch(body, /return false/);
    assert.equal((body.match(/return null/g) ?? []).length, 2);
    assert.match(ui, /if \(active !== null\) setPremium\(active\)/);
  });
  it('a refused notification permission is saved and shown as off', () => {
    const body = read('src/push.ts').split('export async function setPushConsent')[1];
    assert.match(body, /requestPermission\(true\)\) return true;\s*OneSignal\.setConsentGiven\(false\);\s*await AsyncStorage\.setItem\(KEY, '0'\)/);
    assert.match(body, /return false;\s*\}\s*$/);
    assert.match(ui, /setPushConsent\(on\)\.then\(setPushOn\)/);
  });
  it('a beat from an already ended timer cannot silence the next play', () => {
    assert.match(ui, /timerPlan && timerPlanRef\.current === timerPlan/);
  });
});
