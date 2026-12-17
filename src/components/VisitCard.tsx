import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';
import type { SyncStatus, Visit } from '../types';
import { attemptLabel, formatVisitTime, outcomeLabel, statusLabel } from '../visit';

const STATUS_COLOR: Record<SyncStatus, { background: string; text: string }> = {
  pending: { background: colors.pendingBg, text: colors.pendingInk },
  syncing: { background: colors.syncingBg, text: colors.syncingInk },
  synced: { background: colors.syncedBg, text: colors.syncedInk },
  failed: { background: colors.failedBg, text: colors.failedInk },
};

type VisitCardProps = {
  visit: Visit;
  online: boolean;
  onRetry: (id: string) => void;
};

export function VisitCard({ visit, online, onRetry }: VisitCardProps) {
  const palette = STATUS_COLOR[visit.syncStatus];
  const showRetry = visit.syncStatus === 'failed';

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Text style={styles.shop} numberOfLines={2}>
          {visit.shopName}
        </Text>
        <Text
          style={[styles.badge, { backgroundColor: palette.background, color: palette.text }]}
          accessibilityLabel={`Sync status: ${statusLabel(visit.syncStatus)}`}
        >
          {statusLabel(visit.syncStatus)}
        </Text>
      </View>
      <Text style={styles.meta}>
        {outcomeLabel(visit.outcome)} · {formatVisitTime(visit.createdAt)}
      </Text>
      {visit.note.length > 0 ? <Text style={styles.note}>{visit.note}</Text> : null}
      {visit.photoUri ? (
        <Image source={{ uri: visit.photoUri }} style={styles.photo} accessibilityLabel="Shop front" />
      ) : null}
      {visit.syncStatus === 'failed' && visit.lastError ? (
        <Text style={styles.error}>{visit.lastError}</Text>
      ) : null}
      {visit.attempts > 0 && visit.syncStatus !== 'synced' ? (
        <Text style={styles.attempts}>{attemptLabel(visit.attempts)}</Text>
      ) : null}
      {showRetry ? (
        <Pressable
          accessibilityRole="button"
          disabled={!online}
          onPress={() => onRetry(visit.id)}
          style={({ pressed }) => [
            styles.retry,
            !online ? styles.retryDisabled : null,
            pressed && online ? styles.pressed : null,
          ]}
        >
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  shop: {
    flex: 1,
    color: colors.ink,
    fontSize: 18,
    fontWeight: '700',
  },
  badge: {
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '700',
  },
  meta: {
    color: colors.muted,
    fontSize: 14,
  },
  note: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 21,
  },
  photo: {
    width: 88,
    height: 88,
    borderRadius: 10,
    backgroundColor: colors.line,
  },
  error: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  attempts: {
    color: colors.muted,
    fontSize: 13,
  },
  retry: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.failedInk,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryDisabled: {
    opacity: 0.45,
  },
  retryText: {
    color: colors.failedInk,
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.75,
  },
});
