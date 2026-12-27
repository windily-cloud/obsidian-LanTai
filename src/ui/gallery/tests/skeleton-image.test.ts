import {
	afterEach,
	describe,
	expect,
	it,
	vi
} from 'vitest';

import { createSkeletonImage } from '../skeleton-image.ts';

interface MockImageMetrics {
	readonly complete: boolean;
	readonly naturalHeight: number;
	readonly naturalWidth: number;
}

function setImageMetrics(
	imgEl: HTMLImageElement,
	metrics: MockImageMetrics
): void {
	Object.defineProperty(imgEl, 'complete', { configurable: true, value: metrics.complete });
	Object.defineProperty(imgEl, 'naturalHeight', { configurable: true, value: metrics.naturalHeight });
	Object.defineProperty(imgEl, 'naturalWidth', { configurable: true, value: metrics.naturalWidth });
}

describe('createSkeletonImage', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('shows skeleton while loading and fades in after slow network load', () => {
		let now = 1000;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const onDimensions = vi.fn();
		const host = document.body.createDiv();

		const handle = createSkeletonImage(host, {
			alt: 'demo',
			aspectRatio: '4 / 3',
			fetchPriority: 'high',
			height: 600,
			loading: 'eager',
			onDimensions,
			src: 'https://cdn.example.com/slow.webp',
			width: 800
		});

		expect(handle.containerEl.hasClass('is-loading')).toBe(true);
		expect(handle.containerEl.querySelector('.lantai-skeleton-pulse')).not.toBeNull();
		expect(handle.imgEl.getAttribute('loading')).toBe('eager');
		expect(handle.imgEl.getAttribute('decoding')).toBe('auto');
		expect(handle.imgEl.getAttribute('fetchpriority')).toBe('high');
		expect(handle.imgEl.getAttribute('width')).toBe('800');
		expect(handle.imgEl.getAttribute('height')).toBe('600');

		now = 1120;
		setImageMetrics(handle.imgEl, { complete: true, naturalHeight: 600, naturalWidth: 800 });
		handle.imgEl.dispatchEvent(new Event('load'));

		expect(handle.containerEl.hasClass('is-loaded')).toBe(true);
		expect(handle.containerEl.querySelector('.lantai-skeleton-pulse')).toBeNull();
		expect(handle.imgEl.hasClass('is-loaded')).toBe(true);
		expect(handle.imgEl.hasClass('is-instant')).toBe(false);
		expect(onDimensions).toHaveBeenCalledWith(800, 600);
	});

	it('skips fade animation when disk cache responds within 50ms', () => {
		let now = 2000;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const host = document.body.createDiv();

		const handle = createSkeletonImage(host, {
			alt: 'fast',
			src: 'https://cdn.example.com/disk.webp'
		});

		expect(handle.imgEl.getAttribute('loading')).toBe('lazy');
		expect(handle.imgEl.getAttribute('decoding')).toBe('async');

		now = 2020;
		setImageMetrics(handle.imgEl, { complete: true, naturalHeight: 300, naturalWidth: 400 });
		handle.imgEl.dispatchEvent(new Event('load'));

		expect(handle.imgEl.hasClass('is-loaded')).toBe(true);
		expect(handle.imgEl.hasClass('is-instant')).toBe(true);
		expect(handle.containerEl.querySelector('.lantai-skeleton-pulse')).toBeNull();
	});

	it('renders error fallback and recovers cleanly on setSrc retry', () => {
		let now = 3000;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const onError = vi.fn();
		const host = document.body.createDiv();

		const handle = createSkeletonImage(host, {
			alt: 'broken',
			onError,
			src: 'https://cdn.example.com/broken.png'
		});

		handle.imgEl.dispatchEvent(new Event('error'));
		expect(onError).toHaveBeenCalledTimes(1);
		expect(handle.containerEl.hasClass('is-error')).toBe(true);
		expect(handle.containerEl.querySelector('.lantai-skeleton-pulse')).toBeNull();
		expect(handle.containerEl.querySelector('.lantai-skeleton-error')).not.toBeNull();
		expect(handle.imgEl.hasClass('is-hidden')).toBe(true);

		now = 4500;
		handle.setSrc('https://cdn.example.com/broken.png');
		expect(handle.containerEl.hasClass('is-loading')).toBe(true);
		expect(handle.containerEl.querySelector('.lantai-skeleton-error')).toBeNull();
		expect(handle.containerEl.querySelector('.lantai-skeleton-pulse')).not.toBeNull();
		expect(handle.imgEl.hasClass('is-hidden')).toBe(false);

		now = 4510;
		setImageMetrics(handle.imgEl, { complete: true, naturalHeight: 500, naturalWidth: 500 });
		handle.imgEl.dispatchEvent(new Event('load'));
		expect(handle.containerEl.hasClass('is-loaded')).toBe(true);
		expect(handle.imgEl.hasClass('is-instant')).toBe(true);
	});

	it('paints immediately without skeleton when setSrc hits already-complete image', () => {
		const onDimensions = vi.fn();
		const host = document.body.createDiv();
		const handle = createSkeletonImage(host, {
			alt: 'cached',
			onDimensions,
			src: 'https://cdn.example.com/first.webp'
		});

		setImageMetrics(handle.imgEl, { complete: true, naturalHeight: 720, naturalWidth: 1280 });
		handle.setSrc('https://cdn.example.com/cached.webp');

		expect(handle.containerEl.hasClass('is-loaded')).toBe(true);
		expect(handle.containerEl.querySelector('.lantai-skeleton-pulse')).toBeNull();
		expect(handle.imgEl.hasClass('is-instant')).toBe(true);
		expect(onDimensions).toHaveBeenCalledWith(1280, 720);
	});
});
