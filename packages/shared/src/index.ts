export * from './conversation';
export * from './labels';
export * from './module-map';

export interface HealthResponse {
  status: 'ok';
  db: 'ok' | 'down';
}
