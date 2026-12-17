import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiOutlineUserGroup,
  HiOutlineBolt,
  HiOutlineArrowTrendingDown,
  HiOutlineMoon,
  HiOutlineNoSymbol,
} from 'react-icons/hi2';
import api from '../utils/api';
import Header from '../components/Header';
import StatsCard from '../components/StatsCard';

// Four things can be true of a teacher with an account, and each one calls for
// something different: leave them be, check in, win them back, or get them
// started. The copy under each heading says which.
const GROUPS = [
  {
    key: 'active',
    title: 'Active this week',
    hint: 'Generated something in the last 7 days. Nothing to do.',
    tone: 'border-l-green-500',
    chip: 'bg-green-50 text-green-700',
  },
  {
    key: 'slipping',
    title: 'Slipping',
    hint: 'Used it before, but not this week. Worth a quick check-in.',
    tone: 'border-l-amber-500',
    chip: 'bg-amber-50 text-amber-700',
  },
  {
    key: 'idle',
    title: 'Gone quiet',
    hint: 'Started once and stopped. These are the ones to win back.',
    tone: 'border-l-rose-500',
    chip: 'bg-rose-50 text-rose-700',
  },
  {
    key: 'never',
    title: 'Never started',
    hint: 'Has an account and has never generated anything. Start here.',
    tone: 'border-l-gray-400',
    chip: 'bg-gray-100 text-gray-600',
  },
];

function sinceLabel(row) {
  if (row.days_since === null || row.days_since === undefined) return 'never';
  if (row.days_since === 0) return 'today';
  if (row.days_since === 1) return 'yesterday';
  return `${row.days_since} days ago`;
}

export default function Adoption() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [idle, setIdle] = useState(14);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    setLoading(true);
    api.get(`/adoption?idle=${idle}`)
      .then(r => { if (!gone) { setData(r.data); setError(''); } })
      .catch(() => { if (!gone) setError('Failed to load adoption.'); })
      .finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [idle]);

  const t = data?.totals || {};

  if (loading) {
    return (
      <div>
        <Header title="Adoption" subtitle="Who is using Classroom AI, and who has stopped" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-28 rounded-xl" />)}
        </div>
      </div>
    );
  }

  return (
    <div>
      <Header title="Adoption" subtitle="Who is using Classroom AI, and who has stopped" />

      {error && (
        <div className="mb-6 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-5 mb-6">
        <StatsCard
          title="Adoption" value={`${t.adoption_pct ?? 0}%`}
          subtitle={`${(t.teachers ?? 0) - (t.never_started ?? 0)} of ${t.teachers ?? 0} have ever used it`}
          icon={HiOutlineUserGroup} color="emerald" delay={0}
        />
        <StatsCard
          title="Active This Week" value={t.active_this_week ?? 0}
          subtitle="Generated something in 7 days"
          icon={HiOutlineBolt} color="blue" delay={0.05}
        />
        <StatsCard
          title="Gone Quiet" value={t.idle ?? 0}
          subtitle={`Nothing for over ${data?.idle_days ?? 14} days`}
          icon={HiOutlineMoon} color="amber" delay={0.1}
        />
        <StatsCard
          title="Never Started" value={t.never_started ?? 0}
          subtitle="Have an account, never used it"
          icon={HiOutlineNoSymbol} color="rose" delay={0.15}
        />
      </div>

      <div className="flex items-center gap-2 mb-5 text-sm">
        <span className="text-gray-500">Count as gone quiet after</span>
        {[7, 14, 30, 60].map(d => (
          <button key={d} onClick={() => setIdle(d)}
            className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
              idle === d
                ? 'bg-primary-600 border-primary-600 text-white'
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}>
            {d} days
          </button>
        ))}
      </div>

      <div className="space-y-5">
        {GROUPS.map((g, i) => {
          const rows = data?.groups?.[g.key] || [];
          return (
            <motion.div key={g.key}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
              className={`bg-white rounded-2xl border border-gray-200 border-l-4 ${g.tone} overflow-hidden`}
            >
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-gray-900">{g.title}</h2>
                  <p className="text-xs text-gray-500 mt-0.5">{g.hint}</p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${g.chip}`}>
                  {rows.length}
                </span>
              </div>

              {rows.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        {['Teacher', 'School', 'Lessons', 'Tools', 'Last used'].map(h => (
                          <th key={h} className="px-5 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {rows.map(r => (
                        <tr key={r.id} className="hover:bg-gray-50 cursor-pointer"
                          onClick={() => navigate(`/teachers/${r.id}`)}>
                          <td className="px-5 py-2.5">
                            <div className="font-medium text-gray-900">{r.name || '-'}</div>
                            <div className="text-xs text-gray-500">{r.email}</div>
                          </td>
                          <td className="px-5 py-2.5 text-gray-600">{r.school_name || '-'}</td>
                          <td className="px-5 py-2.5 text-gray-600">{r.lessons}</td>
                          <td className="px-5 py-2.5 text-gray-600">{r.tools_used}</td>
                          <td className="px-5 py-2.5 text-gray-500 whitespace-nowrap">{sinceLabel(r)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-gray-400 py-8 text-center">Nobody in this group.</p>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
