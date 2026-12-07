// Dark charcoal + glowing orange chrome shared by every screen.
import React from 'react';
import { Platform, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

export const C = {
  bg: '#121212',
  bgRaised: '#1A1A1A',
  card: '#0A0A0A',
  accent: '#FF8A00',
  accentDeep: '#F57C00',
  glow: 'rgba(255,138,0,0.35)',
  text: '#FFFFFF',
  muted: '#9E9E9E',
};

export const FONT = {
  script: 'GreatVibes_400Regular',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extra: 'PlusJakartaSans_800ExtraBold',
};

const edge = (glow: boolean) => (glow ? 'rgba(255,138,0,0.72)' : 'rgba(255,138,0,0.28)');

/** Neumorphic card: dark drop shadow plus a subtle orange edge. Android uses a bordered wrapper. */
export function NeoCard({ children, style, glow = false, radius = 22 }: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  glow?: boolean;
  radius?: number;
}) {
  const inner = (
    <View style={[neo.card, { borderRadius: radius, borderColor: edge(glow) }, style]}>
      {children}
    </View>
  );
  if (Platform.OS === 'android') {
    return <View style={[neo.android, { borderRadius: radius + 1, borderColor: edge(glow) }]}>{inner}</View>;
  }
  return <View style={[neo.glow, glow && neo.glowOn, { borderRadius: radius }]}>{inner}</View>;
}

const neo = StyleSheet.create({
  glow: {
    shadowColor: '#FF8A00', shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 0 },
  },
  glowOn: { shadowOpacity: 0.7, shadowRadius: 18 },
  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
  },
  android: { borderWidth: 1, elevation: 8, backgroundColor: C.card },
});

function wavePath(width: number, height: number, base: number, amp: number): string {
  const steps = 3;
  const seg = width / steps;
  let d = `M0 ${base}`;
  for (let i = 0; i < steps; i++) {
    const x = seg * (i + 1);
    const mid = seg * i + seg / 2;
    const y = base + (i % 2 === 0 ? -amp : amp);
    d += ` Q ${mid} ${y} ${x} ${base}`;
  }
  return `${d} L${width} ${height} L0 ${height} Z`;
}

/** Layered orange and black wave used between home sections. */
export function WaveDivider({ width }: { width: number }) {
  const h = 46;
  return (
    <Svg width={width} height={h} viewBox={`0 0 ${width} ${h}`}>
      <Path d={wavePath(width, h, 12, 10)} fill={C.accent} />
      <Path d={wavePath(width, h, 20, 12)} fill={C.accentDeep} />
      <Path d={wavePath(width, h, 30, 10)} fill={C.bg} />
    </Svg>
  );
}

/** Orange header that dissolves into the charcoal page through a black wave. */
export function WaveBanner({ width, height = 150 }: { width: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Path d={`M0 0 H${width} V${height} H0 Z`} fill={C.accent} />
      <Path d={wavePath(width, height, height * 0.58, 16)} fill={C.accentDeep} />
      <Path d={wavePath(width, height, height * 0.76, 18)} fill={C.bg} />
    </Svg>
  );
}

export type GlyphName =
  | 'moon' | 'sun' | 'rain' | 'water' | 'leaf' | 'flame' | 'fan' | 'heart'
  | 'music' | 'headphones' | 'wave' | 'spark' | 'noise' | 'grid' | 'settings'
  | 'mix' | 'timer' | 'play' | 'pause' | 'search' | 'check' | 'bed' | 'close';

