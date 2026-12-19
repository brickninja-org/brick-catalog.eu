'use client';

import { useState } from 'react';

import { MAX_CSV_BYTES, previewBrickEconomy } from '@/lib/collection/brick-economy';

export function ImportPreview() {
  const [preview, setPreview] = useState<ReturnType<typeof previewBrickEconomy> | null>(null);
  const [error, setError] = useState('');
  async function inspect(file: File | undefined) {
    setError('');
    setPreview(null);
    if (!file) return;
    try {
      if (file.size > MAX_CSV_BYTES) throw new Error('CSV exceeds 5 MB');
      setPreview(previewBrickEconomy(await file.text()));
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Unable to read CSV');
    }
  }

  return (
    <section className="mt-10 rounded-xl border border-current/20 p-5">
      <h2 className="text-xl font-semibold">BrickEconomy import preview</h2>
      <p className="mt-2">Review a CSV locally. This preview does not upload or save anything.</p>
      <label className="mt-4 flex flex-col gap-2">
        CSV export
        <input type="file" accept=".csv,text/csv" onChange={(event) => { void inspect(event.target.files?.[0]); }}/>
      </label>
      {error && <p role="alert" className="mt-4">{error}</p>}
      {preview && (
        <div className="mt-5" aria-live="polite">
          <ul className="flex flex-wrap gap-5">
            <li><strong>{preview.owned}</strong> owned</li>
            <li><strong>{preview.wanted}</strong> wanted</li>
            <li><strong>{preview.review}</strong> to review</li>
            <li><strong>{preview.repeatedSetNumbers}</strong> repeated set numbers</li>
          </ul>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="text-left">First 20 entries requiring review</caption>
              <thead><tr><th>Set</th><th>Status</th><th>Review</th></tr></thead>
              <tbody>
                {preview.rows.filter((row) => row.issues.length).slice(0, 20).map((row) => (
                  <tr key={row.row} className="border-t border-current/20">
                    <td className="py-2">{row.number} {row.name}</td><td>{row.status}</td><td>{row.issues.join('; ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4">Repeated set numbers may represent separate copies. Currency and zero prices must be confirmed before import.</p>
        </div>
      )}
    </section>
  );
}
