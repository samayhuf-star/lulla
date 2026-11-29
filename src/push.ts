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

export async function setPushConsent(given: boolean) {
  try {
    await AsyncStorage.setItem(KEY, given ? '1' : '0');
    if (!started) await initPush();
    if (!started) return;
    OneSignal.setConsentGiven(given);
    if (given) await OneSignal.Notifications.requestPermission(true);
  } catch { /* ignore */ }
}
