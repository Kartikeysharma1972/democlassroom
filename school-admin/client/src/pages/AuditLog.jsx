import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import api from '../utils/api';
import Header from '../components/Header';

// Actions that touch someone's work or someone's access are coloured; signing
// in is ordinary and stays quiet.
const TONE = {
  'viewed teacher material': 'bg-amber-50 text-amber-700',
  'viewed student conversations': 'bg-amber-50 text-amber-700',
  'added an admin': 'bg-primary-50 text-primary-700',
  'removed an admin': 'bg-rose-50 text-rose-700',
};

function when(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  });
}

export default function AuditLog() {
  const [data, setData] = useState(null);
  const [action, setAction] = useState('');
  const [days, setDays] = useState(30);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    setLoading(true);
    api.get(`/audit?page=${page}&days=${days}${action ? `&action=${encodeURIComponent(action)}` : ''}`)
      .then(r => { if (!gone) { setData(r.data); setError(''); } })
      .catch(() => { if (!gone) setError('Failed to load the audit log.'); })
      .finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [page, days, action]);

  const entries = data?.entries || [];

  return (
    <div>
      <Header title="Audit Log" subtitle="Who opened whose work, and who changed access" />

      {error && (
        <div className="mb-6 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-5">
        <select value={action} onChange={e => { setPage(1); setAction(e.target.value); }}
          className="input-field w-auto text-sm py-1.5">
          <option value="">Everything</option>
          {(data?.actions || []).map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        {[7, 30, 90].map(d => (
          <button key={d} onClick={() => { setPage(1); setDays(d); }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              days === d
                ? 'bg-primary-600 border-primary-600 text-white'
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}>
            Last {d} days
          </button>
        ))}
        <span className="text-xs text-gray-500 ml-auto">
          {data?.total ?? 0} {data?.total === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-gray-200 overflow-hidden"
      >
        {loading ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-10 rounded-lg" />)}
          </div>
        ) : entries.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  {['When', 'Who', 'Did what', 'To', 'From'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {entries.map(e => (
                  <tr key={e._id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 text-gray-500 whitespace-nowrap">{when(e.at)}</td>
                    <td className="px-5 py-3">
                      <div className="font-medium text-gray-900">{e.adminName || '-'}</div>
                      <div className="text-xs text-gray-500">{e.adminEmail}</div>
                    </td>
                    <td className="px-5 py-3">
                      <span className={`px-2 py-1 rounded-md text-xs font-semibold ${
                        TONE[e.action] || 'bg-gray-100 text-gray-600'
                      }`}>
                        {e.action}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-gray-700">{e.target || '-'}</td>
                    <td className="px-5 py-3 text-gray-400 text-xs">{e.ip || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-gray-400 py-16 text-center">
            Nothing recorded in this window.
          </p>
        )}
      </motion.div>

      {(data?.pages || 1) > 1 && (
        <div className="flex items-center justify-center gap-3 mt-5">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 disabled:opacity-40 hover:bg-gray-50">
            Newer
          </button>
          <span className="text-xs text-gray-500">Page {page} of {data.pages}</span>
          <button disabled={page >= data.pages} onClick={() => setPage(p => p + 1)}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 disabled:opacity-40 hover:bg-gray-50">
            Older
          </button>
        </div>
      )}
    </div>
  );
}
