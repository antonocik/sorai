import * as React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { Button, Input, Screen } from '@/components/ui';

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const [displayName, setDisplayName] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      await register({ displayName, username, email, password });
      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert('Gagal mendaftar', error instanceof Error ? error.message : 'Coba lagi');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen padded>
      <Text className="mt-4 text-2xl font-extrabold text-foreground">Buat akun</Text>
      <Text className="mt-1 text-sm text-muted">
        Mulai posting, menonton live, dan mendukung kreator.
      </Text>
      <View className="mt-5 gap-3">
        <Input placeholder="Nama tampilan" value={displayName} onChangeText={setDisplayName} />
        <Input
          placeholder="Username (huruf kecil, angka, _)"
          autoCapitalize="none"
          value={username}
          onChangeText={(value) => setUsername(value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
        />
        <Input
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />
        <Input
          placeholder="Password (min. 8 karakter)"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        <Button label="Daftar" size="lg" loading={loading} onPress={() => void submit()} />
      </View>
      <Pressable onPress={() => router.back()} className="mt-6">
        <Text className="text-center text-sm text-muted">
          Sudah punya akun? <Text className="font-bold text-primary">Masuk</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}
