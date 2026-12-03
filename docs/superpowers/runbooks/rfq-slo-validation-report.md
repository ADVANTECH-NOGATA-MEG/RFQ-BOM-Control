# RFQ SLO Validation Report

Generated at: 2026-05-30T14:16:06.334Z

## Acceptance Target

- UI interaction P95 <= 500ms
- API response P95 <= 500ms

## Summary

- Overall: FAIL
- UI worst P95: 470.00 ms (PASS)
- API P95: 0.00 ms (FAIL)
- API status: unknown

## UI Interaction Breakdown

| Interaction | Count | P95(ms) | PASS |
|-------------|-------|---------|------|
| `rfq.list.refresh` | 8 | 470.00 | Yes |
| `rfq.batch.statusChange` | 8 | 440.00 | Yes |

