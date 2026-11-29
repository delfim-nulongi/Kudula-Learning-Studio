import { useEffect, useState } from 'react';
import { kudulaApi } from '@/src/lib/api/client';
import type { KuduVideoAssetItem, KuduVideoCatalogResponse } from '@/src/types/contracts';
import type { KuduStateId } from './types';

type CatalogListener = (catalog: KuduVideoCatalogResponse) => void;

const EMPTY_CATALOG: KuduVideoCatalogResponse = {
  items: [],
  readyCount: 0,
  totalStates: 12,
};

let cachedCatalog: KuduVideoCatalogResponse = EMPTY_CATALOG;
let hasFetched = false;
let inflightFetch: Promise<KuduVideoCatalogResponse> | null = null;
const listeners = new Set<CatalogListener>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener(cachedCatalog);
  }
}

export function setKuduVideoCatalog(next: KuduVideoCatalogResponse): void {
  cachedCatalog = next;
  hasFetched = true;
  notifyListeners();
}

export async function refreshKuduVideoCatalog(force = false): Promise<KuduVideoCatalogResponse> {
  if (!force && hasFetched) return cachedCatalog;
  if (inflightFetch) return inflightFetch;

  inflightFetch = kudulaApi
    .getKuduVideos()
    .then((res) => {
      cachedCatalog = res.data;
      hasFetched = true;
      notifyListeners();
      return cachedCatalog;
    })
    .catch(() => {
      hasFetched = true;
      return cachedCatalog;
    })
    .finally(() => {
      inflightFetch = null;
    });

  return inflightFetch;
}

export function getKuduStateVideoAsset(stateId: KuduStateId): KuduVideoAssetItem | null {
  const found = cachedCatalog.items.find((item) => item.stateId === stateId);
  return found && found.status === 'ready' && found.videoUrl ? found : null;
}

export function useKuduVideoCatalog(): {
  catalog: KuduVideoCatalogResponse;
  refresh: () => Promise<KuduVideoCatalogResponse>;
} {
  const [catalog, setCatalog] = useState<KuduVideoCatalogResponse>(cachedCatalog);

  useEffect(() => {
    const onUpdate: CatalogListener = (next) => setCatalog(next);
    listeners.add(onUpdate);
    if (!hasFetched) {
      void refreshKuduVideoCatalog();
    } else {
      setCatalog(cachedCatalog);
    }
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  return {
    catalog,
    refresh: () => refreshKuduVideoCatalog(true),
  };
}
