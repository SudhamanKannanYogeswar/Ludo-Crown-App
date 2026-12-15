import { FEATURE_FLAGS } from '../config/featureFlags';
import {
  ALL_REMOTE_FX_PACKS,
  CAPTURE_FX_PACKS,
  MOVE_FX_PACKS,
  getAnyFxPackCatalogItem,
  getPinSkinById,
} from '../data/catalog';
import {
  AddonPackKind,
  FxFallbackCategory,
  FxPackCatalogItem,
  FxPackKind,
  FxPackSpec,
  PinSkinSpec,
  RemoteAddonManifestEntry,
  RemotePinSpec,
  VectorShapeLayer,
} from '../types';

const IDB_DB_NAME = 'ludo_crown_fx_cache_v1';
const IDB_STORE_NAME = 'packs';
const IDB_CATALOG_STORE_NAME = 'catalog';
const IDB_CATALOG_KEY = 'remote_manifest_v2';
const IDB_VERSION = 2;
const CURRENT_PACK_VERSION = 2;
const MAX_PACK_BYTES = 256 * 1024; // 256 KB strict safety cap per pack JSON
const MAX_CACHE_BYTES = 100 * 1024 * 1024; // 100 MB persistent local add-on storage

type AnyRemotePackSpec = FxPackSpec | RemotePinSpec;

interface CachedPackRecord {
  packId: string;
  kind?: AddonPackKind;
  version: number;
  sizeBytes: number;
  cachedAtMs: number;
  lastUsedMs: number;
  pinned?: boolean;
  pack: AnyRemotePackSpec;
}

interface StoredCatalogRecord {
  id: string;
  updatedAtMs: number;
  entries: RemoteAddonManifestEntry[];
}

export type FxResolution =
  | {
      tier: 1;
      packId: string;
      pack: FxPackSpec;
      fallbackCategory: FxFallbackCategory;
    }
  | {
      tier: 2;
      packId: string;
      catalogItem?: FxPackCatalogItem;
      fallbackCategory: FxFallbackCategory;
    }
  | {
      tier: 3;
      packId: string;
      fallbackCategory: 'classic';
    };

const BUILTIN_REMOTE_PACK_IDS = new Set(ALL_REMOTE_FX_PACKS.map((p) => p.id));

// In-memory fast synchronous lookup caches (hydrated from IndexedDB on launch)
const fxMemoryCache = new Map<string, CachedPackRecord>();
const pinMemoryCache = new Map<string, CachedPackRecord>();
const remoteCatalogMap = new Map<string, RemoteAddonManifestEntry>();
const inflightDownloads = new Map<
  string,
  Promise<{ ok: boolean; pack?: AnyRemotePackSpec; fromCache?: boolean; error?: string }>
>();
const cacheListeners = new Set<() => void>();
let hydrationPromise: Promise<void> | null = null;
let catalogSyncPromise: Promise<RemoteAddonManifestEntry[]> | null = null;
let lastCatalogSyncMs = 0;
let persistentStorageRequested = false;

function notifyCacheListeners() {
  cacheListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeFxCacheChanges(listener: () => void): () => void {
  cacheListeners.add(listener);
  return () => {
    cacheListeners.delete(listener);
  };
}

function isSafeColorString(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(val.trim());
}

function isSafeSvgColorOrNone(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return trimmed === 'none' || isSafeColorString(trimmed);
}

function isSafePackIdFormat(packId: unknown): packId is string {
  return (
    typeof packId === 'string' &&
    packId.length >= 1 &&
    packId.length <= 64 &&
    /^[a-zA-Z0-9_-]+$/.test(packId) &&
    packId !== 'move_classic' &&
    packId !== 'capture_classic' &&
    packId !== 'pin_classic'
  );
}

function isTrustedPackId(packId: unknown): packId is string {
  return (
    isSafePackIdFormat(packId) &&
    (BUILTIN_REMOTE_PACK_IDS.has(packId) ||
      remoteCatalogMap.has(packId) ||
      fxMemoryCache.has(packId) ||
      pinMemoryCache.has(packId))
  );
}

export function resolveCdnBaseUrl(): string {
  const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : undefined;
  const candidate =
    (env?.VITE_CDN_ASSETS_BASE_URL as string | undefined) ||
    (env?.VITE_FX_PACKS_BASE_URL as string | undefined);
  if (candidate && typeof candidate === 'string') {
    const trimmed = candidate.trim().replace(/\/+$/, '');
    if (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://localhost') ||
      trimmed.startsWith('/')
    ) {
      return trimmed;
    }
  }
  return '/fx-packs';
}

export function isExternalCdnConfigured(): boolean {
  const base = resolveCdnBaseUrl();
  return base.startsWith('https://') || base.startsWith('http://');
}

async function requestPersistentStorageOnce(): Promise<void> {
  if (persistentStorageRequested) return;
  persistentStorageRequested = true;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Best-effort persistent quota request
  }
}

function openFxDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_DB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME, { keyPath: 'packId' });
        }
        if (!db.objectStoreNames.contains(IDB_CATALOG_STORE_NAME)) {
          db.createObjectStore(IDB_CATALOG_STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function sanitizeVectorLayer(raw: unknown): VectorShapeLayer | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const fill = isSafeSvgColorOrNone(obj.fill) ? obj.fill.trim() : undefined;
  const stroke = isSafeSvgColorOrNone(obj.stroke) ? obj.stroke.trim() : undefined;
  const strokeWidth =
    typeof obj.strokeWidth === 'number' && Number.isFinite(obj.strokeWidth)
      ? Math.max(0.2, Math.min(4, obj.strokeWidth))
      : undefined;
  const opacity =
    typeof obj.opacity === 'number' && Number.isFinite(obj.opacity)
      ? Math.max(0.05, Math.min(1, obj.opacity))
      : undefined;

  if (obj.type === 'circle') {
    if (
      typeof obj.cx !== 'number' ||
      typeof obj.cy !== 'number' ||
      typeof obj.r !== 'number' ||
      !Number.isFinite(obj.cx) ||
      !Number.isFinite(obj.cy) ||
      !Number.isFinite(obj.r)
    ) {
      return null;
    }
    return {
      type: 'circle',
      cx: Math.max(-14, Math.min(14, obj.cx)),
      cy: Math.max(-14, Math.min(14, obj.cy)),
      r: Math.max(0.3, Math.min(12, obj.r)),
      ...(fill ? { fill } : {}),
      ...(stroke ? { stroke } : {}),
      ...(strokeWidth !== undefined ? { strokeWidth } : {}),
      ...(opacity !== undefined ? { opacity } : {}),
    };
  }

  if (obj.type === 'rect') {
    if (
      typeof obj.x !== 'number' ||
      typeof obj.y !== 'number' ||
      typeof obj.width !== 'number' ||
      typeof obj.height !== 'number' ||
      !Number.isFinite(obj.x) ||
      !Number.isFinite(obj.y) ||
      !Number.isFinite(obj.width) ||
      !Number.isFinite(obj.height)
    ) {
      return null;
    }
    const rx =
      typeof obj.rx === 'number' && Number.isFinite(obj.rx)
        ? Math.max(0, Math.min(10, obj.rx))
        : undefined;
    return {
      type: 'rect',
      x: Math.max(-14, Math.min(14, obj.x)),
      y: Math.max(-14, Math.min(14, obj.y)),
      width: Math.max(0.4, Math.min(26, obj.width)),
      height: Math.max(0.4, Math.min(26, obj.height)),
      ...(rx !== undefined ? { rx } : {}),
      ...(fill ? { fill } : {}),
      ...(stroke ? { stroke } : {}),
      ...(strokeWidth !== undefined ? { strokeWidth } : {}),
      ...(opacity !== undefined ? { opacity } : {}),
    };
  }

  if (obj.type === 'polygon') {
    if (
      typeof obj.points !== 'string' ||
      obj.points.length < 5 ||
      obj.points.length > 260 ||
      !/^[0-9.,\s+-]+$/.test(obj.points)
    ) {
      return null;
    }
    return {
      type: 'polygon',
      points: obj.points.trim(),
      ...(fill ? { fill } : {}),
      ...(stroke ? { stroke } : {}),
      ...(strokeWidth !== undefined ? { strokeWidth } : {}),
      ...(opacity !== undefined ? { opacity } : {}),
    };
  }

  if (obj.type === 'path') {
    if (
      typeof obj.d !== 'string' ||
      obj.d.length < 3 ||
      obj.d.length > 600 ||
      !/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/.test(obj.d)
    ) {
      return null;
    }
    return {
      type: 'path',
      d: obj.d.trim(),
      ...(fill ? { fill } : {}),
      ...(stroke ? { stroke } : {}),
      ...(strokeWidth !== undefined ? { strokeWidth } : {}),
      ...(opacity !== undefined ? { opacity } : {}),
    };
  }

  return null;
}

function validateRemoteFxPack(raw: unknown, expectedPackId: string): FxPackSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.packId !== expectedPackId || !isSafePackIdFormat(obj.packId)) return null;
  if (obj.kind !== 'move' && obj.kind !== 'capture') return null;
  if (typeof obj.version !== 'number' || !Number.isFinite(obj.version) || obj.version < 1) return null;
  if (typeof obj.name !== 'string' || obj.name.length < 1 || obj.name.length > 64) return null;
  if (typeof obj.durationMs !== 'number' || obj.durationMs < 120 || obj.durationMs > 2000) return null;

  const fallback = obj.fallbackCategory;
  if (
    fallback !== 'classic' &&
    fallback !== 'energy' &&
    fallback !== 'warp' &&
    fallback !== 'impact' &&
    fallback !== 'shield'
  ) {
    return null;
  }

  const pal = obj.palette as Record<string, unknown> | undefined;
  if (
    !pal ||
    !isSafeColorString(pal.primary) ||
    !isSafeColorString(pal.secondary) ||
    !isSafeColorString(pal.glow) ||
    !isSafeColorString(pal.core)
  ) {
    return null;
  }

  const sanitized: FxPackSpec = {
    packId: obj.packId,
    kind: obj.kind,
    version: Math.floor(obj.version),
    name: obj.name.trim(),
    durationMs: Math.round(obj.durationMs),
    fallbackCategory: fallback,
    palette: {
      primary: pal.primary,
      secondary: pal.secondary,
      glow: pal.glow,
      core: pal.core,
    },
  };

  if (obj.kind === 'move' && obj.moveFx && typeof obj.moveFx === 'object') {
    const mf = obj.moveFx as Record<string, unknown>;
    const trailStyle =
      mf.trailStyle === 'flame' || mf.trailStyle === 'portal' || mf.trailStyle === 'bolt'
        ? mf.trailStyle
        : 'flame';
    const ringStyle =
      mf.ringStyle === 'pulse' || mf.ringStyle === 'runes' || mf.ringStyle === 'spark'
        ? mf.ringStyle
        : 'pulse';
    sanitized.moveFx = {
      trailStyle,
      ringStyle,
      particleCount:
        typeof mf.particleCount === 'number'
          ? Math.max(2, Math.min(16, Math.round(mf.particleCount)))
          : 8,
      strokeWidth:
        typeof mf.strokeWidth === 'number'
          ? Math.max(1.5, Math.min(10, mf.strokeWidth))
          : 5,
      afterburnerScale:
        typeof mf.afterburnerScale === 'number'
          ? Math.max(0.8, Math.min(2, mf.afterburnerScale))
          : 1.25,
      smokePuffs: Boolean(mf.smokePuffs),
      smokeColor: isSafeColorString(mf.smokeColor) ? mf.smokeColor : '#E2E8F0',
    };
  }

  if (obj.kind === 'capture' && obj.captureFx && typeof obj.captureFx === 'object') {
    const cf = obj.captureFx as Record<string, unknown>;
    const delivery =
      cf.delivery === 'projectile' || cf.delivery === 'beam' || cf.delivery === 'shield_ricochet'
        ? cf.delivery
        : 'projectile';
    sanitized.captureFx = {
      delivery,
      arcHeight:
        typeof cf.arcHeight === 'number' ? Math.max(0, Math.min(64, cf.arcHeight)) : 32,
      showReticle: Boolean(cf.showReticle),
      rayCount:
        typeof cf.rayCount === 'number' ? Math.max(4, Math.min(16, Math.round(cf.rayCount))) : 10,
      shockwaveRadius:
        typeof cf.shockwaveRadius === 'number'
          ? Math.max(16, Math.min(60, cf.shockwaveRadius))
          : 40,
      smokePlume: Boolean(cf.smokePlume),
      boardShakePx:
        typeof cf.boardShakePx === 'number' ? Math.max(0, Math.min(8, cf.boardShakePx)) : 3,
      shrapnelCount:
        typeof cf.shrapnelCount === 'number'
          ? Math.max(0, Math.min(16, Math.round(cf.shrapnelCount)))
          : 8,
    };
  }

  return sanitized;
}

