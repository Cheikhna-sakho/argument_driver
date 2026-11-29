// Access to the NestJS API. The frontend only talks to it.
import { API_URL } from '@/constants/api';
import { SHARED_CONTENT } from '@/constants/content';
import { interpolate } from '@/utils/content';

const content = SHARED_CONTENT.errors;

// Every failure leaves the client as an ApiError whose message is in French and can be shown
// as is: the screens only read `error.message`, and `status` when a case needs its own text.
export class ApiError extends Error {
  constructor(
    readonly status: number, // 0: no response at all
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...init?.headers },
    });
  } catch {
    // No response: API stopped, network down, CORS refusal…
    throw new ApiError(0, interpolate(content.apiDown, { url: API_URL }));
  }
  if (!response.ok) {
    // Nest puts the reason in `message`: a French sentence for our own errors,
    // a list of issues for a rejected body (400).
    const body = await response.json().catch(() => null);
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    throw new ApiError(response.status, message ?? interpolate(content.status, { status: response.status }));
  }
  return response.json();
}

const API = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
};

export default API;
