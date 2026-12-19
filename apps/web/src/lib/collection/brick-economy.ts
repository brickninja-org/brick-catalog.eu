export const MAX_CSV_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 20000;

export interface ImportRow {
  row: number;
  number: string;
  name: string;
  status: 'Owned' | 'Wanted' | 'Unknown';
  paidCents: bigint | null;
  date: string | null;
  condition: string;
  notes: string;
  issues: string[];
}

// RFC 4180-style comma-separated records, with BOM and CRLF support.
function parseCsv(input: string): string[][] {
  if (new TextEncoder().encode(input).length > MAX_CSV_BYTES) throw new Error('CSV exceeds 5 MB');
  const source = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  function endField() {
    row.push(field);
    if (row.length > 100) throw new Error('Too many CSV columns');
    field = '';
    closed = false;
  }
  function endRow() {
    endField();
    if (row.some(Boolean)) rows.push(row);
    if (rows.length > MAX_ROWS + 1) throw new Error('Too many CSV rows');
    row = [];
  }
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else field += char;
    } else if (char === ',') endField();
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      endRow();
    } else if (char === '"' && !field && !closed) quoted = true;
    else if (closed || char === '"') throw new Error('Invalid CSV quotation');
    else field += char;
  }
  if (quoted) throw new Error('Unclosed CSV quotation');
  if (field || row.length || closed) endRow();
  return rows;
}

function parsePrice(value: string) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

function parseDate(value: string) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!match) return null;
  const [, month, day, year] = match;
  const iso = year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0');
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
}

export function previewBrickEconomy(input: string) {
  const [header, ...records] = parseCsv(input);
  const required = ['Number', 'Name', 'Status', 'Paid', 'Date', 'Condition', 'Notes'];
  if (!header || required.some((name) => header.filter((value) => value === name).length !== 1)) {
    throw new Error('Unsupported or ambiguous BrickEconomy CSV header');
  }
  const rows: ImportRow[] = records.map((record, index) => {
    if (record.length !== header.length) throw new Error('Invalid column count at record ' + (index + 2));
    const get = (name: string) => record[header.indexOf(name)] ?? '';
    const status = get('Status');
    const number = get('Number').trim();
    const name = get('Name').trim();
    const paid = get('Paid').trim();
    const dateRaw = get('Date').trim();
    const paidCents = parsePrice(paid);
    const date = parseDate(dateRaw);
    const condition = get('Condition').trim();
    const issues: string[] = [];
    if (!number || !name) issues.push('Missing catalog identity');
    if (status !== 'Owned' && status !== 'Wanted') issues.push('Unknown status');
    if (status === 'Owned' && paidCents === null) issues.push(paid ? 'Invalid paid amount' : 'Missing paid amount');
    if (status === 'Owned' && paidCents === 0n) issues.push('Verify whether zero is free or unknown');
    if (dateRaw && !date) issues.push('Invalid acquisition date');
    if (condition && !['New', 'UsedAsNew', 'UsedComplete', 'UsedIncomplete'].includes(condition)) {
      issues.push('Unmapped condition');
    }
    return {
      row: index + 2, number, name, status: status === 'Owned' || status === 'Wanted' ? status : 'Unknown',
      paidCents, date, condition, notes: get('Notes'), issues
    };
  });
  const copies = new Map<string, number>();
  for (const row of rows) {
    if (row.status === 'Owned' && row.number) copies.set(row.number, (copies.get(row.number) ?? 0) + 1);
  }
  return {
    rows,
    owned: rows.filter((row) => row.status === 'Owned').length,
    wanted: rows.filter((row) => row.status === 'Wanted').length,
    review: rows.filter((row) => row.issues.length > 0).length,
    repeatedSetNumbers: Array.from(copies.values()).filter((count) => count > 1).length,
  };
}
