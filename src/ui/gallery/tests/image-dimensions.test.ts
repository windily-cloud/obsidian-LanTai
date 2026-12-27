import {
	afterEach,
	describe,
	expect,
	it,
	vi
} from 'vitest';

import type { GalleryImage } from '../../../storage/gallery-source.ts';
import type { ImageDimensionStorage } from '../image-dimensions.ts';

import {
	clampAspectRatio,
	DEFAULT_ASPECT_RATIO,
	dimensionCacheKey,
	IMAGE_DIMENSIONS_FLUSH_DELAY_MS,
	IMAGE_DIMENSIONS_STORAGE_KEY,
	ImageDimensionCache,
	isValidDimensions,
	MAX_ASPECT_RATIO,
	MIN_ASPECT_RATIO,
	resolveAspectRatio
} from '../image-dimensions.ts';

interface FakeDimensionStorage {
	readonly storage: ImageDimensionStorage;
	readonly writes: unknown[];
}

function createFakeStorage(initial: unknown = null): FakeDimensionStorage {
	const writes: unknown[] = [];
	let current: unknown = initial;
	return {
		storage: {
			load(key: string): unknown {
				expect(key).toBe(IMAGE_DIMENSIONS_STORAGE_KEY);
				return current;
			},
			save(key: string, data: unknown): void {
				expect(key).toBe(IMAGE_DIMENSIONS_STORAGE_KEY);
				current = data;
				writes.push(data);
			}
		},
		writes
	};
}

function makeImage(overrides: Partial<GalleryImage> = {}): GalleryImage {
	return {
		key: 'photos/demo.webp',
		kind: 'lantai',
		name: 'demo.webp',
		...overrides
	};
}

describe('ImageDimensionCache', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('hydrates valid tuple entries and discards corrupt data', () => {
		const { storage } = createFakeStorage([
			['ok', 800, 600],
			['bad-zero', 0, 600],
			['bad-negative', 800, -1],
			['bad-nan', Number.NaN, 100],
			['bad-tuple', 800],
			'not-a-tuple',
			[123, 800, 600]
		]);

		const cache = new ImageDimensionCache({ storage });
		expect(cache.get('ok')).toEqual({ height: 600, width: 800 });
		expect(cache.get('bad-zero')).toBeUndefined();
		expect(cache.get('bad-negative')).toBeUndefined();
		expect(cache.get('bad-nan')).toBeUndefined();
		expect(cache.get('bad-tuple')).toBeUndefined();
	});

	it('enforces bounded LRU eviction and preserves order as tuples', () => {
		vi.useFakeTimers();
		const { storage, writes } = createFakeStorage();
		const cache = new ImageDimensionCache({ maxEntries: 2, storage });

		cache.remember('10', 100, 100);
		cache.remember('2', 200, 100);
		cache.remember('10', 150, 150);
		cache.remember('3', 300, 200);
		cache.flush();

		expect(cache.get('2')).toBeUndefined();
		expect(cache.get('10')).toEqual({ height: 150, width: 150 });
		expect(cache.get('3')).toEqual({ height: 200, width: 300 });
		expect(writes).toEqual([[['10', 150, 150], ['3', 300, 200]]]);
	});

	it('debounces writes and flushes immediately on demand', () => {
		vi.useFakeTimers();
		const { storage, writes } = createFakeStorage();
		const cache = new ImageDimensionCache({ storage });

		cache.remember('a', 400, 300);
		cache.remember('b', 600, 400);
		expect(writes).toHaveLength(0);

		vi.advanceTimersByTime(IMAGE_DIMENSIONS_FLUSH_DELAY_MS);
		expect(writes).toHaveLength(1);
		expect(writes[0]).toEqual([['a', 400, 300], ['b', 600, 400]]);

		cache.remember('b', 600, 400);
		cache.flush();
		expect(writes).toHaveLength(1);

		cache.remember('c', 500, 500);
		cache.flush();
		expect(writes).toHaveLength(2);
	});
});

describe('dimension helpers', () => {
	it('builds stable source-aware cache keys', () => {
		expect(
			dimensionCacheKey(
				makeImage({ key: 'a/b.png', kind: 'vault', size: 1200, timestamp: 999 })
			)
		).toBe('vault:a/b.png:999:1200');

		expect(
			dimensionCacheKey(
				makeImage({
					key: 'img.jpg',
					kind: 'bucket',
					profileId: 'r2-main',
					size: 2048,
					url: 'https://r2.example.com/img.jpg?X-Amz-Signature=abc'
				})
			)
		).toBe('bucket:r2-main:img.jpg#2048');

		expect(
			dimensionCacheKey(
				makeImage({ key: 'recent.png', kind: 'recent', profileId: 'p1' })
			)
		).toBe('recent:p1:recent.png');
	});

	it('validates dimensions and clamps extreme aspect ratios', () => {
		expect(isValidDimensions(100, 200)).toBe(true);
		expect(isValidDimensions(0, 200)).toBe(false);
		expect(isValidDimensions(undefined, 200)).toBe(false);
		expect(clampAspectRatio(10)).toBe(MAX_ASPECT_RATIO);
		expect(clampAspectRatio(0.1)).toBe(MIN_ASPECT_RATIO);
		expect(clampAspectRatio(Number.NaN)).toBe(DEFAULT_ASPECT_RATIO);
	});

	it('resolves aspect ratio by priority: backend > natural > cache > default', () => {
		expect(
			resolveAspectRatio({
				cached: { height: 100, width: 100 },
				image: makeImage({ image: { format: 'webp', height: 500, width: 1000 } }),
				natural: { height: 400, width: 200 }
			})
		).toBe(2);

		expect(
			resolveAspectRatio({
				cached: { height: 100, width: 100 },
				image: makeImage(),
				natural: { height: 400, width: 200 }
			})
		).toBe(0.5);

		expect(
			resolveAspectRatio({
				cached: { height: 100, width: 150 },
				image: makeImage()
			})
		).toBe(1.5);

		expect(resolveAspectRatio({ image: makeImage() })).toBe(DEFAULT_ASPECT_RATIO);
	});
});
