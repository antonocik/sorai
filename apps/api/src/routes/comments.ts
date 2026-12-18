import type { FastifyPluginAsync } from 'fastify';
import type { Prisma } from '@prisma/client';
import { commentSchema, paginationSchema } from '@sorai/shared';
import { clampLimit, decodeCursor, encodeCursor } from '../lib/cursor';
import { forbidden, notFound } from '../lib/errors';
import { parse } from '../lib/parse';
import {
  buildCommentViewerContext,
  commentInclude,
  toCommentDTO,
} from '../serializers/post';
import { notify } from '../services/notifications';

const commentRoutes: FastifyPluginAsync = async (app) => {
  app.get('/posts/:id/comments', { preHandler: [app.optionalAuth] }, async (request) => {
    const { id } = request.params as { id: string };
    const query = parse(paginationSchema, request.query);
    const viewerId = request.user?.sub ?? null;
    const limit = clampLimit(query.limit, 20);
    const cursorData = decodeCursor<{ createdAt: string; id: string }>(query.cursor);

    const where: Prisma.CommentWhereInput = {
      postId: id,
      parentId: null,
      deletedAt: null,
    };
    if (cursorData) {
      const createdAt = new Date(cursorData.createdAt);
      where.OR = [
        { createdAt: { lt: createdAt } },
        { createdAt, id: { lt: cursorData.id } },
      ];
    }

    const comments = await app.prisma.comment.findMany({
      where,
      include: commentInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = comments.length > limit;
    const page = hasMore ? comments.slice(0, limit) : comments;
    const ids = page.flatMap((comment) => [comment.id, ...comment.replies.map((r) => r.id)]);
    const liked = await buildCommentViewerContext(app.prisma, viewerId, ids);
    const last = page[page.length - 1];

    return {
      items: page.map((comment) => toCommentDTO(comment, liked)),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
          : null,
    };
  });

  app.post('/posts/:id/comments', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const input = parse(commentSchema, request.body);

    const post = await app.prisma.post.findUnique({
      where: { id },
      select: { id: true, authorId: true, deletedAt: true },
    });
    if (!post || post.deletedAt) throw notFound('Postingan tidak ditemukan');

    let parentAuthorId: string | null = null;
    if (input.parentId) {
      const parent = await app.prisma.comment.findUnique({
        where: { id: input.parentId },
        select: { postId: true, authorId: true, deletedAt: true },
      });
      if (!parent || parent.deletedAt || parent.postId !== id) {
        throw notFound('Komentar induk tidak ditemukan');
      }
      parentAuthorId = parent.authorId;
    }

    const comment = await app.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: {
          postId: id,
          authorId: userId,
          parentId: input.parentId ?? null,
          content: input.content,
        },
        include: commentInclude,
      });
      await tx.post.update({ where: { id }, data: { commentCount: { increment: 1 } } });
      return created;
    });

    await notify(app.prisma, {
      userId: parentAuthorId ?? post.authorId,
      actorId: userId,
      type: 'COMMENT',
      message: `@${request.user!.username} mengomentari postingan Anda`,
      postId: id,
      commentId: comment.id,
    });

    const liked = await buildCommentViewerContext(app.prisma, userId, [comment.id]);
    reply.code(201);
    return toCommentDTO(comment, liked);
  });

  app.delete('/comments/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const comment = await app.prisma.comment.findUnique({
      where: { id },
      include: { post: { select: { authorId: true } } },
    });
    if (!comment || comment.deletedAt) throw notFound('Komentar tidak ditemukan');
    if (
      comment.authorId !== userId &&
      comment.post.authorId !== userId &&
      request.user!.role !== 'ADMIN'
    ) {
      throw forbidden('Tidak dapat menghapus komentar ini');
    }
    await app.prisma.$transaction([
      app.prisma.comment.update({ where: { id }, data: { deletedAt: new Date() } }),
      app.prisma.post.update({
        where: { id: comment.postId },
        data: { commentCount: { decrement: 1 } },
      }),
    ]);
    reply.code(204).send();
  });

  app.post('/comments/:id/like', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const comment = await app.prisma.comment.findUnique({ where: { id } });
    if (!comment || comment.deletedAt) throw notFound('Komentar tidak ditemukan');

    let created = false;
    try {
      await app.prisma.$transaction([
        app.prisma.like.create({ data: { userId, commentId: id } }),
        app.prisma.comment.update({ where: { id }, data: { likeCount: { increment: 1 } } }),
      ]);
      created = true;
    } catch {
      // already liked
    }
    if (created) {
      await notify(app.prisma, {
        userId: comment.authorId,
        actorId: userId,
        type: 'LIKE',
        message: `@${request.user!.username} menyukai komentar Anda`,
        postId: comment.postId,
        commentId: comment.id,
      });
    }
    const updated = await app.prisma.comment.findUniqueOrThrow({
      where: { id },
      select: { likeCount: true },
    });
    return { liked: true, likeCount: updated.likeCount };
  });

  app.delete('/comments/:id/like', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const deleted = await app.prisma.like.deleteMany({ where: { userId, commentId: id } });
    if (deleted.count > 0) {
      await app.prisma.comment.update({ where: { id }, data: { likeCount: { decrement: 1 } } });
    }
    const comment = await app.prisma.comment.findUniqueOrThrow({
      where: { id },
      select: { likeCount: true },
    });
    return { liked: false, likeCount: Math.max(0, comment.likeCount) };
  });
};

export default commentRoutes;
