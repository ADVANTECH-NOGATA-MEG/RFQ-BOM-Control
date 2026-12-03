import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://bxjtkblndqjbhjtjmnar.supabase.co';
const supabaseKey = 'sb_publishable_QxDZusGOCqT95g2q2trwgw_8gCYt-mY';
const supabase = createClient(supabaseUrl, supabaseKey);

const pad3 = (n) => String(n).padStart(3, '0');

const normalizeBomItems = (items) => {
  if (!Array.isArray(items)) return [];
  return items.map((it, idx) => {
    const qty = Number(it.qty) || 1;
    const unitPrice = Number(it.unitPrice || it.currentPrice) || Number((Math.random() * 15 + 0.1).toFixed(2));
    return {
      id: Date.now() + idx + Math.floor(Math.random() * 10000),
      level: Number(it.level) || 1,
      altGroup: it.altGroup || null,
      partNo: it.partNo || it.part_no || `DUMMY-PN-${idx + 1}`,
      mpn: it.mpn || '',
      description: it.description || `Dummy Item ${idx + 1}`,
      qty,
      unitPrice,
      currency: it.currency || 'USD',
      total: Number((qty * unitPrice).toFixed(4)),
      remark: it.remark || 'seeded'
    };
  });
};

const getTodayIdPrefix = () => `RFQ-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

async function main() {
  const [{ data: rfqs, error: rfqErr }, { data: boms, error: bomErr }, { data: materials, error: matErr }] = await Promise.all([
    supabase.from('rfqs').select('id,version').order('timestamp', { ascending: false }),
    supabase.from('boms').select('*'),
    supabase.from('materials').select('*').limit(200)
  ]);

  if (rfqErr) throw rfqErr;
  if (bomErr) throw bomErr;
  if (matErr) throw matErr;

  const todayPrefix = getTodayIdPrefix();
  const existingToday = (rfqs || []).filter(r => String(r.id || '').startsWith(todayPrefix));
  let counter = existingToday.reduce((max, r) => {
    const n = Number(String(r.id).split('-').pop());
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);

  const bomList = Array.isArray(boms) ? boms : [];
  const materialList = Array.isArray(materials) ? materials : [];

  const now = new Date();
  const rows = [];
  for (let i = 0; i < 10; i++) {
    counter += 1;
    const id = `${todayPrefix}-${pad3(counter)}`;
    const version = 'V1';

    const bom = bomList.length > 0 ? bomList[i % bomList.length] : null;
    let items = normalizeBomItems(bom?.items || []);

    if (items.length === 0) {
      const sample = materialList.slice(i, i + 4);
      items = sample.map((m, idx) => {
        const qty = idx + 1;
        const unitPrice = Number(m.current_price) || Number((Math.random() * 10 + 0.5).toFixed(2));
        return {
          id: Date.now() + i * 10 + idx,
          level: 1,
          altGroup: null,
          partNo: m.atj_part_no || m.part_no || `M-DUMMY-${i + 1}-${idx + 1}`,
          mpn: m.mpn || '',
          description: m.description || `Material ${idx + 1}`,
          qty,
          unitPrice,
          currency: m.currency || 'USD',
          total: Number((qty * unitPrice).toFixed(4)),
          remark: 'seeded'
        };
      });
    }

    if (items.length === 0) {
      items = [
        { id: Date.now() + i, level: 1, altGroup: null, partNo: `DUMMY-R-${i + 1}`, mpn: '', description: 'Resistor', qty: 10, unitPrice: 0.05, currency: 'USD', total: 0.5, remark: 'seeded' },
        { id: Date.now() + i + 1000, level: 1, altGroup: null, partNo: `DUMMY-C-${i + 1}`, mpn: '', description: 'Capacitor', qty: 5, unitPrice: 0.12, currency: 'USD', total: 0.6, remark: 'seeded' }
      ];
    }

    const total = items.reduce((sum, it) => sum + (Number(it.total) || 0), 0);
    rows.push({
      id,
      bom_part_no: bom?.top_part_no || bom?.id || `ASSY-DUMMY-${i + 1}`,
      bom_description: bom?.description || `Dummy quotation ${i + 1}`,
      version,
      timestamp: new Date(now.getTime() - i * 3600_000).toLocaleString(),
      display_currency: 'USD',
      items,
      total: Number(total.toFixed(4)),
      status: i < 3 ? 'draft' : i < 7 ? 'submitted_l1' : 'approved',
      created_by: 'System Dummy Seeder',
      saved_by: 'System Dummy Seeder'
    });
  }

  const { error: upsertErr } = await supabase
    .from('rfqs')
    .upsert(rows, { onConflict: 'id,version' });

  if (upsertErr) throw upsertErr;

  console.log(`Seeded ${rows.length} dummy quotations.`);
  console.log(rows.map(r => `${r.id} ${r.version} ${r.bom_part_no}`).join('\n'));
}

main().catch((err) => {
  console.error('Failed to seed dummy quotations:', err?.message || err);
  process.exit(1);
});
