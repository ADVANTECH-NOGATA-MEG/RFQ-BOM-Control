import { describe, it, expect } from 'vitest';
import {
  SUBFEATURE_ACTIONS,
  SUBFEATURE_ACTION_CATALOG,
  SUBFEATURE_TABS,
  getSubfeatureActionCount,
} from '../SubfeatureCatalogService';

describe('SubfeatureCatalogService', () => {
  it('keeps catalog count and flatten count consistent', () => {
    const flattenedCount = Object.values(SUBFEATURE_ACTIONS).reduce((sum, arr) => sum + arr.length, 0);
    expect(getSubfeatureActionCount()).toBe(flattenedCount);
    expect(SUBFEATURE_ACTION_CATALOG).toHaveLength(flattenedCount);
    expect(flattenedCount).toBeGreaterThanOrEqual(45);
  });

  it('maps every action to a valid tab', () => {
    const tabKeys = new Set(SUBFEATURE_TABS.map((t) => t.key));
    SUBFEATURE_ACTION_CATALOG.forEach((row) => {
      expect(tabKeys.has(row.tabKey)).toBe(true);
      expect(typeof row.key).toBe('string');
      expect(typeof row.label).toBe('string');
      expect(typeof row.tabLabel).toBe('string');
    });
  });
});
