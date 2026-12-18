import '../../global.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider } from '@/lib/auth';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#07070a' }}>
      <AuthProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: '#07070a' },
            headerTintColor: '#f6f5f3',
            headerTitleStyle: { fontWeight: '800' },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: '#07070a' },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ title: 'Masuk' }} />
          <Stack.Screen name="register" options={{ title: 'Daftar' }} />
          <Stack.Screen name="compose" options={{ title: 'Buat Karya', presentation: 'modal' }} />
          <Stack.Screen name="post/[id]" options={{ title: 'Postingan' }} />
          <Stack.Screen name="user/[username]" options={{ title: 'Profil' }} />
          <Stack.Screen name="live/[id]" options={{ title: 'Live' }} />
          <Stack.Screen name="chat/[id]" options={{ title: 'Pesan' }} />
          <Stack.Screen name="wallet" options={{ title: 'Dompet' }} />
          <Stack.Screen name="studio" options={{ title: 'Studio Kreator' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifikasi' }} />
        </Stack>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
