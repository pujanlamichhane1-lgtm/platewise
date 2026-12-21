/** Platewise brand colours and spacing. Change these to restyle the whole app. */
export const Colors = {
  brand: '#1F7A4D', // leaf green
  brandDark: '#155C39',
  brandSoft: '#E7F3EC',
  background: '#FAFAF7',
  card: '#FFFFFF',
  text: '#1B1F1D',
  textMuted: '#5F6A65',
  border: '#E3E6E2',
  danger: '#B3261E',
  protein: '#3A6EA5',
  carbs: '#C98A1B',
  fat: '#A64D79',
  verified: '#1F7A4D',
  estimated: '#9A6B00',
} as const;

export const Spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const Radius = { sm: 8, md: 14, pill: 999 } as const;
