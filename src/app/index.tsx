import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { VisitCard } from '../components/VisitCard';
import { colors, contentWidth, shared } from '../theme';
import { useVisits } from '../VisitsProvider';
import { formatToday, olderUnsyncedCount, todaysVisits, unsyncedCount } from '../visit';

function connectionLabel(deviceOnline: boolean | null, simulateOffline: boolean): string {
  if (simulateOffline) return 'Offline (demo)';
  if (deviceOnline === null) return 'Checking connection';
  if (deviceOnline) return 'Online';
  return 'Offline';
}

function waitingLabel(count: number): string {
  if (count === 1) return '1 not synced';
  return `${count} not synced`;
}

function olderLabel(count: number): string {
  if (count === 1) return '1 visit from another day is still saved and will sync too.';
  return `${count} visits from another day are still saved and will sync too.`;
}

export default function TodayScreen() {
  const {
    ready,
    loadError,
    saveError,
    visits,
    deviceOnline,
    simulateOffline,
    setSimulateOffline,
    online,
    syncing,
    syncNow,
    retryVisit,
    reload,
  } = useVisits();
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(() => new Date());

  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
    }, []),
  );

  if (!ready && !loadError) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={styles.centeredText}>Loading today's visits…</Text>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>Couldn't load saved visits</Text>
        <Text style={styles.centeredText}>{loadError}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void reload();
          }}
          style={({ pressed }) => [shared.primaryButton, styles.retryLoad, pressed ? shared.pressed : null]}
        >
          <Text style={shared.primaryButtonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const today = todaysVisits(visits, now);
  const waiting = unsyncedCount(visits);
  const olderWaiting = olderUnsyncedCount(visits, now);
  const dotColor =
    deviceOnline === null && !simulateOffline ? colors.muted : online ? colors.accent : colors.danger;

  return (
    <View style={shared.screen}>
      <View style={styles.statusCard}>
        <Text style={styles.date}>{formatToday(now)}</Text>
        <View style={styles.statusRow}>
          <View style={[styles.dot, { backgroundColor: dotColor }]} />
          <Text style={styles.statusText}>{connectionLabel(deviceOnline, simulateOffline)}</Text>
          <Text style={styles.waiting}>{waitingLabel(waiting)}</Text>
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Pretend there is no signal</Text>
          <Switch
            value={simulateOffline}
            onValueChange={setSimulateOffline}
            accessibilityLabel="Pretend there is no signal"
            trackColor={{ false: colors.line, true: colors.accent }}
            thumbColor={colors.paper}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={!online || syncing}
          onPress={syncNow}
          style={({ pressed }) => [
            styles.syncButton,
            !online || syncing ? shared.disabled : null,
            pressed && online && !syncing ? shared.pressed : null,
          ]}
        >
          <Text style={styles.syncButtonText}>{syncing ? 'Syncing…' : 'Sync now'}</Text>
        </Pressable>
        {!online && waiting > 0 ? (
          <Text style={styles.hint}>Sync starts again when there is a signal.</Text>
        ) : null}
        {online && waiting === 0 ? (
          <Text style={styles.hint}>Everything saved on this phone is synced.</Text>
        ) : null}
        {olderWaiting > 0 ? <Text style={styles.hint}>{olderLabel(olderWaiting)}</Text> : null}
        {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}
      </View>

      <FlatList
        data={today}
        keyExtractor={(visit) => visit.id}
        contentContainerStyle={today.length === 0 ? styles.emptyList : styles.list}
        ItemSeparatorComponent={ListGap}
        refreshControl={
          <RefreshControl
            refreshing={syncing}
            onRefresh={syncNow}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No visits logged today</Text>
            <Text style={styles.centeredText}>
              When you log a shop, it stays on this phone until it syncs.
            </Text>
          </View>
        }
        renderItem={({ item }) => <VisitCard visit={item} online={online} onRetry={retryVisit} />}
      />

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/log')}
          style={({ pressed }) => [shared.primaryButton, pressed ? shared.pressed : null]}
        >
          <Text style={shared.primaryButtonText}>Log a visit</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    width: '100%',
    maxWidth: contentWidth,
    alignSelf: 'center',
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  centeredText: {
    color: colors.muted,
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 22,
  },
  errorTitle: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  retryLoad: {
    alignSelf: 'stretch',
    marginTop: 8,
  },
  statusCard: {
    margin: 16,
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 10,
  },
  date: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '600',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusText: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '700',
  },
  waiting: {
    marginLeft: 'auto',
    color: colors.muted,
    fontSize: 15,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchLabel: {
    flex: 1,
    color: colors.ink,
    fontSize: 16,
  },
  syncButton: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncButtonText: {
    color: colors.background,
    fontSize: 16,
    fontWeight: '700',
  },
  hint: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  saveError: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  gap: {
    height: 10,
  },
  emptyList: {
    flexGrow: 1,
    paddingHorizontal: 16,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  emptyTitle: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    backgroundColor: colors.background,
  },
});

function ListGap() {
  return <View style={styles.gap} />;
}
