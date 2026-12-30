import type { Response } from 'express';

interface SseClient {
  id: string;
  userId?: string;
  role?: string;
  locality?: string;
  res: Response;
}

const clients = new Map<string, SseClient>();

export function addSseClient(client: SseClient): () => void {
  clients.set(client.id, client);
  client.res.write(`event: connected\ndata: ${JSON.stringify({ status: 'live', timestamp: new Date().toISOString() })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      client.res.write(`: heartbeat\n\n`);
    } catch {
      clearInterval(heartbeat);
      clients.delete(client.id);
    }
  }, 25000);

  return () => {
    clearInterval(heartbeat);
    clients.delete(client.id);
  };
}

export function broadcastEvent(
  eventName: string,
  payload: unknown,
  filter?: { userId?: string; role?: 'admin' | 'citizen'; locality?: string }
): void {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients.values()) {
    if (filter?.userId && client.userId !== filter.userId) continue;
    if (filter?.role && client.role !== filter.role) continue;
    if (filter?.locality && client.locality && client.locality !== filter.locality && filter.locality !== 'All Wards') {
      continue;
    }
    try {
      client.res.write(data);
    } catch {
      clients.delete(client.id);
    }
  }
}

export function getConnectedClientsCount(): number {
  return clients.size;
}
