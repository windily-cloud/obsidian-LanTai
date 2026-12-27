import type { GalleryImage } from '../../storage/gallery-source.ts';

/** Exposed for unit tests. */
export const IMAGE_DIMENSIONS_STORAGE_KEY = 'lantai-image-dimensions';
const IMAGE_DIMENSIONS_MAX_ENTRIES = 500;
/** Exposed for unit tests. */
export const IMAGE_DIMENSIONS_FLUSH_DELAY_MS = 300;

const DEFAULT_ASPECT_HEIGHT = 3;
const DEFAULT_ASPECT_WIDTH = 4;
const ENTRY_HEIGHT_INDEX = 2;
const ENTRY_KEY_INDEX = 0;
const ENTRY_TUPLE_LENGTH = 3;
const ENTRY_WIDTH_INDEX = 1;
const MIN_POSITIVE = 0;

export const DEFAULT_ASPECT_RATIO = DEFAULT_ASPECT_WIDTH / DEFAULT_ASPECT_HEIGHT;
/** Exposed for unit tests. */
export const MAX_ASPECT_RATIO = 2.5;
/** Exposed for unit tests. */
export const MIN_ASPECT_RATIO = 0.4;

/** Exposed for unit tests. */
export interface ImageDimensionStorage {
	load(key: string): unknown;
	save(key: string, data: unknown): void;
}

interface ImageDimensionCacheConstructorParams {
	readonly maxEntries?: number;
	readonly storage: ImageDimensionStorage;
	readonly timerHost?: ImageDimensionTimerHost;
}

interface ImageDimensions {
	readonly height: number;
	readonly width: number;
}

interface ImageDimensionTimerHost {
	clearTimeout(id: number): void;
	setTimeout(callback: () => void, delayMs: number): number;
}

type PersistedDimensionEntry = readonly [string, number, number];

interface ResolveAspectRatioParams {
	readonly cached?: ImageDimensions;
	readonly image: GalleryImage;
	readonly natural?: ImageDimensions;
}

export class ImageDimensionCache {
	private dirty = false;
	private readonly entries = new Map<string, ImageDimensions>();
	private flushTimer: number | undefined;
	private readonly maxEntries: number;
	private readonly storage: ImageDimensionStorage;
	private readonly timerHost: ImageDimensionTimerHost;

	public constructor(params: ImageDimensionCacheConstructorParams) {
		this.maxEntries = params.maxEntries ?? IMAGE_DIMENSIONS_MAX_ENTRIES;
		this.storage = params.storage;
		this.timerHost = params.timerHost ?? defaultTimerHost();
		this.hydrate();
	}

	public flush(): void {
		this.clearTimer();
		if (!this.dirty) {
			return;
		}
		this.dirty = false;
		const payload: PersistedDimensionEntry[] = Array.from(
			this.entries.entries(),
			([key, dims]) => [key, dims.width, dims.height]
		);
		try {
			this.storage.save(IMAGE_DIMENSIONS_STORAGE_KEY, payload);
		} catch {
			// 存储配额受限时静默退回内存缓存。
		}
	}

	public get(key: string): ImageDimensions | undefined {
		return this.entries.get(key);
	}

	public remember(key: string, width: number, height: number): void {
		if (!isValidDimensions(width, height)) {
			return;
		}
		const existing = this.entries.get(key);
		if (existing?.width === width && existing.height === height) {
			return;
		}
		this.entries.delete(key);
		this.entries.set(key, { height, width });
		while (this.entries.size > this.maxEntries) {
			const oldest = this.entries.keys().next().value;
			if (oldest === undefined) {
				break;
			}
			this.entries.delete(oldest);
		}
		this.dirty = true;
		this.scheduleFlush();
	}

	private clearTimer(): void {
		if (this.flushTimer === undefined) {
			return;
		}
		this.timerHost.clearTimeout(this.flushTimer);
		this.flushTimer = undefined;
	}

	private hydrate(): void {
		let raw: unknown;
		try {
			raw = this.storage.load(IMAGE_DIMENSIONS_STORAGE_KEY);
		} catch {
			return;
		}
		if (!Array.isArray(raw)) {
			return;
		}
		for (const item of raw) {
			if (!Array.isArray(item) || item.length !== ENTRY_TUPLE_LENGTH) {
				continue;
			}
			const key: unknown = item[ENTRY_KEY_INDEX];
			const width: unknown = item[ENTRY_WIDTH_INDEX];
			const height: unknown = item[ENTRY_HEIGHT_INDEX];
			if (
				typeof key !== 'string'
				|| typeof width !== 'number'
				|| typeof height !== 'number'
				|| !isValidDimensions(width, height)
			) {
				continue;
			}
			this.entries.set(key, { height, width });
			if (this.entries.size >= this.maxEntries) {
				break;
			}
		}
	}

	private scheduleFlush(): void {
		this.clearTimer();
		this.flushTimer = this.timerHost.setTimeout(() => {
			this.flushTimer = undefined;
			this.flush();
		}, IMAGE_DIMENSIONS_FLUSH_DELAY_MS);
	}
}

/** Exposed for unit tests. */
export function clampAspectRatio(ratio: number): number {
	if (!Number.isFinite(ratio) || ratio <= MIN_POSITIVE) {
		return DEFAULT_ASPECT_RATIO;
	}
	return Math.min(MAX_ASPECT_RATIO, Math.max(MIN_ASPECT_RATIO, ratio));
}

export function dimensionCacheKey(image: GalleryImage): string {
	if (image.kind === 'vault') {
		const timestamp = image.timestamp ?? MIN_POSITIVE;
		const size = image.size ?? MIN_POSITIVE;
		return `vault:${image.key}:${String(timestamp)}:${String(size)}`;
	}
	const sizeSuffix = image.size !== undefined && Number.isFinite(image.size) && image.size > MIN_POSITIVE
		? `#${String(image.size)}`
		: '';
	return `${image.kind}:${image.profileId ?? ''}:${image.key}${sizeSuffix}`;
}

export function isValidDimensions(
	width: number | undefined,
	height: number | undefined
): boolean {
	return (
		width !== undefined
		&& height !== undefined
		&& Number.isFinite(width)
		&& Number.isFinite(height)
		&& width > MIN_POSITIVE
		&& height > MIN_POSITIVE
	);
}

export function resolveAspectRatio(params: ResolveAspectRatioParams): number {
	const meta = params.image.image;
	if (meta !== undefined && isValidDimensions(meta.width, meta.height)) {
		return clampAspectRatio(meta.width / meta.height);
	}
	const natural = params.natural;
	if (natural !== undefined && isValidDimensions(natural.width, natural.height)) {
		return clampAspectRatio(natural.width / natural.height);
	}
	const cached = params.cached;
	if (cached !== undefined && isValidDimensions(cached.width, cached.height)) {
		return clampAspectRatio(cached.width / cached.height);
	}
	return DEFAULT_ASPECT_RATIO;
}

function defaultTimerHost(): ImageDimensionTimerHost {
	return {
		clearTimeout: (id: number): void => {
			window.clearTimeout(id);
		},
		setTimeout: (callback: () => void, delayMs: number): number => window.setTimeout(callback, delayMs)
	};
}
