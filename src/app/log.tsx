import { useRef, useState } from 'react';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { colors, shared } from '../theme';
import { OUTCOMES, type Outcome } from '../types';
import { useVisits } from '../VisitsProvider';
import { draftErrors } from '../visit';

export default function LogVisitScreen() {
  const { addVisit } = useVisits();
  const [shopName, setShopName] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [note, setNote] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savingRef = useRef(false);

  const errors = tried ? draftErrors({ shopName, outcome, note, photoUri }) : { shopName: null, outcome: null };

  async function attachPhoto(source: 'camera' | 'library') {
    setPhotoError(null);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setPhotoError('Camera permission is needed to photograph the shop.');
          return;
        }
        const result = await ImagePicker.launchCameraAsync({ quality: 0.5 });
        if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.5,
      });
      if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Could not attach a photo.');
    }
  }

  async function onSave() {
    if (savingRef.current) return;
    setTried(true);
    setSaveError(null);
    const problem = draftErrors({ shopName, outcome, note, photoUri });
    if (problem.shopName || problem.outcome) return;

    savingRef.current = true;
    setSaving(true);
    try {
      await addVisit({ shopName, outcome, note, photoUri });
      router.back();
    } catch (error) {
      savingRef.current = false;
      setSaving(false);
      setSaveError(error instanceof Error ? error.message : 'Could not save the visit.');
    }
  }

  return (
    <KeyboardAvoidingView
      style={shared.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.label}>Shop name</Text>
        <TextInput
          value={shopName}
          onChangeText={setShopName}
          placeholder="Ravi General Store"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Shop name"
          maxLength={80}
          style={[styles.input, errors.shopName ? styles.inputError : null]}
        />
        {errors.shopName ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {errors.shopName}
          </Text>
        ) : null}

        <Text style={styles.label}>Outcome</Text>
        <View style={styles.outcomes}>
          {OUTCOMES.map((item) => {
            const selected = outcome === item.value;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setOutcome(item.value)}
                style={[styles.outcome, selected ? styles.outcomeSelected : null]}
              >
                <Text style={[styles.outcomeText, selected ? styles.outcomeTextSelected : null]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {errors.outcome ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {errors.outcome}
          </Text>
        ) : null}

        <Text style={styles.label}>Note</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Optional"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Note"
          maxLength={280}
          multiline
          style={[styles.input, styles.note]}
        />

        <Text style={styles.label}>Shop front</Text>
        <Text style={styles.help}>Optional. The photo stays on this phone.</Text>
        <View style={styles.photoActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void attachPhoto('camera');
            }}
            style={({ pressed }) => [styles.secondary, pressed ? shared.pressed : null]}
          >
            <Text style={styles.secondaryText}>Take photo</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void attachPhoto('library');
            }}
            style={({ pressed }) => [styles.secondary, pressed ? shared.pressed : null]}
          >
            <Text style={styles.secondaryText}>Choose photo</Text>
          </Pressable>
        </View>
        {photoUri ? (
          <View style={styles.previewRow}>
            <Image source={{ uri: photoUri }} style={styles.preview} accessibilityLabel="Selected shop front" />
            <Pressable accessibilityRole="button" onPress={() => setPhotoUri(null)}>
              <Text style={styles.remove}>Remove photo</Text>
            </Pressable>
          </View>
        ) : null}
        {photoError ? <Text style={styles.error}>{photoError}</Text> : null}
        {saveError ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {saveError}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => {
            void onSave();
          }}
          style={({ pressed }) => [
            shared.primaryButton,
            styles.save,
            saving ? shared.disabled : null,
            pressed && !saving ? shared.pressed : null,
          ]}
        >
          <Text style={shared.primaryButtonText}>{saving ? 'Saving…' : 'Save visit'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 8,
    paddingBottom: 32,
  },
  label: {
    marginTop: 8,
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  help: {
    color: colors.muted,
    fontSize: 14,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.paper,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.ink,
  },
  inputError: {
    borderColor: colors.danger,
  },
  note: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  outcomes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  outcome: {
    width: '48%',
    flexGrow: 1,
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  outcomeSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.syncedBg,
  },
  outcomeText: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  outcomeTextSelected: {
    color: colors.syncedInk,
  },
  error: {
    color: colors.danger,
    fontSize: 14,
  },
  photoActions: {
    flexDirection: 'row',
    gap: 8,
  },
  secondary: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
  },
  secondaryText: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  preview: {
    width: 96,
    height: 96,
    borderRadius: 10,
    backgroundColor: colors.line,
  },
  remove: {
    color: colors.danger,
    fontSize: 15,
    fontWeight: '700',
  },
  save: {
    marginTop: 16,
  },
});
