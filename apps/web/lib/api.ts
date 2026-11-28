import type {
  ConversationDto,
  EvalReferenceDto,
  ModuleSummaryDto,
  PostMessageBody,
  TurnResponseDto,
} from '@app/shared';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError(0, `API injoignable (${API_URL}). Est-elle lancée ?`);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    throw new ApiError(res.status, message ?? `Erreur HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  createConversation: () => request<ConversationDto>('/conversations', { method: 'POST' }),
  getConversation: (id: string) => request<ConversationDto>(`/conversations/${id}`),
  postMessage: (id: string, body: PostMessageBody) =>
    request<TurnResponseDto>(`/conversations/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  currentModule: () => request<ModuleSummaryDto>('/modules/current'),
  reference: () => request<{ reference: EvalReferenceDto | null }>('/evals/reference'),
};
