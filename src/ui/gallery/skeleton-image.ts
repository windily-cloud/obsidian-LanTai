import { setIcon } from 'obsidian';

import { isValidDimensions } from './image-dimensions.ts';

const DISK_CACHE_THRESHOLD_MS = 50;
const ERROR_ICON_NAME = 'image-off';
const MIN_NATURAL_WIDTH = 0;

export interface SkeletonImageHandle {
	readonly containerEl: HTMLElement;
	readonly imgEl: HTMLImageElement;
	setSrc(nextUrl: string): void;
}

interface CreateSkeletonImageOptions {
	readonly alt: string;
	readonly aspectRatio?: number | string;
	readonly containerClass?: string;
	readonly fetchPriority?: ImageFetchPriority;
	readonly height?: number;
	readonly imgClass?: string;
	readonly loading?: ImageLoadingMode;
	onDimensions?(width: number, height: number): void;
	onError?(): void;
	readonly src: string;
	readonly width?: number;
}
type ImageFetchPriority = 'auto' | 'high' | 'low';

type ImageLoadingMode = 'eager' | 'lazy';

type SkeletonImageStatus = 'error' | 'loaded' | 'loading';

export function createSkeletonImage(
	parent: HTMLElement,
	options: CreateSkeletonImageOptions
): SkeletonImageHandle {
	const loading: ImageLoadingMode = options.loading ?? 'lazy';
	const containerEl = parent.createDiv('lantai-skeleton-frame');
	if (options.containerClass !== undefined && options.containerClass !== '') {
		containerEl.addClass(options.containerClass);
	}
	if (options.aspectRatio !== undefined) {
		containerEl.style.aspectRatio = String(options.aspectRatio);
	}

	const validDims = isValidDimensions(options.width, options.height);
	const imgAttr: Record<string, string> = {
		alt: options.alt,
		decoding: loading === 'eager' ? 'auto' : 'async',
		draggable: 'false',
		loading
	};
	if (options.fetchPriority !== undefined) {
		imgAttr['fetchpriority'] = options.fetchPriority;
	}
	if (validDims && options.width !== undefined && options.height !== undefined) {
		imgAttr['height'] = String(options.height);
		imgAttr['width'] = String(options.width);
	}

	const imgEl = containerEl.createEl('img', { attr: imgAttr });
	imgEl.addClass('lantai-skeleton-img');
	if (options.imgClass !== undefined && options.imgClass !== '') {
		imgEl.addClass(options.imgClass);
	}

	let status: SkeletonImageStatus = 'loading';
	let loadGeneration = MIN_NATURAL_WIDTH;
	let loadStartMs = performance.now();
	let pulseEl: HTMLElement | undefined;
	let errorEl: HTMLElement | undefined;

	function removePulse(): void {
		pulseEl?.remove();
		pulseEl = undefined;
	}

	function removeError(): void {
		errorEl?.remove();
		errorEl = undefined;
	}

	function enterLoading(): void {
		loadGeneration += 1;
		status = 'loading';
		removeError();
		containerEl.removeClass('is-loaded', 'is-error');
		containerEl.addClass('is-loading');
		imgEl.removeClass('is-loaded', 'is-instant', 'is-hidden');
		pulseEl ??= containerEl.createDiv({
			attr: { 'aria-hidden': 'true' },
			cls: 'lantai-skeleton-pulse'
		});
	}

	function enterLoaded(instant: boolean): void {
		if (status === 'loaded') {
			return;
		}
		status = 'loaded';
		removePulse();
		removeError();
		containerEl.removeClass('is-loading', 'is-error');
		containerEl.addClass('is-loaded');
		imgEl.removeClass('is-hidden');
		imgEl.toggleClass('is-instant', instant);
		imgEl.addClass('is-loaded');
		if (imgEl.naturalWidth > MIN_NATURAL_WIDTH && imgEl.naturalHeight > MIN_NATURAL_WIDTH) {
			options.onDimensions?.(imgEl.naturalWidth, imgEl.naturalHeight);
		}
	}

	function enterError(): void {
		const generation = loadGeneration;
		status = 'error';
		removePulse();
		containerEl.removeClass('is-loading', 'is-loaded');
		containerEl.addClass('is-error');
		imgEl.removeClass('is-loaded', 'is-instant');
		imgEl.addClass('is-hidden');
		options.onError?.();
		// Avoid showing error icon if onError synchronously restarted loading via setSrc.
		if (loadGeneration !== generation) {
			return;
		}
		if (errorEl === undefined) {
			errorEl = containerEl.createDiv({
				attr: {
					'aria-label': options.alt,
					'role': 'img'
				},
				cls: 'lantai-skeleton-error'
			});
			const iconEl = errorEl.createSpan({
				attr: { 'aria-hidden': 'true' },
				cls: 'lantai-skeleton-error-icon'
			});
			setIcon(iconEl, ERROR_ICON_NAME);
		}
	}

	function checkAlreadyComplete(): void {
		if (imgEl.complete && imgEl.naturalWidth > MIN_NATURAL_WIDTH) {
			enterLoaded(true);
		}
	}

	imgEl.addEventListener('load', () => {
		if (imgEl.naturalWidth <= MIN_NATURAL_WIDTH) {
			return;
		}
		const elapsed = performance.now() - loadStartMs;
		enterLoaded(elapsed < DISK_CACHE_THRESHOLD_MS);
	});

	imgEl.addEventListener('error', () => {
		enterError();
	});

	enterLoading();
	imgEl.src = options.src;
	checkAlreadyComplete();

	return {
		containerEl,
		imgEl,
		setSrc(nextUrl: string): void {
			loadStartMs = performance.now();
			enterLoading();
			if (imgEl.getAttribute('src') === nextUrl) {
				imgEl.removeAttribute('src');
			}
			imgEl.src = nextUrl;
			checkAlreadyComplete();
		}
	};
}
