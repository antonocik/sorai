import * as React from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { PostDTO, TierDTO, UserDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PostCard } from '@/components/PostCard';
import { Avatar, Button, Card, Empty, Screen, formatRupiah } from '@/components/ui';

export default function UserProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const router = useRouter();
  const { user: viewer } = useAuth();
  const [profile, setProfile] = React.useState<UserDTO | null>(null);
  const [posts, setPosts] = React.useState<PostDTO[]>([]);
  const [tiers, setTiers] = React.useState<TierDTO[]>([]);
  const [following, setFollowing] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    if (!username) return;
    setLoading(true);
    try {
      const [userData, feed, tierList] = await Promise.all([
        api.getUser(username),
        api.getUserPosts(username),
        api.getCreatorTiers(username).catch(() => []),
      ]);
      setProfile(userData);
      setPosts(feed.items);
      setTiers(tierList);
      setFollowing(Boolean(userData.isFollowing));
    } catch (error) {
      Alert.alert('Gagal', error instanceof Error ? error.message : 'Profil tidak ditemukan');
    } finally {
      setLoading(false);
    }
  }, [username]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color="#f97316" />
      </View>
    );
  }

  if (!profile) return <Empty title="Profil tidak ditemukan" />;

  const isSelf = viewer?.id === profile.id;

  return (
    <Screen padded>
      <View className="-mx-4 h-32 bg-primary/20">
        {profile.bannerUrl ? (
          <Image source={{ uri: profile.bannerUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : null}
      </View>
      <View className="-mt-9 flex-row items-end justify-between">
        <Avatar uri={profile.avatarUrl} name={profile.displayName} size={72} ring />
        {isSelf ? (
          <Button label="Kelola" size="sm" variant="outline" onPress={() => router.push('/studio')} />
        ) : (
          <View className="flex-row gap-2">
            <Button
              label={following ? 'Diikuti' : 'Ikuti'}
              size="sm"
              variant={following ? 'secondary' : 'primary'}
              onPress={async () => {
                if (!viewer) {
                  Alert.alert('Masuk dulu', 'Kamu perlu masuk untuk mengikuti.');
                  return;
                }
                try {
                  const result = following
                    ? await api.unfollow(profile.id)
                    : await api.follow(profile.id);
                  setFollowing(result.following);
                  setProfile({ ...profile, followerCount: result.followerCount });
                } catch (error) {
                  Alert.alert('Gagal', error instanceof Error ? error.message : 'Coba lagi');
                }
              }}
            />
            <Pressable
              onPress={async () => {
                if (!viewer) {
                  Alert.alert('Masuk dulu', 'Kamu perlu masuk untuk mengirim pesan.');
                  return;
                }
                try {
                  const conversation = await api.createConversation(profile.id);
                  router.push(`/chat/${conversation.id}`);
                } catch (error) {
                  Alert.alert('Gagal', error instanceof Error ? error.message : 'Coba lagi');
                }
              }}
              className="rounded-full border border-border px-3 py-2"
            >
              <Ionicons name="chatbubble-outline" size={15} color="#f6f5f3" />
            </Pressable>
          </View>
        )}
      </View>

      <Text className="mt-2 text-xl font-extrabold text-foreground">{profile.displayName}</Text>
      <Text className="text-sm text-muted">@{profile.username}</Text>
      {profile.bio ? <Text className="mt-1 text-sm text-muted">{profile.bio}</Text> : null}
      <View className="mt-2 flex-row gap-4">
        <Text className="text-sm text-muted">
          <Text className="font-bold text-foreground">{profile.postCount}</Text> Postingan
        </Text>
        <Text className="text-sm text-muted">
          <Text className="font-bold text-foreground">{profile.followerCount}</Text> Pengikut
        </Text>
        <Text className="text-sm text-muted">
          <Text className="font-bold text-foreground">{profile.followingCount}</Text> Mengikuti
        </Text>
      </View>

      {tiers.length > 0 ? (
        <View className="mt-4 gap-2">
          <Text className="text-sm font-bold text-foreground">Langganan eksklusif</Text>
          {tiers.map((tier) => (
            <Card key={tier.id} className="border-amber-500/25 bg-amber-500/5">
              <View className="flex-row items-start justify-between">
                <View className="flex-1">
                  <Text className="text-sm font-bold text-foreground">
                    {tier.name} · {formatRupiah(tier.priceAmount)}/bln
                  </Text>
                  <Text className="text-[11px] text-muted">{tier.description}</Text>
                </View>
                <Button
                  label={tier.isSubscribed ? 'Aktif' : 'Langganan'}
                  size="sm"
                  disabled={isSelf || tier.isSubscribed}
                  onPress={async () => {
                    if (!viewer) {
                      Alert.alert('Masuk dulu', 'Kamu perlu masuk untuk berlangganan.');
                      return;
                    }
                    try {
                      await api.subscribe(tier.id);
                      Alert.alert('Berhasil', `Langganan ${tier.name} aktif.`);
                      void load();
                    } catch (error) {
                      Alert.alert('Gagal', error instanceof Error ? error.message : 'Coba lagi');
                    }
                  }}
                />
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      <Text className="mb-2 mt-5 text-sm font-bold text-foreground">Postingan</Text>
      {posts.length === 0 ? (
        <Empty title="Belum ada postingan" />
      ) : (
        <View className="-mx-4">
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
      )}
    </Screen>
  );
}
