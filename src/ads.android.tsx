import React, { useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { mixer } from './mixer';

/** Android is free with ads: every feature is unlocked and no purchase UI is shown. iOS is unchanged (paywall + subscriptions). */
export const FREE_WITH_ADS = Platform.OS === 'android';

/** Feature unlock and ad-gating are separate. Android: every feature is free (hasAllFeatures), ads show until the user buys Pro (shouldHideAds). iOS never shows ads. */
export const hasAllFeatures = (isPro: boolean): boolean => FREE_WITH_ADS || isPro;
export const shouldHideAds = (isPro: boolean): boolean => isPro;
let adsHidden = false;
/** Call whenever the Pro entitlement changes: Pro stops every ad (banner, interstitial, app-open) immediately. */
export function setAdsHidden(hidden: boolean): void { adsHidden = hidden; listeners.forEach((l) => l()); }

const PUB = 'ca-app-pub-1744216572388334';
/** Production AdMob IDs for Lulla (com.samay.lulla) (publisher ca-app-pub-1744216572388334). Google test IDs are used only in __DEV__. */
export const ADMOB_ANDROID = {
  appId: PUB + '~8629179808',
  banner: PUB + '/9334535629',
  interstitial: PUB + '/4642988284',
  rewarded: PUB + '/5298022039',
  native: PUB + '/8928651993',
  appOpen: PUB + '/1358777024',
} as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let M: any = null;
function mod() {
  if (!FREE_WITH_ADS) return null;
  if (M === null) { try { M = require('react-native-google-mobile-ads'); } catch { M = false; } }
  return M || null;
}
function unit(k: 'banner' | 'interstitial' | 'appOpen'): string {
  const m = mod();
  if (__DEV__ && m) return { banner: m.TestIds.BANNER, interstitial: m.TestIds.INTERSTITIAL, appOpen: m.TestIds.APP_OPEN }[k];
  return ADMOB_ANDROID[k];
}

let ready = false; const listeners = new Set<() => void>();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let inter: any = null; let interLoaded = false; // eslint-disable-next-line @typescript-eslint/no-explicit-any
let appOpen: any = null; let appOpenLoaded = false;
let lastFullscreen = Date.now(); const GAP_MS = 120000; let actions = 0;

function loadInterstitial() {
  const m = mod(); if (!m) return;
  inter = m.InterstitialAd.createForAdRequest(unit('interstitial')); interLoaded = false;
  inter.addAdEventListener(m.AdEventType.LOADED, () => { interLoaded = true; });
  inter.addAdEventListener(m.AdEventType.CLOSED, () => { lastFullscreen = Date.now(); loadInterstitial(); });
  inter.addAdEventListener(m.AdEventType.ERROR, () => { interLoaded = false; });
  inter.load();
}
function loadAppOpen() {
  const m = mod(); if (!m) return;
  appOpen = m.AppOpenAd.createForAdRequest(unit('appOpen')); appOpenLoaded = false;
  appOpen.addAdEventListener(m.AdEventType.LOADED, () => { appOpenLoaded = true; });
  appOpen.addAdEventListener(m.AdEventType.CLOSED, () => { lastFullscreen = Date.now(); loadAppOpen(); });
  appOpen.addAdEventListener(m.AdEventType.ERROR, () => { appOpenLoaded = false; });
  appOpen.load();
}

let privacyChoices = false;
/** Re-renders when ads or the consent state change; true when Google requires a way to change the ad choice. */
export function useAdPrivacyChoices(): boolean {
  const [on, setOn] = useState(privacyChoices);
  useEffect(() => { const l = () => setOn(privacyChoices); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return on;
}
export async function showAdPrivacyChoices(): Promise<void> {
  const m = mod(); if (!m) return;
  try { await m.AdsConsent.showPrivacyOptionsForm(); if (!ready) await initAds(); } catch { /* form unavailable, e.g. offline */ }
}

export async function initAds(): Promise<void> {
  const m = mod(); if (!m || ready) return;
  try {
    const info = await m.AdsConsent.gatherConsent();
    privacyChoices = info.privacyOptionsRequirementStatus === m.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
    listeners.forEach((l) => l());
    if (!info.canRequestAds) return; // no consent answer that allows ads: ask nothing from AdMob
    await m.default().initialize();
    m.default().setAppMuted(true); // people fall asleep with this app: an ad must never make a sound
    ready = true; loadInterstitial(); loadAppOpen(); listeners.forEach((l) => l());
    let prev: string = AppState.currentState ?? 'active';
    AppState.addEventListener('change', (next) => {
      if (/inactive|background/.test(prev) && next === 'active' && appOpenLoaded && !adsHidden && !mixer.playing && Date.now() - lastFullscreen > GAP_MS * 2) { lastFullscreen = Date.now(); try { appOpen.show(); } catch { /* ignore */ } }
      prev = next;
    });
  } catch { /* ads stay off until next launch */ }
}

/** Natural pause: call when the user finishes a task. Shows on every 3rd call and respects a 2 minute gap. */
export function maybeShowInterstitial(): void {
  if (!ready || adsHidden || mixer.playing) return; actions += 1; // never cover the screen while sounds play
  if (actions % 3 !== 0 || !interLoaded || Date.now() - lastFullscreen < GAP_MS) return;
  lastFullscreen = Date.now(); try { inter.show(); } catch { /* ignore */ }
}

export function BannerSlot() {
  const [, setTick] = useState(0);
  useEffect(() => { const l = () => setTick((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const m = mod(); if (!m || !ready || adsHidden) return null;
  const { BannerAd, BannerAdSize } = m;
  return <View style={{ alignItems: 'center' }}><BannerAd unitId={unit('banner')} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} /></View>;
}
