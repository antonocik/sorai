export const postHref = (id: string) => `/p?id=${encodeURIComponent(id)}`;

export const profileHref = (username: string) => `/u?username=${encodeURIComponent(username)}`;

export const liveHref = (id: string) => `/live/watch?id=${encodeURIComponent(id)}`;

export const demoAsset = (path: string) =>
  `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}${path.startsWith('/') ? path : `/${path}`}`;
