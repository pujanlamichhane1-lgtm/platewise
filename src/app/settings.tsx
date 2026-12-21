/** Settings: account and sync, units, targets, account deletion, disclaimer. */

import { router } from 'expo-router';
import { Alert } from 'react-native';

import { TargetsEditor } from '@/components/targets-editor';
import { Button, Card, Screen, Segmented, T } from '@/components/ui';
import { isCloudConfigured } from '@/lib/supabase';
import { calculateTargets } from '@/lib/targets';
import { useApp, type SyncStatus } from '@/state/app-store';

const SYNC_TEXT: Record<SyncStatus, string> = {
  off: '',
  syncing: 'Saving to your account…',
  synced: 'Everything is saved to your account.',
  offline: "Couldn't reach the server. Your changes are safe on this phone and will upload when you're back online.",
};

export default function SettingsScreen() {
  const { profile, updateProfile, accountEmail, syncStatus, unsyncedCount, syncNow, signOut, deleteAccountAndData } = useApp();
  if (!profile) return null;

  const recalculate = () => updateProfile({ targets: calculateTargets(profile) });

  const confirmSignOut = () =>
    Alert.alert(
      'Sign out?',
      unsyncedCount > 0
        ? `${unsyncedCount} change(s) haven't been saved to your account yet and will be lost. Connect to the internet first to keep them.`
        : 'Your diary stays saved in your account. It will be removed from this phone until you sign in again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: async () => {
            await signOut();
            router.replace('/onboarding');
          },
        },
      ],
    );

  const confirmDelete = () =>
    Alert.alert(
      'Delete everything?',
      accountEmail
        ? 'This permanently deletes your account, profile and diary from Platewise and from this phone. It cannot be undone.'
        : 'This permanently deletes your profile and diary from this phone. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccountAndData();
              router.replace('/onboarding');
            } catch {
              Alert.alert('Something went wrong', 'Your account was not deleted. Check your internet connection and try again.');
            }
          },
        },
      ],
    );

  return (
    <Screen>
      <Card>
        <T variant="heading">Account</T>
        {!isCloudConfigured ? (
          <T variant="muted">Your diary is stored only on this phone. Accounts aren't switched on in this version of the app.</T>
        ) : accountEmail ? (
          <>
            <T>Signed in as {accountEmail}</T>
            <T variant="small">{SYNC_TEXT[syncStatus]}</T>
            {syncStatus === 'offline' ? <Button label="Try again" kind="secondary" onPress={syncNow} /> : null}
            <Button label="Sign out" kind="secondary" onPress={confirmSignOut} />
          </>
        ) : (
          <>
            <T variant="muted">
              Your diary is stored only on this phone. Sign in to back it up and use Platewise on more than one phone.
            </T>
            <Button label="Sign in or create an account" onPress={() => router.push('/sign-in')} />
          </>
        )}
      </Card>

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
        <Button label={accountEmail ? 'Delete my account and data' : 'Delete my data'} kind="danger" onPress={confirmDelete} />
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
