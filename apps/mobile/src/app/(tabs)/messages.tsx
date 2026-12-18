import * as React from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ConversationDTO, UserSummary } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Avatar, Button, Empty, Input, Spinner, timeAgo } from '@/components/ui';

export default function MessagesScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [conversations, setConversations] = React.useState<ConversationDTO[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [newOpen, setNewOpen] = React.useState(false);
  const [creators, setCreators] = React.useState<UserSummary[]>([]);
  const [search, setSearch] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      setConversations(await api.listConversations());
    } catch {
      setConversations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    void load();
  }, [authLoading, user, load]);

  const openNew = async () => {
    setNewOpen(true);
    try {
      setCreators(await api.suggestedUsers());
    } catch {
      setCreators([]);
    }
  };

  if (!authLoading && !user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#07070a' }} edges={['top']}>
        <View className="px-6 py-16">
          <Empty
            icon="chatbubbles-outline"
            title="Masuk untuk membuka pesan"
            description="DM Sorai real-time dengan indikator menulis dan status dibaca."
          />
          <Button label="Masuk" onPress={() => router.push('/login')} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#07070a' }} edges={['top']}>
      <View className="flex-row items-center justify-between px-4 py-3">
        <Text className="text-2xl font-extrabold text-foreground">Pesan</Text>
        <Pressable onPress={() => void openNew()} className="p-2">
          <Ionicons name="create-outline" size={22} color="#f97316" />
        </Pressable>
      </View>

      {loading ? (
        <Spinner label="Memuat percakapan..." />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <Empty
              icon="chatbubble-ellipses-outline"
              title="Belum ada percakapan"
              description="Mulai chat dengan kreator dari tombol di kanan atas."
            />
          }
          renderItem={({ item }) => {
            const other =
              item.participants.find((participant) => participant.id !== user?.id) ??
              item.participants[0];
            return (
              <Pressable
                onPress={() => router.push(`/chat/${item.id}`)}
                className="flex-row items-center gap-3 border-b border-border/60 px-4 py-3 active:bg-elevated"
              >
                <Avatar uri={other?.avatarUrl} name={other?.displayName ?? 'Pengguna'} size={46} />
                <View className="flex-1">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-bold text-foreground">
                      {other?.displayName ?? 'Pengguna'}
                    </Text>
                    <Text className="text-[10px] text-muted">{timeAgo(item.lastMessageAt)}</Text>
                  </View>
                  <Text className="mt-0.5 text-xs text-muted" numberOfLines={1}>
                    {item.lastMessage?.content ??
                      (item.lastMessage?.sharedPost ? 'Membagikan postingan' : 'Belum ada pesan')}
                  </Text>
                </View>
                {item.unreadCount > 0 ? (
                  <View className="h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5">
                    <Text className="text-[10px] font-bold text-black">{item.unreadCount}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          }}
        />
      )}

      <Modal visible={newOpen} transparent animationType="slide" onRequestClose={() => setNewOpen(false)}>
        <Pressable className="flex-1 justify-end bg-black/70" onPress={() => setNewOpen(false)}>
          <Pressable
            className="max-h-[70%] rounded-t-3xl border border-border bg-surface p-5"
            onPress={() => undefined}
          >
            <Text className="text-lg font-extrabold text-foreground">Percakapan baru</Text>
            <View className="mt-3">
              <Input placeholder="Cari kreator..." value={search} onChangeText={setSearch} />
            </View>
            <FlatList
              className="mt-2"
              data={creators.filter(
                (creator) =>
                  !search ||
                  creator.username.includes(search.toLowerCase()) ||
                  creator.displayName.toLowerCase().includes(search.toLowerCase()),
              )}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable
                  onPress={async () => {
                    try {
                      const conversation = await api.createConversation(item.id);
                      setNewOpen(false);
                      router.push(`/chat/${conversation.id}`);
                    } catch {
                      // ignore
                    }
                  }}
                  className="flex-row items-center gap-3 py-2.5"
                >
                  <Avatar uri={item.avatarUrl} name={item.displayName} size={36} />
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-foreground">{item.displayName}</Text>
                    <Text className="text-[11px] text-muted">@{item.username}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#9b9aa3" />
                </Pressable>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
