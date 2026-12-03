import { Timestamp } from 'firebase/firestore';

export const FEATURED_CATEGORIES = [
  'Full Map',
  'Survival',
  'Free Match',
  'Lone Wolf',
  'Clash Squad',
  'Full Map 2',
  'Survival 2',
  'CS Headshot',
  'LW Headshot',
] as const;

export const LEGACY_TOURNAMENT_MODES = [
  'BR Rank',
  'CS Rank',
  'Solo',
  'Duo',
  'Squad',
  'Custom Room',
] as const;

export const TOURNAMENT_MODES = [
  ...FEATURED_CATEGORIES,
  ...LEGACY_TOURNAMENT_MODES,
] as const;

export type TournamentMode = (typeof TOURNAMENT_MODES)[number];
export type TournamentStatus = 'open' | 'ongoing' | 'closed' | 'done';
export type TournamentMatchType = 'Solo' | 'Duo' | 'Squad';
export type TournamentVersion = 'TPP' | 'FPP';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export type RewardLogType =
  | 'daily_login'
  | 'daily_checkin'
  | 'watch_ad'
  | 'watch_ad_bonus'
  | 'spin_win'
  | 'join_task'
  | 'play_task';

export interface PublicSettings {
  appName: string;
  tagline?: string;
  accentColor?: string;
  coinRate: number;
  withdrawCoinRate?: number;
  minTopup: number;
  refUser: number;
  refRef: number;
  announcement: string;
  maintenance: boolean;
  registration: boolean;
  google: boolean;
  logoUrl: string;
  upiLogoUrl?: string;
  redeemLogoUrl?: string;
  upiWithdrawTiers?: string;
  redeemWithdrawTiers?: string;
  upiPayoutEnabled?: boolean;
  redeemPayoutEnabled?: boolean;
  rulesText?: string;
  supportEmail?: string;
  whatsappNumber?: string;
  websiteUrl?: string;
  youtubeUrl?: string;
  whatsappUrl?: string;
  instagramUrl?: string;
  telegramHandle?: string;
  telegramUrl?: string;
  minWithdraw?: number;
  contactText?: string;
  aboutText?: string;
  faqText?: string;
  privacyText?: string;
  termsText?: string;
  promoTitle?: string;
  promoSubtitle?: string;
  playAdsEnabled?: boolean;
  customPlayAdTitle?: string;
  customPlayAdSubtitle?: string;
  customPlayAdUrl?: string;
  customPlayAdLogoUrl?: string;
  earnEnabled?: boolean;
  dailyTasksEnabled?: boolean;
  spinEnabled?: boolean;
  watchAdsEnabled?: boolean;
  leaderboardEnabled?: boolean;
  referralEnabled?: boolean;
  rulesCardEnabled?: boolean;
  myContestsEnabled?: boolean;
  dailyLoginCoins?: number;
  dailyCheckInCoins?: number;
  watchAdCoins?: number;
  watchAdsDailyLimit?: number;
  watchAdBonusCoins?: number;
  joinTaskCoins?: number;
  playTaskCoins?: number;
  spinsDailyLimit?: number;
  spinSlicesCsv?: string;
  adDurationSeconds?: number;
  maintenanceMessage?: string;
  promoBannerUrl?: string;
  homeSectionTitle?: string;
  hiddenModesCsv?: string;
  quickTopupPresets?: string;
  withdrawNoticeText?: string;
  updatedAt?: Timestamp;
}

export interface PaymentSettings {
  upi: string;
  updatedAt?: Timestamp;
}

export interface ModeBanner {
  id: string;
  mode: string;
  imageUrl: string;
  updatedAt?: Timestamp;
}

export interface UserProfile {
  uid: string;
  name: string;
  firstName?: string;
  lastName?: string;
  mobile?: string;
  ign: string;
  ffuid: string;
  email: string;
  coins: number;
  winningCoins?: number;
  banned: boolean;
  refCode: string;
  refBy: string;
  lastRefClaimId: string;
  matchesPlayed?: number;
  totalKills?: number;
  rewardsEarned?: number;
  importanceNotice?: boolean;
  dailyStreak?: number;
  lastDailyLoginDate?: string;
  lastCheckInDate?: string;
  spinsUsedToday?: number;
  lastSpinDate?: string;
  spinDoubleActive?: boolean;
  adsWatchedToday?: number;
  lastAdDate?: string;
  adsBonusClaimDate?: string;
  joinTaskClaimDate?: string;
  playTaskClaimDate?: string;
  watchCoins?: number;
  watchCoinsExpiresMs?: number;
  lastRewardLogId?: string;
  lastWithdrawalId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RewardLog {
  id: string;
  userId: string;
  type: RewardLogType;
  amount: number;
  label: string;
  dayKey: string;
  createdAt?: Timestamp;
}

export interface LeaderboardEntry {
  uid: string;
  ign: string;
  matchesPlayed: number;
  totalKills: number;
  rewardsEarned: number;
  updatedAt?: Timestamp;
}

export interface ReferralClaim {
  id: string;
  claimerUid: string;
  ownerUid: string;
  code: string;
  referrerBonus: number;
  claimedByReferrer: boolean;
  createdAt?: Timestamp;
}

export interface Tournament {
  id: string;
  title: string;
  mode: TournamentMode;
  map: string;
  fee: number;
  prize: number;
  perKill?: number;
  matchType?: TournamentMatchType;
  version?: TournamentVersion;
  slots: number;
  filledSlots: number;
  time: string;
  banner: string;
  rules?: string;
  shortId?: string;
  status: TournamentStatus;
  winnerUid?: string;
  winnerIgn?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TournamentSlot {
  id: string;
  slot: number;
  tournamentId: string;
  userId: string;
  ign: string;
  ffuid: string;
  feePaid: number;
  createdAt?: Timestamp;
}

export interface TournamentRegistration {
  id: string;
  userId: string;
  tournamentId: string;
  slot: number;
  createdAt?: Timestamp;
}

export interface TournamentCredentials {
  room: string;
  rpass: string;
  updatedAt?: Timestamp;
}

export interface PaymentRequest {
  id: string;
  userId: string;
  userIgn: string;
  userEmail: string;
  amount: number;
  utr: string;
  screenshotUrl?: string;
  status: PaymentStatus;
  processedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type WithdrawalStatus = 'pending' | 'approved' | 'rejected';
export type WithdrawalMethod = 'upi' | 'google_play';

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userIgn: string;
  userEmail: string;
  method?: WithdrawalMethod;
  upiId?: string;
  payoutTarget?: string;
  redeemCode?: string;
  coinsRequested: number;
  amountRs: number;
  status: WithdrawalStatus;
  processedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  category: string;
  body: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
