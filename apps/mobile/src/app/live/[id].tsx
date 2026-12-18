import * as React from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import type { LiveChatMessageDTO, LiveSocket } from '@sorai/api-client';
import type { LiveStreamDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { VideoPlayer } from '@/components/VideoPlayer';
import { Avatar, Badge, Button, Input, compact, formatRupiah } from '@/components/ui';

const GIFTS = [5_000, 10_000, 25_000, 50_000, 100_000];

export default function LiveWatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [stream, setStream] = React.useState<LiveStreamDTO | null>(null);
  const [messages, setMessages] = React.useState<LiveChatMessageDTO[]>([]);
  const [text, setText] = React.useState('');
  const [viewers, setViewers] = React.useState(0);
  const [giftOpen, setGiftOpen] = React.useState(false);
  const [sendingGift, setSendingGift] = React.useState(false);
  const socketRef = React.useRef<LiveSocket | null>(null);
  const scrollRef = React.useRef<React.ComponentRef<typeof ScrollView>>(null);

  const load = React.useCallback(async () => {
    if (!id) return;
    try {
      const [streamData, chatPage] = await Promise.all([
        api.getLive(id),
        api.getLiveChat(id).catch(() => ({ items: [] as LiveChatMessageDTO[] })),
      ]);
      setStream(streamData);
      setMessages(chatPage.items);
      setViewers(streamData.viewerCount);
    } catch (error) {
      Alert.alert('Gagal', error instanceof Error ? error.message : 'Siaran tidak ditemukan');
    }
  }, [id]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    if (!id) return;
    let active = true;
    let socket: LiveSocket | null = null;
    void (async () => {
      socket = await api.connectLiveSocket();
      if (!active) {
        socket.close();
        return;
      }
      socketRef.current = socket;
      socket.on('connect', () => socket?.emit('live:join', { liveStreamId: id }));
      socket.on('live:chat', (message) => {
        setMessages((current) => [...current, message].slice(-200));
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
      });
      socket.on('live:gift', (gift) => {
        setMessages((current) => [
          ...current,
          {
            id: `gift-${Date.now()}`,
            content: `${gift.sender.displayName} mengirim ${formatRupiah(gift.amount)}`,
            user: gift.sender,
            isHighlighted: true,
            tipAmount: gift.amount,
            createdAt: gift.createdAt,
          } as LiveChatMessageDTO,
        ]);
      });
      socket.on('live:viewers', (payload) => {
        if (payload.liveStreamId === id) setViewers(payload.viewerCount);
      });
      socket.on('live:status', (payload) => {
        if (payload.liveStreamId !== id) return;
        setStream((current) =>
          current ? { ...current, isLive: payload.isLive, status: payload.status as LiveStreamDTO['status'] } : current,
        );
      });
      socket.on('live:ended', () => void load());
    })();
    return () => {
      active = false;
      socketRef.current = null;
      socket?.close();
    };
  }, [id, load]);

  const send = async () => {
    if (!user) {
      Alert.alert('Masuk dulu', 'Kamu perlu masuk untuk ikut chat.');
      return;
    }
    if (!text.trim()) return;
    const content = text.trim();
    setText('');
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit('live:chat', { liveStreamId: id!, content }, (ack) => {
        if (!ack?.ok) Alert.alert('Gagal', ack?.error ?? 'Chat gagal dikirim');
      });
    } else {
      try {
        await api.sendLiveChat(id!, content);
      } catch (error) {
        Alert.alert('Gagal', error instanceof Error ? error.message : 'Chat gagal dikirim');
      }
    }
  };

  const sendGift = async (amount: number) => {
    if (!user || !stream) {
      Alert.alert('Masuk dulu', 'Kamu perlu masuk untuk mengirim hadiah.');
      return;
    }
    setSendingGift(true);
    try {
      await api.sendTip({ receiverId: stream.host.id, liveStreamId: stream.id, amount });
      setGiftOpen(false);
      Alert.alert('Terkirim', `Hadiah ${formatRupiah(amount)} terkirim!`);
    } catch (error) {
      Alert.alert('Gagal', error instanceof Error ? error.message : 'Hadiah gagal dikirim');
    } finally {
      setSendingGift(false);
    }
  };

  if (!stream) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color="#f97316" />
      </View>
    );
  }

  const isHost = user?.id === stream.host.id;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View className="bg-black">
          {stream.isLive ? (
            <VideoPlayer uri={stream.playbackUrl} />
          ) : (
            <View className="h-52 items-center justify-center bg-elevated">
              {stream.thumbnailUrl ? (
                <Image
                  source={{ uri: stream.thumbnailUrl }}
                  style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.3 }}
                  contentFit="cover"
                />
              ) : null}
              <Ionicons name="radio" size={36} color="#f97316" />
              <Text className="mt-2 text-sm font-bold text-foreground">
                {stream.status === 'ENDED' ? 'Siaran telah berakhir' : 'Menunggu siaran dimulai'}
              </Text>
            </View>
          )}
          {stream.isLive ? (
            <View className="absolute left-3 top-3 flex-row items-center gap-2">
              <Badge label="Live" tone="live" />
              <Text className="rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">
                {compact(viewers)} penonton
              </Text>
            </View>
          ) : null}
        </View>

        <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
          <Avatar uri={stream.host.avatarUrl} name={stream.host.displayName} size={42} ring={stream.isLive} />
          <View className="flex-1">
            <Text className="text-sm font-bold text-foreground">{stream.host.displayName}</Text>
            <Text className="text-[11px] text-muted">@{stream.host.username}</Text>
          </View>
          {isHost ? (
            <Button
              label={stream.isLive ? 'Akhiri' : 'Mulai'}
              size="sm"
              variant={stream.isLive ? 'danger' : 'primary'}
              onPress={async () => {
                try {
                  if (stream.isLive) await api.endLive(stream.id);
                  else await api.startLive(stream.id);
                  void load();
                } catch (error) {
                  Alert.alert('Gagal', error instanceof Error ? error.message : 'Coba lagi');
                }
              }}
            />
          ) : (
            <Button label="Hadiah" size="sm" icon="gift" onPress={() => setGiftOpen(true)} />
          )}
        </View>

        <View className="px-4 py-3">
          <Text className="text-sm font-bold text-foreground">{stream.title}</Text>
          {stream.description ? (
            <Text className="mt-1 text-xs text-muted">{stream.description}</Text>
          ) : null}
        </View>

        <View className="mx-4 rounded-2xl border border-border bg-surface p-3">
          <Text className="mb-2 text-xs font-bold text-foreground">Live chat</Text>
          <ScrollView ref={scrollRef} style={{ maxHeight: 260 }} nestedScrollEnabled>
            {messages.map((message) => (
              <View
                key={message.id}
                className={`mb-1.5 flex-row gap-2 rounded-lg px-1 py-1 ${
                  message.isHighlighted ? 'bg-amber-500/10' : ''
                }`}
              >
                <Avatar uri={message.user.avatarUrl} name={message.user.displayName} size={22} />
                <View className="flex-1">
                  <Text className="text-[11px] font-bold text-foreground">
                    {message.user.displayName}
                  </Text>
                  <Text className="text-xs text-foreground/90">{message.content}</Text>
                  {message.tipAmount ? (
                    <Text className="text-[10px] font-bold text-amber-400">
                      {formatRupiah(message.tipAmount)}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
            {messages.length === 0 ? (
              <Text className="py-3 text-center text-xs text-muted">Belum ada chat.</Text>
            ) : null}
          </ScrollView>
        </View>
      </ScrollView>

      <View className="flex-row items-center gap-2 border-t border-border px-3 py-2">
        <Pressable onPress={() => setGiftOpen(true)} className="p-2">
          <Ionicons name="gift" size={20} color="#f59e0b" />
        </Pressable>
        <View className="flex-1">
          <Input placeholder="Tulis pesan..." value={text} onChangeText={setText} maxLength={500} />
        </View>
        <Pressable onPress={() => void send()} className="rounded-full bg-primary p-2.5">
          <Ionicons name="send" size={16} color="#000" />
        </Pressable>
      </View>

      <Modal visible={giftOpen} transparent animationType="slide" onRequestClose={() => setGiftOpen(false)}>
        <Pressable className="flex-1 justify-end bg-black/70" onPress={() => setGiftOpen(false)}>
          <Pressable className="rounded-t-3xl border border-border bg-surface p-5" onPress={() => undefined}>
            <Text className="text-lg font-extrabold text-foreground">Kirim hadiah</Text>
            <Text className="mt-1 text-xs text-muted">Hadiah tampil menonjol di live chat.</Text>
            <View className="mt-4 flex-row flex-wrap gap-2">
              {GIFTS.map((amount) => (
                <Button
                  key={amount}
                  label={formatRupiah(amount)}
                  size="sm"
                  variant="outline"
                  loading={sendingGift}
                  onPress={() => void sendGift(amount)}
                />
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}
