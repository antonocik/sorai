import * as React from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import type { CommentDTO, PostDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PostCard } from '@/components/PostCard';
import { Composer } from '@/components/Composer';
import { Avatar, Button, Empty, Input, Screen, timeAgo } from '@/components/ui';

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [post, setPost] = React.useState<PostDTO | null>(null);
  const [comments, setComments] = React.useState<CommentDTO[]>([]);
  const [text, setText] = React.useState('');
  const [replyTo, setReplyTo] = React.useState<CommentDTO | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [sending, setSending] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [postData, commentPage] = await Promise.all([
        api.getPost(id),
        api.getComments(id),
      ]);
      setPost(postData);
      setComments(commentPage.items);
    } catch (error) {
      Alert.alert('Gagal', error instanceof Error ? error.message : 'Postingan tidak ditemukan');
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    if (!user) {
      Alert.alert('Masuk dulu', 'Kamu perlu masuk untuk berkomentar.');
      return;
    }
    if (!text.trim()) return;
    setSending(true);
    try {
      const created = await api.createComment(id!, text.trim(), replyTo?.id);
      if (replyTo) {
        setComments((current) =>
          current.map((comment) =>
            comment.id === replyTo.id
              ? { ...comment, replies: [...(comment.replies ?? []), created] }
              : comment,
          ),
        );
      } else {
        setComments((current) => [created, ...current]);
      }
      setText('');
      setReplyTo(null);
    } catch (error) {
      Alert.alert('Gagal', error instanceof Error ? error.message : 'Komentar gagal dikirim');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color="#f97316" />
      </View>
    );
  }

  if (!post) {
    return <Empty title="Postingan tidak tersedia" />;
  }

  return (
    <Screen padded>
      <View className="-mx-4">
        <PostCard post={post} onUpdate={setPost} />
      </View>

      <View className="border-b border-border py-3">
        <Composer replyTo={post} onCreated={() => void load()} />
      </View>

      <Text className="mb-2 mt-4 text-sm font-bold text-foreground">
        Komentar ({post.counts.comments})
      </Text>

      {comments.length === 0 ? (
        <Empty icon="chatbubble-outline" title="Belum ada komentar" />
      ) : (
        comments.map((comment) => (
          <View key={comment.id} className="border-b border-border/60 py-3">
            <View className="flex-row gap-2.5">
              <Avatar uri={comment.author.avatarUrl} name={comment.author.displayName} size={34} />
              <View className="flex-1">
                <Text className="text-xs font-bold text-foreground">
                  {comment.author.displayName}{' '}
                  <Text className="font-normal text-muted">@{comment.author.username}</Text>
                </Text>
                <Text className="mt-1 text-sm text-foreground">{comment.content}</Text>
                <View className="mt-1 flex-row items-center gap-4">
                  <Text className="text-[10px] text-muted">{timeAgo(comment.createdAt)}</Text>
                  <Pressable onPress={() => setReplyTo(comment)}>
                    <Text className="text-[10px] font-semibold text-muted">Balas</Text>
                  </Pressable>
                  <Pressable
                    onPress={async () => {
                      if (!user) return;
                      try {
                        const result = comment.viewerLiked
                          ? await api.unlikeComment(comment.id)
                          : await api.likeComment(comment.id);
                        setComments((current) =>
                          current.map((item) =>
                            item.id === comment.id
                              ? { ...item, viewerLiked: result.liked, likeCount: result.likeCount }
                              : item,
                          ),
                        );
                      } catch {
                        // ignore
                      }
                    }}
                    className="flex-row items-center gap-1"
                  >
                    <Ionicons
                      name={comment.viewerLiked ? 'heart' : 'heart-outline'}
                      size={12}
                      color={comment.viewerLiked ? '#ec4899' : '#9b9aa3'}
                    />
                    <Text className="text-[10px] text-muted">{comment.likeCount}</Text>
                  </Pressable>
                </View>

                {comment.replies?.length ? (
                  <View className="mt-2 gap-2 border-l border-border pl-3">
                    {comment.replies.map((reply) => (
                      <View key={reply.id}>
                        <Text className="text-[11px] font-bold text-foreground">
                          {reply.author.displayName}
                        </Text>
                        <Text className="text-xs text-muted">{reply.content}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        ))
      )}

      <View className="mt-3">
        {replyTo ? (
          <View className="mb-1 flex-row items-center justify-between">
            <Text className="text-[11px] text-muted">Membalas @{replyTo.author.username}</Text>
            <Pressable onPress={() => setReplyTo(null)}>
              <Text className="text-[11px] text-primary">Batal</Text>
            </Pressable>
          </View>
        ) : null}
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <Input placeholder="Tulis komentar..." value={text} onChangeText={setText} />
          </View>
          <Button label="Kirim" size="sm" loading={sending} onPress={() => void send()} />
        </View>
      </View>
    </Screen>
  );
}
