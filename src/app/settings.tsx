/** Settings: units, targets, data and account deletion, disclaimer. */

import { router } from 'expo-router';
import { Alert } from 'react-native';

import { TargetsEditor } from '@/components/targets-editor';
import { Button, Card, Screen, Segmented, T } from '@/components/ui';
import { calculateTargets } from '@/lib/targets';
import { deleteCloudAccount, isCloudConfigured } from '@/lib/supabase';
import { useApp } from '@/state/app-store';

export default function SettingsScreen() {
  const { profile, updateProfile, deleteAllLocalData } = useApp();
  if (!profile) return null;

  const recalculate = () => updateProfile({ targets: calculateTargets(profile) });

  const confirmDelete = () =>
    Alert.alert(
      'Delete everything?',
      'This permanently deletes your profile, diary and account. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCloudAccount();
              await deleteAllLocalData();
              router.replace('/onboarding');
            } catch {
              Alert.alert('Something went wrong', 'Your account was not deleted. Please try again.');
            }
          },
        },
      ],
    );

  return (
    <Screen>
      <Card>
        <T variant="heading">Energy unit</T>
        <Segmented
          value={profile.energyUnit}
          onChange={(energyUnit) => updateProfile({ energyUnit })}
          options={[
            { value: 'kcal', label: 'Calories (kcal)' },
            { value: 'kJ', label: 'Kilojoules (kJ)' },
          ]}
        />
        <T variant="small">Your history is stored in one unit, so switching never changes your numbers.</T>
      </Card>

      <Card>
        {/* key forces the editor to reset its text when the unit or targets are recalculated */}
        <TargetsEditor
          key={`${profile.energyUnit}-${profile.targets.energyKj}`}
          unit={profile.energyUnit}
          targets={profile.targets}
          onChange={(targets) => updateProfile({ targets })}
        />
        <Button label="Recalculate from my answers" kind="secondary" onPress={recalculate} />
      </Card>

      <Card>
        <T variant="heading">Your data</T>
        <T variant="muted">
          {isCloudConfigured
            ? 'Cloud sync is set up.'
            : 'Your diary is stored only on this phone. Cloud sync and sign-in arrive in the next stage.'}
        </T>
        <Button label="Delete my account and data" kind="danger" onPress={confirmDelete} />
      </Card>

      <Card>
        <T variant="heading">About Platewise</T>
        <T variant="small">
          Platewise gives general nutrition information. It is not medical advice and is not a medical device. Food data
          from USDA FoodData Central, Open Food Facts (openfoodfacts.org, ODbL) and, where available, the Australian Food
          Composition Database (FSANZ, CC BY-SA 3.0 AU).
        </T>
      </Card>
    </Screen>
  );
}
