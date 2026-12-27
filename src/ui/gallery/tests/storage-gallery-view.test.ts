import {
	describe,
	expect,
	it
} from 'vitest';

import type { StorageProfile } from '../../../settings/sections/s3/storage-profile.ts';

import { t } from '../../../i18n/index.ts';
import {
	batchDeleteDescription,
	galleryTagSearchQuery,
	getObjectFileName,
	parseSortOption,
	selectGalleryProfile,
	sortOptionId
} from '../storage-gallery-view.ts';

describe('storage gallery helpers', () => {
	it('uses the gallery profile id when it exists', () => {
		const active = profile('active', 'Active');
		const gallery = profile('gallery', 'Gallery');

		expect(selectGalleryProfile([active, gallery], 'gallery')).toBe(gallery);
	});

	it('does not fall back when the gallery profile no longer exists', () => {
		const active = profile('active', 'Active');

		expect(selectGalleryProfile([active], 'deleted')).toBeUndefined();
	});

	it('returns undefined when no gallery profile is selected', () => {
		const active = profile('active', 'Active');

		expect(selectGalleryProfile([active], null)).toBeUndefined();
	});

	it('extracts the image name from an object key', () => {
		expect(getObjectFileName('notes/2026/cat photo.png')).toBe('cat photo.png');
		expect(getObjectFileName('cat.png')).toBe('cat.png');
	});

	it('maps sort dropdown ids', () => {
		expect(parseSortOption('newest')).toEqual({ order: 'desc', sort: 'createdAt' });
		expect(parseSortOption('oldest')).toEqual({ order: 'asc', sort: 'createdAt' });
		expect(parseSortOption('name')).toEqual({ order: 'asc', sort: 'name' });
		expect(parseSortOption('size')).toEqual({ order: 'desc', sort: 'size' });
		expect(sortOptionId('createdAt', 'desc')).toBe('newest');
		expect(sortOptionId('createdAt', 'asc')).toBe('oldest');
	});

	it('writes tag search queries', () => {
		expect(galleryTagSearchQuery('风景')).toBe('tag:风景');
	});

	it('picks source-appropriate batch delete descriptions', () => {
		expect(batchDeleteDescription('lantai', 3)).toBe(t('gallery.batchDeletesLanTai', { count: 3 }));
		expect(batchDeleteDescription('vault', 2)).toBe(t('gallery.batchDeletesVault', { count: 2 }));
		expect(batchDeleteDescription('bucket', 4)).toBe(t('gallery.batchDeletesStorage', { count: 4 }));
		expect(batchDeleteDescription('recent', 5)).toBe(t('gallery.batchDeletesStorage', { count: 5 }));
	});
});

function profile(id: string, name: string): StorageProfile {
	return {
		accessKeyIdSecretName: `${id}-access-key`,
		bucket: id,
		id,
		name,
		// eslint-disable-next-line no-template-curly-in-string -- name-template token syntax.
		objectKeyTemplate: '${originalName}.${ext}',
		provider: 's3',
		publicBaseUrl: `https://${id}.example.com`,
		secretAccessKeySecretName: `${id}-secret-key`
	};
}
