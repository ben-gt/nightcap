// ── Theme palettes ──
//
// Two full palettes (dark + light) over one set of token names. Components
// never see raw hex: `Colors.<token>` resolves to a CSS custom property
// (`var(--rr-<token>)`), which react-native-web passes through to the DOM
// untouched. The active palette is chosen purely in CSS by the
// `data-rr-theme` attribute on <html> (see app/+html.tsx), so flipping the
// theme re-colours every mounted screen instantly with no re-render.
//
// Every text/surface pair below is validated to WCAG AA 4.5:1 in BOTH
// palettes (textHi/textMid/textLo × bg/bgElevated/bgElevatedHi, accent-as-text
// on all surfaces and on accentMuted, onAccent on accent, onSuccess on
// success, semantic colours on all surfaces, and the warning/accent tint
// strips composited over their surfaces).

export type ThemeName = 'dark' | 'light';

export interface ThemePalette {
  bg: string;
  bgElevated: string;
  bgElevatedHi: string;
  /** Fully transparent bgElevated, for gradients that fade into a surface. */
  bgElevatedFade: string;

  /** Accent as text/icon on any surface AND as button/chip fill. */
  accent: string;
  /** Stronger accent for emphasis text (e.g. active preset subtitles). */
  accentHi: string;
  /** Muted amber surface (active chips, the door-code strip). */
  accentMuted: string;
  /** Text/icons sitting ON an accent-filled control. */
  onAccent: string;
  /** Translucent accent wash (copy pill on confirmation). */
  accentTint: string;
  /** Barely-there accent wash (today column in admin calendar). */
  accentFaint: string;
  /** Focus ring around inputs (used inside boxShadow strings). */
  focusRing: string;

  textHi: string;
  textMid: string;
  textLo: string;

  border: string;

  success: string;
  /** Text/icons sitting ON a success-filled control. */
  onSuccess: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;

  white: string;
  black: string;
  overlay: string;
  blue: string;

  /** Border around map price pins (sits over map tiles). */
  pinBorder: string;
  pinBorderMuted: string;

  /** Value for the CSS `color-scheme` property (native date pickers etc.). */
  colorScheme: string;
}

const darkPalette: ThemePalette = {
  bg: '#0B1220',
  bgElevated: '#141D32',
  bgElevatedHi: '#1C2742',
  bgElevatedFade: 'rgba(20,29,50,0)',

  accent: '#E8A530',
  accentHi: '#FFC04D',
  accentMuted: '#3A2D12',
  onAccent: '#0B1220',
  accentTint: 'rgba(232,165,48,0.14)',
  accentFaint: 'rgba(232,165,48,0.05)',
  focusRing: 'rgba(232,165,48,0.28)',

  textHi: '#F5EEDC',
  textMid: '#B8C0D0',
  // Muted text. Clears WCAG AA 4.5:1 on every surface it sits on: bg 6.49,
  // bgElevated 5.82, bgElevatedHi 5.13 and the amber accentMuted strip 4.66.
  textLo: '#9098AD',

  border: '#243049',

  success: '#4ADE80',
  onSuccess: '#0B1220',
  successBg: 'rgba(74,222,128,0.13)',
  warning: '#FBBF24',
  warningBg: 'rgba(251,191,36,0.10)',
  danger: '#F87171',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.6)',
  blue: '#3b82f6',

  pinBorder: 'rgba(245,238,220,0.6)',
  pinBorderMuted: 'rgba(245,238,220,0.25)',

  colorScheme: 'dark',
};