function validateRemotePinSpec(raw: unknown, expectedPackId: string): RemotePinSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.packId !== expectedPackId || !isSafePackIdFormat(obj.packId)) return null;
  if (obj.kind !== 'pin') return null;
  if (typeof obj.version !== 'number' || !Number.isFinite(obj.version) || obj.version < 1) return null;
  if (typeof obj.name !== 'string' || obj.name.length < 1 || obj.name.length > 64) return null;
  if (!isSafeColorString(obj.accentPrimary) || !isSafeColorString(obj.accentSecondary)) return null;
  if (!Array.isArray(obj.layers) || obj.layers.length < 1 || obj.layers.length > 24) return null;

  const layers: VectorShapeLayer[] = [];
  for (const layerRaw of obj.layers) {
    const clean = sanitizeVectorLayer(layerRaw);
    if (clean) layers.push(clean);
  }
  if (layers.length === 0) return null;

  return {
    packId: obj.packId,
    kind: 'pin',
    version: Math.floor(obj.version),
    name: obj.name.trim(),
    description:
      typeof obj.description === 'string' ? obj.description.trim().slice(0, 140) : undefined,
    seasonTag: typeof obj.seasonTag === 'string' ? obj.seasonTag.trim().slice(0, 32) : undefined,
    accentPrimary: obj.accentPrimary.trim(),
    accentSecondary: obj.accentSecondary.trim(),
    layers,
  };
}

