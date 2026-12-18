import * as React from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { LiveStreamDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Avatar, Badge, Button, Card, Empty, Input, Screen, compact, timeAgo } from '@/components/ui';

export default function LiveScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [streams, setStreams] = React.useState<LiveStreamDTO[]>([]);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      setStreams(await api.listLive());
    } catch {
      setStreams([]);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (!user) {
      Alert.alert('Masuk dulu', 'Kamu perlu masuk untuk memulai siaran.');
      return;
    }
    if (!title.trim()) {
      Alert.alert('Judul kosong', 'Isi judul siaran terlebih dahulu.');
      return;
    }
    setCreating(true);
    try {
      const credentials = await api.createLive({ title: title.trim() });
      setModalOpen(false);
      setTitle('');
      Alert.alert(
        'Stream key dibuat',
        `RTMP: ${credentials.rtmpUrl}\nStream key: ${credentials.streamKey}\nHLS: ${credentials.hlsUrl}`,
      );
      void load();
      router.push(`/live/${credentials.liveStream.id}`);
    } catch (error) {
      Alert.alert('Gagal', error instanceof Error ? error.message : 'Tidak dapat membuat siaran');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Screen padded>
      <View className="mb-3 mt-2 flex-row items-center justify-between">
        <Text className="text-2xl font-extrabold text-foreground">Live</Text>
        <Button label="Mulai Live" size="sm" icon="radio" onPress={() => setModalOpen(true)} />
      </View>

      {streams.length === 0 ? (
        <Empty
          icon="tv-outline"
          title="Belum ada siaran"
          description="Mulai siaran langsung pertamamu dari OBS atau kamera HP."
        />
      ) : (
        <View className="gap-4">
          {streams.map((stream) => (
            <Pressable key={stream.id} onPress={() => router.push(`/live/${stream.id}`)}>
              <Card className="overflow-hidden p-0">
                <View className="relative h-44 w-full bg-elevated">
                  {stream.thumbnailUrl ? (
                    <Image
                      source={{ uri: stream.thumbnailUrl }}
                      style={{ width: '100%', height: '100%' }}
                      contentFit="cover"
                    />
                  ) : (
                    <View className="h-full w-full items-center justify-center bg-primary/10">
                      <Ionicons name="radio" size={36} color="#f97316" />
                    </View>
                  )}
                  <View className="absolute left-2 top-2 flex-row gap-2">
                    {stream.isLive ? <Badge label="Live" tone="live" /> : <Badge label="Terjadwal" />}
                  </View>
                  {stream.isLive ? (
                    <View className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5">
                      <Text className="text-[10px] font-bold text-white">
                        {compact(stream.viewerCount)} penonton
                      </Text>
                    </View>
                  ) : null}
                </View>
                <View className="p-3">
                  <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
                    {stream.title}
                  </Text>
                  <View className="mt-1.5 flex-row items-center gap-2">
                    <Avatar uri={stream.host.avatarUrl} name={stream.host.displayName} size={22} />
                    <Text className="text-[11px] text-muted">
                      {stream.host.displayName} ·{' '}
                      {stream.isLive ? `mulai ${timeAgo(stream.startedAt ?? stream.createdAt)} lalu` : 'segera hadir'}
                    </Text>
                  </View>
                </View>
              </Card>
            </Pressable>
          ))}
        </View>
      )}

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <Pressable className="flex-1 justify-end bg-black/70" onPress={() => setModalOpen(false)}>
          <Pressable className="rounded-t-3xl border border-border bg-surface p-5" onPress={() => undefined}>
            <Text className="text-lg font-extrabold text-foreground">Mulai siaran langsung</Text>
            <Text className="mt-1 text-xs text-muted">
              Kamu akan mendapat stream key RTMP dan URL HLS.
            </Text>
            <View className="mt-3">
              <Input placeholder="Judul siaran" value={title} onChangeText={setTitle} maxLength={140} />
            </View>
            <View className="mt-4">
              <Button label="Buat siaran" onPress={() => void create()} loading={creating} icon="radio" />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}
