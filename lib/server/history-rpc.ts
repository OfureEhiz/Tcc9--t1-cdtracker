
import "server-only";

import { provider } from "@/lib/server/blockchain";

type LogFilter = Parameters<typeof provider.getLogs>[0];

type CacheEntry = {
  expiresAt: number;
  value: unknown;
};

type HistoryGlobal = typeof globalThis & {
  __charityHistoryCache?: Map<string, CacheEntry>;
  __charityHistoryPending?: Map<string, Promise<unknown>>;
};

const historyGlobal = globalThis as HistoryGlobal;

const cache =
  historyGlobal.__charityHistoryCache ??
  (historyGlobal.__charityHistoryCache = new Map());

const pending =
  historyGlobal.__charityHistoryPending ??
  (historyGlobal.__charityHistoryPending = new Map());

let rpcQueue: Promise<void> = Promise.resolve();
let lastRequestAt = 0;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(error: unknown): boolean {
  let details: string;

  try {
    details =
      typeof error === "string"
        ? error
        : JSON.stringify(error);
  } catch {
    details = String(error);
  }

  return (
    details.includes("-32005") ||
    details.toLowerCase().includes("too many requests") ||
    details.toLowerCase().includes("rate limit")
  );
}

export function getHistoryLogs(filter: LogFilter) {
  const execute = async () => {
    const minimumInterval = 500;
    const delay = minimumInterval - (Date.now() - lastRequestAt);

    if (delay > 0) {
      await wait(delay);
    }

    for (let attempt = 0; attempt <= 4; attempt++) {
      lastRequestAt = Date.now();

      try {
        return await provider.getLogs(filter);
      } catch (error) {
        if (!isRateLimitError(error) || attempt === 4) {
          throw error;
        }

        await wait(1000 * 2 ** attempt);
      }
    }

    throw new Error("Unable to retrieve blockchain history");
  };

  const result = rpcQueue.then(execute, execute);

  rpcQueue = result.then(
    () => undefined,
    () => undefined
  );

  return result;
}

export async function getCachedHistory<T>(
  key: string,
  load: () => Promise<T>
): Promise<T> {
  const existing = cache.get(key);

  if (existing && existing.expiresAt > Date.now()) {
    return existing.value as T;
  }

  const existingRequest = pending.get(key);

  if (existingRequest) {
    return existingRequest as Promise<T>;
  }

  const request = load()
    .then((value) => {
      cache.set(key, {
        value,
        expiresAt: Date.now() + 30_000,
      });

      return value;
    })
    .finally(() => {
      pending.delete(key);
    });

  pending.set(key, request);

  return request;
}
