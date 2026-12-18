import type { Server } from 'socket.io';

let ioRef: Server | null = null;

export const setIo = (io: Server) => {
  ioRef = io;
};

export const getIo = () => ioRef;

export const emitToUser = (userId: string, event: string, payload: unknown) => {
  ioRef?.of('/dm').to(`user:${userId}`).emit(event, payload);
};

export const emitToConversation = (conversationId: string, event: string, payload: unknown) => {
  ioRef?.of('/dm').to(`conv:${conversationId}`).emit(event, payload);
};

export const emitToLive = (liveStreamId: string, event: string, payload: unknown) => {
  ioRef?.of('/live').to(`live:${liveStreamId}`).emit(event, payload);
};

export const liveViewerCount = async (io: Server, liveStreamId: string): Promise<number> => {
  const sockets = await io.of('/live').in(`live:${liveStreamId}`).fetchSockets();
  return sockets.length;
};