const lightPalette: ThemePalette = {
  bg: '#F4F1E8',
  bgElevated: '#FFFFFF',
  bgElevatedHi: '#EDE8DA',
  bgElevatedFade: 'rgba(255,255,255,0)',

  // A deep gold: unlike the dark theme's bright gold it stays readable as
  // TEXT on light surfaces (5.20 on bg, 5.87 on white), so the one token can
  // keep serving both text and button-fill roles.
  accent: '#8C5A00',
  accentHi: '#6E4700',
  accentMuted: '#F3E3BE',
  onAccent: '#FFFFFF',
  accentTint: 'rgba(140,90,0,0.10)',
  accentFaint: 'rgba(140,90,0,0.05)',
  focusRing: 'rgba(140,90,0,0.30)',

  textHi: '#1C2333',
  textMid: '#454E63',
  textLo: '#5A6377',

  border: '#D8D2C0',

  success: '#146D37',
  onSuccess: '#FFFFFF',
  successBg: 'rgba(20,109,55,0.12)',
  warning: '#8A5A06',
  warningBg: 'rgba(138,90,6,0.10)',
  danger: '#B3261E',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.6)',
  blue: '#3b82f6',

  pinBorder: 'rgba(28,35,51,0.45)',
  pinBorderMuted: 'rgba(28,35,51,0.2)',

  colorScheme: 'light',
};

export const ThemePalettes: Record<ThemeName, ThemePalette> = {
  dark: darkPalette,
  light: lightPalette,
};

/** `--rr-bg: #0B1220; --rr-bgElevated: …` — one palette as CSS declarations. */
export function paletteToCssVars(palette: ThemePalette): string {
  return (Object.keys(palette) as (keyof ThemePalette)[])
    .map((key) => `--rr-${key}: ${palette[key]};`)
    .join(' ');
}

const varRef = <K extends keyof ThemePalette>(key: K) => `var(--rr-${key})`;

export const Colors = {
  // Backgrounds
  bg: varRef('bg'),
  bgElevated: varRef('bgElevated'),
  bgElevatedHi: varRef('bgElevatedHi'),
  bgElevatedFade: varRef('bgElevatedFade'),

  // Legacy aliases (mapped to new tokens for migration)
  primary: varRef('bgElevated'),
  secondary: varRef('bgElevatedHi'),
  background: varRef('bg'),
  surface: varRef('bgElevated'),
  surfaceLight: varRef('bgElevatedHi'),

  // Accent
  accent: varRef('accent'),
  accentHi: varRef('accentHi'),
  accentMuted: varRef('accentMuted'),
  accentLight: varRef('accentHi'),
  onAccent: varRef('onAccent'),
  accentTint: varRef('accentTint'),
  accentFaint: varRef('accentFaint'),
  focusRing: varRef('focusRing'),

  // Text
  textHi: varRef('textHi'),
  textMid: varRef('textMid'),
  textLo: varRef('textLo'),
  text: varRef('textHi'),
  textSecondary: varRef('textMid'),
  textMuted: varRef('textLo'),

  // Border
  border: varRef('border'),

  // Semantic
  success: varRef('success'),
  onSuccess: varRef('onSuccess'),
  successBg: varRef('successBg'),
  warning: varRef('warning'),
  warningBg: varRef('warningBg'),
  danger: varRef('danger'),
  error: varRef('danger'),

  // Utilities
  white: varRef('white'),
  black: varRef('black'),
  overlay: varRef('overlay'),
  blue: varRef('blue'),
  pinBorder: varRef('pinBorder'),
  pinBorderMuted: varRef('pinBorderMuted'),
  colorScheme: varRef('colorScheme'),
};

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  xxxl: 64,
};

export const FontSize = {
  // 12 is the floor for any rendered text (micro-labels only); prefer 13+.
  caption: 12,
  small: 13,
  label: 14,
  body: 16,
  h2: 18,
  h1: 24,
  displayLg: 32,
  hero: 40,
  // Legacy aliases
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
};

export const LineHeight = {
  caption: 16,
  label: 20,
  body: 24,
  h2: 24,
  h1: 32,
  displayLg: 40,
  hero: 48,
};

export const BorderRadius = {
  sm: 6,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 9999,
  // Legacy alias
  full: 9999,
};

export const Shadows = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
} as const;
