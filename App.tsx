import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Alert, FlatList, Linking, Modal, Platform, Pressable, SafeAreaView,
  ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useFonts } from 'expo-font';
import { GreatVibes_400Regular } from '@expo-google-fonts/great-vibes';
import {
  PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import * as Haptics from 'expo-haptics';
import * as SplashScreen from 'expo-splash-screen';

import { CATEGORIES, SOUNDS, SOUND_BY_ID, TIMER_OPTIONS, Category } from './src/catalog';
import { planTimer, timerDone, timerGain, type TimerMinutes, type TimerPlan } from './src/timer';
import { FREE_SECONDS, PRIVACY_URL, QA_MODE, SUPPORT_URL, TERMS_URL } from './src/config';
import { parseQaUrl } from './src/qa';
import { CREDITS, CREDITS_PAGE_URL } from './src/credits';
import { planButtonText } from './src/introOffer';
import { FrequenciesHero } from './src/FrequenciesHero';
import { HERO_CATEGORY } from './src/hero';
import { mixer } from './src/mixer';
import { addUsed, loadUsed, persistUsed, remainingSeconds, setUsedForQa } from './src/trial';
import {
  PAYWALL_SUB, PAYWALL_TITLE, blockedInMix, countsTowardPreview, isLocked, onPreviewEnded, tileAction,
} from './src/access';
import { Onboarding, onboardingDone, getProfile, categoryFor, type SleepProfile } from './src/Onboarding';
import { getPushConsent, initPush, setPushConsent } from './src/push';
import { buy, initIAP, loadPlans, onEntitlementChange, refreshEntitlements, restore, type Plan } from './src/purchases';
import {
  AnalogClock, C, FONT, Glyph, NeoCard, TimerRing, WaveBanner, WaveDivider, glyphForCategory, glyphForSound,
} from './src/chrome';

SplashScreen.preventAutoHideAsync().catch(() => {});

const fmt = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = Math.floor(s % 60);
  const mm = h ? m.toString().padStart(2, '0') : `${m}`;
  return `${h ? `${h}:` : ''}${mm}:${r.toString().padStart(2, '0')}`;
};

const qaLog = (msg: string) => {
  // QA builds only. console.error reaches the device log in a Release build (os_log).
  if (QA_MODE) console.error(`[QA] ${msg}`);
};

const nowMs = (): number => Date.now();

const greetingFor = (d: Date) => {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'Good Morning,';
  if (h >= 12 && h < 17) return 'Good Afternoon,';
  if (h >= 17 && h < 21) return 'Good Evening,';
  return 'Good Night,';
};

const dateLabel = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

const profileName = (raw: string) => raw.split('_').filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// QA builds only: the plan lulla://qa/buy/<plan> should press once the paywall's plans load.
let qaPendingBuy: 'monthly' | 'yearly' | null = null;
// Same buy() as the plan button. Premium then arrives through the entitlement listener.
const qaBuyPlan = (plan: Plan) =>
  buy(plan).then((r) => qaLog(`buy ${plan.id}: ${r}`)).catch((e) => qaLog(`buy ${plan.id}: error ${String(e)}`));

/**
 * A tap on a sound tile (finger or QA deep link, same path). A sound already in the mix can
 * always be removed. A locked premium sound opens the paywall. Free sounds always play.
 */
function tapTile(id: string, premium: boolean, openPaywall: () => void, onStart: () => void) {
  if (!mixer.has(id) && tileAction(id, { premium, previewLeft: remainingSeconds() }) === 'paywall') {
    openPaywall();
    return;
  }
  const wasEmpty = mixer.active().length === 0;
  mixer.toggle(id);
  if (wasEmpty && mixer.active().length > 0) { onStart(); mixer.play(); }
}

/** Tap on the Frequencies hero card (finger or QA deep link): light haptic, select Frequencies. */
function heroTap(reduceMotion: boolean, select: (c: Category) => void) {
  if (!reduceMotion) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  select(HERO_CATEGORY);
}

