/**
 * Confirm step: choose the amount and meal, see the numbers, then log it.
 * Every food goes through this screen, so nothing is saved without the user
 * seeing what will be recorded.
 */

import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Field, QualityBadge, Screen, Segmented, T } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { formatEnergy } from '@/lib/energy';
import { nutrientsFor } from '@/lib/foods';
import { toNumber } from '@/lib/parse';
import { useApp, type Meal } from '@/state/app-store';

const SOURCE_LABELS = {
  usda: 'USDA FoodData Central',
  fsanz: 'Australian Food Composition Database (FSANZ)',
  off: 'Open Food Facts (community data)',
  user: 'Added by you',
} as const;

function mealForNow(): Meal {
  const h = new Date().getHours();
  if (h < 10) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 21) return 'dinner';
  return 'snack';
}

export default function AddFoodScreen() {
  const { pendingFood: food, profile, logFood, setPendingFood } = useApp();
  const [gramsText, setGramsText] = useState(String(food?.servings[0]?.grams ?? 100));
  const [meal, setMeal] = useState<Meal>(mealForNow);

  if (!food || !profile) return <Redirect href="/search" />;

  const grams = toNumber(gramsText);
  const valid = grams > 0 && grams <= 5000;
  const n = nutrientsFor(food, valid ? grams : 0);
  const unit = profile.energyUnit;

  const save = async () => {
    await logFood(food, grams, meal);
    setPendingFood(null);
    router.dismissAll();
  };

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <T variant="title">{food.name}</T>
        {food.brand ? <T variant="muted">{food.brand}</T> : null}
        <QualityBadge quality={food.verified ? 'verified' : 'estimated'} />
        <T variant="small">Source: {SOURCE_LABELS[food.source]}</T>
      </View>

      {food.servings.length > 0 && (
        <View style={styles.chips}>
          {food.servings.map((s) => (
            <Pressable key={s.label} style={styles.chip} onPress={() => setGramsText(String(s.grams))}>
              <T variant="small" style={{ color: Colors.brandDark }}>
                {s.label} ({s.grams} g)
              </T>
            </Pressable>
          ))}
          <Pressable style={styles.chip} onPress={() => setGramsText('100')}>
            <T variant="small" style={{ color: Colors.brandDark }}>100 g</T>
          </Pressable>
        </View>
      )}

      <Field label="Amount" suffix="g" keyboardType="decimal-pad" value={gramsText} onChangeText={setGramsText} />

      <Segmented
        value={meal}
        onChange={setMeal}
        options={[
          { value: 'breakfast', label: 'Breakfast' },
          { value: 'lunch', label: 'Lunch' },
          { value: 'dinner', label: 'Dinner' },
          { value: 'snack', label: 'Snack' },
        ]}
      />

      <Card>
        <T variant="title">{formatEnergy(n.energyKj, unit)}</T>
        <View style={styles.macros}>
          <T variant="muted">Protein {n.proteinG.toFixed(1)} g</T>
          <T variant="muted">Carbs {n.carbsG.toFixed(1)} g</T>
          <T variant="muted">Fat {n.fatG.toFixed(1)} g</T>
        </View>
        {!food.verified && (
          <T variant="small">
            This product's numbers come from community data and haven't been checked against a government database.
            Compare them with the label if you can.
          </T>
        )}
      </Card>

      <Button label="Add to diary" onPress={save} disabled={!valid} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: { backgroundColor: Colors.brandSoft, borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  macros: { flexDirection: 'row', justifyContent: 'space-between' },
});
