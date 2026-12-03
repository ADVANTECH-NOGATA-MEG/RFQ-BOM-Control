import { describe, expect, it } from 'vitest';
import { RFQReplyControlService } from '../RFQReplyControlService';

describe('RFQReplyControlService status localization', () => {
  it('maps normalized status labels by language', () => {
    expect(RFQReplyControlService.getStatusLabel('submitted', 'en')).toBe('L1 Review');
    expect(RFQReplyControlService.getStatusLabel('submitted_l2', 'zh-TW')).toBe('L2 審核');
    expect(RFQReplyControlService.getStatusLabel('rejected', 'ja')).toBe('却下');
  });
});
