import * as React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { SearchResponse, TrendingHashtag } from '@sorai/shared';
import { api } from '@/lib/api';
import { PostCard } from '@/components/PostCard';
import { Avatar, Card, Empty, Input, Screen } from '@/components/ui';

export default function ExploreScreen() {
  const router = useRouter();
  const [query, setQuery] = React.useState('');
  const [submitted, setSubmitted] = React.useState('');
  const [trends, setTrends] = React.useState<TrendingHashtag[]>([]);
  const [result, setResult] = React.useState<SearchResponse | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    api
      .getTrends()
      .then(setTrends)
      .catch(() => undefined);
  }, []);

  const search = async (value: string) => {
    const term = value.trim();
    setSubmitted(term);
    if (!term) {
      setResult(null);
      return;
    }
    setLoading(true);
    try {
      setResult(await api.search(term, 'all'));
    } catch {
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen padded>
      <Text className="mb-3 mt-2 text-2xl font-extrabold text-foreground">Jelajah</Text>
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <Input
            placeholder="Cari akun, postingan, tagar..."
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={() => void search(query)}
          />
        </View>
        <Pressable
          onPress={() => void search(query)}
          className="rounded-xl bg-primary px-4 py-3"
        >
          <Ionicons name="search" size={18} color="#000" />
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color="#f97316" style={{ marginTop: 30 }} />
      ) : !submitted ? (
        <View className="mt-5">
          <Card>
            <Text className="mb-3 text-sm font-bold text-foreground">Trending di Sorai</Text>
            {trends.map((trend, index) => (
              <Pressable
                key={trend.tag}
                onPress={() => {
                  setQuery(trend.tag);
                  void search(trend.tag);
                }}
                className="flex-row items-center justify-between border-b border-border/60 py-2.5"
              >
                <View>
                  <Text className="text-[10px] text-muted">#{index + 1} Trending</Text>
                  <Text className="text-sm font-bold text-foreground">#{trend.tag}</Text>
                </View>
                <Text className="text-[11px] text-muted">{trend.postCount} post</Text>
              </Pressable>
            ))}
            {trends.length === 0 ? <Empty title="Belum ada topik trending" /> : null}
          </Card>
        </View>
      ) : result ? (
        <View className="mt-4">
          {result.users.length > 0 ? (
            <View className="mb-4">
              <Text className="mb-2 text-sm font-bold text-foreground">Akun</Text>
              {result.users.map((account) => (
                <Pressable
                  key={account.id}
                  onPress={() => router.push(`/user/${account.username}`)}
                  className="flex-row items-center gap-3 border-b border-border/60 py-2.5"
                >
                  <Avatar uri={account.avatarUrl} name={account.displayName} size={38} />
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-foreground">
                      {account.displayName}
                    </Text>
                    <Text className="text-[11px] text-muted">@{account.username}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#9b9aa3" />
                </Pressable>
              ))}
            </View>
          ) : null}

          {result.hashtags.length > 0 ? (
            <View className="mb-4">
              <Text className="mb-2 text-sm font-bold text-foreground">Tagar</Text>
              <View className="flex-row flex-wrap gap-2">
                {result.hashtags.map((tag) => (
                  <Pressable
                    key={tag.tag}
                    onPress={() => {
                      setQuery(tag.tag);
                      void search(tag.tag);
                    }}
                    className="rounded-full border border-border px-3 py-1.5"
                  >
                    <Text className="text-xs font-semibold text-foreground">#{tag.tag}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {result.posts.length > 0 ? (
            <View>
              <Text className="mb-2 text-sm font-bold text-foreground">Postingan</Text>
              {result.posts.map((post) => (
                <View key={post.id} className="-mx-4">
                  <PostCard post={post} />
                </View>
              ))}
            </View>
          ) : null}

          {result.users.length === 0 && result.posts.length === 0 && result.hashtags.length === 0 ? (
            <Empty
              icon="search"
              title={`Tidak ada hasil untuk "${submitted}"`}
              description="Coba kata kunci lain."
            />
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}
