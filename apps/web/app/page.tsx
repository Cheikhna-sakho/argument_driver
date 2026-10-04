import type { HealthResponse } from '@app/shared';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

async function getHealth(): Promise<HealthResponse | null> {
  try {
    const res = await fetch(`${API_URL}/health`, { cache: 'no-store' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export default async function Home() {
  const health = await getHealth();
  return (
    <main>
      <h1>Moteur d&apos;arguments</h1>
      <p>API : {health ? '✅ joignable' : '❌ injoignable'}</p>
      <p>Base : {health?.db === 'ok' ? '✅ connectée' : '❌ indisponible'}</p>
    </main>
  );
}
