import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Gamepad2,
  Image as ImageIcon,
  ShieldAlert,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getTodayKey } from '../services/agBattleService';
import {
  PaymentRequest,
  PublicSettings,
  Tournament,
  UserProfile,
  WithdrawalRequest,
} from '../types/ag';
import { formatFirestoreTime } from '../utils/imageUtils';
import { AgCoinIcon } from './AgCoinIcon';

type AdminTab = 'dash' | 'tour' | 'pay' | 'users' | 'ann' | 'ban' | 'set';
type ActivityFilter = 'all' | 'users' | 'payments' | 'matches';

interface AdminDashboardProps {
  pubSet: PublicSettings;
  players: UserProfile[];
  nonAdminPlayers: UserProfile[];
  tournaments: Tournament[];
  payments: PaymentRequest[];
  pendingPayments: PaymentRequest[];
  withdrawals?: WithdrawalRequest[];
  totalRevenue: number;
  coinsInCirc: number;
  totalSlotsBooked: number;
  onPaymentAction: (p: PaymentRequest, ok: boolean) => void;
  onNavigateTab?: (tab: AdminTab) => void;
}

export function AdminDashboard({
  pubSet,
  nonAdminPlayers,
  tournaments,
  payments,
  pendingPayments,
  withdrawals = [],
  totalRevenue,
  coinsInCirc,
  totalSlotsBooked,
  onPaymentAction,
  onNavigateTab,
}: AdminDashboardProps) {
  const todayKey = getTodayKey();
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [previewProof, setPreviewProof] = useState<PaymentRequest | null>(null);

  const totalUsersCount = nonAdminPlayers.length;
  const bannedUsersCount = useMemo(
    () => nonAdminPlayers.filter((p) => p.banned).length,
    [nonAdminPlayers]
  );
  const activeNonBannedCount = totalUsersCount - bannedUsersCount;

  const activeTodayCount = useMemo(
    () =>
      nonAdminPlayers.filter(
        (p) =>
          !p.banned &&
          (p.lastDailyLoginDate === todayKey ||
            p.lastCheckInDate === todayKey ||
            p.lastAdDate === todayKey ||
            p.lastSpinDate === todayKey)
      ).length,
    [nonAdminPlayers, todayKey]
  );

  const openOrOngoingCount = useMemo(
    () => tournaments.filter((t) => t.status === 'open' || t.status === 'ongoing').length,
    [tournaments]
  );

  const completedTournamentsCount = useMemo(
    () => tournaments.filter((t) => t.status === 'done').length,
    [tournaments]
  );

  const totalSlotCapacity = useMemo(
    () => tournaments.reduce((sum, t) => sum + (t.slots || 0), 0),
    [tournaments]
  );

  const approvedPaymentCount = useMemo(
    () => payments.filter((p) => p.status === 'approved').length,
    [payments]
  );

  // 7-day real-time trend from Firestore payments & user registrations
  const sevenDayTrend = useMemo(() => {
    const days: { key: string; label: string; depositsRs: number; newUsers: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      days.push({ key, label, depositsRs: 0, newUsers: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));

    payments.forEach((p) => {
      if (p.status !== 'approved' || !p.createdAt) return;
      const dt = p.createdAt.toDate();
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`;
      const row = dayMap.get(key);
      if (row) row.depositsRs += p.amount;
    });

    nonAdminPlayers.forEach((u) => {
      if (!u.createdAt) return;
      const dt = u.createdAt.toDate();
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`;
      const row = dayMap.get(key);
      if (row) row.newUsers += 1;
    });

    return days;
  }, [payments, nonAdminPlayers]);

  // Mode occupancy chart from live tournaments
  const modeChartData = useMemo(() => {
    const grouped: Record<string, { mode: string; booked: number; open: number }> = {};
    tournaments.forEach((t) => {
      const k = t.mode;
      if (!grouped[k]) {
        grouped[k] = { mode: k, booked: 0, open: 0 };
      }
      grouped[k].booked += t.filledSlots || 0;
      grouped[k].open += Math.max(0, (t.slots || 0) - (t.filledSlots || 0));
    });
    return Object.values(grouped).slice(0, 7);
  }, [tournaments]);

  // Card-based Recent Activity Logs across users, payments, and matches
  const activityLogs = useMemo(() => {
    const userLogs = nonAdminPlayers.map((u) => ({
      id: `usr_${u.uid}`,
      category: 'users' as const,
      kind: u.banned ? 'User Banned' : 'User Joined',
      title: `${u.ign || u.name} (${u.email})`,
      subtitle: `${u.ffuid ? `FF UID: ${u.ffuid}` : 'UID not added'} · Ref: ${u.refCode}`,
      status: u.banned ? ('rejected' as const) : ('approved' as const),
      amountLabel: `${u.coins} 𝐀𝐆`,
      ms: u.createdAt?.toMillis() || 0,
      timeLabel: formatFirestoreTime(u.createdAt),
    }));

    const paymentLogs = payments.map((p) => ({
      id: `pay_${p.id}`,
      category: 'payments' as const,
      kind: 'UPI Top-Up',
      title: `${p.userIgn} · Rs. ${p.amount}`,
      subtitle: `UTR: ${p.utr}${p.processedBy ? ` · by ${p.processedBy}` : ''}`,
      status: p.status,
      amountLabel: `+Rs. ${p.amount}`,
      ms: p.createdAt?.toMillis() || 0,
      timeLabel: formatFirestoreTime(p.createdAt),
    }));

    const payoutLogs = tournaments
      .filter((t) => t.status === 'done' && t.winnerIgn)
      .map((t) => ({
        id: `win_${t.id}`,
        category: 'matches' as const,
        kind: 'Prize Payout',
        title: `${t.winnerIgn} won ${t.title}`,
        subtitle: `Mode: ${t.mode} · ${t.filledSlots}/${t.slots} slots`,
        status: 'approved' as const,
        amountLabel: `${t.prize} 𝐀𝐆`,
        ms: t.updatedAt?.toMillis() || t.createdAt?.toMillis() || 0,
        timeLabel: formatFirestoreTime(t.updatedAt || t.createdAt),
      }));

    const createdMatchLogs = tournaments.map((t) => ({
      id: `trn_${t.id}`,
      category: 'matches' as const,
      kind: 'Tournament',
      title: `${t.title} (${t.mode})`,
      subtitle: `Status: ${t.status.toUpperCase()} · ${t.filledSlots}/${t.slots} slots · ${t.time}`,
      status: t.status === 'open' || t.status === 'done' ? ('approved' as const) : ('pending' as const),
      amountLabel: `${t.prize} 𝐀𝐆 prize`,
      ms: t.createdAt?.toMillis() || 0,
      timeLabel: formatFirestoreTime(t.createdAt),
    }));

    const withdrawalLogs = withdrawals.map((w) => {
      const target = w.payoutTarget || w.upiId || '-';
      return {
        id: `wd_${w.id}`,
        category: 'payments' as const,
        kind: w.method === 'google_play' ? 'Redeem Code' : 'UPI Withdraw',
        title: `${w.userIgn} · ${w.coinsRequested} 𝐀𝐆 (Rs. ${w.amountRs})`,
        subtitle: `${w.method === 'google_play' ? `Email: ${target}` : `UPI: ${target}`}${
          w.processedBy ? ` · by ${w.processedBy}` : ''
        }`,
        status: w.status,
        amountLabel: `-${w.coinsRequested} 𝐀𝐆`,
        ms: w.createdAt?.toMillis() || 0,
        timeLabel: formatFirestoreTime(w.createdAt),
      };
    });

    const merged = [
      ...userLogs,
      ...paymentLogs,
      ...withdrawalLogs,
      ...payoutLogs,
      ...createdMatchLogs,
    ].sort((a, b) => b.ms - a.ms);

    return merged
      .filter((item) => activityFilter === 'all' || item.category === activityFilter)
      .slice(0, 12);
  }, [nonAdminPlayers, payments, withdrawals, tournaments, activityFilter]);

  const occupancyPct =
    totalSlotCapacity > 0 ? Math.round((totalSlotsBooked / totalSlotCapacity) * 100) : 0;

  return (
    <main className="space-y-5">
      {/* Clean Card-Based Summary Statistics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigateTab?.('users')}
          className="text-left rounded-2xl border border-[#1d315c] bg-[#0d1730] hover:border-[#38bdf8]/60 p-4 transition-colors shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-sky-500/15 text-[#38bdf8] flex items-center justify-center">
                <Users className="w-4.5 h-4.5" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#94a3b8]">
                Total Users
              </span>
            </div>
            <span className="text-[11px] font-bold text-emerald-400 tabular-nums whitespace-nowrap">
              {activeTodayCount} active today
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-black text-white font-mono tabular-nums">
              {totalUsersCount}
            </span>
            <span className="text-xs text-[#7d8db0] tabular-nums">
              {activeNonBannedCount} active · {bannedUsersCount} banned
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab?.('tour')}
          className="text-left rounded-2xl border border-[#1d315c] bg-[#0d1730] hover:border-[#38bdf8]/60 p-4 transition-colors shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center">
                <Gamepad2 className="w-4.5 h-4.5" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#94a3b8]">
                Active Tournaments
              </span>
            </div>
            <span className="text-[11px] font-bold text-sky-300 tabular-nums whitespace-nowrap">
              {tournaments.length} total
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-black text-white font-mono tabular-nums">
              {openOrOngoingCount}
            </span>
            <span className="text-xs text-[#7d8db0] tabular-nums">
              {completedTournamentsCount} completed
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab?.('tour')}
          className="text-left rounded-2xl border border-[#1d315c] bg-[#0d1730] hover:border-[#38bdf8]/60 p-4 transition-colors shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-300 flex items-center justify-center">
                <Activity className="w-4.5 h-4.5" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#94a3b8]">
                Slots Booked
              </span>
            </div>
            <span className="text-[11px] font-bold text-cyan-300 tabular-nums whitespace-nowrap">
              {occupancyPct}% filled
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-black text-white font-mono tabular-nums">
              {totalSlotsBooked}
            </span>
            <span className="text-xs text-[#7d8db0] tabular-nums">
              of {totalSlotCapacity} total slots
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab?.('pay')}
          className="text-left rounded-2xl border border-[#1d315c] bg-[#0d1730] hover:border-amber-400/60 p-4 transition-colors shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                <Clock className="w-4.5 h-4.5" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#94a3b8]">
                Pending UPI
              </span>
            </div>
            <span
              className={`text-[11px] font-bold whitespace-nowrap ${
                pendingPayments.length > 0 ? 'text-amber-300' : 'text-slate-400'
              }`}
            >
              {pendingPayments.length > 0 ? 'Needs Review' : 'All Clear'}
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-black text-white font-mono tabular-nums">
              {pendingPayments.length}
            </span>
            <span className="text-xs text-[#7d8db0]">Awaiting verification</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab?.('pay')}
          className="text-left rounded-2xl border border-[#1d315c] bg-[#0d1730] hover:border-emerald-400/60 p-4 transition-colors shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                <TrendingUp className="w-4.5 h-4.5" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#94a3b8]">
                Approved Revenue
              </span>
            </div>
            <span className="text-[11px] font-bold text-emerald-400 tabular-nums whitespace-nowrap">
              {approvedPaymentCount} verified
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-black text-white font-mono tabular-nums">
              Rs. {totalRevenue}
            </span>
            <span className="text-xs text-[#7d8db0]">Total UPI deposits</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab?.('users')}
          className="text-left rounded-2xl border border-[#1d315c] bg-[#0d1730] hover:border-[#f5b727]/60 p-4 transition-colors shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#f5b727]/15 flex items-center justify-center">
                <AgCoinIcon size="sm" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#94a3b8]">
                𝐀𝐆 Coins in Circulation
              </span>
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-3xl font-black text-[#f5b727] font-mono tabular-nums">
              {coinsInCirc}
            </span>
            <span className="text-xs text-[#7d8db0]">Combined player wallets</span>
          </div>
        </button>
      </section>

      {pubSet.maintenance ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 font-medium">
          Maintenance mode is ON. Players cannot use the app.
        </div>
      ) : null}

      {/* Real-Time Recharts Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="ag-card">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="ag-h2" style={{ marginBottom: 2 }}>
                7-Day Revenue &amp; Signups
              </h2>
              <p className="text-xs text-[#7d8db0]">
                Live deposits (Rs.) and new player registrations
              </p>
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 whitespace-nowrap">
              Real-Time
            </span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sevenDayTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="usrGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#18243f" />
                <XAxis dataKey="label" stroke="#7d8db0" fontSize={11} />
                <YAxis stroke="#7d8db0" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b142b',
                    borderColor: '#22345c',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#f1f5f9',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="depositsRs"
                  name="Revenue (Rs.)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  fill="url(#revGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="newUsers"
                  name="New Players"
                  stroke="#22c55e"
                  strokeWidth={2}
                  fill="url(#usrGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ag-card">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="ag-h2" style={{ marginBottom: 2 }}>
                Tournament Slot Occupancy
              </h2>
              <p className="text-xs text-[#7d8db0]">Booked vs remaining slots by game mode</p>
            </div>
          </div>
          <div className="h-56 w-full">
            {modeChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={modeChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#18243f" />
                  <XAxis dataKey="mode" stroke="#7d8db0" fontSize={10} />
                  <YAxis stroke="#7d8db0" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b142b',
                      borderColor: '#22345c',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#f1f5f9',
                    }}
                  />
                  <Bar dataKey="booked" name="Booked Slots" stackId="a" fill="#1ea1ff" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="open" name="Open Slots" stackId="a" fill="#1e2d54" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[#7d8db0]">
                Create tournaments to inspect slot fill analytics.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pending Payments Queue */}
      <div>
        <h2 className="ag-h2">Pending payments ({pendingPayments.length})</h2>
        <div className="ag-cols">
          {pendingPayments.length > 0 ? (
            pendingPayments.map((p) => (
              <div key={p.id} className="ag-card">
                <div className="flex items-center justify-between gap-2">
                  <b className="font-mono text-base tabular-nums">Rs. {p.amount}</b>
                  <span className="text-[11px] uppercase font-bold tracking-wider text-[#f59e0b]">
                    {p.status}
                  </span>
                </div>
                <div className="text-[12.5px] text-[#7d8db0] mt-1">
                  {p.userIgn} · {p.userEmail}
                  <br />
                  <span className="font-mono">
                    UTR: {p.utr} · {formatFirestoreTime(p.createdAt)}
                  </span>
                </div>
                {p.screenshotUrl ? (
                  <button
                    type="button"
                    onClick={() => setPreviewProof(p)}
                    className="mt-2.5 w-full rounded-xl overflow-hidden border border-[#22396e] bg-[#060c1d] hover:border-[#38bdf8] transition-colors text-left"
                  >
                    <img
                      src={p.screenshotUrl}
                      alt={`Payment proof for ${p.utr}`}
                      className="w-full h-36 object-cover"
                    />
                    <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] font-bold text-[#38bdf8] bg-[#091229]">
                      <span className="inline-flex items-center gap-1">
                        <ImageIcon className="w-3.5 h-3.5" />
                        Payment Screenshot
                      </span>
                      <span>Tap to zoom</span>
                    </div>
                  </button>
                ) : (
                  <p className="text-[11px] text-[#64748b] italic mt-2">
                    No screenshot attached
                  </p>
                )}
                <div className="flex gap-2 mt-3">
                  <button
                    type="button"
                    className="ag-btn sm ok"
                    onClick={() => onPaymentAction(p, true)}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="ag-btn sm bad"
                    onClick={() => onPaymentAction(p, false)}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="text-[13px] text-[#7d8db0]">Nothing to approve right now.</p>
          )}
        </div>
      </div>

      {/* Clean Card-Based Recent Activity Logs */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="ag-h2" style={{ marginBottom: 2 }}>
              Recent Activity Logs
            </h2>
            <p className="text-xs text-[#7d8db0]">
              Player signups, UPI requests, and tournament events ({activityLogs.length} shown)
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter activity logs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'users', label: 'Users' },
                { id: 'payments', label: 'Payments' },
                { id: 'matches', label: 'Matches' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={activityFilter === f.id}
                onClick={() => setActivityFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  activityFilter === f.id
                    ? 'bg-[#1ea1ff] border-[#1ea1ff] text-white'
                    : 'bg-[#0d1730] border-[#1d315c] text-[#94a3b8] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {activityLogs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activityLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl border border-[#1d315c] bg-[#0d1730] p-4 flex items-start justify-between gap-3 shadow-sm"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      log.category === 'users'
                        ? log.status === 'rejected'
                          ? 'bg-red-500/15 text-red-400'
                          : 'bg-sky-500/15 text-[#38bdf8]'
                        : log.category === 'matches'
                        ? 'bg-purple-500/15 text-purple-300'
                        : log.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : log.status === 'rejected'
                        ? 'bg-red-500/15 text-red-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {log.category === 'users' ? (
                      log.status === 'rejected' ? (
                        <ShieldAlert className="w-4 h-4" />
                      ) : (
                        <UserPlus className="w-4 h-4" />
                      )
                    ) : log.kind === 'Prize Payout' ? (
                      <Trophy className="w-4 h-4" />
                    ) : log.category === 'matches' ? (
                      <Gamepad2 className="w-4 h-4" />
                    ) : log.status === 'approved' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : log.status === 'rejected' ? (
                      <XCircle className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-[#152447] text-sky-300">
                        {log.kind}
                      </span>
                      <span className="text-[10.5px] text-[#7d8db0]">{log.timeLabel}</span>
                    </div>
                    <p className="text-sm font-bold text-white truncate mt-1">{log.title}</p>
                    <p className="text-[11px] text-[#94a3b8] truncate font-mono mt-0.5">
                      {log.subtitle}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-extrabold text-[#38bdf8] tabular-nums">
                    {log.amountLabel}
                  </p>
                  <p
                    className={`text-[10px] font-bold uppercase tracking-wider mt-1 ${
                      log.status === 'approved'
                        ? 'text-emerald-400'
                        : log.status === 'rejected'
                        ? 'text-red-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {log.status}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#1d315c] bg-[#0d1730] p-6 text-center text-xs text-[#7d8db0]">
            No activity logs recorded for this filter yet.
          </div>
        )}
      </section>

      {previewProof?.screenshotUrl ? (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewProof(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#22396e] bg-[#0b142b] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">
                  Rs. {previewProof.amount} · {previewProof.userIgn}
                </h3>
                <p className="text-[11px] text-[#94a3b8] font-mono truncate">
                  UTR: {previewProof.utr}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="w-8 h-8 rounded-lg bg-[#111f42] text-slate-300 flex items-center justify-center shrink-0"
                aria-label="Close screenshot"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-[#040917] border border-[#1d315c] max-h-[70vh] flex items-center justify-center">
              <img
                src={previewProof.screenshotUrl}
                alt={`Payment screenshot ${previewProof.utr}`}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
