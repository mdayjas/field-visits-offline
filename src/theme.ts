import { StyleSheet } from 'react-native';

export const contentWidth = 520;

export const colors = {
  background: '#f3f0e8',
  paper: '#fffdf8',
  ink: '#1c1915',
  muted: '#5f584f',
  line: '#e3dcd0',
  accent: '#0f6e56',
  onAccent: '#f4f1ea',
  pendingBg: '#f6e7c1',
  pendingInk: '#6d4a00',
  syncingBg: '#d7e6f8',
  syncingInk: '#1a4f86',
  syncedBg: '#d5f0e4',
  syncedInk: '#0d5a46',
  failedBg: '#f8d8d4',
  failedInk: '#8d2e28',
  danger: '#8d2e28',
};

export const shared = StyleSheet.create({
  screen: {
    flex: 1,
    width: '100%',
    maxWidth: contentWidth,
    alignSelf: 'center',
    backgroundColor: colors.background,
  },
  primaryButton: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: colors.onAccent,
    fontSize: 17,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.45,
  },
});
