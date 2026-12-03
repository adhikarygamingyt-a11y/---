import { ArrowLeft, BadgeCheck, Check, Copy, Info, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_WITHDRAW_COIN_RATE,
  parseWithdrawTierOptions,
  submitWithdrawalRequest,
} from '../services/agBattleService';
import {
  PublicSettings,
  UserProfile,
  WithdrawalMethod,
  WithdrawalRequest,
} from '../types/ag';
import { formatFirestoreTime } from '../utils/imageUtils';
import { RedeemCodePhoto, UpiMethodPhoto } from './PaymentMethodArtwork';

interface WithdrawalViewProps {
  profile: UserProfile;
  pubSet: PublicSettings;
  myWithdrawals: WithdrawalRequest[];
  onBack: () => void;
  onCopy: (text: string, label: string) => void;
  showToast: (msg: string) => void;
}

export function WithdrawalView({
  profile,
  pubSet,
  myWithdrawals,
  onBack,
  onCopy,
  showToast,
}: WithdrawalViewProps) {
  const withdrawRate = Math.max(1, Number(pubSet.withdrawCoinRate) || DEFAULT_WITHDRAW_COIN_RATE);
  const winningCoins = Math.min(profile.coins, Math.max(0, Number(profile.winningCoins) || 0));
  const nonWinningCoins = Math.max(0, profile.coins - winningCoins);

  const upiEnabled = pubSet.upiPayoutEnabled !== false;
  const redeemEnabled = pubSet.redeemPayoutEnabled !== false;

  const upiTiers = useMemo(
    () => parseWithdrawTierOptions(pubSet.upiWithdrawTiers, 'upi', withdrawRate),
    [pubSet.upiWithdrawTiers, withdrawRate]
  );
  const redeemTiers = useMemo(
    () => parseWithdrawTierOptions(pubSet.redeemWithdrawTiers, 'google_play', withdrawRate),
    [pubSet.redeemWithdrawTiers, withdrawRate]
  );

  const [selectedMethod, setSelectedMethod] = useState<WithdrawalMethod>(
    redeemEnabled ? 'google_play' : 'upi'
  );
  const [selectedAmountRs, setSelectedAmountRs] = useState<number>(
    redeemEnabled ? redeemTiers[0]?.amountRs || 10 : upiTiers[0]?.amountRs || 1000
  );
  const [upiIdInput, setUpiIdInput] = useState('');
  const [emailInput, setEmailInput] = useState(profile.email || '');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (selectedMethod === 'upi' && !upiEnabled && redeemEnabled) {
      setSelectedMethod('google_play');
      setSelectedAmountRs(redeemTiers[0]?.amountRs || 10);
    } else if (selectedMethod === 'google_play' && !redeemEnabled && upiEnabled) {
      setSelectedMethod('upi');
      setSelectedAmountRs(upiTiers[0]?.amountRs || 1000);
    }
  }, [upiEnabled, redeemEnabled, selectedMethod, upiTiers, redeemTiers]);

  const activeTiers = selectedMethod === 'upi' ? upiTiers : redeemTiers;
  const selectedTier =
    activeTiers.find((t) => t.amountRs === selectedAmountRs) || activeTiers[0];
  const activeAmountRs = selectedTier?.amountRs ?? selectedAmountRs;
  const coinsRequired =
    selectedTier?.coins ?? Math.max(1, Math.round(activeAmountRs * withdrawRate));
  const canAfford = coinsRequired <= winningCoins;

  const handleSelectOption = (method: WithdrawalMethod, amountRs: number) => {
    setSelectedMethod(method);
    setSelectedAmountRs(amountRs);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedMethod === 'upi') {
      if (!upiEnabled) return showToast('UPI withdrawals are currently paused by admin');
      if (activeAmountRs < 1000 || activeAmountRs > 5000) {
        return showToast('UPI withdrawal must be between Rs. 1,000 and Rs. 5,000 INR');
      }
      if (!/^[\w.\-]+@[\w.\-]+$/.test(upiIdInput.trim())) {
        return showToast('Enter a valid UPI ID (e.g. yourname@upi)');
      }
    } else {
      if (!redeemEnabled) return showToast('Redeem code withdrawals are currently paused by admin');
      if (activeAmountRs < 10 || activeAmountRs > 100) {
        return showToast('Google Play Redeem Code must be up to Rs. 100 INR (Rs. 10 – Rs. 100)');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.trim())) {
        return showToast('Enter a valid Email Address for Google Play Redeem Code delivery');
      }
    }

    if (!canAfford) {
      return showToast(
        `Only Game Win Coins can be withdrawn (available: ${winningCoins} 𝐀𝐆). UPI-added & bonus coins cannot be withdrawn.`
      );
    }

    const target = selectedMethod === 'upi' ? upiIdInput.trim() : emailInput.trim();
    setSubmitting(true);
    try {
      await submitWithdrawalRequest(
        profile,
        selectedMethod,
        activeAmountRs,
        target,
        withdrawRate,
        coinsRequired
      );
      if (selectedMethod === 'upi') {
        setUpiIdInput('');
      }
      showToast(
        selectedMethod === 'google_play'
          ? 'Redeem Code request submitted! Code appears in History once approved.'
          : 'UPI payout request submitted! Pending verification.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Withdrawal failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Screenrecording-Matched Header */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="w-11 h-11 rounded-full bg-[#131e3d] border border-[#223564] flex items-center justify-center text-white shrink-0"
          aria-label="Back to Wallet"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0">
          <h1 className="text-lg font-extrabold text-white tracking-tight leading-tight">
            Withdrawal
          </h1>
          <p className="text-[10px] font-bold tracking-[0.22em] text-[#94a3b8] uppercase mt-0.5 truncate">
            {pubSet.tagline || 'PLAY · EARN · WIN'}
          </p>
        </div>

        {selectedMethod === 'upi' ? (
          <UpiMethodPhoto src={pubSet.upiLogoUrl} size="sm" />
        ) : (
          <RedeemCodePhoto src={pubSet.redeemLogoUrl} size="sm" />
        )}
      </div>

      {/* Hero Total Withdrawal Coins Card */}
      <div className="rounded-3xl border border-[#25407c] bg-gradient-to-br from-[#0e1b3e] via-[#0b1532] to-[#081024] p-4 shadow-xl flex items-center gap-4">
        {selectedMethod === 'upi' ? (
          <UpiMethodPhoto src={pubSet.upiLogoUrl} size="lg" />
        ) : (
          <RedeemCodePhoto src={pubSet.redeemLogoUrl} size="lg" />
        )}

        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-[#cbd5e1]">Total Withdrawal Coins</p>
          <div className="flex items-center gap-2.5 mt-1">
            {selectedMethod === 'upi' ? (
              <UpiMethodPhoto src={pubSet.upiLogoUrl} size="xs" />
            ) : (
              <RedeemCodePhoto src={pubSet.redeemLogoUrl} size="xs" />
            )}
            <span className="text-3xl font-black text-white tabular-nums leading-none">
              {winningCoins}
            </span>
          </div>
          <p className="text-[11px] text-[#94a3b8] mt-1.5 tabular-nums">
            Value: <b className="text-emerald-400">₹{Math.floor(winningCoins / withdrawRate)}</b> ·
            Rate: {withdrawRate} 𝐀𝐆 = ₹1 · Locked: {nonWinningCoins} 𝐀𝐆
          </p>
        </div>
      </div>

      {/* Payout Method Tabs (Redeem Code first so 1,200 Coins / 10₹ is primary) */}
      {redeemEnabled || upiEnabled ? (
        <div className="grid grid-cols-2 gap-2.5">
          {redeemEnabled ? (
            <button
              type="button"
              onClick={() => handleSelectOption('google_play', redeemTiers[0]?.amountRs || 10)}
              className={`rounded-2xl border p-3 flex items-center gap-2.5 text-left transition-colors ${
                selectedMethod === 'google_play'
                  ? 'bg-[#0f1f48] border-[#3b82f6] shadow-md'
                  : 'bg-[#0a132b] border-[#1d315c] hover:border-[#2e4b8d]'
              }`}
            >
              <RedeemCodePhoto src={pubSet.redeemLogoUrl} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white truncate">Redeem Code</p>
                <p className="text-[10.5px] font-bold text-emerald-400 truncate">
                  ₹10 – ₹100 (From {(redeemTiers[0]?.coins || 1200).toLocaleString('en-IN')} 𝐀𝐆)
                </p>
              </div>
            </button>
          ) : null}

          {upiEnabled ? (
            <button
              type="button"
              onClick={() => handleSelectOption('upi', upiTiers[0]?.amountRs || 1000)}
              className={`rounded-2xl border p-3 flex items-center gap-2.5 text-left transition-colors ${
                selectedMethod === 'upi'
                  ? 'bg-[#0f1f48] border-[#3b82f6] shadow-md'
                  : 'bg-[#0a132b] border-[#1d315c] hover:border-[#2e4b8d]'
              }`}
            >
              <UpiMethodPhoto src={pubSet.upiLogoUrl} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white truncate">UPI Payout</p>
                <p className="text-[10.5px] font-bold text-[#38bdf8] truncate">
                  ₹1,000 – ₹5,000 INR
                </p>
              </div>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Section: Google Play Redeem Code */}
      {redeemEnabled && selectedMethod === 'google_play' ? (
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <RedeemCodePhoto src={pubSet.redeemLogoUrl} size="md" />
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-white leading-tight">Redeem Code</h2>
                <p className="text-[11.5px] text-[#94a3b8]">
                  Get your Google Play code (Up to ₹100)
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 shrink-0">
              <BadgeCheck className="w-4 h-4" />
              <span>Instant Delivery</span>
            </span>
          </div>

          <div>
            <h3 className="text-sm font-extrabold text-white">Select Withdrawal Amount</h3>
            <p className="text-xs text-[#94a3b8] mt-0.5">Choose your preferred coin amount</p>
          </div>

          <div className="space-y-2.5">
            {redeemTiers.map((tier) => {
              const active = selectedMethod === 'google_play' && activeAmountRs === tier.amountRs;
              return (
                <button
                  key={`play_${tier.amountRs}`}
                  type="button"
                  onClick={() => handleSelectOption('google_play', tier.amountRs)}
                  className={`w-full rounded-2xl border p-3.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    active
                      ? 'bg-[#0f1f48] border-[#3b82f6] shadow-md'
                      : 'bg-[#0a132b] border-[#1d315c] hover:border-[#2e4b8d]'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <RedeemCodePhoto src={pubSet.redeemLogoUrl} size="md" />
                    <div className="min-w-0">
                      <p className="text-base font-extrabold text-white tabular-nums leading-tight">
                        {tier.coins.toLocaleString('en-IN')} Coins
                      </p>
                      <p className="text-xs font-extrabold text-emerald-400 tabular-nums mt-0.5">
                        {tier.amountRs}₹ Redeem Code
                      </p>
                    </div>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                      active ? 'border-[#3b82f6] bg-[#3b82f6]/15' : 'border-slate-500'
                    }`}
                  >
                    {active ? <span className="w-3 h-3 rounded-full bg-[#3b82f6]" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Section: UPI Payout */}
      {upiEnabled && selectedMethod === 'upi' ? (
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <UpiMethodPhoto src={pubSet.upiLogoUrl} size="md" />
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-white leading-tight">UPI Payout</h2>
                <p className="text-[11.5px] text-[#94a3b8]">Directly to your UPI ID (₹1,000–₹5,000)</p>
              </div>
            </div>
            <div className="rounded-xl bg-[#0e1936] border border-[#1f3364] px-2.5 py-1.5 flex items-center gap-1.5 shrink-0">
              <UpiMethodPhoto src={pubSet.upiLogoUrl} size="xs" />
              <span className="text-[10px] font-bold text-[#cbd5e1] leading-tight">
                UPI ID verified
                <br />
                before payout
              </span>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-extrabold text-white">Select Withdrawal Amount</h3>
            <p className="text-xs text-[#94a3b8] mt-0.5">Choose your preferred coin amount</p>
          </div>

          <div className="space-y-2.5">
            {upiTiers.map((tier) => {
              const active = selectedMethod === 'upi' && activeAmountRs === tier.amountRs;
              return (
                <button
                  key={`upi_${tier.amountRs}`}
                  type="button"
                  onClick={() => handleSelectOption('upi', tier.amountRs)}
                  className={`w-full rounded-2xl border p-3.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    active
                      ? 'bg-[#0f1f48] border-[#3b82f6] shadow-md'
                      : 'bg-[#0a132b] border-[#1d315c] hover:border-[#2e4b8d]'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <UpiMethodPhoto src={pubSet.upiLogoUrl} size="md" />
                    <div className="min-w-0">
                      <p className="text-base font-extrabold text-white tabular-nums leading-tight">
                        {tier.coins.toLocaleString('en-IN')} Coins
                      </p>
                      <p className="text-xs font-extrabold text-[#38bdf8] tabular-nums mt-0.5">
                        {tier.amountRs}₹
                      </p>
                    </div>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                      active ? 'border-[#3b82f6] bg-[#3b82f6]/15' : 'border-slate-500'
                    }`}
                  >
                    {active ? <span className="w-3 h-3 rounded-full bg-[#3b82f6]" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Payout Destination Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#233a70] bg-[#0c1736] p-4 space-y-3 shadow-lg"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedMethod === 'upi' ? (
              <UpiMethodPhoto src={pubSet.upiLogoUrl} size="xs" />
            ) : (
              <RedeemCodePhoto src={pubSet.redeemLogoUrl} size="xs" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-white truncate">
                {selectedMethod === 'upi'
                  ? `UPI Payout · ₹${activeAmountRs}`
                  : `Google Play Code · ₹${activeAmountRs}`}
              </p>
              <p className="text-[11px] text-[#94a3b8] tabular-nums">
                Requires{' '}
                <b className={canAfford ? 'text-emerald-400' : 'text-red-400'}>
                  {coinsRequired.toLocaleString('en-IN')} Win 𝐀𝐆
                </b>
              </p>
            </div>
          </div>
          <span className="text-xs font-extrabold text-[#38bdf8] tabular-nums shrink-0">
            Available: {winningCoins} 𝐀𝐆
          </span>
        </div>

        {selectedMethod === 'upi' ? (
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8] block mb-1">
              Enter Your UPI ID
            </label>
            <input
              type="text"
              value={upiIdInput}
              onChange={(e) => setUpiIdInput(e.target.value)}
              placeholder="yourname@upi"
              className="w-full h-11 rounded-xl border border-[#243c75] bg-[#060c1d] px-3.5 text-sm font-mono text-white outline-none focus:border-[#3b82f6]"
            />
          </div>
        ) : (
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#94a3b8] block mb-1">
              Email for Redeem Code Delivery
            </label>
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="yourmail@gmail.com"
              className="w-full h-11 rounded-xl border border-[#243c75] bg-[#060c1d] px-3.5 text-sm font-mono text-white outline-none focus:border-[#3b82f6]"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !canAfford}
          className="w-full h-12 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-45 text-sm font-extrabold text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            {submitting
              ? 'Submitting Request...'
              : canAfford
              ? `Withdraw ₹${activeAmountRs} (${coinsRequired.toLocaleString('en-IN')} Win 𝐀𝐆)`
              : `Need ${(coinsRequired - winningCoins).toLocaleString('en-IN')} More Win 𝐀𝐆`}
          </span>
        </button>
      </form>

      {/* Bottom Notice matching screenrecording */}
      <div className="rounded-2xl border border-[#1d315c] bg-[#0a132b] p-4 flex items-start gap-3">
        <span className="w-8 h-8 rounded-full bg-[#38bdf8]/15 text-[#38bdf8] flex items-center justify-center shrink-0 mt-0.5">
          <Info className="w-4 h-4" />
        </span>
        <div>
          <p className="text-xs font-extrabold text-white">Only winnings can be withdrawn.</p>
          <p className="text-[11.5px] text-[#94a3b8] mt-0.5 leading-relaxed">
            {pubSet.withdrawNoticeText ||
              'UPI-added coins, ads coins and other non-winning balances are not eligible for withdrawal. Only Game Win Coins won in tournaments can be withdrawn.'}
          </p>
        </div>
      </div>

      {/* Recent Withdrawal History */}
      {myWithdrawals.length > 0 ? (
        <section className="space-y-2.5 pt-1">
          <h3 className="text-sm font-extrabold text-white">Recent Withdrawal Requests</h3>
          {myWithdrawals.map((w) => {
            const isPlay = w.method === 'google_play';
            const target = w.payoutTarget || w.upiId || '';
            return (
              <div
                key={w.id}
                className="rounded-2xl border border-[#1d315c] bg-[#0a132b] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {isPlay ? (
                      <RedeemCodePhoto src={pubSet.redeemLogoUrl} size="sm" />
                    ) : (
                      <UpiMethodPhoto src={pubSet.upiLogoUrl} size="sm" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white truncate tabular-nums">
                        {isPlay ? 'Redeem Code' : 'UPI Payout'} · ₹{w.amountRs} ({w.coinsRequested}{' '}
                        𝐀𝐆)
                      </p>
                      <p className="text-[11px] text-[#94a3b8] font-mono truncate mt-0.5">
                        {target} · {formatFirestoreTime(w.createdAt)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[10.5px] font-extrabold uppercase tracking-wider shrink-0 inline-flex items-center gap-1 ${
                      w.status === 'approved'
                        ? 'text-emerald-400'
                        : w.status === 'rejected'
                        ? 'text-red-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {w.status === 'approved' ? <Check className="w-3.5 h-3.5" /> : null}
                    {w.status}
                  </span>
                </div>

                {w.status === 'approved' && isPlay && w.redeemCode ? (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        Your Google Play Redeem Code
                      </p>
                      <p className="text-xs font-black font-mono text-white tracking-wider truncate">
                        {w.redeemCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCopy(w.redeemCode || '', 'Redeem code')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
