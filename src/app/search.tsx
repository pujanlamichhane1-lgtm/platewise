/** Food search: the starter food list, plus barcode scanning or typing. */

import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Field, QualityBadge, Screen, T } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { formatEnergy } from '@/lib/energy';
import { lookupBarcode, searchStarterFoods, type Food } from '@/lib/foods';
import { useApp } from '@/state/app-store';

export default function SearchScreen() {
  const { profile, setPendingFood } = useApp();
  const [query, setQuery] = useState('');
  const [barcode, setBarcode] = useState('');
  const [looking, setLooking] = useState(false);

  const results = searchStarterFoods(query);
  const unit = profile?.energyUnit ?? 'kcal';

  const pick = (food: Food) => {
    setPendingFood(food);
    router.push('/add-food');
  };

  const findBarcode = async () => {
    setLooking(true);
    const result = await lookupBarcode(barcode);
    setLooking(false);
    if (result.status === 'found') pick(result.food);
    else if (result.status === 'invalid') Alert.alert('That barcode doesn\'t look right', 'Check the numbers under the barcode and try again.');
    else if (result.status === 'not_found') Alert.alert('Product not found', 'We couldn\'t find nutrition data for this product yet. Adding products from the label is coming soon.');
    else Alert.alert('Couldn\'t look that up', 'Check your internet connection and try again.');
  };

  return (
    <Screen>
      <Card>
        <T variant="heading">Scan a packaged food</T>
        <Button label="Open barcode scanner" onPress={() => router.push('/scan')} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.sm }}>
          <Field label="Or type the barcode number" keyboardType="number-pad" value={barcode} onChangeText={setBarcode} placeholder="The numbers under the barcode" />
        </View>
        {looking ? <ActivityIndicator color={Colors.brand} /> : <Button label="Look up barcode" kind="secondary" onPress={findBarcode} disabled={barcode.length < 8} />}
      </Card>

      <Field label="Search foods" value={query} onChangeText={setQuery} placeholder="e.g. banana, oats, chicken" autoCorrect={false} />

      {results.length === 0 ? (
        <T variant="muted">No matches in the starter list. The full food database comes in the next stage.</T>
      ) : (
        <Card style={{ paddingVertical: Spacing.xs }}>
          {results.map((food, i) => (
            <Pressable key={food.id} onPress={() => pick(food)} style={[styles.row, i > 0 && styles.divider]}>
              <View style={{ flex: 1, gap: 2 }}>
                <T>{food.name}</T>
                <T variant="small">per 100 g · {formatEnergy(food.per100g.energyKj, unit)}</T>
              </View>
              <QualityBadge quality={food.verified ? 'verified' : 'estimated'} />
            </Pressable>
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm + 2 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
});