function LullaApp() {
  const [premium, setPremium] = useState(false);
  const [remaining, setRemaining] = useState(FREE_SECONDS);
  const [, force] = useState(0);
  const [cat, setCat] = useState<Category | 'All'>('All');
  const [query, setQuery] = useState('');
  const [profile, setProfile] = useState<SleepProfile>({});
  const [now, setNow] = useState(() => new Date());
  const [onboardingKey, setOnboardingKey] = useState(0);
  // Square at default text size; taller (never clipped) when Dynamic Type makes the name wrap.
  const { width: windowWidth } = useWindowDimensions();
  const tileMin = Math.floor((windowWidth - 24 - 20) / 3);
  const [showPaywall, setShowPaywall] = useState(false);
  const [showTimer, setShowTimer] = useState(false);
  const [showMix, setShowMix] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const [timerPlan, setTimerPlan] = useState<TimerPlan | null>(null);
  const [allNight, setAllNight] = useState(false);
  const [timerLeft, setTimerLeft] = useState(0);
  const [qaTimer, setQaTimer] = useState('');
  const [reduceMotion, setReduceMotion] = useState(false);
  const [qaLine, setQaLine] = useState('');
  const [qaOverlay, setQaOverlay] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [pushOn, setPushOn] = useState(false);

  const premiumRef = useRef(false);
  const lastTick = useRef(0);
  const sinceSave = useRef(0);

  useEffect(() => {
    premiumRef.current = premium;
  }, [premium]);

  /** Pick a sleep timer option. All night (null) schedules nothing: the loops play until stopped. */
  const applyTimer = (minutes: TimerMinutes) => {
    mixer.setMaster(1);
    const now = nowMs();
    const plan = planTimer(now, minutes);
    setTimerPlan(plan);
    setAllNight(minutes === null);
    setTimerLeft(plan ? (plan.endMs - now) / 1000 : 0);
    if (QA_MODE) {
      const line = plan
        ? `timer ${minutes} min: start ${new Date(plan.startMs).toISOString()} fade ${new Date(plan.fadeStartMs).toISOString()} end ${new Date(plan.endMs).toISOString()}`
        : `timer ${minutes === null ? 'All night: no stop scheduled' : 'off'}`;
      setQaTimer(line);
      qaLog(line);
    }
  };

  /**
   * Before the mix (re)starts: drop any premium sounds the listener cannot play right now.
   * Returns false (and keeps the mix) only when every sound in it is locked.
   */
  const stripBlocked = (): boolean => {
    const ids = mixer.active();
    if (ids.length === 0) return true;
    const blocked = blockedInMix(ids, { premium: premiumRef.current, previewLeft: remainingSeconds() });
    if (blocked.length === ids.length) return false;
    blocked.forEach((id) => mixer.toggle(id));
    return true;
  };

  // boot — hide the splash as soon as the UI is mounted. Never wait on StoreKit.
  // Fonts are loaded before this component mounts, so the splash stays up until they are ready.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    if (!lastTick.current) lastTick.current = nowMs();
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);

    (async () => {
      await mixer.init();
      if (mixer.audioError) Alert.alert('Audio problem', `${mixer.audioError}\n\nTry closing and reopening Lulla.`);
      await loadUsed();
      setRemaining(remainingSeconds());
    })();

    (async () => {
      await initIAP();
      setPremium(await refreshEntitlements());
    })();

    // Push: OneSignal starts with consent required; nothing is sent until the listener opts in.
    (async () => {
      await initPush();
      setPushOn(await getPushConsent());
      setProfile(await getProfile());
      if (!QA_MODE && !(await onboardingDone())) setShowOnboarding(true);
    })();

    // Lock screen / Control Center play goes through the same gate as the play button:
    // free sounds always play; premium sounds only with premium or preview time left.
    mixer.setRemotePlayGuard(() => {
      if (!stripBlocked()) { setShowPaywall(true); return false; }
      lastTick.current = nowMs();
      return true;
    });

    const un1 = mixer.subscribe(() => force((n) => n + 1));
    const un2 = onEntitlementChange(setPremium);
    return () => {
      un1();
      un2();
      motion.remove();
    };
  }, []);

  // Sounds keep playing with the screen locked (background audio is on), so the screen is not held awake.

  // 1s heartbeat: trial accounting (timestamp-based, robust to JS throttling) + sleep timer
  useEffect(() => {
    const id = setInterval(() => {
      const now = nowMs();
      setNow(new Date(now));
      const delta = Math.min(FREE_SECONDS, Math.max(0, (now - lastTick.current) / 1000));
      lastTick.current = now;

      // Only premium sounds use the preview clock. Free sounds never stop for it.
      if (mixer.playing && countsTowardPreview(mixer.active(), premiumRef.current)) {
        const left = addUsed(delta);
        sinceSave.current += delta;
        setRemaining(left);
        if (sinceSave.current >= 5 || left <= 0) { sinceSave.current = 0; persistUsed(); }
        if (left <= 0) {
          const end = onPreviewEnded(mixer.active());
          if (end.pauseAndPaywall) {
            mixer.pause();
            setShowPaywall(true);
          } else {
            end.remove.forEach((id) => mixer.toggle(id));
          }
        }
      }

      if (timerPlan) {
        const tl = (timerPlan.endMs - now) / 1000;
        setTimerLeft(Math.max(0, tl));
        mixer.setTimerLeft(tl > 0 ? tl : null);
        if (now > timerPlan.fadeStartMs) {
          const g = timerGain(now, timerPlan);
          mixer.setMaster(g); // last 60 s fade-out
          if (QA_MODE) qaLog(`timer fade ${new Date(now).toISOString()} gain ${g.toFixed(3)} playing ${mixer.playing}`);
        }
        if (timerDone(now, timerPlan)) {
          if (QA_MODE) qaLog(`timer done ${new Date(now).toISOString()}: pausing (was playing ${mixer.playing})`);
          mixer.pause();
          mixer.setMaster(1);
          setTimerPlan(null);
        }
      } else {
        mixer.setTimerLeft(null);
      }
      if (QA_MODE) {
        const line = Object.entries(mixer.positions()).map(([k, v]) => `${k} ${v.toFixed(1)}s`).join('  ');
        setQaLine(line);
        if (line) qaLog(`pos ${new Date(now).toISOString()} ${line}`);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [timerPlan]);

  // QA builds only (EXPO_PUBLIC_LULLA_QA=1, never set for store builds): lulla://qa/play/<id>
  useEffect(() => {
    if (!QA_MODE) return;
    const handle = (url: string | null | undefined) => {
      const cmd = parseQaUrl(url);
      if (!cmd) return;
      // These go through the real UI handlers, exactly like a finger tap.
      if (cmd.kind === 'tap') {
        tapTile(cmd.id, premiumRef.current, () => setShowPaywall(true), () => { lastTick.current = nowMs(); });
        return;
      }
      if (cmd.kind === 'close') { setShowPaywall(false); setShowSettings(false); setShowTimer(false); setShowCredits(false); setShowMix(false); setShowOnboarding(false); return; }
      if (cmd.kind === 'credits') { setShowPaywall(false); setShowSettings(false); setShowCredits(true); return; }
      if (cmd.kind === 'settings') { setShowPaywall(false); setShowSettings(true); return; }
      if (cmd.kind === 'mix') { setShowPaywall(false); setShowSettings(false); setShowTimer(false); setShowCredits(false); setShowOnboarding(false); setShowMix(true); return; }
      if (cmd.kind === 'onboarding') { setShowPaywall(false); setShowSettings(false); setShowTimer(false); setShowMix(false); setShowCredits(false); setOnboardingKey((k) => k + 1); setShowOnboarding(true); return; }
      if (cmd.kind === 'profile') { setProfile((p) => ({ ...p, name: profileName(cmd.name) })); return; }
      if (cmd.kind === 'permissions') {
        setShowPaywall(false); setShowMix(false); setShowTimer(false); setShowCredits(false); setShowOnboarding(false);
        setPushOn(true);
        setPushConsent(true);
        setShowSettings(true);
        return;
      }
      if (cmd.kind === 'preview') { setRemaining(setUsedForQa(cmd.state === 'used' ? FREE_SECONDS : 0)); return; }
      if (cmd.kind === 'timer') { setShowTimer(false); applyTimer(cmd.minutes); return; }
      if (cmd.kind === 'buy') { qaPendingBuy = cmd.plan; setShowSettings(false); setShowPaywall(false); setTimeout(() => setShowPaywall(true), 300); return; }
      if (cmd.kind === 'overlay') { setQaOverlay(cmd.on); return; }
      if (cmd.kind === 'restore') {
        qaLog('restore: start');
        restore().then((ok) => { qaLog(`restore: entitled ${ok}`); if (ok) setPremium(true); }).catch((e) => qaLog(`restore: error ${String(e)}`));
        return;
      }
      if (cmd.kind === 'hero') { setShowPaywall(false); heroTap(false, setCat); return; }
      if (cmd.kind === 'timersheet') { setShowPaywall(false); setShowTimer(true); return; }
      if (cmd.kind === 'cat') {
        const c = CATEGORIES.find((x) => x.toLowerCase().split(/[^a-z]/)[0] === cmd.slug);
        setCat(cmd.slug === 'all' || !c ? 'All' : c);
        return;
      }
      if (cmd.kind === 'wrap') {
        mixer.clear();
        setTimeout(() => {
          if (!SOUND_BY_ID[cmd.id]) return;
          mixer.toggle(cmd.id);
          lastTick.current = nowMs();
          mixer.play();
          setTimeout(() => {
            mixer.seekForQa(cmd.id, 4);
            qaLog(`wrap ${cmd.id}: loop length ${mixer.durationForQa(cmd.id).toFixed(3)} s, jumped to 4 s before the loop point`);
          }, 2500);
        }, 1000);
        return;
      }
      mixer.clear();
      if (cmd.kind === 'paywall') { setShowPaywall(true); return; }
      setShowPaywall(false);
      if (cmd.kind === 'play') {
        setTimeout(() => {
          cmd.ids.forEach((id) => { if (SOUND_BY_ID[id]) mixer.toggle(id); });
          lastTick.current = nowMs();
          mixer.play();
        }, 1000);
      }
    };
    Linking.getInitialURL().then(handle).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, []);


  const tap = () => {
    if (!reduceMotion) Haptics.selectionAsync().catch(() => {});
  };

  const onTile = (id: string) => {
    tap();
    tapTile(id, premiumRef.current, () => setShowPaywall(true), () => { lastTick.current = nowMs(); });
  };

  const onHero = () => heroTap(reduceMotion, setCat);

  const onPlayPause = () => {
    if (mixer.active().length === 0) return;
    if (mixer.playing) mixer.pause();
    else if (stripBlocked()) { lastTick.current = nowMs(); mixer.play(); }
    else setShowPaywall(true);
  };

  const list = useMemo(() => {
    const base = cat === 'All' ? SOUNDS : SOUNDS.filter((s) => s.category === cat);
    const q = query.trim().toLowerCase();
    return q ? base.filter((s) => s.name.toLowerCase().includes(q)) : base;
  }, [cat, query]);
  const active = mixer.active();
  const sheetAnim = reduceMotion ? 'none' : 'slide';
  const timerTotal = timerPlan ? (timerPlan.endMs - timerPlan.startMs) / 1000 : 0;
  const clockProgress = timerPlan && timerTotal > 0 ? Math.max(0, Math.min(1, timerLeft / timerTotal)) : 1;
  const timerChip = timerPlan ? fmt(timerLeft) : allNight ? 'All night' : 'No timer';
  const chosenMinutes: number | null | undefined = !timerPlan && !allNight
    ? undefined
    : allNight ? null : Math.round((timerPlan!.endMs - timerPlan!.startMs) / 60000);

  return (
    <View style={[styles.fill, { backgroundColor: C.bg }]}>
      <StatusBar style="light" />
      <Modal visible={showOnboarding} animationType="none" onRequestClose={() => {}}>
        <Onboarding key={onboardingKey} onDone={() => { setShowOnboarding(false); getPushConsent().then(setPushOn); getProfile().then((p) => { setProfile(p); const c = categoryFor(p); if (c && (CATEGORIES as string[]).includes(c)) setCat(c as Category); }); if (!premiumRef.current) setTimeout(() => setShowPaywall(true), 400); }} />
      </Modal>
      <SafeAreaView style={styles.fill}>
        <FlatList
          data={list}
          keyExtractor={(s) => s.id}
          numColumns={3}
          contentContainerStyle={{ paddingBottom: 180 }}
          columnWrapperStyle={{ gap: 10, paddingHorizontal: 12 }}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          ListHeaderComponent={(
            <View>
              <LinearGradient colors={[C.accent, C.accentDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.orangePanel}>
                <View style={styles.header}>
                  <View style={styles.headerRight}>
                    {premium ? (
                      <View style={[styles.pill, { backgroundColor: 'rgba(255,138,0,0.22)' }]}>
                        <Text style={[styles.pillText, { color: C.accent }]} maxFontSizeMultiplier={1.6}>Premium</Text>
                      </View>
                    ) : (
                      <Pressable style={styles.pill} onPress={() => setShowPaywall(true)} accessibilityRole="button">
                        <Text style={styles.pillText} maxFontSizeMultiplier={1.6}>
                          {remaining > 0 && countsTowardPreview(active, false) ? `Preview ${fmt(remaining)}` : 'Unlock all'}
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      style={styles.gear}
                      onPress={() => setShowSettings(true)}
                      accessibilityRole="button"
                      accessibilityLabel="Settings"
                      hitSlop={8}
                    >
                      <Glyph name="settings" size={18} />
                    </Pressable>
                  </View>
                  <View style={styles.greetRow}>
                    <NeoCard glow style={styles.greetCard}>
                      <Text style={styles.title} maxFontSizeMultiplier={1.4}>{greetingFor(now)}</Text>
                      {profile.name?.trim() ? (
                        <Text style={styles.greetName} maxFontSizeMultiplier={1.6}>{profile.name.trim()}</Text>
                      ) : null}
                      <View style={styles.metaRow}>
                        <View style={styles.chip}><Text style={styles.chipText} maxFontSizeMultiplier={2}>{dateLabel(now)}</Text></View>
                        <View style={styles.chip}><Text style={styles.chipText} maxFontSizeMultiplier={2}>{profile.bedtime || 'Bedtime'}</Text></View>
                        <View style={styles.chip}><Text style={styles.chipText} maxFontSizeMultiplier={2}>{timerChip}</Text></View>
                      </View>
                    </NeoCard>
                    <AnalogClock date={now} progress={clockProgress} />
                  </View>
                </View>
              </LinearGradient>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catRow} contentContainerStyle={styles.catRowContent}>
                {(['All', ...CATEGORIES] as const).map((c) => {
                  const on = cat === c;
                  return (
                    <Pressable key={c} onPress={() => setCat(c)} style={[styles.catTile, on && styles.catTileOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                      <Glyph name={glyphForCategory(c)} size={22} />
                      <Text style={styles.catTileText} maxFontSizeMultiplier={2}>{c}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <FrequenciesHero selected={cat === HERO_CATEGORY} reduceMotion={reduceMotion} onPress={onHero} />
              <WaveDivider width={windowWidth} />
            </View>
          )}
          ListEmptyComponent={<Text style={styles.empty}>No matching sounds</Text>}
          renderItem={({ item }) => {
            const on = mixer.has(item.id);
            const locked = isLocked(item.id, premium);
            return (
              <Pressable
                onPress={() => onTile(item.id)}
                style={[styles.tile, { minHeight: tileMin }, on && styles.tileOn]}
                accessibilityRole="button"
                accessibilityLabel={locked ? `${item.name}, Premium` : item.name}
                accessibilityHint={item.description}
              >
                {locked ? (
                  <View style={styles.lock} testID={`premium-${item.id}`}>
                    <Text style={styles.lockText} maxFontSizeMultiplier={1.6}>🔒 Premium</Text>
                  </View>
                ) : null}
                <Glyph name={glyphForSound(item.id)} size={28} />
                <Text style={styles.tileName} maxFontSizeMultiplier={2}>{item.name}</Text>
                {item.headphones ? (
                  <View style={styles.badge} accessibilityLabel="Use headphones">
                    <Text style={styles.badgeText} maxFontSizeMultiplier={1.8}>Use headphones</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          }}
        />

        {QA_MODE && qaOverlay && (qaLine || qaTimer) ? (
          <Text style={styles.qa} testID="qa-positions">{[qaLine, qaTimer].filter(Boolean).join('\n')}</Text>
        ) : null}

        <View style={styles.searchWrap}>
          <Glyph name="search" size={18} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search sounds"
            placeholderTextColor={C.muted}
            style={styles.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Search sounds"
            clearButtonMode="while-editing"
          />
        </View>

        {/* Bottom player */}
        <View style={styles.player}>
          <Pressable style={styles.sideBtn} onPress={() => setShowMix(true)}>
            <Glyph name="mix" size={22} />
            <Text style={styles.sideLabel} maxFontSizeMultiplier={1.6}>Mix{active.length ? ` · ${active.length}` : ''}</Text>
          </Pressable>
          <View style={styles.playGlow}>
            <Pressable style={[styles.playBtn, active.length === 0 && { opacity: 0.4 }]} onPress={onPlayPause} accessibilityRole="button" accessibilityLabel={mixer.playing ? 'Pause' : 'Play'}>
              <Glyph name={mixer.playing ? 'pause' : 'play'} size={26} color="#121212" />
            </Pressable>
          </View>
          <Pressable style={styles.sideBtn} onPress={() => setShowTimer(true)}>
            <Glyph name="timer" size={22} />
            <Text style={styles.sideLabel} maxFontSizeMultiplier={1.6}>{timerPlan ? fmt(timerLeft) : allNight ? 'All night' : 'Timer'}</Text>
          </Pressable>
        </View>
      </SafeAreaView>

      {/* Mix sheet */}
      <Modal visible={showMix} transparent animationType={sheetAnim} onRequestClose={() => setShowMix(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowMix(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Current Mix</Text>
          <NeoCard style={styles.mixCard}>
            {active.length === 0 ? (
              <Text style={styles.sub}>Tap sounds to layer them together.</Text>
            ) : (
              <ScrollView style={{ maxHeight: 360 }}>
                {active.map((id) => (
                  <View key={id} style={styles.mixRow}>
                    <View style={styles.mixIcon}><Glyph name={glyphForSound(id)} size={18} /></View>
                    <View style={{ width: 108 }}>
                      <Text style={styles.mixName}>{SOUND_BY_ID[id].name}</Text>
                      {SOUND_BY_ID[id].headphones ? <Text style={styles.badgeInline}>Use headphones</Text> : null}
                    </View>
                    <VolumeBar value={mixer.volume(id)} onChange={(v) => mixer.setVolume(id, v)} />
                    <Pressable onPress={() => mixer.toggle(id)} accessibilityLabel={`Remove ${SOUND_BY_ID[id].name}`}><Glyph name="close" size={16} /></Pressable>
                  </View>
                ))}
              </ScrollView>
            )}
          </NeoCard>
          {active.length > 0 && (
            <Pressable onPress={() => mixer.clear()} style={styles.clear}><Text style={styles.clearText}>Clear all</Text></Pressable>
          )}
        </View>
      </Modal>

      {/* Timer sheet */}
      <Modal visible={showTimer} transparent animationType={sheetAnim} onRequestClose={() => setShowTimer(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowTimer(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Sleep timer</Text>
          <TimerRing
            progress={timerPlan && timerTotal > 0 ? Math.max(0, Math.min(1, timerLeft / timerTotal)) : allNight ? 1 : 0}
            label={timerPlan ? fmt(timerLeft) : allNight ? 'All night' : 'Off'}
            sub={timerPlan ? 'remaining' : allNight ? 'keeps playing' : 'pick a duration'}
          />
          <ScrollView style={{ maxHeight: 220, marginTop: 16 }} contentContainerStyle={styles.timerChips}>
            {TIMER_OPTIONS.map((o) => {
              const on = chosenMinutes !== undefined && o.minutes === chosenMinutes;
              return (
                <Pressable
                  key={o.label}
                  style={[styles.chip, on && styles.chipOn]}
                  onPress={() => {
                    applyTimer(o.minutes);
                    setShowTimer(false);
                  }}
                >
                  <Text style={styles.chipText} maxFontSizeMultiplier={2}>{o.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>

      {/* Paywall */}
      <Paywall
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onUnlocked={() => { setPremium(true); setShowPaywall(false); }}
        reduceMotion={reduceMotion}
      />

      {/* Settings sheet: Restore purchases lives here too, outside the paywall */}
      <Modal visible={showSettings} transparent animationType={sheetAnim} onRequestClose={() => setShowSettings(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowSettings(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Settings</Text>
          <Text style={[styles.sub, { marginBottom: 8 }]}>{premium ? 'Premium is active. Thank you.' : 'Rain, ocean, forest, fan, white and brown noise and 432 Hz Deep Sleep are free to play anytime.'}</Text>
          <Pressable style={styles.timerRow} onPress={() => runRestore(() => { setPremium(true); setShowSettings(false); })} accessibilityRole="button">
            <Text style={styles.timerText}>Restore purchases</Text>
          </Pressable>
          {!premium ? (
            <Pressable style={styles.timerRow} onPress={() => { setShowSettings(false); setShowPaywall(true); }} accessibilityRole="button">
              <Text style={styles.timerText}>Unlock all sounds</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.timerRow} onPress={() => { const on = !pushOn; setPushOn(on); setPushConsent(on); }} accessibilityRole="switch" accessibilityState={{ checked: pushOn }}>
            <Text style={styles.timerText}>Bedtime reminders: {pushOn ? 'On' : 'Off'}</Text>
          </Pressable>
          <Pressable style={styles.timerRow} onPress={() => Linking.openURL(TERMS_URL)}><Text style={styles.timerText}>Terms of Use</Text></Pressable>
          <Pressable style={styles.timerRow} onPress={() => Linking.openURL(PRIVACY_URL)}><Text style={styles.timerText}>Privacy Policy</Text></Pressable>
          <Pressable style={styles.timerRow} onPress={() => { setShowSettings(false); setShowCredits(true); }} accessibilityRole="button">
            <Text style={styles.timerText}>Sound credits</Text>
          </Pressable>
          <Pressable style={styles.timerRow} onPress={() => Linking.openURL(SUPPORT_URL)}><Text style={styles.timerText}>Support</Text></Pressable>
        </View>
      </Modal>

      {/* Sound credits (attributions from ASSET_LICENSES.md) */}
      <Modal visible={showCredits} animationType={sheetAnim} onRequestClose={() => setShowCredits(false)}>
        <View style={[styles.fill, { backgroundColor: C.bg }]}>
          <SafeAreaView style={styles.fill}>
            <View style={[styles.header, { paddingBottom: 4, paddingHorizontal: 20 }]}>
              <Text style={styles.sheetTitle}>Sound credits</Text>
              <Pressable onPress={() => setShowCredits(false)} style={styles.close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" testID="credits-close">
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
              {CREDITS.map((c) => (
                <View key={c.title} style={styles.credit}>
                  <Text style={styles.creditTitle}>{c.title}</Text>
                  <Text style={styles.creditBody}>{c.body}</Text>
                  {(c.links ?? []).map((l) => (
                    <Pressable key={l.url} onPress={() => Linking.openURL(l.url)} accessibilityRole="link">
                      <Text style={styles.link}>{l.label}</Text>
                    </Pressable>
                  ))}
                </View>
              ))}
              <Pressable onPress={() => Linking.openURL(CREDITS_PAGE_URL)} accessibilityRole="link">
                <Text style={[styles.link, { marginTop: 8 }]}>Full list of sources</Text>
              </Pressable>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

function VolumeBar({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const steps = 10;
  return (
    <View style={styles.volTrack}>
      <View style={[styles.volFill, { width: `${Math.max(0, Math.min(1, value)) * 100}%` }]} />
      <View style={styles.volRow}>
        {Array.from({ length: steps }).map((_, i) => (
          <Pressable key={i} hitSlop={4} onPress={() => onChange((i + 1) / steps)} style={styles.volCell} accessibilityRole="button" accessibilityLabel={`Volume ${i + 1} of ${steps}`} />
        ))}
      </View>
    </View>
  );
}

/** Restore purchases, shared by the paywall and the settings sheet. Runs only on a user tap. */
async function runRestore(onUnlocked: () => void, setBusy?: (b: boolean) => void) {
  setBusy?.(true);
  try {
    if (await restore()) onUnlocked();
    else Alert.alert('Nothing to restore', 'No active subscription was found for this account.');
  } catch (e: unknown) {
    Alert.alert('Restore failed', e instanceof Error ? e.message : 'Please try again.');
  } finally { setBusy?.(false); }
}

function Paywall({ visible, onClose, onUnlocked, reduceMotion }: {
  visible: boolean; onClose: () => void; onUnlocked: () => void; reduceMotion: boolean;
}) {
  const { width } = useWindowDimensions();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    loadPlans().then((result) => {
      if (cancelled) return;
      setPlans(result.plans);
      setPlansError(result.error);
      if (QA_MODE) {
        qaLog(`plans: ${result.plans.map((p) => `${p.id} [${planButtonText(p)}] trialDays=${p.trialDays}`).join(' | ') || `none (${result.error})`}`);
        // QA builds only: press a plan button the same way a finger tap does, once the plans load.
        const want = qaPendingBuy;
        qaPendingBuy = null;
        const plan = want ? result.plans.find((p) => p.kind === want) : undefined;
        if (want && !plan) qaLog(`buy ${want}: no such plan loaded`);
        if (plan) { qaLog(`buy ${plan.id}: pressing [${planButtonText(plan)}]`); setTimeout(() => { qaBuyPlan(plan); }, 2500); }
      }
    });
    return () => { cancelled = true; };
  }, [visible]);

  const onBuy = async (plan: Plan) => {
    setBusy(true);
    try {
      const result = await buy(plan);
      if (QA_MODE) qaLog(`buy ${plan.id}: ${result}`);
      if (result === 'purchased') onUnlocked();
      else if (result === 'pending') Alert.alert('Purchase pending', 'This purchase is waiting for approval.');
      else if (result === 'error') Alert.alert('Purchase failed', 'Please try again.');
    } catch (e: unknown) {
      Alert.alert('Purchase failed', e instanceof Error ? e.message : 'Please try again.');
    } finally { setBusy(false); }
  };

  const doRestore = () => runRestore(onUnlocked, setBusy);
  const selected = plans.find((p) => p.id === picked) ?? plans.find((p) => p.kind === 'yearly') ?? plans[0];
  const perks = [`All ${SOUNDS.length} sleep sounds`, 'Lullabies, binaural tones and every nature scene', 'Layer any of them into your own mix'];

  return (
    <Modal visible={visible} animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose}>
      <View style={[styles.fill, { backgroundColor: C.bg }]}>
        <SafeAreaView style={styles.fill}>
          <Pressable onPress={onClose} style={styles.close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" testID="paywall-close">
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
          <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
            <WaveBanner width={width} height={150} />
            <View style={styles.payScroll}>
            <Text style={styles.payScript} maxFontSizeMultiplier={1.4}>Lulla Premium</Text>
            <Text style={styles.payTitle}>{PAYWALL_TITLE}</Text>
            <Text style={styles.paySub}>{PAYWALL_SUB}</Text>
            {perks.map((t) => (
              <View key={t} style={styles.perkRow}>
                <View style={styles.perkIcon}><Glyph name="check" size={16} /></View>
                <Text style={styles.perk}>{t}</Text>
              </View>
            ))}
            {plans.length === 0 ? (
              <View style={[styles.cta, { backgroundColor: '#2A2A2A', marginTop: 18 }]}>
                {busy ? <ActivityIndicator color="#fff" /> : (
                  <Text style={[styles.ctaText, { color: C.text }]}>{plansError ?? 'Prices will appear here when the store is ready.'}</Text>
                )}
              </View>
            ) : (
              <>
                {plans.map((plan) => {
                  const on = selected?.id === plan.id;
                  return (
                    <Pressable key={plan.id} disabled={busy} onPress={() => setPicked(plan.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ marginTop: 10 }}>
                      <NeoCard glow={on} radius={22} style={styles.planPad}>
                        {plan.kind === 'yearly' ? <Text style={styles.best}>Best value</Text> : null}
                        <Text style={styles.planText}>{planButtonText(plan)}</Text>
                      </NeoCard>
                    </Pressable>
                  );
                })}
                <Pressable
                  style={[styles.cta, { marginTop: 16 }, busy && { opacity: 0.6 }]}
                  disabled={busy || !selected}
                  onPress={() => { if (selected) onBuy(selected); }}
                >
                  {busy ? <ActivityIndicator color="#121212" /> : (
                    <Text style={styles.ctaText}>{selected?.trialDays ? `Start ${selected.trialDays}-day free trial` : 'Continue'}</Text>
                  )}
                </Pressable>
              </>
            )}
            <Text style={styles.fine}>
              {plans.length
                ? `${plans.some((p) => p.trialDays) ? 'After the free trial, the subscription starts automatically unless you cancel at least 24 hours before it ends. ' : ''}Subscriptions auto-renew until cancelled. Cancel anytime in your ${Platform.OS === 'ios' ? 'Apple ID' : 'Google Play'} subscription settings.`
                : 'Subscription prices come from the App Store or Google Play and will show here once they load.'}
            </Text>
            <View style={styles.links}>
              <Pressable onPress={doRestore}><Text style={styles.link}>Restore purchases</Text></Pressable>
              <Pressable onPress={() => Linking.openURL(TERMS_URL)}><Text style={styles.link}>Terms</Text></Pressable>
              <Pressable onPress={() => Linking.openURL(PRIVACY_URL)}><Text style={styles.link}>Privacy</Text></Pressable>
              <Pressable onPress={() => Linking.openURL(SUPPORT_URL)}><Text style={styles.link}>Support</Text></Pressable>
            </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    GreatVibes_400Regular,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  if (!fontsLoaded && !fontError) return null;
  return <LullaApp />;
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  badge: { marginTop: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(255,138,0,0.22)' },
  badgeText: { color: C.text, fontFamily: FONT.bold, fontSize: 9 },
  badgeInline: { color: C.muted, fontFamily: FONT.medium, fontSize: 11, marginTop: 2 },
  credit: { marginTop: 18 },
  creditTitle: { color: C.text, fontFamily: FONT.bold, fontSize: 16, marginBottom: 4 },
  creditBody: { color: C.muted, fontFamily: FONT.regular, fontSize: 14, lineHeight: 20, marginBottom: 6 },
  lock: { position: 'absolute', top: 6, right: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,138,0,0.45)' },
  lockText: { color: C.accent, fontFamily: FONT.extra, fontSize: 9 },
  gear: { marginLeft: 10, width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  close: { alignSelf: 'flex-end', width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: 'rgba(255,138,0,0.35)', marginRight: 16, marginTop: 4 },
  closeText: { color: C.text, fontSize: 18, fontFamily: FONT.bold },
  qa: { position: 'absolute', top: 54, left: 12, right: 12, color: '#FFD7A8', fontSize: 11, textAlign: 'center' },
  headerRight: { flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'flex-end' },
  header: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16 },
  orangePanel: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  greetRow: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' },
  greetCard: { flex: 1, paddingHorizontal: 14, paddingVertical: 12 },
  title: { fontFamily: FONT.script, color: C.text, fontSize: 36, lineHeight: 48 },
  greetName: { color: C.text, fontFamily: FONT.bold, fontSize: 20, lineHeight: 26, marginTop: 2 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  pill: { backgroundColor: 'rgba(0,0,0,0.28)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  pillText: { color: C.text, fontFamily: FONT.bold, fontSize: 13 },
  catRow: { flexGrow: 0, flexShrink: 0, marginTop: 14, marginBottom: 4 },
  catRowContent: { paddingHorizontal: 16, gap: 10, alignItems: 'center' },
  catTile: { minWidth: 76, minHeight: 78, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,138,0,0.28)' },
  catTileOn: { borderColor: C.accent, shadowColor: C.accent, shadowOpacity: 0.55, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  catTileText: { color: C.text, fontFamily: FONT.semibold, fontSize: 11, textAlign: 'center', marginTop: 6 },
  chip: { minHeight: 36, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#141414', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,138,0,0.35)' },
  chipOn: { backgroundColor: C.accentDeep, borderColor: C.accent },
  chipText: { color: C.text, fontSize: 12, fontFamily: FONT.semibold, textAlign: 'center' },
  tile: { flex: 1 / 3, backgroundColor: C.card, borderRadius: 22, alignItems: 'center', justifyContent: 'center', padding: 8, borderWidth: 1, borderColor: 'rgba(255,138,0,0.22)' },
  tileOn: { borderColor: C.accent, backgroundColor: '#1A1006', shadowColor: C.accent, shadowOpacity: 0.55, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
  tileName: { color: C.text, fontFamily: FONT.semibold, fontSize: 12, textAlign: 'center', marginTop: 6 },
  empty: { color: C.muted, fontFamily: FONT.medium, fontSize: 15, textAlign: 'center', marginTop: 24 },
  searchWrap: { position: 'absolute', left: 16, right: 16, bottom: 112, height: 48, borderRadius: 24, backgroundColor: C.card, borderWidth: 1, borderColor: 'rgba(255,138,0,0.45)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 },
  searchInput: { flex: 1, color: C.text, fontFamily: FONT.medium, fontSize: 15, paddingVertical: 0 },
  player: { position: 'absolute', left: 16, right: 16, bottom: 18, backgroundColor: C.bgRaised, borderRadius: 32, paddingVertical: 8, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: 'rgba(255,138,0,0.35)' },
  sideBtn: { alignItems: 'center', minWidth: 64 },
  sideLabel: { color: C.muted, fontFamily: FONT.semibold, fontSize: 12, marginTop: 2 },
  playGlow: { shadowColor: C.accent, shadowOpacity: 0.85, shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, borderRadius: 34, elevation: 8 },
  playBtn: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { backgroundColor: C.bgRaised, padding: 20, paddingBottom: 36, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderTopWidth: 1, borderColor: 'rgba(255,138,0,0.35)' },
  sheetTitle: { color: C.text, fontFamily: FONT.bold, fontSize: 20, marginBottom: 12 },
  sub: { color: C.muted, fontFamily: FONT.regular, fontSize: 15, lineHeight: 22 },
  mixCard: { paddingHorizontal: 12, paddingVertical: 8 },
  mixRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  mixIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#141414', alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  mixName: { color: C.text, fontFamily: FONT.semibold, width: 108 },
  volTrack: { flex: 1, height: 28, marginHorizontal: 6, justifyContent: 'center' },
  volFill: { position: 'absolute', left: 0, height: 6, borderRadius: 3, backgroundColor: C.accent },
  volRow: { flexDirection: 'row', height: 28 },
  volCell: { flex: 1, height: 28 },
  clear: { alignSelf: 'center', marginTop: 12, padding: 8 },
  clearText: { color: '#FF8A80', fontFamily: FONT.bold },
  timerChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', paddingBottom: 8 },
  timerRow: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,138,0,0.25)' },
  timerText: { color: C.text, fontFamily: FONT.semibold, fontSize: 16, textAlign: 'center' },
  payScroll: { paddingHorizontal: 24 },
  payScript: { fontFamily: FONT.script, color: C.text, fontSize: 52, lineHeight: 64, textAlign: 'center', marginTop: -28 },
  payTitle: { color: C.text, fontFamily: FONT.bold, fontSize: 22, textAlign: 'center', marginTop: 4 },
  paySub: { color: C.muted, fontFamily: FONT.regular, textAlign: 'center', marginTop: 6, marginBottom: 16, fontSize: 14, lineHeight: 20 },
  perkRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 6, gap: 10 },
  perkIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,138,0,0.35)' },
  perk: { color: C.text, fontFamily: FONT.medium, fontSize: 15, lineHeight: 20, flex: 1 },
  planPad: { paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  best: { color: C.accent, fontFamily: FONT.extra, fontSize: 12, marginBottom: 4 },
  planText: { color: C.text, fontFamily: FONT.semibold, fontSize: 15, textAlign: 'center' },
  cta: { backgroundColor: C.accent, paddingVertical: 18, borderRadius: 999, alignItems: 'center' },
  ctaText: { color: '#121212', fontSize: 17, fontFamily: FONT.extra, textAlign: 'center', paddingHorizontal: 12 },
  fine: { color: C.muted, fontFamily: FONT.regular, fontSize: 11, textAlign: 'center', marginTop: 12, lineHeight: 16 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 14, flexWrap: 'wrap' },
  link: { color: C.muted, fontFamily: FONT.medium, fontSize: 12, textDecorationLine: 'underline' },
});
