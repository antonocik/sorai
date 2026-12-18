import * as React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import type { DmSocket } from '@sorai/api-client';
import type { ConversationDTO, MessageDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Avatar, Empty, Input, timeAgo } from '@/components/ui';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [conversation, setConversation] = React.useState<ConversationDTO | null>(null);
  const [messages, setMessages] = React.useState<MessageDTO[]>([]);
  const [text, setText] = React.useState('');
  const [peerTyping, setPeerTyping] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const socketRef = React.useRef<DmSocket | null>(null);
  const scrollRef = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const typingTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  React.useEffect(() => {
    if (!id) return;
    let active = true;
    let socket: DmSocket | null = null;
    let hideTyping: ReturnType<typeof setTimeout> | undefined;

    void (async () => {
      setLoading(true);
      try {
        const [list, page] = await Promise.all([api.listConversations(), api.getMessages(id)]);
        if (!active) return;
        setConversation(list.find((item) => item.id === id) ?? null);
        setMessages(page.items);
      } catch {
        // ignore
      }
      socket = await api.connectDmSocket();
      if (!active) {
        socket.close();
        return;
      }
      socketRef.current = socket;
      socket.on('connect', () => socket?.emit('dm:join', id));
      socket.on('dm:message', ({ message }) => {
        if (message.conversationId !== id) return;
        setMessages((current) =>
          current.some((item) => item.id === message.id) ? current : [...current, message],
        );
        socket?.emit('dm:read', { conversationId: id });
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
      });
      socket.on('dm:typing', (payload) => {
        if (payload.conversationId !== id || payload.userId === user?.id) return;
        setPeerTyping(payload.isTyping);
        clearTimeout(hideTyping);
        if (payload.isTyping) hideTyping = setTimeout(() => setPeerTyping(false), 3200);
      });
      socket.on('dm:read', (payload) => {
        if (payload.conversationId !== id || payload.userId === user?.id) return;
        setMessages((current) =>
          current.map((message) =>
            message.senderId === user?.id && !message.readAt
              ? { ...message, readAt: payload.readAt }
              : message,
          ),
        );
      });
      await api.markConversationRead(id).catch(() => undefined);
      if (active) setLoading(false);
    })();

    return () => {
      active = false;
      clearTimeout(hideTyping);
      clearTimeout(typingTimer.current);
      socketRef.current = null;
      socket?.close();
    };
  }, [id, user?.id]);

  const send = async () => {
    if (!text.trim() || !id) return;
    const content = text.trim();
    setText('');
    try {
      const created = await api.sendMessage(id, { content });
      setMessages((current) =>
        current.some((item) => item.id === created.id) ? current : [...current, created],
      );
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    } catch {
      // ignore
    }
  };

  const onChangeText = (value: string) => {
    setText(value);
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit('dm:typing', { conversationId: id, isTyping: value.length > 0 });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socket.emit('dm:typing', { conversationId: id, isTyping: false });
    }, 1600);
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color="#f97316" />
      </View>
    );
  }

  const peer =
    conversation?.participants.find((participant) => participant.id !== user?.id) ??
    conversation?.participants[0];

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View className="flex-row items-center gap-3 border-b border-border px-4 py-2.5">
        <Avatar uri={peer?.avatarUrl} name={peer?.displayName ?? 'Pengguna'} size={38} />
        <View className="flex-1">
          <Text className="text-sm font-bold text-foreground">{peer?.displayName ?? 'Pengguna'}</Text>
          <Text className="text-[11px] text-muted">
            {peerTyping ? 'sedang menulis...' : `@${peer?.username ?? ''}`}
          </Text>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        className="flex-1 px-3 py-3"
        contentContainerStyle={{ paddingBottom: 16 }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
      >
        {messages.length === 0 ? (
          <Empty icon="chatbubble-outline" title="Belum ada pesan" />
        ) : (
          messages.map((message) => {
            const own = message.senderId === user?.id;
            return (
              <View key={message.id} className={`mb-2 ${own ? 'items-end' : 'items-start'}`}>
                {message.sharedPost ? (
                  <View className="mb-1 max-w-[80%] rounded-2xl border border-border bg-elevated p-3">
                    <Text className="text-[10px] font-bold text-primary">Postingan dibagikan</Text>
                    <Text className="text-[11px] font-semibold text-foreground">
                      @{message.sharedPost.author.username}
                    </Text>
                    <Text className="mt-1 text-xs text-muted" numberOfLines={3}>
                      {message.sharedPost.content ?? message.sharedPost.title}
                    </Text>
                  </View>
                ) : null}
                {message.content ? (
                  <View
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${
                      own ? 'bg-primary' : 'bg-elevated'
                    }`}
                  >
                    <Text className={own ? 'text-sm text-black' : 'text-sm text-foreground'}>
                      {message.content}
                    </Text>
                  </View>
                ) : null}
                <Text className="mt-0.5 text-[10px] text-muted">
                  {timeAgo(message.createdAt)}
                  {own ? (message.readAt ? ' · Dibaca' : ' · Terkirim') : ''}
                </Text>
              </View>
            );
          })
        )}
      </ScrollView>

      <View className="flex-row items-center gap-2 border-t border-border px-3 py-2">
        <View className="flex-1">
          <Input
            placeholder="Tulis pesan..."
            value={text}
            onChangeText={onChangeText}
            maxLength={4000}
          />
        </View>
        <Pressable onPress={() => void send()} className="rounded-full bg-primary p-3">
          <Ionicons name="send" size={16} color="#000" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
