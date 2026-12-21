/** Today: the daily diary and progress against targets. */

import { Redirect, router, Stack } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, ProgressBar, QualityBadge, Screen, T } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { displayEnergy, formatEnergy } from '@/lib/energy';
import { localDateString, MEALS, useApp, type DiaryEntry, type Meal } from '@/state/app-store';

const MEAL_LABELS: Record<Meal, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

function sum(entries: DiaryEntry[], key: 'energyKj' | 'proteinG' | 'carbsG' | 'fatG') {
  return entries.reduce((total, e) => total + e[key], 0);
}

export default function TodayScreen() {
  const { profile, diary, removeEntry } = useApp();

  if (!profile) return <Redirect href="/onboarding" />;

  const today = localDateString();
  const entries = diary.filter((e) => e.date === today);
  const unit = profile.energyUnit;
  const t = profile.targets;
  const eatenKj = sum(entries, 'energyKj');
  const leftKj = t.energyKj - eatenKj;

  const confirmRemove = (e: DiaryEntry) =>
    Alert.alert('Remove this food?', e.foodName, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeEntry(e.id) },
    ]);

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push('/settings')} hitSlop={12}>
              <T style={{ color: Colors.brand, fontWeight: '600' }}>Settings</T>
            </Pressable>
          ),
        }}
      />

      <Card>
        <T variant="muted">{leftKj >= 0 ? 'Left today' : 'Over today'}</T>
        <T variant="title">{formatEnergy(Math.abs(leftKj), unit)}</T>
        <ProgressBar value={eatenKj} max={t.energyKj} color={Colors.brand} />
        <T variant="small">
          {displayEnergy(eatenKj, unit).toLocaleString()} eaten of {formatEnergy(t.energyKj, unit)}
        </T>
        <View style={styles.macros}>
          <Macro label="Protein" eaten={sum(entries, 'proteinG')} target={t.proteinG} color={Colors.protein} />
          <Macro label="Carbs" eaten={sum(entries, 'carbsG')} target={t.carbsG} color={Colors.carbs} />
          <Macro label="Fat" eaten={sum(entries, 'fatG')} target={t.fatG} color={Colors.fat} />
        </View>
      </Card>

      <Button label="Add food" onPress={() => router.push('/search')} />

      {MEALS.map((meal) => {
        const mealEntries = entries.filter((e) => e.meal === meal);
        return (
          <Card key={meal}>
            <View style={styles.row}>
              <T variant="heading">{MEAL_LABELS[meal]}</T>
              <T variant="muted">{formatEnergy(sum(mealEntries, 'energyKj'), unit)}</T>
            </View>
            {mealEntries.length === 0 ? (
              <T variant="small">Nothing logged yet.</T>
            ) : (
              mealEntries.map((e) => (
                <Pressable key={e.id} onLongPress={() => confirmRemove(e)} style={styles.entry}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T>{e.foodName}</T>
                    <T variant="small">
                      {Math.round(e.grams)} g{e.brand ? ` · ${e.brand}` : ''}
                    </T>
                    <QualityBadge quality={e.dataQuality} />
                  </View>
                  <T variant="muted">{formatEnergy(e.energyKj, unit)}</T>
                </Pressable>
              ))
            )}
          </Card>
        );
      })}

      <T variant="small" style={{ textAlign: 'center' }}>
        Press and hold a food to remove it.
      </T>
    </Screen>
  );
}

function Macro({ label, eaten, target, color }: { label: string; eaten: number; target: number; color: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <T variant="small">{label}</T>
      <ProgressBar value={eaten} max={target} color={color} />
      <T variant="small">
        {Math.round(eaten)} / {target} g
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  macros: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
});
