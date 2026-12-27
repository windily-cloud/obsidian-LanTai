import {
	describe,
	expect,
	it
} from 'vitest';

import {
	computeMasonryColumnCount,
	estimateMasonryCardWeight,
	pickShortestColumn
} from '../masonry-layout.ts';

describe('masonry-layout', () => {
	it('computes column count from container content width', () => {
		expect(computeMasonryColumnCount(0)).toBe(1);
		expect(computeMasonryColumnCount(-100)).toBe(1);
		expect(computeMasonryColumnCount(220)).toBe(1);
		expect(computeMasonryColumnCount(455)).toBe(1);
		expect(computeMasonryColumnCount(456)).toBe(2);
		expect(computeMasonryColumnCount(700)).toBe(3);
		expect(computeMasonryColumnCount(1000)).toBe(4);
	});

	it('places items into the shortest column and preserves append order', () => {
		const heights = [0, 0, 0];
		const ratios = [0.5, 2, 1, 1];
		const assigned: number[] = [];

		for (const ratio of ratios) {
			const col = pickShortestColumn(heights);
			assigned.push(col);
			heights[col] = (heights[col] ?? 0) + estimateMasonryCardWeight(ratio);
		}

		expect(assigned).toEqual([0, 1, 2, 1]);
	});

	it('falls back to default aspect ratio when weight input is invalid', () => {
		expect(estimateMasonryCardWeight(0)).toBe(estimateMasonryCardWeight(4 / 3));
		expect(estimateMasonryCardWeight(Number.NaN)).toBe(estimateMasonryCardWeight(4 / 3));
	});
});
