import { Platform, type TextStyle, type ViewStyle } from 'react-native';

// Tokens do Design System do Aprova.Ai (somente modo claro nesta fase).
// Nenhum hex novo aparece fora deste arquivo: tons adicionais entram aqui com uso definido.
export const Colors = {
  primary: '#123C52',
  primaryPressed: '#1B5570',
  primaryTint: '#E3EDF1',
  accent: '#FF6B4D',
  accentPressed: '#E8543A',
  accentTint: '#FFF3EE',
  accentBorder: '#FFD9C9',
  // O branco sobre o coral tem 2,8:1; o texto sobre ele é escuro (ver theme.test.ts).
  onAccent: '#1B1D21',
  // Coral escurecido para texto pequeno: o coral base não passa em 4,5:1.
  accentText: '#B23A22',
  surface: '#FAFAF7',
  surfaceRaised: '#FFFFFF',
  border: '#E2E1DA',
  ink: '#1B1D21',
  inkMuted: '#5B5F66',
  onPrimary: '#FFFFFF',
  onPrimaryMuted: '#CBD8E0',
  success: '#1E8E5A',
  warning: '#C97B0A',
  error: '#C6392B',
  // Variantes de texto: success e warning do Design System não atingem 4,5:1 em
  // texto pequeno sobre as superfícies claras (ver theme.test.ts).
  successText: '#17744A',
  warningText: '#8F5600',
  errorText: '#B02F22',
  successTint: '#E9F5EF',
  successBorder: '#CDEBDD',
  warningTint: '#FFF8EC',
  errorTint: '#FCEEEC',
  neutralTint: '#F2F3F5',
  disabledSurface: '#E9E8E2',
  // Marca e elementos sobre o azul primário.
  brandDeep: '#0B2A3B',
  onPrimaryOverlay: 'rgba(255,255,255,0.15)',
  onPrimaryTrack: 'rgba(255,255,255,0.18)',
  successOnPrimary: '#7FE0B0',
  accentOverlay: 'rgba(255,107,77,0.18)',
  confettiGold: '#FFC145',
  highlight: '#FFE8C2',
  // Tela de voz do assistente, a única escura.
  voiceBackground: '#0F1720',
  voiceControl: 'rgba(255,255,255,0.08)',
  voiceTextMuted: 'rgba(255,255,255,0.62)',
  voiceNotice: '#F0C896',
  voiceNoticeSurface: 'rgba(255,180,120,0.12)',
} as const;

// Cor própria de cada vestibular, usada em marcadores e filtros.
export const Vestibulares = {
  enem: { label: 'Enem', color: '#1351B4', onColor: '#FFFFFF' },
  fuvest: { label: 'Fuvest', color: '#1CADEA', onColor: '#10181F' },
  unicamp: { label: 'Unicamp', color: '#E2231A', onColor: '#FFFFFF' },
  outros: { label: 'Outros', color: '#266897', onColor: '#FFFFFF' },
} as const;

export type VestibularId = keyof typeof Vestibulares;

// Base 4, como no Design System.
export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 6,
  md: 10,
  lg: 16,
  pill: 9999,
} as const;

export const ScreenPadding = 20;

// Alvo mínimo de toque: 44 pt no iOS e 48 dp no Android.
export const MinTouchTarget = Platform.OS === 'ios' ? 44 : 48;

export const MaxContentWidth = 640;

// Poppins nos títulos e Inter no corpo (Design System). Cada peso é uma família própria, porque no
// Android `fontWeight` não troca o arquivo de uma fonte carregada pelo app. Os arquivos são
// carregados em `constants/fonts.ts`; `script` é a cursiva do sistema usada no monograma até a
// logo ser vetorizada.
export const Fonts = {
  headingSemiBold: 'Poppins_600SemiBold',
  headingBold: 'Poppins_700Bold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  script: Platform.select({ ios: 'Snell Roundhand', default: 'cursive' }),
} as const;

// A entrelinha da Poppins é de pelo menos 1,25 do corpo, para não cortar o acento das maiúsculas.
// Números grandes ficam em Inter: a Poppins não tem algarismos de largura fixa, e o cronômetro
// mudaria de largura a cada segundo.
export const Typography = {
  title: { fontSize: 28, lineHeight: 36, fontFamily: Fonts.headingBold },
  section: { fontSize: 20, lineHeight: 26, fontFamily: Fonts.headingSemiBold },
  screenTitle: { fontSize: 18, lineHeight: 24, fontFamily: Fonts.headingBold },
  subsection: { fontSize: 15, lineHeight: 20, fontFamily: Fonts.headingBold },
  body: { fontSize: 16, lineHeight: 24, fontFamily: Fonts.regular },
  bodyStrong: { fontSize: 16, lineHeight: 24, fontFamily: Fonts.semiBold },
  reading: { fontSize: 16, lineHeight: 26, fontFamily: Fonts.regular },
  label: { fontSize: 13, lineHeight: 18, fontFamily: Fonts.semiBold },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: Fonts.medium },
  tiny: { fontSize: 11, lineHeight: 15, fontFamily: Fonts.medium },
  tag: { fontSize: 11, lineHeight: 14, fontFamily: Fonts.bold, letterSpacing: 0.3 },
  button: { fontSize: 16, lineHeight: 22, fontFamily: Fonts.semiBold },
  display: { fontSize: 36, lineHeight: 42, fontFamily: Fonts.bold, fontVariant: ['tabular-nums'] },
  number: { fontSize: 20, lineHeight: 26, fontFamily: Fonts.bold, fontVariant: ['tabular-nums'] },
  timer: { fontSize: 52, lineHeight: 62, fontFamily: Fonts.bold, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof Typography;

// Contorno de foco (teclado e web) compartilhado pelos controles.
export const FocusOutline = {
  outlineColor: Colors.primary,
  outlineWidth: 2,
  outlineOffset: 2,
  outlineStyle: 'solid',
} satisfies ViewStyle;

export const Elevation = {
  floating: {
    shadowColor: Colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
} satisfies Record<string, ViewStyle>;
