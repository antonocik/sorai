import type { FastifyPluginAsync } from 'fastify';
import { feedQuerySchema, searchSchema } from '@sorai/shared';
import { parse } from '../lib/parse';
import {
  getBookmarksFeed,
  getFollowingFeed,
  getForYouFeed,
  getTrendingHashtags,
  searchAll,
} from '../services/feed';

const feedRoutes: FastifyPluginAsync = async (app) => {
  app.get('/feed/for-you', { preHandler: [app.optionalAuth] }, async (request) => {
    const query = parse(feedQuerySchema, request.query);
    return getForYouFeed(app, request.user?.sub ?? null, query.cursor, query.limit);
  });

  app.get('/feed/following', { preHandler: [app.authenticate] }, async (request) => {
    const query = parse(feedQuerySchema, request.query);
    return getFollowingFeed(app, request.user!.sub, query.cursor, query.limit);
  });

  app.get('/feed/bookmarks', { preHandler: [app.authenticate] }, async (request) => {
    const query = parse(feedQuerySchema, request.query);
    return getBookmarksFeed(app, request.user!.sub, query.cursor, query.limit);
  });

  app.get('/trends', async () => getTrendingHashtags(app));

  app.get('/search', { preHandler: [app.optionalAuth] }, async (request) => {
    const query = parse(searchSchema, request.query);
    return searchAll(app, query.q, query.type, request.user?.sub ?? null);
  });
};

export default feedRoutes;