function validateAnyRemotePack(raw: unknown, expectedPackId: string): AnyRemotePackSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const kind = (raw as Record<string, unknown>).kind;
  if (kind === 'pin') {
    return validateRemotePinSpec(raw, expectedPackId);
  }
  return validateRemoteFxPack(raw, expectedPackId);
}

function sanitizeManifestEntry(raw: unknown): RemoteAddonManifestEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isSafePackIdFormat(obj.packId)) return null;
  if (obj.kind !== 'move' && obj.kind !== 'capture' && obj.kind !== 'pin') return null;
  if (typeof obj.version !== 'number' || !Number.isFinite(obj.version) || obj.version < 1) return null;
  if (
    typeof obj.file !== 'string' ||
    obj.file.length < 3 ||
    obj.file.length > 128 ||
    obj.file.includes('..') ||
    obj.file.startsWith('http') ||
    !/^[a-zA-Z0-9_/-]+\.json$/.test(obj.file)
  ) {
    return null;
  }

  const sizeBytes =
    typeof obj.sizeBytes === 'number' && Number.isFinite(obj.sizeBytes) && obj.sizeBytes >= 0
      ? Math.min(MAX_PACK_BYTES, Math.round(obj.sizeBytes))
      : 1500;

  const fallbackCategory: FxFallbackCategory | undefined =
    obj.fallbackCategory === 'classic' ||
    obj.fallbackCategory === 'energy' ||
    obj.fallbackCategory === 'warp' ||
    obj.fallbackCategory === 'impact' ||
    obj.fallbackCategory === 'shield'
      ? obj.fallbackCategory
      : undefined;

  const iconKind: FxPackCatalogItem['iconKind'] | undefined =
    obj.iconKind === 'classic' ||
    obj.iconKind === 'flame' ||
    obj.iconKind === 'portal' ||
    obj.iconKind === 'bolt' ||
    obj.iconKind === 'grenade' ||
    obj.iconKind === 'laser' ||
    obj.iconKind === 'shield'
      ? obj.iconKind
      : undefined;

  return {
    packId: obj.packId,
    kind: obj.kind,
    version: Math.floor(obj.version),
    sizeBytes,
    file: obj.file,
    name: typeof obj.name === 'string' ? obj.name.trim().slice(0, 64) : undefined,
    description:
      typeof obj.description === 'string' ? obj.description.trim().slice(0, 140) : undefined,
    priceCoins:
      typeof obj.priceCoins === 'number' && Number.isFinite(obj.priceCoins) && obj.priceCoins >= 0
        ? Math.min(100000, Math.round(obj.priceCoins))
        : undefined,
    currency: obj.currency === 'gems' ? 'gems' : obj.currency === 'coins' ? 'coins' : undefined,
    seasonTag: typeof obj.seasonTag === 'string' ? obj.seasonTag.trim().slice(0, 32) : undefined,
    fallbackCategory,
    swatchPrimary: isSafeColorString(obj.swatchPrimary) ? obj.swatchPrimary.trim() : undefined,
    swatchSecondary: isSafeColorString(obj.swatchSecondary) ? obj.swatchSecondary.trim() : undefined,
    iconKind,
    accentPrimary: isSafeColorString(obj.accentPrimary) ? obj.accentPrimary.trim() : undefined,
    accentSecondary: isSafeColorString(obj.accentSecondary)
      ? obj.accentSecondary.trim()
      : undefined,
  };
}

async function persistRecordToIdb(record: CachedPackRecord): Promise<void> {
  const db = await openFxDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    await enforceLruCacheCap(db);
  } catch {
    // ignore storage quota errors; memoryCache remains intact
  } finally {
    db.close();
  }
}

async function persistCatalogToIdb(entries: RemoteAddonManifestEntry[]): Promise<void> {
  const db = await openFxDb();
  if (!db) return;
  try {
    if (!db.objectStoreNames.contains(IDB_CATALOG_STORE_NAME)) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_CATALOG_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_CATALOG_STORE_NAME);
      const record: StoredCatalogRecord = {
        id: IDB_CATALOG_KEY,
        updatedAtMs: Date.now(),
        entries,
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore catalog storage failure
  } finally {
    db.close();
  }
}

