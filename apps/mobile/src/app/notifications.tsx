import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { NotificationDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { Avatar, Empty, Screen, Spinner, timeAgo } from '@/components/ui';

const iconFor = (type: NotificationDTO['type']): keyof typeof Ionicons.glyphMap => {
  switch (type) {
    case 'LIKE':
      return 'heart';
    case 'COMMENT':
    case 'MENTION':
      return 'chatbubble';
    case 'FOLLOW':
      return 'person-add';
    case 'REPOST':
      return 'repeat';
    case 'TIP':
    case 'PAYOUT':
      return 'gift';
    case 'LIVE':
      return 'radio';
    default:
      return 'notifications';
  }
};

export default function NotificationsScreen() {
  const router = useRouter();
  const [items, setItems] = React.useState<NotificationDTO[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    void (async () => {
      try {
        const page = await api.getNotifications();
        setItems(page.items);
        await api.markNotificationsRead().catch(() => undefined);
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <View className="flex-1 bg-background">
        <Spinner label="Memuat notifikasi..." />
      </View>
    );
  }

  return (
    <Screen>
      {items.length === 0 ? (
        <Empty icon="notifications-outline" title="Belum ada notifikasi" />
      ) : (
        items.map((item) => (
          <Pressable
            key={item.id}
            onPress={() =>
              router.push(item.postId ? `/post/${item.postId}` : item.actor ? `/user/${item.actor.username}` : '/(tabs)')
            }
            className={`flex-row items-start gap-3 border-b border-border/60 px-4 py-3 ${
              !item.readAt ? 'bg-primary/5' : ''
            }`}
          >
            <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-full bg-elevated">
              <Ionicons name={iconFor(item.type)} size={15} color="#f97316" />
            </View>
            {item.actor ? (
              <Avatar uri={item.actor.avatarUrl} name={item.actor.displayName} size={32} />
            ) : null}
            <View className="flex-1">
              <Text className="text-sm text-foreground">{item.message}</Text>
              <Text className="mt-0.5 text-[10px] text-muted">{timeAgo(item.createdAt)}</Text>
            </View>
            {!item.readAt ? <View className="mt-2 h-2 w-2 rounded-full bg-primary" /> : null}
          </Pressable>
        ))
      )}
    </Screen>
  );
}
