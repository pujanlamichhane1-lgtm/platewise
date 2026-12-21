/** Camera barcode scanner. Works in Expo Go. */

import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { Button, Screen, T } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { lookupBarcode } from '@/lib/foods';
import { useApp } from '@/state/app-store';

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const { setPendingFood } = useApp();
  const [busy, setBusy] = useState(false);
  // The camera fires many times per second; this stops duplicate lookups.
  const handling = useRef(false);

  if (!permission) return <Screen><ActivityIndicator color={Colors.brand} /></Screen>;

  if (!permission.granted) {
    return (
      <Screen>
        <T variant="heading">Camera access</T>
        <T variant="muted">Platewise needs your camera to read barcodes. Photos are not saved or uploaded.</T>
        <Button label="Allow camera" onPress={requestPermission} />
      </Screen>
    );
  }

  const onScanned = async ({ data }: BarcodeScanningResult) => {
    if (handling.current) return;
    handling.current = true;
    setBusy(true);
    const result = await lookupBarcode(data);
    setBusy(false);

    if (result.status === 'found') {
      setPendingFood(result.food);
      router.replace('/add-food');
      return;
    }
    const message =
      result.status === 'not_found'
        ? "We don't have nutrition data for this product yet. Adding it from the label is coming soon."
        : result.status === 'invalid'
          ? "That code isn't a food barcode."
          : 'Check your internet connection and try again.';
    Alert.alert('No match', message, [{ text: 'Scan again', onPress: () => (handling.current = false) }]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={busy ? undefined : onScanned}
      />
      <View style={styles.overlay} pointerEvents="none">
        <View style={styles.frame} />
        <T style={styles.hint}>{busy ? 'Looking up…' : 'Point at the barcode on the pack'}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
  frame: { width: 260, height: 150, borderWidth: 3, borderColor: '#fff', borderRadius: 16 },
  hint: { color: '#fff', fontWeight: '600' },
});
