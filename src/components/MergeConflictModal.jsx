import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';

// Props:
//   conflicts: [{ partNo, current, incoming, changedFields }]
//   toAdd: []        — new items, no conflict
//   toUpdate: []     — same values, no conflict
//   onConfirm(resolvedItems)  — called with final array of items to save
//   onCancel()

export default function MergeConflictModal({ conflicts = [], toAdd = [], toUpdate = [], onConfirm, onCancel }) {
  const { language } = useLanguage();
  const [choices, setChoices] = useState(() =>
    Object.fromEntries(conflicts.map((c) => [c.partNo, 'incoming']))
  );

  const pick = (partNo, side) => setChoices((prev) => ({ ...prev, [partNo]: side }));

  const handleConfirm = () => {
    const resolved = [
      ...toAdd,
      ...toUpdate,
      ...conflicts.map((c) => choices[c.partNo] === 'incoming' ? c.incoming : c.current)
    ];
    onConfirm(resolved);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 8, padding: 24, maxWidth: 820, width: '100%', maxHeight: '80vh', overflow: 'auto' }}>
        <h2 style={{ marginTop: 0 }}>{t('merge.title', {}, language)}</h2>
        <p style={{ color: '#666', marginBottom: 16 }}>
          {t('merge.summary', { added: toAdd.length, updated: toUpdate.length, conflicts: conflicts.length }, language)}
        </p>

        {conflicts.map((c) => (
          <div key={c.partNo} style={{ border: '1px solid #e0e0e0', borderRadius: 6, marginBottom: 12, overflow: 'hidden' }}>
            <div style={{ background: '#f5f5f5', padding: '8px 12px', fontWeight: 600, fontSize: 13 }}>
              {c.partNo}
              <span style={{ marginLeft: 8, color: '#888', fontWeight: 400 }}>{t('merge.conflictFields', {}, language)}{c.changedFields.join(', ')}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>
              {(['current', 'incoming']).map((side) => {
                const item = c[side];
                const selected = choices[c.partNo] === side;
                return (
                  <div
                    key={side}
                    onClick={() => pick(c.partNo, side)}
                    style={{
                      padding: 12, cursor: 'pointer',
                      background: selected ? '#e8f5e9' : '#fafafa',
                      borderLeft: side === 'incoming' ? '1px solid #e0e0e0' : 'none',
                      outline: selected ? '2px solid #4caf50' : 'none'
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 12, color: '#666', marginBottom: 6 }}>
                      {side === 'current' ? t('merge.current', {}, language) : t('merge.incoming', {}, language)} {selected ? '✓' : ''}
                    </div>
                    {c.changedFields.map((f) => (
                      <div key={f} style={{ fontSize: 12, marginBottom: 2 }}>
                        <span style={{ color: '#888' }}>{f}：</span>
                        <span style={{ fontWeight: selected ? 600 : 400 }}>{String(item[f] ?? '—')}</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button onClick={onCancel} style={{ padding: '8px 16px', borderRadius: 4, border: '1px solid #ccc', cursor: 'pointer', background: '#fff' }}>
            {t('common.cancel', {}, language)}
          </button>
          <button onClick={handleConfirm} style={{ padding: '8px 16px', borderRadius: 4, border: 'none', background: '#1976d2', color: '#fff', cursor: 'pointer' }}>
            {t('merge.confirmImport', {}, language)}
          </button>
        </div>
      </div>
    </div>
  );
}