async function enforceLruCacheCap(db: IDBDatabase): Promise<void> {
  try {
    const records = await new Promise<CachedPackRecord[]>((resolve) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as CachedPackRecord[]) : []);
      req.onerror = () => resolve([]);
    });

    let total = records.reduce((acc, r) => acc + (r.sizeBytes || 0), 0);
    if (total <= MAX_CACHE_BYTES) return;

    // Never evict user-pinned packs before unpinned background prefetches
    const sortedOldest = [...records].sort((a, b) => {
      const pinDiff = Number(Boolean(a.pinned)) - Number(Boolean(b.pinned));
      if (pinDiff !== 0) return pinDiff;
      return (a.lastUsedMs || 0) - (b.lastUsedMs || 0);
    });
    const toDelete: string[] = [];
    for (const rec of sortedOldest) {
      if (total <= MAX_CACHE_BYTES) break;
      toDelete.push(rec.packId);
      total -= rec.sizeBytes || 0;
    }

    if (toDelete.length > 0) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        for (const id of toDelete) {
          store.delete(id);
          fxMemoryCache.delete(id);
          pinMemoryCache.delete(id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  } catch {
    // ignore eviction errors
  }
}

function indexMemoryRecord(rec: CachedPackRecord) {
  if (rec.pack.kind === 'pin') {
    pinMemoryCache.set(rec.packId, rec);
  } else {
    fxMemoryCache.set(rec.packId, rec);
  }
}

/**
 * Hydrates in-memory FX, pin, and CDN catalog index from IndexedDB once per session so
 * saved packs and animations render immediately at 0ms delay and stay downloaded across restarts.
 */
export function hydrateFxCacheIndex(): Promise<void> {
  if (hydrationPromise) return hydrationPromise;
  hydrationPromise = (async () => {
    const db = await openFxDb();
    if (!db) return;
    try {
      const records = await new Promise<CachedPackRecord[]>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly');
        const store = tx.objectStore(IDB_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () =>
          resolve(Array.isArray(req.result) ? (req.result as CachedPackRecord[]) : []);
        req.onerror = () => resolve([]);
      });
      for (const rec of records) {
        if (!rec || !isSafePackIdFormat(rec.packId)) continue;
        const minVersion = rec.pack?.kind === 'pin' ? 1 : CURRENT_PACK_VERSION;
        if (rec.version >= minVersion) {
          const validated = validateAnyRemotePack(rec.pack, rec.packId);
          if (validated) {
            indexMemoryRecord({ ...rec, pack: validated });
          }
        }
      }

      if (db.objectStoreNames.contains(IDB_CATALOG_STORE_NAME)) {
        const storedCatalog = await new Promise<StoredCatalogRecord | null>((resolve) => {
          const tx = db.transaction(IDB_CATALOG_STORE_NAME, 'readonly');
          const store = tx.objectStore(IDB_CATALOG_STORE_NAME);
          const req = store.get(IDB_CATALOG_KEY);
          req.onsuccess = () => resolve((req.result as StoredCatalogRecord) || null);
          req.onerror = () => resolve(null);
        });
        if (storedCatalog && Array.isArray(storedCatalog.entries)) {
          for (const rawEntry of storedCatalog.entries) {
            const clean = sanitizeManifestEntry(rawEntry);
            if (clean) remoteCatalogMap.set(clean.packId, clean);
          }
        }
      }
      notifyCacheListeners();
    } catch {
      // ignore read errors
    } finally {
      db.close();
    }
  })();
  return hydrationPromise;
}

// Kick off passive hydration safely in browser environments
if (typeof window !== 'undefined') {
  void hydrateFxCacheIndex();
}

/**
 * Fetches `${CDN_BASE}/manifest.json` (zero Firebase reads) so newly published seasonal pins,
 * add-ons, and animations on your CDN automatically appear in the shop and persist offline.
 */
