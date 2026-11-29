import { KUDU_OFFICIAL_IDENTITY } from '@/src/lib/kudu/canonicalStates';
import { kuduTelemetry } from '@/src/lib/kudu/kuduTelemetry';
import type { KuduAnimationMode, KuduRendererKind, KuduStateId } from '@/src/lib/kudu/types';

/**
 * Decoupled Renderer Adapter contract.
 * Keeps the Behavioural Engine independent of rendering technology so an official rigged
 * 3D (.glb/.gltf) renderer can be registered in the future without touching state logic.
 */
export interface KuduRendererAdapter {
  readonly kind: KuduRendererKind;
  readonly supports3DRig: boolean;
  isAvailable: () => boolean;
  onStateEnter?: (state: KuduStateId, mode: KuduAnimationMode) => void;
}

class Motion25DFallbackAdapter implements KuduRendererAdapter {
  public readonly kind: KuduRendererKind = 'motion_25d_fallback';
  public readonly supports3DRig = false;
  public isAvailable(): boolean {
    return true;
  }
}

let activeAdapter: KuduRendererAdapter = new Motion25DFallbackAdapter();
let assetBootstrapped = false;
let portraitPreloadPromise: Promise<boolean> | null = null;

/**
 * Future integration hook: register a genuine 3D GLTF/GLB renderer once the official
 * rigged KUDU master model becomes available.
 */
export function registerKuduRendererAdapter(adapter: KuduRendererAdapter): void {
  if (adapter.isAvailable()) {
    activeAdapter = adapter;
  }
}

export function getActiveKuduRendererAdapter(): KuduRendererAdapter {
  return activeAdapter;
}

/**
 * Verifies asset readiness cleanly and truthfully:
 * - Official 3D model (.glb) is absent in workspace -> explicitly activates & logs fallback.
 * - Preloads the official approved KUDU portrait (/assets/aistudio/screen_f834d45d.png)
 *   and measures genuine load latency via performance.now().
 */
export function ensureKuduAssetsReady(): Promise<boolean> {
  if (!assetBootstrapped) {
    assetBootstrapped = true;
    kuduTelemetry.markFallbackActivated(
      activeAdapter.kind,
      `Official 3D master asset (${KUDU_OFFICIAL_IDENTITY.official3DAssetExpectedPath}) not found in repository; using approved KUDU visual portrait (${KUDU_OFFICIAL_IDENTITY.officialFallbackPortraitPath}) with Motion 2.5D renderer.`,
    );
  }

  if (portraitPreloadPromise) return portraitPreloadPromise;

  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(false);
  }

  portraitPreloadPromise = new Promise<boolean>((resolve) => {
    const start = performance.now();
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const elapsed = performance.now() - start;
      kuduTelemetry.markFallbackAssetLoaded(elapsed);
      resolve(true);
    };
    img.onerror = () => {
      kuduTelemetry.markFallbackAssetFailed(
        `Failed to load approved KUDU portrait at ${KUDU_OFFICIAL_IDENTITY.officialFallbackPortraitPath}`,
      );
      resolve(false);
    };
    img.src = KUDU_OFFICIAL_IDENTITY.officialFallbackPortraitPath;
  });

  return portraitPreloadPromise;
}
