import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { VisitsProvider } from '../VisitsProvider';
import { colors } from '../theme';

export default function RootLayout() {
  return (
    <VisitsProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.ink },
          headerTintColor: colors.background,
          headerTitleStyle: { fontWeight: '600' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: "Today's visits" }} />
        <Stack.Screen name="log" options={{ title: 'Log a visit' }} />
      </Stack>
    </VisitsProvider>
  );
}
