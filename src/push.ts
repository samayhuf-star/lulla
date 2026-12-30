// OneSignal push for optional bedtime reminders and new-sound news. Consent is required before
// OneSignal sends or collects anything; the listener opts in on the onboarding "Reminders" screen
// (or later in Settings), and the choice is stored locally. Default is off.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OneSignal } from 'react-native-onesignal';

const APP_ID = process.env.EXPO_PUBLIC_ONESIGNAL_APP_ID;
const KEY = 'lulla.push.consent.v1';
let started = false;

export async function initPush() {
  // Guard: skip push when the app id is missing or still a placeholder (e.g. PENDING).
  if (started || !APP_ID || !/^[0-9a-f-]{36}$/i.test(APP_ID)) return;
  try {
    OneSignal.setConsentRequired(true);
    OneSignal.initialize(APP_ID);
    started = true;
    if ((await AsyncStorage.getItem(KEY)) === '1') OneSignal.setConsentGiven(true);
  } catch { /* push is optional: never block playback */ }
}

export async function getPushConsent(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(KEY)) === '1'; } catch { return false; }
}

/** Returns whether reminders are really on: false when the system permission was refused. */
export async function setPushConsent(given: boolean): Promise<boolean> {
  try {
    await AsyncStorage.setItem(KEY, given ? '1' : '0');
    if (!started) await initPush();
    if (!started) return false;
    OneSignal.setConsentGiven(given);
    if (!given) return false;
    if (await OneSignal.Notifications.requestPermission(true)) return true;
    OneSignal.setConsentGiven(false);
    await AsyncStorage.setItem(KEY, '0');
  } catch { /* ignore */ }
  return false;
}
