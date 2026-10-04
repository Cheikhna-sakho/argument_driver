export * from './conversation';
export * from './module-map';

export interface HealthResponse {
  status: 'ok';
  db: 'ok' | 'down';
}
