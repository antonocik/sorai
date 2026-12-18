import * as React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { Button, Input, Screen } from '@/components/ui';

const DEMO = [
  { label: 'Kreator', email: 'rina@sorai.dev' },
  { label: 'Filmmaker', email: 'bagas@sorai.dev' },
  { label: 'Penonton', email: 'andi@sorai.dev' },
  { label: 'Admin', email: 'admin@sorai.dev' },
];

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const [identifier, setIdentifier] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      await login(identifier.trim(), password);
      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert('Gagal masuk', error instanceof Error ? error.message : 'Periksa kredensial');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen padded>
      <Text className="mt-6 text-3xl font-extrabold text-foreground">
        Sorai<Text className="text-primary">.</Text>
      </Text>
      <Text className="mt-1 text-sm text-muted">
        Satu ruang untuk mikroblog, video, live, dan DM.
      </Text>

      <View className="mt-6 gap-3">
        <Input
          placeholder="Email atau username"
          autoCapitalize="none"
          keyboardType="email-address"
          value={identifier}
          onChangeText={setIdentifier}
        />
        <Input
          placeholder="Password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        <Button label="Masuk" size="lg" loading={loading} onPress={() => void submit()} />
      </View>

      <Text className="mb-2 mt-6 text-xs font-bold uppercase text-muted">Akun demo</Text>
      <View className="flex-row flex-wrap gap-2">
        {DEMO.map((account) => (
          <Pressable
            key={account.email}
            onPress={() => {
              setIdentifier(account.email);
              setPassword('Password123!');
            }}
            className="rounded-xl border border-border px-3 py-2"
          >
            <Text className="text-xs font-semibold text-foreground">{account.label}</Text>
            <Text className="text-[10px] text-muted">{account.email}</Text>
          </Pressable>
        ))}
      </View>
      <Text className="mt-2 text-[11px] text-muted">Password demo: Password123!</Text>

      <Pressable onPress={() => router.push('/register')} className="mt-6">
        <Text className="text-center text-sm text-muted">
          Belum punya akun? <Text className="font-bold text-primary">Daftar</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}