const stroke = {
  fill: 'none' as const,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/** Orange line icon on a transparent square. */
export function Glyph({ name, size = 22, color = C.accent }: { name: GlyphName; size?: number; color?: string }) {
  const sw = Math.max(1.6, size / 14);
  const p = { ...stroke, stroke: color, strokeWidth: sw };
  let body: React.ReactNode = null;
  switch (name) {
    case 'moon':
      body = <Path {...p} d="M16 3.5A7.5 7.5 0 1 0 20.5 16 6 6 0 0 1 16 3.5z" />;
      break;
    case 'sun':
      body = (
        <>
          <Circle {...p} cx="12" cy="12" r="3.5" />
          <Path {...p} d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </>
      );
      break;
    case 'rain':
      body = (
        <>
          <Path {...p} d="M7 15a4 4 0 0 1-.6-8 5 5 0 0 1 9.7-1.2A3.5 3.5 0 0 1 17 15" />
          <Path {...p} d="M8 17.5v2M12 17.5v2M16 17.5v2" />
        </>
      );
      break;
    case 'water':
      body = <Path {...p} d="M3 8c1.8 1.6 3.6 1.6 5.4 0S12 6.4 13.8 8 17.4 9.6 21 8M3 13c1.8 1.6 3.6 1.6 5.4 0s3.6-1.6 5.4 0 3.6 1.6 5.4 0M3 18c1.8 1.6 3.6 1.6 5.4 0s3.6-1.6 5.4 0 3.6 1.6 5.4 0" />;
      break;
    case 'leaf':
      body = <Path {...p} d="M5 19C5 10 11 4 20 4c0 9-6 15-15 15zM9 15c2.2-2.2 4.6-4.4 8-7" />;
      break;
    case 'flame':
      body = <Path {...p} d="M12 3c1.2 2.6 4.5 4.2 4.5 8.2A4.5 4.5 0 0 1 12 15.7 4.5 4.5 0 0 1 7.5 11.2C7.5 8.4 9.4 6.6 10.4 5.2 11 7 11.6 7.6 12.4 7.6 12.4 5.8 12.2 4.2 12 3z" />;
      break;
    case 'fan':
      body = (
        <>
          <Circle {...p} cx="12" cy="12" r="2" />
          <Path {...p} d="M12 10c0-4 2.2-6 2.2-6S11 4 11 8.5M14 12c4 0 6 2.2 6 2.2S20 11 15.5 11M12 14c0 4-2.2 6-2.2 6S13 20 13 15.5M10 12c-4 0-6-2.2-6-2.2S4 13 8.5 13" />
        </>
      );
      break;
    case 'heart':
      body = <Path {...p} d="M12 19s-6.2-3.7-6.2-8A3.4 3.4 0 0 1 12 8.6 3.4 3.4 0 0 1 18.2 11C18.2 15.3 12 19 12 19z" />;
      break;
    case 'music':
      body = <Path {...p} d="M9 17.5a2.2 2.2 0 1 1-2.2-2.2H9V6l9-2v9.2a2.2 2.2 0 1 1-2.2-2.2H18" />;
      break;
    case 'headphones':
      body = <Path {...p} d="M4 13a8 8 0 0 1 16 0v5a2 2 0 0 1-2 2h-1v-7h3M4 13v5a2 2 0 0 0 2 2h1v-7H4" />;
      break;
    case 'wave':
      body = <Path {...p} d="M3 12c2 0 2-4 4-4s2 4 4 4 2-4 4-4 2 4 4 4" />;
      break;
    case 'spark':
      body = <Path {...p} d="M12 3l1.6 5.8L19.5 10.5 13.6 12.2 12 18l-1.6-5.8L4.5 10.5l5.9-1.7L12 3z" />;
      break;
    case 'noise':
      body = <Path {...p} d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" />;
      break;
    case 'grid':
      body = <Path {...p} d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />;
      break;
    case 'settings':
      body = (
        <>
          <Circle {...p} cx="12" cy="12" r="3" />
          <Path {...p} d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M18.4 5.6l-1.5 1.5M7.1 16.9 5.6 18.4" />
        </>
      );
      break;
    case 'mix':
      body = <Path {...p} d="M4 7h8M16 7h4M4 12h4M12 12h8M4 17h10M18 17h2M14 5v4M8 10v4M16 15v4" />;
      break;
    case 'timer':
      body = (
        <>
          <Circle {...p} cx="12" cy="13" r="7" />
          <Path {...p} d="M12 13V9.5M9 3h6M12 6V3" />
        </>
      );
      break;
    case 'play':
      body = <Path d="M8 5.5v13l11-6.5L8 5.5z" fill={color} />;
      break;
    case 'pause':
      body = <Path {...p} strokeWidth={sw + 0.8} d="M8 5v14M16 5v14" />;
      break;
    case 'search':
      body = (
        <>
          <Circle {...p} cx="11" cy="11" r="6" />
          <Path {...p} d="M15.5 15.5 20 20" />
        </>
      );
      break;
    case 'check':
      body = <Path {...p} d="M5 12.5 9.5 17 19 7" />;
      break;
    case 'bed':
      body = <Path {...p} d="M3 18V8M3 14h18v4M7 14v-2a2 2 0 0 1 2-2h2M21 18V12" />;
      break;
    case 'close':
      body = <Path {...p} d="M6 6l12 12M18 6 6 18" />;
      break;
    default:
      body = null;
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}

const CAT: Record<string, GlyphName> = {
  All: 'grid',
  Rain: 'rain',
  Water: 'water',
  Nature: 'leaf',
  Warmth: 'flame',
  Hum: 'fan',
  Calm: 'heart',
  Lullaby: 'music',
  Binaural: 'headphones',
  Noise: 'noise',
  Frequencies: 'spark',
};

const SOUND: Record<string, GlyphName> = {
  rain: 'rain', rain_roof: 'rain', rain_tent: 'rain', rain_window: 'rain', rain_umbrella: 'rain', rain_puddle: 'rain',
  thunder: 'rain', snow: 'moon',
  ocean: 'water', lake: 'water', creek: 'water', waterfall: 'water', underwater: 'water', drip: 'water',
  wind: 'leaf', wind_leaves: 'leaf', forest: 'leaf', night: 'moon', cave: 'moon', grassland: 'leaf', farm: 'leaf',
  fire: 'flame',
  fan: 'fan', air_conditioner: 'fan', airplane: 'wave',
  heartbeat: 'heart', womb: 'heart', singing_bowls: 'wave', om_drone: 'wave',
  brahms_musicbox: 'music', twinkle_piano: 'music', schubert_piano: 'music', ambient_pad: 'music',
  delta_waves: 'headphones',
  white_noise: 'noise', pink_noise: 'noise', green_noise: 'noise', brown_noise: 'noise',
  freq_432: 'spark', freq_528: 'spark', freq_963: 'spark', freq_blend: 'spark', deep_drone: 'wave',
};

export const glyphForCategory = (name: string): GlyphName => CAT[name] ?? 'spark';
export const glyphForSound = (id: string): GlyphName => SOUND[id] ?? 'wave';

function hand(cx: number, cy: number, deg: number, len: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x2: cx + Math.cos(a) * len, y2: cy + Math.sin(a) * len };
}

/** Analog clock. The orange ring is full when no timer is running, and tracks remaining time when one is. */
export function AnalogClock({ date, progress, size = 108 }: { date: Date; progress: number; size?: number }) {
  const cx = size / 2;
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  const hours = date.getHours() % 12;
  const mins = date.getMinutes();
  const secs = date.getSeconds();
  const hour = hand(cx, cx, (hours + mins / 60) * 30, r * 0.48);
  const minute = hand(cx, cx, (mins + secs / 60) * 6, r * 0.72);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={cx} cy={cx} r={r + 2} fill={C.card} />
        <Circle cx={cx} cy={cx} r={r} stroke="#2A2A2A" strokeWidth={5} fill="none" />
        <Circle
          cx={cx}
          cy={cx}
          r={r}
          stroke={C.accent}
          strokeWidth={5}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - p)}
          transform={`rotate(-90 ${cx} ${cx})`}
        />
        <Line x1={cx} y1={cx} x2={hour.x2} y2={hour.y2} stroke={C.text} strokeWidth={3} strokeLinecap="round" />
        <Line x1={cx} y1={cx} x2={minute.x2} y2={minute.y2} stroke={C.accent} strokeWidth={2} strokeLinecap="round" />
        <Circle cx={cx} cy={cx} r={3} fill={C.accent} />
      </Svg>
    </View>
  );
}

/** Big circular progress ring with the remaining time in the middle. */
export function TimerRing({ progress, label, sub, size = 210 }: {
  progress: number; label: string; sub?: string; size?: number;
}) {
  const strokeW = 12;
  const cx = size / 2;
  const r = size / 2 - strokeW;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={cx} cy={cx} r={r} stroke="#1A1A1A" strokeWidth={strokeW} fill={C.card} />
        <Circle
          cx={cx}
          cy={cx}
          r={r}
          stroke={C.accent}
          strokeWidth={strokeW}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - p)}
          transform={`rotate(-90 ${cx} ${cx})`}
        />
      </Svg>
      <View style={ring.label} pointerEvents="none">
        <Text style={ring.time} maxFontSizeMultiplier={1.4}>{label}</Text>
        {sub ? <Text style={ring.sub} maxFontSizeMultiplier={1.6}>{sub}</Text> : null}
      </View>
    </View>
  );
}

const ring = StyleSheet.create({
  label: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  time: { color: C.text, fontFamily: FONT.bold, fontSize: 36, lineHeight: 42, textAlign: 'center' },
  sub: { color: C.muted, fontFamily: FONT.medium, fontSize: 14, lineHeight: 18, marginTop: 4, textAlign: 'center' },
});
