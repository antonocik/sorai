import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { PostDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PostCard } from '@/components/PostCard';
import { Avatar, Empty, Button } from '@/components/ui';
import { cn } from '@/components/cn';

export default function FeedScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [tab, setTab] = React.useState<'for-you' | 'following'>('for-you');
  const [posts, setPosts] = React.useState<PostDTO[]>([]);
  const [cursor, setCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);

  const load = React.useCallback(
    async (reset: boolean, activeTab: 'for-you' | 'following') => {
      if (reset) setLoading(true);
      else setLoadingMore(true);
      try {
        const page =
          activeTab === 'following'
            ? await api.getFollowingFeed(reset ? undefined : cursor ?? undefined)
            : await api.getForYou(reset ? undefined : cursor ?? undefined);
        setPosts((current) => (reset ? page.items : [...current, ...page.items]));
        setCursor(page.nextCursor);
      } catch {
        if (reset) setPosts([]);
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [cursor],
  );

  React.useEffect(() => {
    setPosts([]);
    setCursor(null);
    void load(true, tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const header = (
    <View>
      <View className="flex-row items-center justify-between px-4 py-3">
        <Text className="text-2xl font-extrabold text-foreground">
          Sorai<Text className="text-primary">.</Text>
        </Text>
        <View className="flex-row items-center gap-1">
          <Pressable onPress={() => router.push('/notifications')} className="p-2">
            <Ionicons name="notifications-outline" size={21} color="#f6f5f3" />
          </Pressable>
          <Pressable onPress={() => router.push('/wallet')} className="p-2">
            <Ionicons name="wallet-outline" size={21} color="#f6f5f3" />
          </Pressable>
          <Pressable onPress={() => router.push('/compose')} className="p-2">
            <Ionicons name="add-circle" size={24} color="#f97316" />
          </Pressable>
        </View>
      </View>

      <View className="flex-row border-b border-border px-4">
        {[
          { key: 'for-you', label: 'Untuk Anda' },
          { key: 'following', label: 'Mengikuti' },
        ].map((item) => (
          <Pressable
            key={item.key}
            onPress={() => setTab(item.key as 'for-you' | 'following')}
            className="mr-6 py-3"
          >
            <Text
              className={cn(
                'text-sm font-bold',
                tab === item.key ? 'text-foreground' : 'text-muted',
              )}
            >
              {item.label}
            </Text>
            {tab === item.key ? (
              <View className="mt-1.5 h-0.5 rounded-full bg-primary" />
            ) : null}
          </Pressable>
        ))}
      </View>

      <Pressable
        onPress={() => router.push('/compose')}
        className="flex-row items-center gap-3 border-b border-border px-4 py-3"
      >
        <Avatar uri={user?.avatarUrl} name={user?.displayName ?? 'Tamu'} size={38} />
        <Text className="flex-1 text-sm text-muted">
          {user ? 'Apa yang sedang terjadi?' : 'Masuk untuk mulai memposting'}
        </Text>
        <Ionicons name="image-outline" size={20} color="#38bdf8" />
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#07070a' }} edges={['top']}>
      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            onUpdate={(updated) =>
              setPosts((current) => current.map((post) => (post.id === item.id ? updated : post)))
            }
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor="#f97316"
            onRefresh={() => {
              setRefreshing(true);
              void load(true, tab);
            }}
          />
        }
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (cursor && !loading && !loadingMore) void load(false, tab);
        }}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color="#f97316" style={{ marginTop: 40 }} />
          ) : !user && tab === 'following' ? (
            <View className="px-6 py-10">
              <Empty
                icon="people-outline"
                title="Masuk untuk melihat feed Mengikuti"
                description="Feed ini menampilkan postingan dari akun yang kamu ikuti."
              />
              <Button label="Masuk" onPress={() => router.push('/login')} />
            </View>
          ) : (
            <Empty title="Belum ada postingan" description="Coba tarik untuk menyegarkan." />
          )
        }
        ListFooterComponent={
          loadingMore ? <ActivityIndicator color="#f97316" style={{ marginVertical: 20 }} /> : undefined
        }
      />
    </SafeAreaView>
  );
}
