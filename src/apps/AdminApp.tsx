import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Award,
  CreditCard,
  Download,
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  ShieldAlert,
  Sliders,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminCustomizer } from '../components/AdminCustomizer';
import { AdminDashboard } from '../components/AdminDashboard';
import { BrandHeader } from '../components/BrandHeader';
import { RedeemCodePhoto, UpiMethodPhoto } from '../components/PaymentMethodArtwork';
import { ToastBar } from '../components/ToastBar';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  DEFAULT_OFFICIAL_ANNOUNCEMENT_BODY,
  DEFAULT_OFFICIAL_ANNOUNCEMENT_TITLE,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
  adjustPlayerCoins,
  createAnnouncementItem,
  createTournament,
  deleteAnnouncementItem,
  deleteTournamentWithRefunds,
  ensureAdminRecord,
  formatAuthError,
  isAdminEmail,
  loginPlayerWithEmail,
  payTournamentWinner,
  processPaymentRequest,
  processWithdrawalRequest,
  publishTournamentRoom,
  removeModeBanner,
  removePlayerFromSlot,
  resolvePublicSettings,
  saveAppSettings,
  saveModeBanner,
  seedInitialAdminData,
  toggleBanPlayer,
  updateTournamentDetails,
} from '../services/agBattleService';
import {
  AnnouncementItem,
  ModeBanner,
  PaymentRequest,
  PaymentSettings,
  PublicSettings,
  TOURNAMENT_MODES,
  Tournament,
  TournamentCredentials,
  TournamentMatchType,
  TournamentMode,
  TournamentSlot,
  TournamentStatus,
  TournamentVersion,
  UserProfile,
  WithdrawalRequest,
} from '../types/ag';
import { formatFirestoreTime, modeToBannerId, readCompressedImage } from '../utils/imageUtils';

type AdminTab = 'dash' | 'tour' | 'results' | 'pay' | 'users' | 'ann' | 'ban' | 'set';
type PayFilter = 'pending' | 'approved' | 'rejected' | 'all';

interface AdminAppProps {
  onOpenPlayer?: () => void;
}