export async function syncRemoteAddonCatalog(opts?: {
  force?: boolean;
  timeoutMs?: number;
}): Promise<RemoteAddonManifestEntry[]> {
  await hydrateFxCacheIndex();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Array.from(remoteCatalogMap.values());
  }
  const now = Date.now();
  if (!opts?.force && lastCatalogSyncMs > 0 && now - lastCatalogSyncMs < 120_000) {
    return Array.from(remoteCatalogMap.values());
  }
  if (catalogSyncPromise) return catalogSyncPromise;

  catalogSyncPromise = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutMs = Math.max(500, opts?.timeoutMs ?? 4000);
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const url = `${resolveCdnBaseUrl()}/manifest.json`;
      const res = await fetch(url, {
        method: 'GET',
        cache: 'no-cache',
        signal: controller?.signal,
      });
      if (!res.ok) {
        return Array.from(remoteCatalogMap.values());
      }
      const rawText = await res.text();
      if (rawText.length > MAX_PACK_BYTES) {
        return Array.from(remoteCatalogMap.values());
      }
      const parsed = JSON.parse(rawText) as { packs?: unknown[] };
      if (!parsed || !Array.isArray(parsed.packs)) {
        return Array.from(remoteCatalogMap.values());
      }
      const cleanEntries: RemoteAddonManifestEntry[] = [];
      remoteCatalogMap.clear();
      for (const rawEntry of parsed.packs.slice(0, 120)) {
        const entry = sanitizeManifestEntry(rawEntry);
        if (entry) {
          remoteCatalogMap.set(entry.packId, entry);
          cleanEntries.push(entry);
        }
      }
      lastCatalogSyncMs = Date.now();
      await persistCatalogToIdb(cleanEntries);
      notifyCacheListeners();
      return cleanEntries;
    } catch {
      return Array.from(remoteCatalogMap.values());
    } finally {
      if (timer) clearTimeout(timer);
      catalogSyncPromise = null;
    }
  })();

  return catalogSyncPromise;
}

export function getCachedPackIds(): Set<string> {
  return new Set([...fxMemoryCache.keys(), ...pinMemoryCache.keys()]);
}

export function getCachedPackSync(packId?: string): FxPackSpec | null {
  if (!packId || !isSafePackIdFormat(packId)) return null;
  const rec = fxMemoryCache.get(packId);
  if (!rec || rec.pack.kind === 'pin') return null;
  rec.lastUsedMs = Date.now();
  return rec.pack;
}

export function getCachedPinPackSync(pinId?: string): RemotePinSpec | null {
  if (!pinId || !isSafePackIdFormat(pinId)) return null;
  const rec = pinMemoryCache.get(pinId);
  if (!rec || rec.pack.kind !== 'pin') return null;
  rec.lastUsedMs = Date.now();
  return rec.pack;
}

export function getMergedMoveFxCatalog(): FxPackCatalogItem[] {
  const seen = new Set(MOVE_FX_PACKS.map((p) => p.id));
  const merged = [...MOVE_FX_PACKS];
  for (const entry of remoteCatalogMap.values()) {
    if (entry.kind === 'move' && !seen.has(entry.packId)) {
      seen.add(entry.packId);
      merged.push({
        id: entry.packId,
        kind: 'move',
        name: entry.name || entry.packId,
        description:
          entry.description || 'Animated move trail saved on your device for instant offline play.',
        priceCoins: entry.priceCoins ?? 12000,
        currency: entry.currency || 'coins',
        isRemote: true,
        estimatedBytes: entry.sizeBytes,
        fallbackCategory: entry.fallbackCategory || 'energy',
        swatchPrimary: entry.swatchPrimary || '#0EA5E9',
        swatchSecondary: entry.swatchSecondary || '#7DD3FC',
        iconKind: entry.iconKind || 'flame',
        seasonTag: entry.seasonTag,
      });
    }
  }
  return merged;
}

export function getMergedCaptureFxCatalog(): FxPackCatalogItem[] {
  const seen = new Set(CAPTURE_FX_PACKS.map((p) => p.id));
  const merged = [...CAPTURE_FX_PACKS];
  for (const entry of remoteCatalogMap.values()) {
    if (entry.kind === 'capture' && !seen.has(entry.packId)) {
      seen.add(entry.packId);
      merged.push({
        id: entry.packId,
        kind: 'capture',
        name: entry.name || entry.packId,
        description:
          entry.description || 'Animated capture finisher saved on your device for offline play.',
        priceCoins: entry.priceCoins ?? 15000,
        currency: entry.currency || 'coins',
        isRemote: true,
        estimatedBytes: entry.sizeBytes,
        fallbackCategory: entry.fallbackCategory || 'impact',
        swatchPrimary: entry.swatchPrimary || '#EF4444',
        swatchSecondary: entry.swatchSecondary || '#FACC15',
        iconKind: entry.iconKind || 'grenade',
        seasonTag: entry.seasonTag,
      });
    }
  }
  return merged;
}

