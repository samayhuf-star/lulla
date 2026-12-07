// First-launch onboarding: 10 question screens (name, choices, yes/no, reminders), saved to a
// local sleep profile, then the full-screen paywall (which the listener can close).
// Shown once; the choice is stored locally. QA builds skip it so the sim harness lands on Home.
import React, { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setPushConsent } from './push';
import { C, FONT, WaveBanner } from './chrome';

export const ONBOARDING_SCREENS = 10;
const DONE_KEY = 'lulla.onboarding.done.v1';

export async function onboardingDone(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(DONE_KEY)) === '1'; } catch { return true; }
}

type Step =
  | { kind: 'name'; key: 'name'; emoji: string; title: string; body: string }
  | { kind: 'choice'; key: keyof SleepProfile; emoji: string; title: string; body: string; options: string[] }
  | { kind: 'yesno'; key: keyof SleepProfile; emoji: string; title: string; body: string }
  | { kind: 'reminders' };

// Answers are saved to a local sleep profile and used on Home (first sound category, greeting).
export interface SleepProfile {
  name?: string;
  keepsUp?: string;
  bedtime?: string;
  favourite?: string;
  partner?: string;
  baby?: string;
  headphones?: string;
  timer?: string;
  wakeTired?: string;
  reminders?: string;
}
const PROFILE_KEY = 'lulla.profile.v1';

export async function getProfile(): Promise<SleepProfile> {
  try { return JSON.parse((await AsyncStorage.getItem(PROFILE_KEY)) || '{}'); } catch { return {}; }
}

// Map the favourite-sound answer to a Home category chip.
export function categoryFor(p: SleepProfile): string | null {
  const m: Record<string, string> = { 'Rain and storms': 'Rain', 'Ocean and water': 'Water', 'Forest and birds': 'Nature', 'Fan, white or brown noise': 'Noise', 'Soft lullabies': 'Lullaby', 'Binaural tones': 'Binaural' };
  if (p.baby === 'Yes') return 'Lullaby';
  return (p.favourite && m[p.favourite]) || null;
}

