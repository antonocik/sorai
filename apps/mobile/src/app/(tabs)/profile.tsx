import * as React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { PostDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PostCard } from '@/components/PostCard';
import { Avatar, Button, Empty, Screen, Spinner, formatRupiah } from '@/components/ui';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser, logout } = useAuth();
  const [posts, setPosts] = React.useState<PostDTO[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!user) return;
    setLoading(true);
    void api
      .getUserPosts(user.username)
      .then((page) => setPosts(page.items))
      .catch(() => setPosts([]))
      .finally(() => setLoading(false));
  }, [user]);

  if (authLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#07070a' }} edges={['top']}>
        <Spinner label="Memuat profil..." />
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#07070a' }} edges={['top']}>
        <View className="px-6 py-16">
          <Empty
            icon="person-circle-outline"
            title="Selamat datang di Sorai"
            description="Masuk untuk memposting, mengirim hadiah, dan mengelola studio kreatormu."
          />
          <View className="gap-2">
            <Button label="Masuk" onPress={() => router.push('/login')} />
            <Button
              label="Daftar gratis"
              variant="outline"
              onPress={() => router.push('/register')}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const menu = [
    { label: 'Studio Kreator', icon: 'sparkles-outline' as const, href: '/studio' },
    { label: 'Dompet & Penghasilan', icon: 'wallet-outline' as const, href: '/wallet' },
    { label: 'Notifikasi', icon: 'notifications-outline' as const, href: '/notifications' },
  ];

  return (
    <Screen>
      <Text className="px-4 py-3 text-2xl font-extrabold text-foreground">Profil</Text>
      <View className="px-4">
        <View className="h-28 overflow-hidden rounded-2xl bg-primary/20">
          {user.bannerUrl ? (
            <Image source={{ uri: user.bannerUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
          ) : null}
        </View>
        <View className="-mt-9 flex-row items-end justify-between px-1">
          <Avatar uri={user.avatarUrl} name={user.displayName} size={72} ring />
          <Button
            label="Buat Karya"
            size="sm"
            icon="add"
            onPress={() => router.push('/compose')}
          />
        </View>
        <View className="mt-2">
          <Text className="text-xl font-extrabold text-foreground">{user.displayName}</Text>
          <Text className="text-sm text-muted">@{user.username}</Text>
          {user.bio ? <Text className="mt-1 text-sm text-muted">{user.bio}</Text> : null}
          <View className="mt-2 flex-row gap-4">
            <Text className="text-sm text-muted">
              <Text className="font-bold text-foreground">{user.postCount}</Text> Postingan
            </Text>
            <Text className="text-sm text-muted">
              <Text className="font-bold text-foreground">{user.followerCount}</Text> Pengikut
            </Text>
            <Text className="text-sm text-muted">
              <Text className="font-bold text-foreground">{user.followingCount}</Text> Mengikuti
            </Text>
          </View>
          {user.totalEarnings !== '0' ? (
            <Text className="mt-1 text-xs text-amber-400">
              Pendapatan: {formatRupiah(user.totalEarnings)}
            </Text>
          ) : null}
        </View>

        <View className="mt-4 gap-2">
          {menu.map((item) => (
            <Pressable
              key={item.href}
              onPress={() => router.push(item.href as never)}
              className="flex-row items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3"
            >
              <Ionicons name={item.icon} size={18} color="#f97316" />
              <Text className="flex-1 text-sm font-semibold text-foreground">{item.label}</Text>
              <Ionicons name="chevron-forward" size={16} color="#9b9aa3" />
            </Pressable>
          ))}
          <Pressable
            onPress={async () => {
              try {
                await refreshUser();
              } catch {
                // ignore
              }
            }}
            className="flex-row items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3"
          >
            <Ionicons name="refresh" size={18} color="#9b9aa3" />
            <Text className="flex-1 text-sm font-semibold text-foreground">Segarkan profil</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              Alert.alert('Keluar', 'Yakin ingin keluar dari Sorai?', [
                { text: 'Batal', style: 'cancel' },
                { text: 'Keluar', style: 'destructive', onPress: () => void logout() },
              ])
            }
            className="flex-row items-center gap-3 rounded-xl border border-live/30 bg-live/10 px-4 py-3"
          >
            <Ionicons name="log-out-outline" size={18} color="#ef4444" />
            <Text className="flex-1 text-sm font-semibold text-live">Keluar</Text>
          </Pressable>
        </View>

        <Text className="mb-2 mt-5 text-sm font-bold text-foreground">Postingan saya</Text>
      </View>

      {loading ? (
        <Spinner />
      ) : posts.length === 0 ? (
        <Empty title="Belum ada postingan" description="Mulai dengan tombol Buat Karya." />
      ) : (
        <PostCardList posts={posts} setPosts={setPosts} />
      )}
    </Screen>
  );
}

const PostCardList = ({
  posts,
  setPosts,
}: {
  posts: PostDTO[];
  setPosts: React.Dispatch<React.SetStateAction<PostDTO[]>>;
}) => (
  <View>
    {posts.map((post) => (
      <PostCard
        key={post.id}
        post={post}
        onUpdate={(updated) =>
          setPosts((current) => current.map((item) => (item.id === post.id ? updated : item)))
        }
      />
    ))}
  </View>
);
