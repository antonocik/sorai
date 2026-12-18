import * as React from 'react';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { MediaDTO, PostDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Avatar, Button, Input, formatRupiah } from './ui';
import { cn } from './cn';

const uploadAsset = async (asset: ImagePicker.ImagePickerAsset) => {
  const mimeType = asset.mimeType ?? (asset.type === 'video' ? 'video/mp4' : 'image/jpeg');
  const kind = mimeType.startsWith('video') ? 'VIDEO' : 'IMAGE';
  const filename = asset.fileName ?? `sorai-${Date.now()}.${kind === 'VIDEO' ? 'mp4' : 'jpg'}`;
  const ticket = await api.createUpload({
    filename,
    mimeType,
    kind,
    sizeBytes: asset.fileSize ?? 1,
  });
  const result = await FileSystem.uploadAsync(ticket.uploadUrl, asset.uri, {
    httpMethod: 'PUT',
    headers: { 'Content-Type': mimeType },
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Upload gagal (${result.status})`);
  }
  return api.completeUpload(ticket.media.id);
};

export const Composer = ({
  onCreated,
  replyTo,
}: {
  onCreated?: (post: PostDTO) => void;
  replyTo?: PostDTO | null;
}) => {
  const { user } = useAuth();
  const [content, setContent] = React.useState('');
  const [media, setMedia] = React.useState<MediaDTO[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [posting, setPosting] = React.useState(false);
  const [visibility, setVisibility] = React.useState<'PUBLIC' | 'FOLLOWERS' | 'SUBSCRIBERS'>(
    'PUBLIC',
  );
  const [poll, setPoll] = React.useState<{ question: string; options: string[] } | null>(null);
  const [status, setStatus] = React.useState<string | null>(null);

  if (!user) {
    return (
      <View className="border-b border-border px-4 py-6">
        <Text className="text-center text-sm font-bold text-foreground">
          Masuk untuk mulai memposting
        </Text>
        <Text className="mt-1 text-center text-xs text-muted">
          Buka tab Profil untuk masuk atau membuat akun.
        </Text>
      </View>
    );
  }

  const pickImages = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setStatus('Izin galeri ditolak');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, 10 - media.length),
      quality: 0.9,
    });
    if (result.canceled) return;
    setUploading(true);
    setStatus(null);
    try {
      const uploaded = await Promise.all(result.assets.map((asset) => uploadAsset(asset)));
      setMedia((current) => [...current, ...uploaded]);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Gagal mengunggah');
    } finally {
      setUploading(false);
    }
  };

  const pickVideo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      quality: 1,
    });
    if (result.canceled || !result.assets[0]) return;
    setUploading(true);
    setStatus(null);
    try {
      const uploaded = await uploadAsset(result.assets[0]);
      setMedia([uploaded]);
      setStatus('Video diunggah. Transcoding HLS berjalan di latar belakang.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Gagal mengunggah video');
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!content.trim() && media.length === 0) {
      setStatus('Tulis sesuatu atau lampirkan media');
      return;
    }
    setPosting(true);
    setStatus(null);
    try {
      const video = media.find((item) => item.kind === 'VIDEO');
      const post = await api.createPost({
        type: video ? 'SHORT_VIDEO' : media.length > 0 ? 'IMAGE' : 'TEXT',
        visibility,
        content: content.trim() || undefined,
        mediaIds: media.map((item) => item.id),
        replyToId: replyTo?.id,
        poll:
          poll && poll.question.trim() && poll.options.filter(Boolean).length >= 2
            ? {
                question: poll.question.trim(),
                options: poll.options.map((option) => option.trim()).filter(Boolean),
                durationHours: 24,
              }
            : undefined,
      });
      setContent('');
      setMedia([]);
      setPoll(null);
      setStatus('Postingan terbit!');
      onCreated?.(post);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Gagal memposting');
    } finally {
      setPosting(false);
    }
  };

  return (
    <View className="border-b border-border px-4 py-4">
      {replyTo ? (
        <Text className="mb-2 text-[11px] text-muted">
          Membalas <Text className="font-bold text-foreground">@{replyTo.author.username}</Text>
        </Text>
      ) : null}
      <View className="flex-row gap-3">
        <Avatar uri={user.avatarUrl} name={user.displayName} size={40} />
        <View className="flex-1">
          <Input
            placeholder="Apa yang sedang terjadi? #tagar @mention"
            value={content}
            onChangeText={setContent}
            multiline
            maxLength={500}
            className="min-h-[70px] border-0 bg-transparent px-0"
          />
          {media.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2">
              <View className="flex-row gap-2">
                {media.map((item) => (
                  <View key={item.id} className="relative overflow-hidden rounded-xl border border-border">
                    {item.kind === 'IMAGE' ? (
                      <Image
                        source={{ uri: item.thumbnailUrl ?? item.url ?? '' }}
                        style={{ width: 88, height: 88 }}
                        contentFit="cover"
                      />
                    ) : (
                      <View className="h-[88px] w-[88px] items-center justify-center bg-elevated">
                        <Ionicons name="videocam" size={22} color="#9b9aa3" />
                        <Text className="mt-1 text-[9px] text-muted">
                          {item.status === 'PROCESSING' ? 'Proses...' : 'Video'}
                        </Text>
                      </View>
                    )}
                    <Pressable
                      onPress={() => setMedia((current) => current.filter((entry) => entry.id !== item.id))}
                      className="absolute right-1 top-1 rounded-full bg-black/70 p-1"
                    >
                      <Ionicons name="close" size={11} color="#fff" />
                    </Pressable>
                  </View>
                ))}
              </View>
            </ScrollView>
          ) : null}

          {poll ? (
            <View className="mt-2 gap-2 rounded-xl border border-border p-3">
              <Input
                placeholder="Pertanyaan polling"
                value={poll.question}
                onChangeText={(value) => setPoll({ ...poll, question: value })}
              />
              {poll.options.map((option, index) => (
                <Input
                  key={index}
                  placeholder={`Opsi ${index + 1}`}
                  value={option}
                  onChangeText={(value) => {
                    const options = [...poll.options];
                    options[index] = value;
                    setPoll({ ...poll, options });
                  }}
                />
              ))}
              {poll.options.length < 4 ? (
                <Button
                  label="Tambah opsi"
                  variant="ghost"
                  size="sm"
                  onPress={() => setPoll({ ...poll, options: [...poll.options, ''] })}
                />
              ) : null}
            </View>
          ) : null}

          {status ? <Text className="mt-2 text-[11px] text-muted">{status}</Text> : null}

          <View className="mt-2 flex-row flex-wrap items-center gap-1">
            <Pressable onPress={() => void pickImages()} className="p-2">
              <Ionicons name="image-outline" size={20} color="#38bdf8" />
            </Pressable>
            <Pressable onPress={() => void pickVideo()} className="p-2">
              <Ionicons name="videocam-outline" size={20} color="#ec4899" />
            </Pressable>
            <Pressable
              onPress={() => setPoll(poll ? null : { question: '', options: ['', ''] })}
              className="p-2"
            >
              <Ionicons name="stats-chart-outline" size={19} color="#f59e0b" />
            </Pressable>
            <Pressable
              onPress={() =>
                setVisibility(
                  visibility === 'PUBLIC'
                    ? 'FOLLOWERS'
                    : visibility === 'FOLLOWERS'
                      ? 'SUBSCRIBERS'
                      : 'PUBLIC',
                )
              }
              className="rounded-full border border-border px-2 py-1"
            >
              <Text className="text-[10px] text-muted">
                {visibility === 'PUBLIC' ? 'Publik' : visibility === 'FOLLOWERS' ? 'Pengikut' : 'Pelanggan'}
              </Text>
            </Pressable>
            <View className="flex-1" />
            <Text className={cn('text-[10px]', content.length > 500 ? 'text-live' : 'text-muted')}>
              {content.length}/500
            </Text>
            <Button
              label={replyTo ? 'Balas' : 'Posting'}
              size="sm"
              loading={posting || uploading}
              disabled={uploading}
              onPress={() => void submit()}
            />
          </View>
        </View>
      </View>
    </View>
  );
};