const STEPS: Step[] = [
  { kind: 'name', key: 'name', emoji: '🌙', title: 'Welcome to Lulla', body: 'Calm sounds to help you fall asleep and stay asleep. What should we call you?' },
  { kind: 'choice', key: 'keepsUp', emoji: '😴', title: 'What keeps you up?', body: 'Pick the one that fits best.', options: ['A busy mind', 'Noise around me', 'Light sleep', 'Getting a baby to sleep'] },
  { kind: 'choice', key: 'bedtime', emoji: '🕙', title: 'When do you usually go to bed?', body: 'Lulla works best with a steady routine.', options: ['Before 10 pm', '10 pm to midnight', 'After midnight', 'It changes'] },
  { kind: 'choice', key: 'favourite', emoji: '🌧️', title: 'Which sound relaxes you most?', body: 'We will open Lulla on it.', options: ['Rain and storms', 'Ocean and water', 'Forest and birds', 'Fan, white or brown noise', 'Soft lullabies', 'Binaural tones'] },
  { kind: 'yesno', key: 'partner', emoji: '🛏️', title: 'Do you share your room?', body: 'A steady noise can mask a partner or roommate.' },
  { kind: 'yesno', key: 'baby', emoji: '👶', title: 'Is Lulla for a baby or child too?', body: 'We will put soft lullabies first.' },
  { kind: 'yesno', key: 'headphones', emoji: '🎧', title: 'Do you sleep with headphones?', body: 'Binaural tones work best with headphones.' },
  { kind: 'choice', key: 'timer', emoji: '⏲️', title: 'How long should sounds play?', body: 'Sounds fade out slowly so nothing jolts you awake. Change it anytime.', options: ['30 minutes', '1 hour', '2 hours', 'All night'] },
  { kind: 'yesno', key: 'wakeTired', emoji: '☀️', title: 'Do you often wake up tired?', body: 'Lulla keeps playing in the background and from the lock screen.' },
  { kind: 'reminders' },
];

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const [i, setI] = useState(0);
  const [profile, setProfile] = useState<SleepProfile>({});
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  const save = async (p: SleepProfile) => {
    try { await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
  };
  const finish = async (p: SleepProfile = profile) => {
    await save(p);
    try { await AsyncStorage.setItem(DONE_KEY, '1'); } catch { /* ignore */ }
    onDone();
  };
  const answer = (key: keyof SleepProfile, v: string) => setProfile({ ...profile, [key]: v });
  const value = step.kind === 'reminders' ? undefined : profile[step.key];
  const canGo = step.kind === 'name' ? !!(profile.name || '').trim() : step.kind === 'reminders' || !!value;
  const next = () => (last ? finish() : setI(i + 1));
  const reminders = async (on: boolean) => {
    const p = { ...profile, reminders: on ? 'Yes' : 'No' };
    setProfile(p);
    if (on) await setPushConsent(true);
    await finish(p);
  };

  return (
    <View style={s.fill}>
      <SafeAreaView style={s.fill}>
        <WaveBanner width={width} height={96} />
        <View style={s.dots} accessibilityLabel={`Step ${i + 1} of ${STEPS.length}`}>
          {STEPS.map((_, n) => <View key={n} style={[s.dot, n === i && s.dotOn]} />)}
        </View>
        <ScrollView contentContainerStyle={s.body}>
          {step.kind === 'reminders' ? (
            <>
              <View style={s.emojiTile}><Text style={s.emoji}>🔔</Text></View>
              <Text style={s.title}>Bedtime reminders?</Text>
              <Text style={s.sub}>An optional nudge at wind-down time, plus news when new sounds arrive. Off unless you turn it on; change it anytime in Settings.</Text>
            </>
          ) : (
            <>
              <View style={s.emojiTile}><Text style={s.emoji}>{step.emoji}</Text></View>
              <Text style={s.title}>{step.title}</Text>
              <Text style={s.sub}>{step.body}</Text>
              {step.kind === 'name' ? (
                <TextInput style={s.input} value={profile.name || ''} onChangeText={(t) => answer('name', t.slice(0, 30))} placeholder="Your first name" placeholderTextColor={C.muted} autoCapitalize="words" returnKeyType="done" accessibilityLabel="Your first name" testID="onboarding-name" />
              ) : null}
              {(step.kind === 'choice' ? step.options : step.kind === 'yesno' ? ['Yes', 'No'] : []).map((o) => (
                <Pressable key={o} style={[s.opt, value === o && s.optOn]} onPress={() => answer((step as { key: keyof SleepProfile }).key, o)} accessibilityRole="button" accessibilityState={{ selected: value === o }}>
                  <Text style={s.optText}>{o}</Text>
                </Pressable>
              ))}
            </>
          )}
        </ScrollView>
        <View style={s.footer}>
          {step.kind === 'reminders' ? (
            <>
              <Pressable style={s.cta} onPress={() => reminders(true)} accessibilityRole="button"><Text style={s.ctaText}>Turn on reminders</Text></Pressable>
              <Pressable onPress={() => reminders(false)} accessibilityRole="button"><Text style={s.skip}>Not now</Text></Pressable>
            </>
          ) : (
            <>
              <Pressable style={[s.cta, !canGo && { opacity: 0.4 }]} disabled={!canGo} onPress={next} accessibilityRole="button" accessibilityState={{ disabled: !canGo }} testID="onboarding-next"><Text style={s.ctaText}>Continue</Text></Pressable>
              <Pressable onPress={() => finish()} accessibilityRole="button"><Text style={s.skip}>Skip</Text></Pressable>
            </>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)' },
  dotOn: { width: 18, backgroundColor: C.accent },
  body: { flexGrow: 1, justifyContent: 'center', padding: 28 },
  emojiTile: { alignSelf: 'center', width: 84, height: 84, borderRadius: 22, backgroundColor: C.card, borderWidth: 1, borderColor: 'rgba(255,138,0,0.35)', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emoji: { fontSize: 40, textAlign: 'center' },
  title: { color: C.text, fontFamily: FONT.bold, fontSize: 28, textAlign: 'center', marginBottom: 12 },
  sub: { color: C.muted, fontFamily: FONT.regular, fontSize: 17, lineHeight: 24, textAlign: 'center', marginBottom: 20 },
  input: { backgroundColor: C.card, color: C.text, fontFamily: FONT.medium, fontSize: 18, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, marginTop: 8, borderWidth: 1, borderColor: 'rgba(255,138,0,0.4)' },
  opt: { backgroundColor: C.card, borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,138,0,0.22)' },
  optOn: { borderColor: C.accent, backgroundColor: '#1A1006' },
  optText: { color: C.text, fontFamily: FONT.medium, fontSize: 17, textAlign: 'center' },
  footer: { padding: 24, gap: 14 },
  cta: { backgroundColor: C.accent, borderRadius: 999, padding: 18, alignItems: 'center' },
  ctaText: { color: '#121212', fontFamily: FONT.extra, fontSize: 18 },
  skip: { color: C.muted, fontFamily: FONT.medium, fontSize: 16, textAlign: 'center' },
});