export function getRemotePinSkinsCatalog(): PinSkinSpec[] {
  const pins: PinSkinSpec[] = [];
  for (const entry of remoteCatalogMap.values()) {
    if (entry.kind !== 'pin') continue;
    const cached = getCachedPinPackSync(entry.packId);
    pins.push({
      id: entry.packId,
      name: cached?.name || entry.name || entry.packId,
      description:
        cached?.description ||
        entry.description ||
        'Bonus seasonal pin crest saved locally on your device.',
      priceCoins: entry.priceCoins ?? 14000,
      currency: entry.currency || 'coins',
      emblem: 'remote_vector',
      accentPrimary: cached?.accentPrimary || entry.accentPrimary || '#2563EB',
      accentSecondary: cached?.accentSecondary || entry.accentSecondary || '#FACC15',
      seasonTag: cached?.seasonTag || entry.seasonTag || 'Seasonal Bonus',
      isRemote: true,
      estimatedBytes: entry.sizeBytes,
      remoteLayers: cached?.layers,
    });
  }
  return pins;
}

export function resolvePinSkinSpec(pinId?: string): PinSkinSpec {
  const cached = getCachedPinPackSync(pinId);
  if (cached) {
    return {
      id: cached.packId,
      name: cached.name,
      description: cached.description || 'Downloaded seasonal pin add-on.',
      priceCoins: remoteCatalogMap.get(cached.packId)?.priceCoins ?? 14000,
      currency: remoteCatalogMap.get(cached.packId)?.currency || 'coins',
      emblem: 'remote_vector',
      accentPrimary: cached.accentPrimary,
      accentSecondary: cached.accentSecondary,
      seasonTag: cached.seasonTag,
      isRemote: true,
      remoteLayers: cached.layers,
    };
  }
  const manifestPin = getRemotePinSkinsCatalog().find((p) => p.id === pinId);
  if (manifestPin) return manifestPin;
  return getPinSkinById(pinId);
}

export function getAllDownloadableRemotePackIds(): string[] {
  const ids = new Set<string>(BUILTIN_REMOTE_PACK_IDS);
  for (const entry of remoteCatalogMap.values()) {
    ids.add(entry.packId);
  }
  return Array.from(ids);
}

export async function downloadAndCacheFxPack(
  packId: string,
  opts?: { timeoutMs?: number; forceRefresh?: boolean; pinned?: boolean }
): Promise<{ ok: boolean; pack?: AnyRemotePackSpec; fromCache?: boolean; error?: string }> {
  if (!FEATURE_FLAGS.HERO_FX_PHASE_1) {
    return { ok: false, error: 'Hero FX packs are currently disabled.' };
  }
  if (!isSafePackIdFormat(packId)) {
    return { ok: false, error: 'Unknown or untrusted add-on pack identifier.' };
  }

  await hydrateFxCacheIndex();
  if (opts?.pinned !== false) {
    void requestPersistentStorageOnce();
  }

  const manifestEntry = remoteCatalogMap.get(packId);
  const targetVersion = manifestEntry?.version ?? CURRENT_PACK_VERSION;

  if (!opts?.forceRefresh) {
    const existing = fxMemoryCache.get(packId) || pinMemoryCache.get(packId);
    if (existing && existing.version >= targetVersion) {
      existing.lastUsedMs = Date.now();
      return { ok: true, pack: existing.pack, fromCache: true };
    }
  }

  const inflight = inflightDownloads.get(packId);
  if (inflight) return inflight;

  const task = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutMs = Math.max(250, opts?.timeoutMs ?? 6000);
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const relativeFile = manifestEntry?.file || `${encodeURIComponent(packId)}.json`;
      const url = `${resolveCdnBaseUrl()}/${relativeFile.replace(/^\/+/, '')}`;
      const res = await fetch(url, {
        method: 'GET',
        cache: 'no-cache',
        signal: controller?.signal,
      });
      if (!res.ok) {
        return { ok: false, error: `Pack download failed (HTTP ${res.status}).` };
      }

      const rawText = await res.text();
      if (rawText.length > MAX_PACK_BYTES) {
        return { ok: false, error: 'Pack exceeds safe size limit.' };
      }

      const parsed = JSON.parse(rawText) as unknown;
      const validated = validateAnyRemotePack(parsed, packId);
      if (!validated) {
        return { ok: false, error: 'Pack schema validation failed.' };
      }

      const now = Date.now();
      const record: CachedPackRecord = {
        packId,
        kind: validated.kind,
        version: validated.version,
        sizeBytes: rawText.length,
        cachedAtMs: now,
        lastUsedMs: now,
        pinned: opts?.pinned !== false,
        pack: validated,
      };
      indexMemoryRecord(record);
      await persistRecordToIdb(record);
      notifyCacheListeners();

      return { ok: true, pack: validated, fromCache: false };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      return { ok: false, error: msg };
    } finally {
      if (timer) clearTimeout(timer);
      inflightDownloads.delete(packId);
    }
  })();

  inflightDownloads.set(packId, task);
  return task;
}