export default function AdminApp({ onOpenPlayer }: AdminAppProps = {}) {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [busyAuth, setBusyAuth] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [pubSet, setPubSet] = useState<PublicSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [paySet, setPaySet] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [modeBanners, setModeBanners] = useState<Record<string, string>>({});

  const [slotsByTournament, setSlotsByTournament] = useState<Record<string, TournamentSlot[]>>({});
  const [credsByTournament, setCredsByTournament] = useState<Record<string, TournamentCredentials>>({});

  const [atab, setAtab] = useState<AdminTab>('dash');
  const [paySubTab, setPaySubTab] = useState<'deposits' | 'withdrawals'>('deposits');
  const [payFilter, setPayFilter] = useState<PayFilter>('pending');
  const [userQuery, setUserQuery] = useState('');
  const [adminEmailInput, setAdminEmailInput] = useState<string>('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [previewPayment, setPreviewPayment] = useState<PaymentRequest | null>(null);

  // New announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState('ANNOUNCEMENT');
  const [annBody, setAnnBody] = useState('');
  const [busyAnn, setBusyAnn] = useState(false);

  // New tournament form
  const [newTitle, setNewTitle] = useState('');
  const [newMode, setNewMode] = useState<TournamentMode>('Full Map');
  const [newMap, setNewMap] = useState('Bermuda');
  const [newTime, setNewTime] = useState('Today 8:00 PM');
  const [newFee, setNewFee] = useState('20');
  const [newPrize, setNewPrize] = useState('300');
  const [newPerKill, setNewPerKill] = useState('10');
  const [newMatchType, setNewMatchType] = useState<TournamentMatchType>('Duo');
  const [newVersion, setNewVersion] = useState<TournamentVersion>('TPP');
  const [newSlots, setNewSlots] = useState('48');
  const [newRules, setNewRules] = useState('');
  const [newBanner, setNewBanner] = useState('');

  // Room drafts & edit drafts
  const [roomDrafts, setRoomDrafts] = useState<Record<string, { room: string; rpass: string }>>({});
  const [editDrafts, setEditDrafts] = useState<
    Record<
      string,
      {
        title: string;
        mode: TournamentMode;
        map: string;
        time: string;
        fee: string;
        prize: string;
        perKill: string;
        matchType: TournamentMatchType;
        version: TournamentVersion;
        slots: string;
        status: TournamentStatus;
      }
    >
  >({});

  // Modals (no window.prompt / window.confirm)
  const [winnerTarget, setWinnerTarget] = useState<Tournament | null>(null);
  const [winnerEmailOrUid, setWinnerEmailOrUid] = useState('');
  const [winnerKills, setWinnerKills] = useState('0');
  const [deleteTarget, setDeleteTarget] = useState<Tournament | null>(null);
  const [coinTarget, setCoinTarget] = useState<UserProfile | null>(null);
  const [coinDelta, setCoinDelta] = useState('50');
  const [coinAsWinning, setCoinAsWinning] = useState(false);
  const [redeemCodeDrafts, setRedeemCodeDrafts] = useState<Record<string, string>>({});

  // Settings form drafts
  const [setDraft, setSetDraft] = useState<PublicSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [upiDraft, setUpiDraft] = useState(DEFAULT_PAYMENT_SETTINGS.upi);

  const showToast = useCallback((msg: string) => {
    let cleanMsg = msg;
    if (typeof msg === 'string' && msg.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed.error) {
          cleanMsg = parsed.error;
        }
      } catch {
        // Keep plain text
      }
    }
    setToastMsg(cleanMsg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const t = setTimeout(() => setToastMsg(null), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    document.title = `${pubSet.appName || 'AG BATTLE'} Admin`;
  }, [pubSet.appName]);

  const authorizedAdmin = Boolean(
    fbUser && fbUser.emailVerified && isAdminEmail(fbUser.email)
  );

  // Public settings listener for branding on login gate
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'public'),
      (snap) => {
        if (snap.exists()) {
          const data = resolvePublicSettings(snap.data() as PublicSettings);
          setPubSet(data);
          setSetDraft(data);
        }
      },
      (err) => {
        console.warn('Public settings listener:', err);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user && user.emailVerified && isAdminEmail(user.email)) {
        setSeeding(true);
        try {
          await ensureAdminRecord(user);
          await seedInitialAdminData();
        } catch (err) {
          console.error(err);
          showToast(err instanceof Error ? err.message : 'Database initialization failed');
        } finally {
          setSeeding(false);
        }
      }
    });
    return () => unsub();
  }, [showToast]);

  // Admin Firestore listeners
  useEffect(() => {
    if (!authReady || !authorizedAdmin) return undefined;

    const unsubPaySet = onSnapshot(
      doc(db, 'settings', 'payment'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as PaymentSettings;
          setPaySet(d);
          setUpiDraft(d.upi);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'settings/payment')
    );

    const unsubBanners = onSnapshot(
      query(collection(db, 'modeBanners'), where('mode', 'in', [...TOURNAMENT_MODES])),
      (snap) => {
        const map: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as ModeBanner;
          if (data.mode && data.imageUrl) map[data.mode] = data.imageUrl;
        });
        setModeBanners(map);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'modeBanners')
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as UserProfile)
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setPlayers(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'users')
    );

    const unsubPayments = onSnapshot(
      query(collection(db, 'payments'), orderBy('createdAt', 'desc')),
      (snap) => {
        setPayments(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRequest, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'payments')
    );

    const unsubWithdrawals = onSnapshot(
      query(collection(db, 'withdrawals'), orderBy('createdAt', 'desc')),
      (snap) => {
        setWithdrawals(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'withdrawals')
    );

    const unsubAnnouncements = onSnapshot(
      query(collection(db, 'announcements'), orderBy('createdAt', 'desc')),
      (snap) => {
        setAnnouncements(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementItem, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'announcements')
    );

    const unsubTournaments = onSnapshot(
      query(
        collection(db, 'tournaments'),
        where('status', 'in', ['open', 'ongoing', 'closed', 'done'])
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Tournament, 'id'>),
          }))
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setTournaments(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'tournaments')
    );

    return () => {
      unsubPaySet();
      unsubBanners();
      unsubUsers();
      unsubPayments();
      unsubWithdrawals();
      unsubAnnouncements();
      unsubTournaments();
    };
  }, [authReady, authorizedAdmin]);

  // Listen to each tournament's slots & private credentials for admin management
  useEffect(() => {
    if (!authorizedAdmin || tournaments.length === 0) return undefined;

    const unsubs: (() => void)[] = [];
    tournaments.forEach((t) => {
      const u1 = onSnapshot(
        query(
          collection(db, 'tournaments', t.id, 'slots'),
          where('tournamentId', '==', t.id)
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TournamentSlot, 'id'>) }))
            .sort((a, b) => a.slot - b.slot);
          setSlotsByTournament((prev) => ({ ...prev, [t.id]: list }));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `tournaments/${t.id}/slots`)
      );
      const u2 = onSnapshot(
        doc(db, 'tournaments', t.id, 'private', 'credentials'),
        (snap) => {
          if (snap.exists()) {
            const c = snap.data() as TournamentCredentials;
            setCredsByTournament((prev) => ({ ...prev, [t.id]: c }));
            setRoomDrafts((prev) =>
              prev[t.id] ? prev : { ...prev, [t.id]: { room: c.room, rpass: c.rpass } }
            );
          }
        },
        (error) =>
          handleFirestoreError(error, OperationType.GET, `tournaments/${t.id}/private/credentials`)
      );
      unsubs.push(u1, u2);
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authorizedAdmin, tournaments]);

  const handleGoogleSignIn = async () => {
    setBusyAuth(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      showToast(formatAuthError(err));
    } finally {
      setBusyAuth(false);
    }
  };

  const handleAdminEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminEmailInput.trim() || !adminPassInput) {
      return showToast('Enter admin Gmail and password');
    }
    setBusyAuth(true);
    try {
      await loginPlayerWithEmail(adminEmailInput, adminPassInput);
    } catch (err) {
      showToast(formatAuthError(err));
    } finally {
      setBusyAuth(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const bannerOf = (t: Tournament) =>
    t.banner || modeBanners[t.mode] || modeBanners[modeToBannerId(t.mode)] || '';

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newFee || !newPrize) {
      return showToast('Fill title, entry fee, and prize');
    }
    try {
      await createTournament({
        title: newTitle,
        mode: newMode,
        map: newMap,
        time: newTime,
        fee: Number(newFee) || 0,
        prize: Number(newPrize) || 0,
        perKill: Number(newPerKill) || 0,
        matchType: newMatchType,
        version: newVersion,
        slots: Number(newSlots) || 48,
        rules: newRules,
        banner: newBanner,
      });
      setNewTitle('');
      setNewRules('');
      setNewBanner('');
      showToast('Tournament created');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create tournament');
    }
  };

  const handleSaveTournamentEdit = async (t: Tournament) => {
    const draft = editDrafts[t.id];
    if (!draft) return;
    const slotsNum = Math.min(100, Math.max(2, Number(draft.slots) || t.slots));
    const maxBooked = (slotsByTournament[t.id] || []).reduce((m, s) => Math.max(m, s.slot), 0);
    if (slotsNum < maxBooked) {
      return showToast(`Slots cannot be less than highest booked slot (${maxBooked})`);
    }
    try {
      await updateTournamentDetails(t.id, {
        title: draft.title,
        mode: draft.mode,
        map: draft.map,
        time: draft.time,
        fee: Number(draft.fee) || 0,
        prize: Number(draft.prize) || 0,
        perKill: Number(draft.perKill) || 0,
        matchType: draft.matchType,
        version: draft.version,
        slots: slotsNum,
        status: draft.status,
        banner: t.banner,
      });
      showToast('Tournament updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update tournament');
    }
  };

  const handlePublishRoom = async (t: Tournament) => {
    const draft = roomDrafts[t.id] || credsByTournament[t.id] || { room: '', rpass: '' };
    try {
      await publishTournamentRoom(t.id, draft.room, draft.rpass);
      showToast('Room details published');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish room');
    }
  };

  const handleConfirmPayWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!winnerTarget) return;
    const key = winnerEmailOrUid.trim().toLowerCase();
    const matched = players.find(
      (p) => p.uid.toLowerCase() === key || p.email.toLowerCase() === key || p.ign.toLowerCase() === key
    );
    if (!matched) {
      return showToast('Player not found by email, IGN, or UID');
    }
    const kills = Math.max(0, parseInt(winnerKills, 10) || 0);
    const totalCoins = winnerTarget.prize + kills * (winnerTarget.perKill || 0);
    try {
      await payTournamentWinner(winnerTarget, matched, kills);
      showToast(`${totalCoins} coins sent to ${matched.ign}`);
      setWinnerTarget(null);
      setWinnerEmailOrUid('');
      setWinnerKills('0');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to pay winner');
    }
  };

  const handleConfirmDeleteTournament = async () => {
    if (!deleteTarget) return;
    try {
      await deleteTournamentWithRefunds(deleteTarget);
      showToast('Tournament deleted and entry fees refunded');
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete tournament');
    }
  };

  const handlePaymentAction = async (p: PaymentRequest, ok: boolean) => {
    try {
      await processPaymentRequest(p, ok, pubSet.coinRate, 'Administrator');
      showToast(ok ? 'Approved. Coins added to player' : 'Payment rejected');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update payment');
    }
  };

  const handleWithdrawalAction = async (w: WithdrawalRequest, ok: boolean) => {
    const code = (redeemCodeDrafts[w.id] || '').trim();
    if (ok && w.method === 'google_play' && !code) {
      return showToast('Enter the Google Play Redeem Code before approving');
    }
    try {
      await processWithdrawalRequest(w, ok, 'Administrator', code);
      showToast(
        ok
          ? w.method === 'google_play'
            ? 'Approved & Redeem Code delivered to player'
            : 'UPI withdrawal marked approved'
          : 'Withdrawal rejected & Game Win 𝐀𝐆 coins refunded'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update withdrawal');
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) {
      return showToast('Enter announcement title and message');
    }
    setBusyAnn(true);
    try {
      await createAnnouncementItem({
        title: annTitle,
        category: annCategory,
        body: annBody,
      });
      setAnnTitle('');
      setAnnBody('');
      showToast('Announcement published');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish announcement');
    } finally {
      setBusyAnn(false);
    }
  };

  const handleAdjustCoinsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coinTarget) return;
    const delta = parseInt(coinDelta, 10);
    if (Number.isNaN(delta) || delta === 0) return showToast('Enter non-zero coin adjustment');
    try {
      await adjustPlayerCoins(coinTarget, delta, coinAsWinning);
      showToast(
        `Updated ${coinTarget.ign} ${coinAsWinning ? 'Game Win & total' : 'Play'} coins`
      );
      setCoinTarget(null);
      setCoinAsWinning(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to adjust coins');
    }
  };

  const handleSaveAllSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setDraft.appName.trim()) return showToast('App name is required');
    if (!/^[\w.\-]+@[\w.\-]+$/.test(upiDraft.trim())) return showToast('Invalid UPI ID');
    if (
      setDraft.coinRate <= 0 ||
      (setDraft.withdrawCoinRate !== undefined && setDraft.withdrawCoinRate < 1) ||
      setDraft.minTopup < 1
    ) {
      return showToast('Check number fields');
    }
    try {
      await saveAppSettings(setDraft, { upi: upiDraft.trim() });
      showToast('Settings saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings');
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings: { public: pubSet, payment: paySet },
      tournaments,
      players,
      payments,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ag-battle-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup downloaded');
  };

  const handleExportPlayersCsv = () => {
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '');
      return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const headers = [
      'IGN',
      'Name',
      'Email',
      'Free Fire UID',
      'Total Coins',
      'Winning Coins',
      'Matches Played',
      'Total Kills',
      'Rewards Earned',
      'Status',
    ];
    const rows = players.map((p) => [
      p.ign,
      p.name,
      p.email,
      p.ffuid || '',
      p.coins,
      Math.min(p.coins, Number(p.winningCoins) || 0),
      p.matchesPlayed || 0,
      p.totalKills || 0,
      p.rewardsEarned || 0,
      p.banned ? 'Banned' : 'Active',
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ag-battle-players-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${players.length} players to CSV`);
  };

  const completedTournaments = useMemo(
    () => tournaments.filter((t) => t.status === 'done'),
    [tournaments]
  );

  const nonAdminPlayers = useMemo(
    () => players.filter((p) => !isAdminEmail(p.email)),
    [players]
  );

  const pendingPayments = useMemo(
    () => payments.filter((p) => p.status === 'pending'),
    [payments]
  );

  const pendingWithdrawals = useMemo(
    () => withdrawals.filter((w) => w.status === 'pending'),
    [withdrawals]
  );

  const filteredPayments = useMemo(
    () => payments.filter((p) => payFilter === 'all' || p.status === payFilter),
    [payments, payFilter]
  );

  const filteredWithdrawals = useMemo(
    () => withdrawals.filter((w) => payFilter === 'all' || w.status === payFilter),
    [withdrawals, payFilter]
  );

  const filteredPlayers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    if (!q) return players;
    return players.filter((p) =>
      [p.ign, p.name, p.email, p.ffuid].some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [players, userQuery]);

  if (!authReady || seeding) {
    return (
      <div className="ag-wrap" style={{ paddingTop: 64, textAlign: 'center' }}>
        <BrandHeader
          appName={pubSet.appName}
          logoUrl={pubSet.logoUrl}
          subtitle="ADMIN PANEL"
          size="lg"
        />
        <p className="mt-6 text-xs uppercase tracking-widest text-[#7d8db0]">
          {seeding ? 'Initializing Firebase database...' : 'Checking admin session...'}
        </p>
      </div>
    );
  }

  // Admin Login / Unauthorized Gate
  if (!fbUser || !authorizedAdmin) {
    return (
      <div className="ag-wrap">
        <div className="pt-8 pb-5 text-center">
          <BrandHeader
            appName={pubSet.appName}
            logoUrl={pubSet.logoUrl}
            subtitle="ADMIN PANEL"
            size="lg"
          />
          <p className="text-[13px] text-[#7d8db0] mt-3">
            Separate Admin Console · Restricted Access
          </p>
        </div>

        <div className="ag-card">
          <h2 className="ag-h2">Admin Sign In</h2>

          {fbUser && !authorizedAdmin ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-950/50 border border-red-800/70 text-[13px] text-red-200">
                <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Access Restricted</p>
                  <p className="text-xs text-red-300 mt-1">
                    Signed in as <span className="font-mono">{fbUser.email}</span>. This account
                    does not have administrator permissions.
                  </p>
                </div>
              </div>
              <button type="button" className="ag-btn ghost" onClick={handleLogout}>
                Switch Google Account
              </button>
            </div>
          ) : (
            <>
              <p className="text-[13px] text-[#7d8db0] mb-3">
                Sign in with an authorized administrator account to manage tournaments, room IDs,
                players, and payouts.
              </p>
              <button
                type="button"
                className="ag-btn g"
                disabled={busyAuth}
                onClick={handleGoogleSignIn}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.7 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.6c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.7z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.9-5H1.1v3.1C3.1 21.4 7.2 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.1 14.3c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3V6.6H1.1C.4 8.2 0 10.1 0 12s.4 3.8 1.1 5.4l4-3.1z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.2 0 3.1 2.6 1.1 6.6l4 3.1c1-2.9 3.7-4.9 6.9-4.9z"
                  />
                </svg>
                <span>{busyAuth ? 'Connecting...' : 'Sign in with Google'}</span>
              </button>

              <div className="flex items-center gap-3 my-4">
                <div className="h-px flex-1 bg-[#1b2d56]" />
                <span className="text-[11px] font-bold text-[#7d8db0] tracking-widest">OR</span>
                <div className="h-px flex-1 bg-[#1b2d56]" />
              </div>

              <form onSubmit={handleAdminEmailSignIn} className="space-y-2.5">
                <div className="flex items-center rounded-xl border border-[#20396e] bg-[#0b1630] px-3 h-11">
                  <Mail className="w-4 h-4 text-[#7c8eb2] mr-2.5 shrink-0" aria-hidden="true" />
                  <input
                    type="email"
                    value={adminEmailInput}
                    onChange={(e) => setAdminEmailInput(e.target.value)}
                    placeholder="Administrator email"
                    className="w-full bg-transparent text-xs text-white outline-none"
                  />
                </div>
                <div className="flex items-center rounded-xl border border-[#20396e] bg-[#0b1630] px-3 h-11">
                  <Lock className="w-4 h-4 text-[#d6a336] mr-2.5 shrink-0" aria-hidden="true" />
                  <input
                    type="password"
                    value={adminPassInput}
                    onChange={(e) => setAdminPassInput(e.target.value)}
                    placeholder="Admin password"
                    className="w-full bg-transparent text-xs text-white outline-none"
                  />
                </div>
                <button type="submit" disabled={busyAuth} className="ag-btn ghost">
                  {busyAuth ? 'Signing in...' : 'Sign in with Email'}
                </button>
              </form>
            </>
          )}

          {onOpenPlayer ? (
            <button type="button" className="ag-btn ghost mt-3" onClick={onOpenPlayer}>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to Player App</span>
            </button>
          ) : null}
        </div>

        <ToastBar message={toastMsg} />
      </div>
    );
  }

  const totalRevenue = payments
    .filter((p) => p.status === 'approved')
    .reduce((sum, p) => sum + p.amount, 0);
  const coinsInCirc = nonAdminPlayers.reduce((sum, p) => sum + p.coins, 0);
  const totalSlotsBooked = tournaments.reduce((sum, t) => sum + t.filledSlots, 0);

  const pendingTotalCount = pendingPayments.length + pendingWithdrawals.length;

  const navItems: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    { id: 'dash', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    { id: 'tour', label: 'Tournaments', icon: <Trophy className="w-4 h-4 shrink-0" /> },
    {
      id: 'results',
      label: 'Results',
      icon: <Award className="w-4 h-4 shrink-0" />,
      badge: completedTournaments.length,
    },
    {
      id: 'pay',
      label: 'Payments',
      icon: <CreditCard className="w-4 h-4 shrink-0" />,
      badge: pendingTotalCount,
    },
    { id: 'users', label: 'Players', icon: <Users className="w-4 h-4 shrink-0" /> },
    { id: 'ann', label: 'Announcements', icon: <Megaphone className="w-4 h-4 shrink-0" /> },
    { id: 'ban', label: 'Mode Banners', icon: <ImageIcon className="w-4 h-4 shrink-0" /> },
    { id: 'set', label: 'A-Z Customize', icon: <Sliders className="w-4 h-4 shrink-0" /> },
  ];

  const activeNavTitle = navItems.find((n) => n.id === atab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-[#050914] text-[#e9eefb] relative z-10">
      {/* Top SaaS Console Header */}
      <header className="sticky top-0 z-30 h-16 bg-[#080e20]/95 backdrop-blur-md border-b border-[#18264a]">
        <div className="max-w-[1440px] mx-auto h-full px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandHeader
              appName={pubSet.appName}
              logoUrl={pubSet.logoUrl}
              subtitle="ADMIN CONSOLE"
            />
            <span className="hidden md:inline-block h-5 w-px bg-[#1f315e]" />
            <span className="hidden md:inline-block text-xs font-extrabold uppercase tracking-widest text-[#38bdf8] whitespace-nowrap">
              {activeNavTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenPlayer ? (
              <button
                type="button"
                className="h-9 px-3 rounded-lg border border-[#22345c] bg-[#0b1530] hover:bg-[#122046] text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                onClick={onOpenPlayer}
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Open App</span>
              </button>
            ) : (
              <a
                className="h-9 px-3 rounded-lg border border-[#22345c] bg-[#0b1530] hover:bg-[#122046] text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                href="/"
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Open App</span>
              </a>
            )}
            <button
              type="button"
              className="h-9 px-3 rounded-lg border border-[#22345c] bg-[#0b1530] hover:border-red-500/50 hover:text-red-300 text-xs font-bold text-slate-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              onClick={handleLogout}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5 lg:flex lg:gap-6 items-start">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 sticky top-20 rounded-2xl border border-[#1a2b54] bg-[#091127] p-3 space-y-1.5 shadow-lg">
          <p className="px-3 pt-1 pb-2 text-[10px] font-extrabold tracking-[0.2em] text-[#7d8db0] uppercase">
            Management
          </p>
          {navItems.map((item) => {
            const active = atab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAtab(item.id)}
                className={`w-full h-10 px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#2563eb] text-white shadow-sm'
                    : 'text-[#cbd5e1] hover:bg-[#101c3d] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-md text-[10px] font-extrabold flex items-center justify-center tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-[#18274d] px-2.5 pb-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#7d8db0]">
              Signed in Admin
            </p>
            <p className="text-[11px] font-mono text-[#38bdf8] truncate mt-0.5">
              {fbUser.email}
            </p>
          </div>
        </aside>

        {/* Main Workspace Column */}
        <div className="flex-1 min-w-0">
          {/* Mobile Horizontal Nav Strip */}
          <div className="ag-tabs lg:hidden" role="tablist" aria-label="Admin sections">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={atab === item.id}
                className={atab === item.id ? 'on' : ''}
                onClick={() => setAtab(item.id)}
              >
                {item.label}
                {item.badge && item.badge > 0 ? ` (${item.badge})` : ''}
              </button>
            ))}
          </div>

          {/* DASHBOARD TAB */}
        {atab === 'dash' && (
          <AdminDashboard
            pubSet={pubSet}
            players={players}
            nonAdminPlayers={nonAdminPlayers}
            tournaments={tournaments}
            payments={payments}
            pendingPayments={pendingPayments}
            withdrawals={withdrawals}
            totalRevenue={totalRevenue}
            coinsInCirc={coinsInCirc}
            totalSlotsBooked={totalSlotsBooked}
            onPaymentAction={handlePaymentAction}
            onNavigateTab={setAtab}
          />
        )}

        {/* TOURNAMENTS TAB */}
        {atab === 'tour' && (
          <main>
            <form onSubmit={handleCreateTournament} className="ag-card max-w-[540px]">
              <h2 className="ag-h2">New tournament</h2>
              <input
                className="ag-input"
                placeholder="Title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <select
                className="ag-input"
                value={newMode}
                onChange={(e) => setNewMode(e.target.value as TournamentMode)}
              >
                {TOURNAMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                className="ag-input"
                placeholder="Map (Bermuda, Purgatory...)"
                value={newMap}
                onChange={(e) => setNewMap(e.target.value)}
              />
              <input
                className="ag-input"
                placeholder="Time (Today 8 PM)"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  className="ag-input font-mono"
                  placeholder="Entry fee"
                  value={newFee}
                  onChange={(e) => setNewFee(e.target.value)}
                />
                <input
                  type="number"
                  className="ag-input font-mono"
                  placeholder="Prize"
                  value={newPrize}
                  onChange={(e) => setNewPrize(e.target.value)}
                />
                <input
                  type="number"
                  className="ag-input font-mono"
                  placeholder="Per kill"
                  value={newPerKill}
                  onChange={(e) => setNewPerKill(e.target.value)}
                />
                <input
                  type="number"
                  className="ag-input font-mono"
                  placeholder="Slots"
                  value={newSlots}
                  onChange={(e) => setNewSlots(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  className="ag-input"
                  value={newMatchType}
                  onChange={(e) => setNewMatchType(e.target.value as TournamentMatchType)}
                >
                  <option value="Solo">Solo</option>
                  <option value="Duo">Duo</option>
                  <option value="Squad">Squad</option>
                </select>
                <select
                  className="ag-input"
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value as TournamentVersion)}
                >
                  <option value="TPP">TPP</option>
                  <option value="FPP">FPP</option>
                </select>
              </div>
              <input
                className="ag-input"
                placeholder="Match rules note (optional)"
                value={newRules}
                onChange={(e) => setNewRules(e.target.value)}
              />
              <span className="ag-lbl">
                Banner image (optional, else the mode banner is used)
              </span>
              <input
                type="file"
                accept="image/*"
                className="ag-input text-xs"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const compressed = await readCompressedImage(file, 760);
                  setNewBanner(compressed);
                }}
              />
              <button type="submit" className="ag-btn">
                Create tournament
              </button>
            </form>

            <h2 className="ag-h2 mt-5">All tournaments</h2>
            <div className="ag-cols">
              {tournaments.map((t) => {
                const creds = credsByTournament[t.id] || { room: '', rpass: '' };
                const rDraft = roomDrafts[t.id] || creds;
                const slotsList = slotsByTournament[t.id] || [];
                const eDraft = editDrafts[t.id] || {
                  title: t.title,
                  mode: t.mode,
                  map: t.map,
                  time: t.time,
                  fee: String(t.fee),
                  prize: String(t.prize),
                  perKill: String(t.perKill ?? 0),
                  matchType: t.matchType || 'Squad',
                  version: t.version || 'TPP',
                  slots: String(t.slots),
                  status: t.status,
                };
                const bImg = bannerOf(t);

                return (
                  <div key={t.id} className="ag-card" style={{ padding: 10 }}>
                    <div
                      className="ag-bn"
                      style={{
                        height: 100,
                        ...(bImg ? { backgroundImage: `url('${bImg}')` } : {}),
                      }}
                    >
                      <span className={`ag-badge ${t.status === 'open' ? '' : 'warn'}`}>
                        {t.status.toUpperCase()}
                      </span>
                      <div className="ag-bn-in">
                        <span className="ag-bn-mode">{t.mode}</span>
                      </div>
                    </div>

                    <div className="px-1 pt-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[15px] font-bold truncate">{t.title}</h3>
                        <span className="text-xs text-[#7d8db0] font-mono tabular-nums shrink-0">
                          {t.filledSlots}/{t.slots} slots
                        </span>
                      </div>
                      {t.winnerIgn ? (
                        <p className="text-xs text-[#22c55e] mt-1 font-semibold">
                          Winner paid: {t.winnerIgn} ({t.prize} coins)
                        </p>
                      ) : null}

                      <span className="ag-lbl">Room ID</span>
                      <input
                        className="ag-input font-mono"
                        value={rDraft.room}
                        onChange={(e) =>
                          setRoomDrafts((prev) => ({
                            ...prev,
                            [t.id]: { ...rDraft, room: e.target.value },
                          }))
                        }
                        placeholder="Enter Room ID"
                      />

                      <span className="ag-lbl">Room password</span>
                      <input
                        className="ag-input font-mono"
                        value={rDraft.rpass}
                        onChange={(e) =>
                          setRoomDrafts((prev) => ({
                            ...prev,
                            [t.id]: { ...rDraft, rpass: e.target.value },
                          }))
                        }
                        placeholder="Enter Passkey"
                      />

                      <div className="flex flex-wrap gap-2 mt-2.5">
                        <button
                          type="button"
                          className="ag-btn sm"
                          onClick={() => handlePublishRoom(t)}
                        >
                          Publish room
                        </button>
                        <button
                          type="button"
                          className="ag-btn sm ok"
                          onClick={() => {
                            setWinnerTarget(t);
                            setWinnerEmailOrUid(slotsList[0]?.userId || '');
                            setWinnerKills('0');
                          }}
                        >
                          Pay winner
                        </button>
                        <button
                          type="button"
                          className="ag-btn sm bad"
                          onClick={() => setDeleteTarget(t)}
                        >
                          Delete
                        </button>
                      </div>

                      <details className="mt-3">
                        <summary className="cursor-pointer text-[11px] uppercase tracking-widest font-bold text-[#38bdf8]">
                          Edit details
                        </summary>
                        <div className="pt-2">
                          <span className="ag-lbl">Title</span>
                          <input
                            className="ag-input"
                            value={eDraft.title}
                            onChange={(e) =>
                              setEditDrafts((prev) => ({
                                ...prev,
                                [t.id]: { ...eDraft, title: e.target.value },
                              }))
                            }
                          />
                          <span className="ag-lbl">Mode</span>
                          <select
                            className="ag-input"
                            value={eDraft.mode}
                            onChange={(e) =>
                              setEditDrafts((prev) => ({
                                ...prev,
                                [t.id]: { ...eDraft, mode: e.target.value as TournamentMode },
                              }))
                            }
                          >
                            {TOURNAMENT_MODES.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                          <span className="ag-lbl">Map</span>
                          <input
                            className="ag-input"
                            value={eDraft.map}
                            onChange={(e) =>
                              setEditDrafts((prev) => ({
                                ...prev,
                                [t.id]: { ...eDraft, map: e.target.value },
                              }))
                            }
                          />
                          <span className="ag-lbl">Time</span>
                          <input
                            className="ag-input"
                            value={eDraft.time}
                            onChange={(e) =>
                              setEditDrafts((prev) => ({
                                ...prev,
                                [t.id]: { ...eDraft, time: e.target.value },
                              }))
                            }
                          />
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div>
                              <span className="ag-lbl">Entry</span>
                              <input
                                type="number"
                                className="ag-input font-mono"
                                value={eDraft.fee}
                                onChange={(e) =>
                                  setEditDrafts((prev) => ({
                                    ...prev,
                                    [t.id]: { ...eDraft, fee: e.target.value },
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <span className="ag-lbl">Prize</span>
                              <input
                                type="number"
                                className="ag-input font-mono"
                                value={eDraft.prize}
                                onChange={(e) =>
                                  setEditDrafts((prev) => ({
                                    ...prev,
                                    [t.id]: { ...eDraft, prize: e.target.value },
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <span className="ag-lbl">Per Kill</span>
                              <input
                                type="number"
                                className="ag-input font-mono"
                                value={eDraft.perKill}
                                onChange={(e) =>
                                  setEditDrafts((prev) => ({
                                    ...prev,
                                    [t.id]: { ...eDraft, perKill: e.target.value },
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <span className="ag-lbl">Slots</span>
                              <input
                                type="number"
                                className="ag-input font-mono"
                                value={eDraft.slots}
                                onChange={(e) =>
                                  setEditDrafts((prev) => ({
                                    ...prev,
                                    [t.id]: { ...eDraft, slots: e.target.value },
                                  }))
                                }
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="ag-lbl">Type</span>
                              <select
                                className="ag-input"
                                value={eDraft.matchType}
                                onChange={(e) =>
                                  setEditDrafts((prev) => ({
                                    ...prev,
                                    [t.id]: {
                                      ...eDraft,
                                      matchType: e.target.value as TournamentMatchType,
                                    },
                                  }))
                                }
                              >
                                <option value="Solo">Solo</option>
                                <option value="Duo">Duo</option>
                                <option value="Squad">Squad</option>
                              </select>
                            </div>
                            <div>
                              <span className="ag-lbl">Version</span>
                              <select
                                className="ag-input"
                                value={eDraft.version}
                                onChange={(e) =>
                                  setEditDrafts((prev) => ({
                                    ...prev,
                                    [t.id]: {
                                      ...eDraft,
                                      version: e.target.value as TournamentVersion,
                                    },
                                  }))
                                }
                              >
                                <option value="TPP">TPP</option>
                                <option value="FPP">FPP</option>
                              </select>
                            </div>
                          </div>
                          <span className="ag-lbl">Status</span>
                          <select
                            className="ag-input"
                            value={eDraft.status}
                            onChange={(e) =>
                              setEditDrafts((prev) => ({
                                ...prev,
                                [t.id]: { ...eDraft, status: e.target.value as TournamentStatus },
                              }))
                            }
                          >
                            <option value="open">Open (Upcoming)</option>
                            <option value="ongoing">Ongoing (Live Match)</option>
                            <option value="closed">Registration closed</option>
                            <option value="done">Completed (Results)</option>
                          </select>
                          <span className="ag-lbl">Banner</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="ag-input text-xs"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const img = await readCompressedImage(file, 760);
                              await updateTournamentDetails(t.id, {
                                title: t.title,
                                mode: t.mode,
                                map: t.map,
                                time: t.time,
                                fee: t.fee,
                                prize: t.prize,
                                perKill: t.perKill,
                                matchType: t.matchType,
                                version: t.version,
                                slots: t.slots,
                                status: t.status,
                                banner: img,
                              });
                              showToast('Banner updated');
                            }}
                          />
                          {t.banner ? (
                            <button
                              type="button"
                              className="ag-btn sm ghost mt-1"
                              onClick={async () => {
                                await updateTournamentDetails(t.id, {
                                  title: t.title,
                                  mode: t.mode,
                                  map: t.map,
                                  time: t.time,
                                  fee: t.fee,
                                  prize: t.prize,
                                  perKill: t.perKill,
                                  matchType: t.matchType,
                                  version: t.version,
                                  slots: t.slots,
                                  status: t.status,
                                  banner: '',
                                });
                                showToast('Banner removed');
                              }}
                            >
                              Remove banner
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="ag-btn"
                            onClick={() => handleSaveTournamentEdit(t)}
                          >
                            Save changes
                          </button>
                        </div>
                      </details>

                      <details className="mt-3">
                        <summary className="cursor-pointer text-[11px] uppercase tracking-widest font-bold text-[#38bdf8]">
                          Slot list ({slotsList.length})
                        </summary>
                        <table className="w-full border-collapse text-xs mt-2">
                          <thead>
                            <tr className="border-b border-[#18243f] text-[10px] uppercase tracking-wider text-[#7d8db0]">
                              <th className="py-1.5 px-1 text-left">Slot</th>
                              <th className="py-1.5 px-1 text-left">Player</th>
                              <th className="py-1.5 px-1 text-left">UID</th>
                              <th className="py-1.5 px-1 text-right" />
                            </tr>
                          </thead>
                          <tbody>
                            {slotsList.length > 0 ? (
                              slotsList.map((s) => (
                                <tr key={s.id} className="border-b border-[#18243f]">
                                  <td className="py-1.5 px-1 font-mono">{s.slot}</td>
                                  <td className="py-1.5 px-1">{s.ign}</td>
                                  <td className="py-1.5 px-1 font-mono">{s.ffuid}</td>
                                  <td className="py-1.5 px-1 text-right">
                                    <button
                                      type="button"
                                      className="ag-btn sm bad"
                                      onClick={async () => {
                                        await removePlayerFromSlot(t, s);
                                        showToast(`Removed ${s.ign} & refunded ${s.feePaid} coins`);
                                      }}
                                    >
                                      Remove
                                    </button>
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={4} className="py-2 text-[#7d8db0]">
                                  No players yet
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </details>
                    </div>
                  </div>
                );
              })}
            </div>
          </main>
        )}

        {/* COMPLETED TOURNAMENT RESULTS TAB */}
        {atab === 'results' && (
          <main className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="ag-card">
                <p className="text-[11px] uppercase tracking-wider text-[#7d8db0] font-bold">
                  Completed Matches
                </p>
                <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">
                  {completedTournaments.length}
                </p>
              </div>
              <div className="ag-card">
                <p className="text-[11px] uppercase tracking-wider text-[#7d8db0] font-bold">
                  Total Prize Money Distributed
                </p>
                <p className="text-2xl font-extrabold text-emerald-400 mt-1 tabular-nums">
                  {completedTournaments
                    .reduce((sum, t) => sum + (Number(t.prize) || 0), 0)
                    .toLocaleString('en-IN')}{' '}
                  𝐀𝐆
                </p>
              </div>
              <div className="ag-card">
                <p className="text-[11px] uppercase tracking-wider text-[#7d8db0] font-bold">
                  Total Participants
                </p>
                <p className="text-2xl font-extrabold text-[#38bdf8] mt-1 tabular-nums">
                  {completedTournaments.reduce(
                    (sum, t) => sum + (Number(t.filledSlots) || 0),
                    0
                  )}
                </p>
              </div>
            </div>

            {completedTournaments.length > 0 ? (
              <div className="ag-cols">
                {completedTournaments.map((t) => {
                  const slotsList = slotsByTournament[t.id] || [];
                  const winnerProfile = players.find((p) => p.uid === t.winnerUid);
                  const topParticipants = [...slotsList]
                    .map((s) => ({
                      slot: s,
                      player: players.find((p) => p.uid === s.userId),
                      isWinner: s.userId === t.winnerUid,
                    }))
                    .sort((a, b) => {
                      if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
                      return (b.player?.rewardsEarned || 0) - (a.player?.rewardsEarned || 0);
                    })
                    .slice(0, 5);

                  return (
                    <div key={`res_${t.id}`} className="ag-card space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                            Completed · {t.mode}
                          </span>
                          <h3 className="text-base font-extrabold text-white mt-0.5">
                            {t.title}
                          </h3>
                          <p className="text-xs text-[#7d8db0]">
                            {t.map} · {t.time} · {t.filledSlots}/{t.slots} Players
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-extrabold text-emerald-400 tabular-nums shrink-0">
                          {Number(t.prize || 0).toLocaleString('en-IN')} 𝐀𝐆 Prize
                        </span>
                      </div>

                      <div className="rounded-xl border border-[#203668] bg-[#081129] p-3">
                        <p className="text-[10px] uppercase tracking-wider font-bold text-[#7d8db0]">
                          Match Champion &amp; Payout
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-[#facc15] truncate">
                              {t.winnerIgn || winnerProfile?.ign || 'Winner Pending'}
                            </p>
                            <p className="text-[11px] text-[#7d8db0] font-mono truncate">
                              {winnerProfile?.email || 'No winner assigned yet'}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-extrabold text-emerald-400 tabular-nums">
                              +{t.prize} 𝐀𝐆 Pool
                            </p>
                            {t.perKill ? (
                              <p className="text-[10.5px] text-[#38bdf8] tabular-nums">
                                +{t.perKill} 𝐀𝐆 / kill
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div>
                        <p className="text-[10px] uppercase tracking-wider font-bold text-[#7d8db0] mb-1.5">
                          Top Players ({slotsList.length} joined)
                        </p>
                        {topParticipants.length > 0 ? (
                          <div className="space-y-1.5">
                            {topParticipants.map(({ slot, player, isWinner }, idx) => (
                              <div
                                key={slot.id}
                                className="flex items-center justify-between gap-2 rounded-lg bg-[#070e22] border border-[#192b56] px-2.5 py-1.5 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-extrabold shrink-0 ${
                                      isWinner || idx === 0
                                        ? 'bg-amber-500/20 text-[#facc15]'
                                        : 'bg-[#122046] text-[#94a3b8]'
                                    }`}
                                  >
                                    #{idx + 1}
                                  </span>
                                  <span className="font-bold text-white truncate">{slot.ign}</span>
                                  {isWinner ? (
                                    <span className="text-[10px] font-extrabold text-emerald-400">
                                      WINNER
                                    </span>
                                  ) : null}
                                </div>
                                <span className="font-mono text-[11px] text-[#7d8db0] shrink-0">
                                  Slot {slot.slot} · {player?.totalKills || 0} Kills
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-[#64748b]">No slot records for this match.</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="ag-card">
                <p className="text-[13px] text-[#7d8db0]">
                  No completed tournaments yet. Use &ldquo;Pay winner&rdquo; or mark a tournament
                  as Completed to view detailed results here.
                </p>
              </div>
            )}
          </main>
        )}

        {/* PAYMENTS & WITHDRAWALS TAB */}
        {atab === 'pay' && (
          <main className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={`ag-btn sm ${paySubTab === 'deposits' ? '' : 'ghost'}`}
                onClick={() => setPaySubTab('deposits')}
              >
                UPI Deposits{pendingPayments.length ? ` (${pendingPayments.length})` : ''}
              </button>
              <button
                type="button"
                className={`ag-btn sm ${paySubTab === 'withdrawals' ? '' : 'ghost'}`}
                onClick={() => setPaySubTab('withdrawals')}
              >
                Withdrawals{pendingWithdrawals.length ? ` (${pendingWithdrawals.length})` : ''}
              </button>
            </div>

            <div className="ag-tabs">
              {(['pending', 'approved', 'rejected', 'all'] as PayFilter[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={payFilter === k ? 'on' : ''}
                  onClick={() => setPayFilter(k)}
                >
                  {k}
                </button>
              ))}
            </div>

            {paySubTab === 'deposits' ? (
              <div className="ag-cols">
                {filteredPayments.length > 0 ? (
                  filteredPayments.map((p) => (
                    <div key={p.id} className="ag-card">
                      <div className="flex items-center justify-between gap-2">
                        <b className="font-mono text-base tabular-nums">Rs. {p.amount}</b>
                        <span
                          className={`text-[11px] uppercase font-bold tracking-wider ${
                            p.status === 'approved'
                              ? 'text-[#22c55e]'
                              : p.status === 'rejected'
                              ? 'text-[#ef4444]'
                              : 'text-[#f59e0b]'
                          }`}
                        >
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
                          onClick={() => setPreviewPayment(p)}
                          className="mt-2.5 w-full rounded-xl overflow-hidden border border-[#22396e] bg-[#060c1d] hover:border-[#38bdf8] transition-colors text-left"
                        >
                          <img
                            src={p.screenshotUrl}
                            alt={`Payment screenshot for ${p.utr}`}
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
                      {p.status === 'pending' ? (
                        <div className="flex gap-2 mt-3">
                          <button
                            type="button"
                            className="ag-btn sm ok"
                            onClick={() => handlePaymentAction(p, true)}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="ag-btn sm bad"
                            onClick={() => handlePaymentAction(p, false)}
                          >
                            Reject
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <p className="text-[13px] text-[#7d8db0]">No UPI deposits here.</p>
                )}
              </div>
            ) : (
              <div className="ag-cols">
                {filteredWithdrawals.length > 0 ? (
                  filteredWithdrawals.map((w) => {
                    const isPlay = w.method === 'google_play';
                    const target = w.payoutTarget || w.upiId || '-';
                    return (
                      <div key={w.id} className="ag-card">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isPlay ? (
                              <RedeemCodePhoto src={pubSet.redeemLogoUrl} size="xs" />
                            ) : (
                              <UpiMethodPhoto src={pubSet.upiLogoUrl} size="xs" />
                            )}
                            <div className="min-w-0">
                              <span
                                className={`text-[10px] font-extrabold uppercase tracking-wider block ${
                                  isPlay ? 'text-emerald-400' : 'text-[#38bdf8]'
                                }`}
                              >
                                {isPlay ? 'Google Play Redeem' : 'UPI Payout'}
                              </span>
                              <b className="font-mono text-sm tabular-nums truncate block">
                                Rs. {w.amountRs} ({w.coinsRequested} 𝐀𝐆)
                              </b>
                            </div>
                          </div>
                          <span
                            className={`text-[11px] uppercase font-bold tracking-wider shrink-0 ${
                              w.status === 'approved'
                                ? 'text-[#22c55e]'
                                : w.status === 'rejected'
                                ? 'text-[#ef4444]'
                                : 'text-[#f59e0b]'
                            }`}
                          >
                            {w.status}
                          </span>
                        </div>
                        <div className="text-[12.5px] text-[#7d8db0] mt-1">
                          {w.userIgn} · {w.userEmail}
                          <br />
                          <span className="font-mono text-[#38bdf8]">
                            {isPlay ? `Email: ${target}` : `UPI: ${target}`}
                          </span>{' '}
                          · <span className="font-mono">{formatFirestoreTime(w.createdAt)}</span>
                        </div>
                        {w.redeemCode ? (
                          <div className="text-xs font-mono text-[#22c55e] mt-1.5">
                            Redeem Code: <b>{w.redeemCode}</b>
                          </div>
                        ) : null}
                        {w.status === 'pending' ? (
                          <div className="mt-3 space-y-2">
                            {isPlay ? (
                              <input
                                type="text"
                                className="ag-input font-mono text-xs"
                                value={redeemCodeDrafts[w.id] || ''}
                                onChange={(e) =>
                                  setRedeemCodeDrafts((prev) => ({
                                    ...prev,
                                    [w.id]: e.target.value,
                                  }))
                                }
                                placeholder="Enter Google Play Redeem Code (e.g. ABCD-1234-...)"
                              />
                            ) : null}
                            <div className="flex gap-2">
                              <button
                                type="button"
                                className="ag-btn sm ok"
                                onClick={() => handleWithdrawalAction(w, true)}
                              >
                                {isPlay ? 'Send Code & Approve' : 'Approve Payout'}
                              </button>
                              <button
                                type="button"
                                className="ag-btn sm bad"
                                onClick={() => handleWithdrawalAction(w, false)}
                              >
                                Reject &amp; Refund
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <p className="text-[13px] text-[#7d8db0]">No withdrawal requests here.</p>
                )}
              </div>
            )}
          </main>
        )}

        {/* PLAYERS TAB */}
        {atab === 'users' && (
          <main>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                className="ag-input max-w-[540px] flex-1"
                placeholder="Search name, IGN, email or UID"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
              />
              <button
                type="button"
                onClick={handleExportPlayersCsv}
                className="h-10 px-3.5 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-extrabold text-white inline-flex items-center gap-2 shrink-0 whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Download CSV ({players.length})</span>
              </button>
            </div>
            <p className="text-[12.5px] text-[#7d8db0] my-2">
              {filteredPlayers.length} of {players.length} players
            </p>
            <div className="ag-cols">
              {filteredPlayers.length > 0 ? (
                filteredPlayers.map((u) => (
                  <div key={u.uid} className="ag-card">
                    <div className="flex items-center justify-between gap-2">
                      <b>{u.ign}</b>
                      <div className="text-right font-mono tabular-nums">
                        <b className="text-[#38bdf8]">{u.coins} 𝐀𝐆</b>
                        <span className="block text-[11px] text-[#facc15]">
                          Win: {Math.min(u.coins, Number(u.winningCoins) || 0)} 𝐀𝐆
                        </span>
                      </div>
                    </div>
                    <div className="text-[12.5px] text-[#7d8db0] mt-1">
                      {u.email} · UID <span className="font-mono">{u.ffuid || '-'}</span>
                      {u.banned ? (
                        <span className="text-[#ef4444] font-bold ml-1.5">· BANNED</span>
                      ) : null}
                    </div>
                    <div className="text-[12px] text-[#7d8db0] mt-0.5 font-mono">
                      Referral: {u.refCode}
                      {u.refBy ? ` · referred by ${u.refBy}` : ''}
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        type="button"
                        className="ag-btn sm"
                        onClick={() => {
                          setCoinTarget(u);
                          setCoinDelta('50');
                          setCoinAsWinning(false);
                        }}
                      >
                        Adjust coins
                      </button>
                      <button
                        type="button"
                        className="ag-btn sm bad"
                        onClick={async () => {
                          await toggleBanPlayer(u);
                          showToast(u.banned ? `${u.ign} unbanned` : `${u.ign} banned`);
                        }}
                      >
                        {u.banned ? 'Unban' : 'Ban'}
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-[13px] text-[#7d8db0]">No players found.</p>
              )}
            </div>
          </main>
        )}

        {/* ANNOUNCEMENTS TAB */}
        {atab === 'ann' && (
          <main className="space-y-4">
            <form onSubmit={handleCreateAnnouncement} className="ag-card max-w-[600px]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="ag-h2">Publish Announcement</h2>
                <button
                  type="button"
                  onClick={() => {
                    setAnnTitle(DEFAULT_OFFICIAL_ANNOUNCEMENT_TITLE);
                    setAnnCategory('ANNOUNCEMENT');
                    setAnnBody(DEFAULT_OFFICIAL_ANNOUNCEMENT_BODY);
                  }}
                  className="text-[11px] font-bold text-[#38bdf8] hover:underline"
                >
                  Load Official 𝐀𝐆 𝐁𝐀𝐓𝐓𝐋𝐄 Rules
                </button>
              </div>
              <span className="ag-lbl">Title</span>
              <input
                className="ag-input"
                placeholder="e.g. 𝐀𝐆 𝐁𝐀𝐓𝐓𝐋𝐄 OFFICIAL RULES"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
              />
              <span className="ag-lbl">Category label</span>
              <input
                className="ag-input uppercase"
                placeholder="ANNOUNCEMENT"
                value={annCategory}
                onChange={(e) => setAnnCategory(e.target.value.toUpperCase())}
              />
              <span className="ag-lbl">Announcement message</span>
              <textarea
                rows={7}
                className="ag-input"
                placeholder="Write announcement rules, updates, or notice for players..."
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
              />
              <button type="submit" disabled={busyAnn} className="ag-btn">
                {busyAnn ? 'Publishing...' : 'Publish Announcement'}
              </button>
            </form>

            <h2 className="ag-h2">Published Announcements ({announcements.length})</h2>
            <div className="ag-cols">
              {announcements.length > 0 ? (
                announcements.map((a) => (
                  <div key={a.id} className="ag-card space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-extrabold tracking-widest text-[#38bdf8] uppercase">
                          {a.category || 'ANNOUNCEMENT'} · {formatFirestoreTime(a.createdAt)}
                        </span>
                        <h3 className="text-sm font-extrabold text-white truncate">{a.title}</h3>
                      </div>
                      <button
                        type="button"
                        className="ag-btn sm bad shrink-0"
                        onClick={async () => {
                          await deleteAnnouncementItem(a.id);
                          showToast('Announcement deleted');
                        }}
                      >
                        Delete
                      </button>
                    </div>
                    <p className="text-xs text-[#94a3b8] whitespace-pre-line line-clamp-4">
                      {a.body}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-[13px] text-[#7d8db0]">No announcements published yet.</p>
              )}
            </div>
          </main>
        )}

        {/* BANNERS TAB */}
        {atab === 'ban' && (
          <main>
            <p className="text-[12.5px] text-[#7d8db0] mb-3">
              Upload one banner per game mode. It is used for every tournament of that mode unless
              the tournament has its own banner.
            </p>
            <div className="ag-cols">
              {TOURNAMENT_MODES.map((m) => {
                const img = modeBanners[m];
                return (
                  <div key={m} className="ag-card">
                    <h3 className="text-[15px] font-bold mb-1.5">{m}</h3>
                    <div
                      className="h-20 rounded-md bg-[#060a14] bg-cover bg-center border border-dashed border-[#22345c] flex items-center justify-center text-xs text-[#7d8db0] my-1.5"
                      style={img ? { backgroundImage: `url('${img}')` } : undefined}
                    >
                      {!img ? 'No banner uploaded' : ''}
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      className="ag-input text-xs"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const compressed = await readCompressedImage(file, 760);
                        await saveModeBanner(m, compressed);
                        showToast(`${m} banner updated`);
                      }}
                    />
                    {img ? (
                      <button
                        type="button"
                        className="ag-btn sm ghost mt-2"
                        onClick={async () => {
                          await removeModeBanner(m);
                          showToast(`${m} banner removed`);
                        }}
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </main>
        )}

        {/* SETTINGS / A-TO-Z CUSTOMIZER TAB */}
        {atab === 'set' && (
          <main>
            <AdminCustomizer
              setDraft={setDraft}
              setSetDraft={setSetDraft}
              upiDraft={upiDraft}
              setUpiDraft={setUpiDraft}
              paySet={paySet}
              onSaveAll={handleSaveAllSettings}
              onExportJson={handleExportJson}
              showToast={showToast}
            />
          </main>
        )}
        </div>
      </div>

      {/* Pay Winner Modal */}
      {winnerTarget ? (
        <div
          className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWinnerTarget(null);
          }}
        >
          <form
            onSubmit={handleConfirmPayWinner}
            className="bg-[#0a0f1b] border border-[#22345c] rounded-xl w-full max-w-md p-5"
          >
            <h3 className="text-base font-bold">Pay Winner · {winnerTarget.title}</h3>
            <p className="text-xs text-[#7d8db0] mt-1 mb-3">
              Credits <b className="text-[#38bdf8]">{winnerTarget.prize} coins</b> and marks
              tournament completed.
            </p>
            {(slotsByTournament[winnerTarget.id] || []).length > 0 ? (
              <>
                <span className="ag-lbl">Pick from booked slots</span>
                <select
                  className="ag-input"
                  value={winnerEmailOrUid}
                  onChange={(e) => setWinnerEmailOrUid(e.target.value)}
                >
                  <option value="">Select player...</option>
                  {(slotsByTournament[winnerTarget.id] || []).map((s) => (
                    <option key={s.id} value={s.userId}>
                      Slot {s.slot} · {s.ign} ({s.ffuid})
                    </option>
                  ))}
                </select>
              </>
            ) : null}
            <span className="ag-lbl">Or enter player Email / IGN / UID</span>
            <input
              className="ag-input"
              value={winnerEmailOrUid}
              onChange={(e) => setWinnerEmailOrUid(e.target.value)}
              placeholder="player@gmail.com or IGN"
            />
            <span className="ag-lbl">
              Winner kills ({winnerTarget.perKill || 0} coins/kill bonus)
            </span>
            <input
              type="number"
              min="0"
              className="ag-input font-mono"
              value={winnerKills}
              onChange={(e) => setWinnerKills(e.target.value)}
              placeholder="0"
            />
            <div className="flex justify-end gap-2 mt-3">
              <button
                type="button"
                className="ag-btn sm ghost"
                onClick={() => setWinnerTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="ag-btn sm ok">
                Send{' '}
                {winnerTarget.prize +
                  Math.max(0, parseInt(winnerKills, 10) || 0) * (winnerTarget.perKill || 0)}{' '}
                coins
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Delete Tournament Confirmation Modal */}
      {deleteTarget ? (
        <div
          className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div className="bg-[#0a0f1b] border border-[#22345c] rounded-xl w-full max-w-md p-5">
            <h3 className="text-base font-bold">Delete Tournament?</h3>
            <p className="text-xs text-[#7d8db0] mt-1 mb-4">
              Deleting <b>{deleteTarget.title}</b> will refund entry fees to all booked players.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="ag-btn sm ghost"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ag-btn sm bad"
                onClick={handleConfirmDeleteTournament}
              >
                Delete & Refund
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Adjust Player Coins Modal */}
      {coinTarget ? (
        <div
          className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCoinTarget(null);
          }}
        >
          <form
            onSubmit={handleAdjustCoinsSubmit}
            className="bg-[#0a0f1b] border border-[#22345c] rounded-xl w-full max-w-md p-5"
          >
            <h3 className="text-base font-bold">Adjust Coins · {coinTarget.ign}</h3>
            <p className="text-xs text-[#7d8db0] mt-1 mb-3">
              Total: <b className="text-[#38bdf8] font-mono">{coinTarget.coins}</b> · Win (withdrawable):{' '}
              <b className="text-[#facc15] font-mono">
                {Math.min(coinTarget.coins, Number(coinTarget.winningCoins) || 0)}
              </b>
            </p>
            <span className="ag-lbl">Add (+) or remove (-) coins</span>
            <input
              type="number"
              className="ag-input font-mono"
              value={coinDelta}
              onChange={(e) => setCoinDelta(e.target.value)}
            />
            <label className="flex items-center gap-2 text-xs text-[#cbd5e1] mt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={coinAsWinning}
                onChange={(e) => setCoinAsWinning(e.target.checked)}
                className="accent-[#38bdf8]"
              />
              <span>Also adjust Game Win Coins (withdrawable balance)</span>
            </label>
            <div className="flex justify-end gap-2 mt-3">
              <button
                type="button"
                className="ag-btn sm ghost"
                onClick={() => setCoinTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="ag-btn sm">
                Update coins
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {previewPayment?.screenshotUrl ? (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewPayment(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#22396e] bg-[#0b142b] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">
                  Rs. {previewPayment.amount} · {previewPayment.userIgn}
                </h3>
                <p className="text-[11px] text-[#94a3b8] font-mono truncate">
                  UTR: {previewPayment.utr}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPayment(null)}
                className="w-8 h-8 rounded-lg bg-[#111f42] text-slate-300 flex items-center justify-center shrink-0"
                aria-label="Close screenshot"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-[#040917] border border-[#1d315c] max-h-[70vh] flex items-center justify-center">
              <img
                src={previewPayment.screenshotUrl}
                alt={`Payment proof ${previewPayment.utr}`}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      ) : null}

      <ToastBar message={toastMsg} />
    </div>
  );
}
