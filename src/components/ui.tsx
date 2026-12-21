/** Small set of shared building blocks so every screen looks the same. */

import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Radius, Spacing } from '@/constants/theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.screenContent} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.screenContent, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

type TextVariant = 'title' | 'heading' | 'body' | 'muted' | 'small';

export function T({
  children,
  variant = 'body',
  style,
}: {
  children: ReactNode;
  variant?: TextVariant;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[styles[variant], style]}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && styles.buttonPrimary,
        kind === 'secondary' && styles.buttonSecondary,
        kind === 'danger' && styles.buttonDanger,
        (pressed || disabled) && { opacity: 0.6 },
      ]}>
      <Text style={[styles.buttonLabel, kind === 'secondary' && { color: Colors.brand }]}>{label}</Text>
    </Pressable>
  );
}

/** A row of pill buttons where exactly one is selected. */
export function Segmented<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, selected && styles.segmentSelected]}>
            <Text style={[styles.segmentLabel, selected && styles.segmentLabelSelected]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Vertical list of choices with a short description each. */
export function ChoiceList<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string; description?: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <View style={{ gap: Spacing.sm }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={[styles.choice, selected && styles.choiceSelected]}>
            <Text style={[styles.body, { fontWeight: '600' }]}>{o.label}</Text>
            {o.description ? <Text style={styles.muted}>{o.description}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ label, suffix, ...props }: TextInputProps & { label: string; suffix?: string }) {
  return (
    <View style={{ gap: Spacing.xs, flex: 1 }}>
      <Text style={styles.small}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput placeholderTextColor={Colors.textMuted} style={styles.input} {...props} />
        {suffix ? <Text style={styles.muted}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

/** Green "Verified" or amber "Estimated" tag shown on every food and diary entry. */
export function QualityBadge({ quality }: { quality: 'verified' | 'estimated' }) {
  const verified = quality === 'verified';
  return (
    <View style={[styles.badge, { borderColor: verified ? Colors.verified : Colors.estimated }]}>
      <Text style={[styles.badgeText, { color: verified ? Colors.verified : Colors.estimated }]}>
        {verified ? 'Verified' : 'Estimated'}
      </Text>
    </View>
  );
}

/** Horizontal progress bar, e.g. protein eaten vs target. */
export function ProgressBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${pct * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  screenContent: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xl },
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  title: { fontSize: 28, fontWeight: '700', color: Colors.text },
  heading: { fontSize: 18, fontWeight: '700', color: Colors.text },
  body: { fontSize: 16, color: Colors.text },
  muted: { fontSize: 15, color: Colors.textMuted },
  small: { fontSize: 13, color: Colors.textMuted },
  button: { borderRadius: Radius.pill, paddingVertical: 14, paddingHorizontal: Spacing.lg, alignItems: 'center' },
  buttonPrimary: { backgroundColor: Colors.brand },
  buttonSecondary: { backgroundColor: Colors.brandSoft },
  buttonDanger: { backgroundColor: Colors.danger },
  buttonLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
  segmented: { flexDirection: 'row', backgroundColor: Colors.brandSoft, borderRadius: Radius.pill, padding: 3 },
  segment: { flex: 1, paddingVertical: 8, borderRadius: Radius.pill, alignItems: 'center' },
  segmentSelected: { backgroundColor: Colors.card },
  segmentLabel: { color: Colors.textMuted, fontWeight: '600' },
  segmentLabelSelected: { color: Colors.brandDark },
  choice: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
    backgroundColor: Colors.card,
    gap: 2,
  },
  choiceSelected: { borderColor: Colors.brand, backgroundColor: Colors.brandSoft },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.card,
  },
  input: { flex: 1, fontSize: 17, paddingVertical: 12, color: Colors.text },
  badge: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '600' },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: Colors.border, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
});