export async function downloadAllRemotePacks(opts?: {
  forceRefresh?: boolean;
}): Promise<{ okCount: number; total: number }> {
  await syncRemoteAddonCatalog({ force: Boolean(opts?.forceRefresh) });
  const ids = getAllDownloadableRemotePackIds();
  const results = await Promise.allSettled(
    ids.map((id) =>
      downloadAndCacheFxPack(id, {
        forceRefresh: opts?.forceRefresh,
        pinned: true,
        timeoutMs: 6500,
      })
    )
  );
  const okCount = results.filter((r) => r.status === 'fulfilled' && r.value.ok).length;
  return { okCount, total: ids.length };
}

/**
 * Non-blocking best-effort background prefetch for equipped FX/pin packs on the current table.
 * Never stalls dice rolls, turn timers, or board rendering.
 */
export async function prewarmTableFxPacks(
  packIds: (string | undefined)[],
  timeoutMs = 1500
): Promise<void> {
  if (!FEATURE_FLAGS.HERO_FX_PHASE_1) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  await hydrateFxCacheIndex();
  const uniqueIds = Array.from(
    new Set(packIds.filter((id): id is string => Boolean(id) && isSafePackIdFormat(id)))
  );
  const missing = uniqueIds.filter(
    (id) =>
      !fxMemoryCache.has(id) &&
      !pinMemoryCache.has(id) &&
      isTrustedPackId(id)
  );
  if (missing.length === 0) return;

  await Promise.allSettled(
    missing.map((id) => downloadAndCacheFxPack(id, { timeoutMs, pinned: false }))
  );
}

/**
 * 3-Tier Fallback Ladder (synchronous during animation frame):
 * - Tier 1: Cached remote vector pack from IndexedDB/memory
 * - Tier 2: Built-in <1KB color-matched SVG fallback if offline / missing / unknown future ID
 * - Tier 3: Clean classic animation if classic ID, reduced-motion, or Phase 1 rolled back
 */
export function resolveFxWithFallback(kind: FxPackKind, fxId?: string): FxResolution {
  const defaultClassic = kind === 'move' ? 'move_classic' : 'capture_classic';
  const cleanId = typeof fxId === 'string' && fxId.trim() ? fxId.trim() : defaultClassic;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!FEATURE_FLAGS.HERO_FX_PHASE_1 || prefersReducedMotion || cleanId === defaultClassic) {
    return {
      tier: 3,
      packId: defaultClassic,
      fallbackCategory: 'classic',
    };
  }

  // Tier 1: Check cached remote pack
  const cached = getCachedPackSync(cleanId);
  if (cached && cached.kind === kind) {
    return {
      tier: 1,
      packId: cleanId,
      pack: cached,
      fallbackCategory: cached.fallbackCategory,
    };
  }

  // Tier 2: Built-in or manifest lightweight vector fallback (also safely handles unknown future IDs)
  const manifestCatalog =
    kind === 'move' ? getMergedMoveFxCatalog() : getMergedCaptureFxCatalog();
  const catalogItem =
    manifestCatalog.find((p) => p.id === cleanId) || getAnyFxPackCatalogItem(cleanId);
  const fallbackCategory: FxFallbackCategory =
    catalogItem && catalogItem.kind === kind
      ? catalogItem.fallbackCategory
      : kind === 'move'
        ? 'energy'
        : 'impact';

  return {
    tier: 2,
    packId: cleanId,
    catalogItem: catalogItem && catalogItem.kind === kind ? catalogItem : undefined,
    fallbackCategory,
  };
}

export async function getFxCacheStats(): Promise<{
  count: number;
  totalBytes: number;
  packIds: string[];
}> {
  await hydrateFxCacheIndex();
  let totalBytes = 0;
  const packIds: string[] = [];
  for (const [id, rec] of fxMemoryCache.entries()) {
    packIds.push(id);
    totalBytes += rec.sizeBytes || 0;
  }
  for (const [id, rec] of pinMemoryCache.entries()) {
    packIds.push(id);
    totalBytes += rec.sizeBytes || 0;
  }
  return {
    count: packIds.length,
    totalBytes,
    packIds,
  };
}

export async function clearFxCache(): Promise<void> {
  fxMemoryCache.clear();
  pinMemoryCache.clear();
  const db = await openFxDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        tx.objectStore(IDB_STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore clear errors
    } finally {
      db.close();
    }
  }
  notifyCacheListeners();
}
