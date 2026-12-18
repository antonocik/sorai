import type { NotificationType, Prisma, PrismaClient } from '@prisma/client';
import { notificationInclude, toNotificationDTO } from '../serializers/money';
import { emitToUser } from '../sockets/registry';

export interface NotifyInput {
  userId: string;
  actorId?: string | null;
  type: NotificationType;
  message: string;
  postId?: string | null;
  commentId?: string | null;
  data?: Prisma.InputJsonValue;
}

export const notify = async (prisma: PrismaClient, input: NotifyInput) => {
  if (input.actorId && input.actorId === input.userId) return null;
  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      actorId: input.actorId ?? null,
      type: input.type,
      message: input.message.slice(0, 300),
      postId: input.postId ?? null,
      commentId: input.commentId ?? null,
      data: input.data,
    },
    include: notificationInclude,
  });
  emitToUser(input.userId, 'notification', toNotificationDTO(notification));
  return notification;
};
