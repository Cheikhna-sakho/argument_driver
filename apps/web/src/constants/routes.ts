export const ROUTES = {
  home: '/',
  conversation: (id: string) => `/c/${id}`,
  report: (id: string) => `/c/${id}/report`,
} as const;

// Which screen a pathname belongs to (the navigation highlights it).
export const ROUTE_PATTERNS = {
  conversation: /^\/c\/[^/]+$/,
  report: /^\/c\/[^/]+\/report$/,
  // Captures the conversation id of both screens
  conversationId: /^\/c\/([^/]+)/,
} as const;
