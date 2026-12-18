import type {
  ConversationDTO,
  LiveChatMessageDTO,
  LiveGiftEvent,
  MessageDTO,
  MessageType,
  NotificationDTO,
  PostDTO,
} from './types';

export interface Ack<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface SendMessagePayload {
  conversationId: string;
  type?: MessageType;
  content?: string;
  mediaId?: string;
  sharedPostId?: string;
  clientId?: string;
}

export interface DmServerToClientEvents {
  'dm:message': (payload: { message: MessageDTO; conversation: ConversationDTO }) => void;
  'dm:typing': (payload: { conversationId: string; userId: string; isTyping: boolean }) => void;
  'dm:read': (payload: { conversationId: string; userId: string; readAt: string }) => void;
  'dm:conversation': (conversation: ConversationDTO) => void;
  'dm:error': (payload: { message: string }) => void;
  notification: (notification: NotificationDTO) => void;
}

export interface DmClientToServerEvents {
  'dm:join': (
    conversationId: string,
    ack?: (response: Ack<{ conversationId: string }>) => void,
  ) => void;
  'dm:leave': (conversationId: string) => void;
  'dm:send': (payload: SendMessagePayload, ack?: (response: Ack<MessageDTO>) => void) => void;
  'dm:typing': (payload: { conversationId: string; isTyping: boolean }) => void;
  'dm:read': (payload: { conversationId: string }, ack?: (response: Ack) => void) => void;
}

export interface LiveServerToClientEvents {
  'live:chat': (message: LiveChatMessageDTO) => void;
  'live:gift': (gift: LiveGiftEvent) => void;
  'live:viewers': (payload: { liveStreamId: string; viewerCount: number }) => void;
  'live:status': (payload: { liveStreamId: string; isLive: boolean; status: string }) => void;
  'live:ended': (payload: { liveStreamId: string }) => void;
  'live:error': (payload: { message: string }) => void;
  'live:post': (post: PostDTO) => void;
}

export interface LiveClientToServerEvents {
  'live:join': (
    payload: { liveStreamId: string },
    ack?: (response: Ack<{ viewerCount: number }>) => void,
  ) => void;
  'live:leave': (payload: { liveStreamId: string }) => void;
  'live:chat': (
    payload: { liveStreamId: string; content: string; clientId?: string },
    ack?: (response: Ack<LiveChatMessageDTO>) => void,
  ) => void;
}

export interface SocketAuthPayload {
  token?: string;
  guestId?: string;
}
