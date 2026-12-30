// Runs the real src/mixer.ts against a fake expo-audio and checks what the players actually do.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';

type Status = { isLoaded: boolean; playing: boolean };
class FakePlayer {
  volume = 1; loop = false; playing = false; removed = false; currentTime = 0; duration = 60;
  pauses = 0;
  history: number[] = [];
  private subs = new Set<(s: Status) => void>();
  play() { this.playing = true; }
  pause() { this.playing = false; this.pauses++; }
  remove() { this.removed = true; this.playing = false; }
  addListener(_: string, cb: (s: Status) => void) { this.subs.add(cb); return { remove: () => { this.subs.delete(cb); } }; }
  emit(playing = this.playing) { this.subs.forEach((cb) => cb({ isLoaded: true, playing })); }
  setActiveForLockScreen() {} updateLockScreenMetadata() {} clearLockScreenControls() {}
}
const made: FakePlayer[] = [];
Object.assign(globalThis, {
  require: () => 1,
  __audio: { createAudioPlayer: () => { const p = new FakePlayer(); made.push(p); return p; }, setAudioModeAsync: async () => {} },
});
const FAKES: Record<string, string> = {
  'expo-audio': 'export const { createAudioPlayer, setAudioModeAsync } = globalThis.__audio;',
  'expo-asset': 'export const Asset = { fromModule: () => ({ downloadAsync: async () => {} }) };',
};
registerHooks({
  resolve(spec, ctx, next) {
    if (FAKES[spec]) return { url: `fake:${spec}`, shortCircuit: true };
    return next(/^\.\/\w+$/.test(spec) ? `${spec}.ts` : spec, ctx);
  },
  load(url, ctx, next) {
    if (url.startsWith('fake:')) return { format: 'module', source: FAKES[url.slice(5)], shortCircuit: true };
    if (!url.endsWith('/src/mixer.ts')) return next(url, ctx);
    // Type imports from the fake module do not exist at run time.
    const source = readFileSync(new URL(url), 'utf8').replace('import { AudioPlayer,', 'import { type AudioPlayer,');
    return { format: 'module-typescript', source, shortCircuit: true };
  },
});
const { mixer } = await import('../src/mixer.ts');
await mixer.init();
const control = made[0];

/** Only the native players speak: JS timers are stopped, as on a locked phone. */
const lockedFor = (ms: number) => {
  for (let t = 0; t < ms; t += 500) {
    now += 500;
    made.filter((p) => p.playing && !p.removed).forEach((p) => p.emit());
  }
};
let now = 1_000_000;
const awake = (ms: number) => { for (let t = 0; t < ms; t += 30) { now += 30; mock.timers.tick(30); } };
const sound = () => made[made.length - 1];

beforeEach(() => {
  mock.timers.enable({ apis: ['setInterval'] });
  mock.method(Date, 'now', () => now);
  mixer.setRemotePlayGuard(() => true);
});
afterEach(() => {
  mixer.clear(); awake(3000); mixer.setMaster(1);
  mock.timers.reset(); mock.restoreAll();
});
const start = () => { mixer.toggle('rain'); mixer.play(); awake(2000); control.emit(); return sound(); };

describe('mixer with real fades', () => {
  it('plays a sound at its own volume', () => {
    const p = start();
    assert.equal(p.playing, true);
    assert.ok(Math.abs(p.volume - 0.55) < 0.001);
  });

  it('removing a quiet sound never makes it louder', () => {
    const p = start();
    mixer.setVolume('rain', 0.1);
    mixer.toggle('rain');
    awake(60);
    assert.ok(p.volume <= 0.1, `jumped to ${p.volume}`);
  });

  it('removing the last sound inside the timer fade does not jump to full level', () => {
    const p = start();
    mixer.setMaster(0.1);
    const before = p.volume;
    mixer.toggle('rain');
    awake(60);
    assert.ok(p.volume <= before + 0.001, `jumped from ${before} to ${p.volume}`);
  });

  it('pressing play inside the timer fade keeps the faded level', () => {
    const p = start();
    mixer.setMaster(0.1);
    mixer.pause(); awake(1500);
    mixer.play(); awake(2000);
    assert.ok(p.volume < 0.06, `volume ${p.volume}`);
  });

  it('a sound removed just before a pause plays again when added back', () => {
    start();
    mixer.toggle('ocean');
    mixer.toggle('ocean');
    mixer.pause(); awake(1500);
    mixer.play(); awake(2000);
    mixer.toggle('ocean'); awake(2000);
    assert.equal(sound().playing, true);
    assert.equal(sound().removed, false);
  });

  it('a late "playing" update after a pause does not restart the sound', () => {
    const p = start();
    mixer.pause();
    control.emit(true); // was already on its way when pause was pressed
    assert.equal(mixer.playing, false);
    awake(1500);
    assert.equal(p.playing, false);
  });
});

describe('screen locked: JS timers are stopped', () => {
  it('player updates keep the sleep timer beat alive', () => {
    start();
    let beats = 0;
    const off = mixer.onPulse(() => { beats++; });
    lockedFor(5000);
    off();
    assert.ok(beats >= 10, `${beats} beats`);
  });

  it('a lock-screen pause really stops every sound', () => {
    const p = start();
    control.playing = false;
    control.emit();
    lockedFor(2000);
    assert.equal(p.playing, false);
  });

  it('the end of the sleep timer stops every sound at once, without waiting for a fade', () => {
    const p = start();
    mixer.setMaster(0);
    mixer.endTimer();
    assert.equal(p.playing, false);
    assert.equal(control.playing, false);
    assert.equal(mixer.playing, false);
  });
});

describe('phone calls and headphones', () => {
  const interrupt = () => { made.forEach((p) => { p.playing = false; }); control.emit(); };
  const systemResume = (p: FakePlayer) => { p.playing = true; control.playing = true; control.emit(); };

  it('sound comes back after a call, and the app does not cancel the system resume', () => {
    const p = start();
    const pauses = control.pauses;
    interrupt();
    assert.equal(mixer.playing, false);
    assert.equal(control.pauses, pauses);
    now += 30_000;
    systemResume(p); awake(2000);
    assert.equal(mixer.playing, true);
    assert.ok(p.volume > 0.5);
  });

  it('sound stays off if the sleep timer ended during the call, then a second press plays', () => {
    const p = start();
    interrupt(); awake(1500);
    mixer.endTimer();
    now += 30_000;
    systemResume(p);
    assert.equal(mixer.playing, false);
    assert.equal(p.playing, false);
    assert.equal(control.playing, false);
    now += 5000;
    systemResume(p);
    assert.equal(mixer.playing, true);
  });

  it('a refused lock-screen play leaves nothing running silently', () => {
    const p = start();
    interrupt(); awake(1500);
    mixer.setRemotePlayGuard(() => false);
    now += 5000;
    systemResume(p);
    assert.equal(p.playing, false);
    assert.equal(control.playing, false);
  });
});
