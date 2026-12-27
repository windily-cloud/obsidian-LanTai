import { DEFAULT_ASPECT_RATIO } from './image-dimensions.ts';

const MASONRY_COLUMN_GAP = 16;
const MASONRY_MIN_COLUMN_WIDTH = 220;

const BASE_META_HEIGHT = 72;
const ESTIMATED_COLUMN_WIDTH = 240;
const FIRST_COLUMN_INDEX = 0;
const MIN_COLUMN_COUNT = 1;
const MIN_POSITIVE = 0;
const UNIT_WIDTH = 1;

export function computeMasonryColumnCount(contentWidth: number): number {
	if (!Number.isFinite(contentWidth) || contentWidth <= MIN_POSITIVE) {
		return MIN_COLUMN_COUNT;
	}
	return Math.max(
		MIN_COLUMN_COUNT,
		Math.floor((contentWidth + MASONRY_COLUMN_GAP) / (MASONRY_MIN_COLUMN_WIDTH + MASONRY_COLUMN_GAP))
	);
}

export function estimateMasonryCardWeight(aspectRatio: number): number {
	const safeRatio = Number.isFinite(aspectRatio) && aspectRatio > MIN_POSITIVE
		? aspectRatio
		: DEFAULT_ASPECT_RATIO;
	return UNIT_WIDTH / safeRatio + BASE_META_HEIGHT / ESTIMATED_COLUMN_WIDTH;
}

export function pickShortestColumn(columnHeights: readonly number[]): number {
	let shortestIndex = FIRST_COLUMN_INDEX;
	let shortestHeight = columnHeights[FIRST_COLUMN_INDEX] ?? MIN_POSITIVE;
	for (let index = MIN_COLUMN_COUNT; index < columnHeights.length; index += MIN_COLUMN_COUNT) {
		const height = columnHeights[index] ?? MIN_POSITIVE;
		if (height < shortestHeight) {
			shortestHeight = height;
			shortestIndex = index;
		}
	}
	return shortestIndex;
}
