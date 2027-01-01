/**
 * userStatsService.js
 * Owner-only Firestore user signup analytics.
 * Reads `/users` (guarded by Firestore Security Rules so ONLY the verified owner account can list/read).
 */
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

const CACHE_KEY = 'happygen_owner_user_stats_v1';
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes

function toDateObj(raw) {
  if (!raw) return null;
  if (typeof raw === 'object' && typeof raw.toDate === 'function') {
    const d = raw.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toLocalDayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalMonthKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatDayShort(dayKey) {
  const [y, m, d] = dayKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatMonthShort(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  return dt.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
}

export async function fetchOwnerUserStats({ forceRefresh = false } = {}) {
  if (!db) {
    throw new Error('Firebase Firestore is not configured in this build.');
  }

  const fbUser = auth?.currentUser;
  if (!fbUser) {
    const err = new Error('Sign in with your owner Firebase account to load live registered user counts.');
    err.code = 'owner-auth-required';
    throw err;
  }

  if (!forceRefresh) {
    try {
      const cachedRaw = sessionStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached?.fetchedAt && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
          return cached;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  try {
    const snap = await getDocs(collection(db, 'users'));
    const users = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data() || {};
      const createdDate = toDateObj(data.createdAt);
      const deletedDate = toDateObj(data.deletedAt);
      const generatedCount = Number(data.generatedCount || 0);
      const isDeleted = Boolean(data.deleted);
      users.push({
        id: docSnap.id,
        name: String(data.name || 'Creator').trim() || 'Creator',
        email: String(data.email || '').trim().toLowerCase(),
        avatar: typeof data.avatar === 'string' ? data.avatar : '',
        tier: String(data.tier || 'Pro Studio Creator'),
        createdAt: createdDate ? createdDate.toISOString() : null,
        createdTs: createdDate ? createdDate.getTime() : 0,
        deleted: isDeleted,
        deletedAt: deletedDate ? deletedDate.toISOString() : null,
        generatedCount: Number.isFinite(generatedCount) ? generatedCount : 0,
      });
    });

    // Sort newest signups first
    users.sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0));

    const now = new Date();
    const todayKey = toLocalDayKey(now);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = startOfToday - 29 * 24 * 60 * 60 * 1000;

    let signupsToday = 0;
    let signupsLast7d = 0;
    let signupsLast30d = 0;
    let totalImagesGenerated = 0;
    let activeCreators = 0;
    let deletedUsers = 0;

    for (const u of users) {
      totalImagesGenerated += u.generatedCount;
      if (u.generatedCount > 0) activeCreators += 1;
      if (u.deleted) deletedUsers += 1;
      if (u.createdTs > 0) {
        const dt = new Date(u.createdTs);
        if (toLocalDayKey(dt) === todayKey) signupsToday += 1;
        if (u.createdTs >= sevenDaysAgo) signupsLast7d += 1;
        if (u.createdTs >= thirtyDaysAgo) signupsLast30d += 1;
      }
    }

    const result = {
      totalUsers: users.length,
      activeUsers: users.length - deletedUsers,
      deletedUsers,
      signupsToday,
      signupsLast7d,
      signupsLast30d,
      totalImagesGenerated,
      activeCreators,
      users,
      fetchedAt: Date.now(),
    };

    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(result));
    } catch {
      // ignore storage quota errors
    }

    return result;
  } catch (err) {
    if (err?.code === 'permission-denied') {
      const denied = new Error(
        'Firestore permission denied. Sign in with your verified owner account (and ensure Firestore rules are deployed).'
      );
      denied.code = 'permission-denied';
      throw denied;
    }
    throw err;
  }
}

export function computeUserSignupBuckets(userStats, { timeframe = 'daily', range = '14d' } = {}) {
  const users = userStats?.users || [];
  const now = new Date();

  if (timeframe === 'daily') {
    const daysCount =
      range === '7d' ? 7 : range === '14d' ? 14 : range === '30d' ? 30 : range === '90d' ? 90 : null;

    const countsByDay = new Map();
    let earliestTs = null;
    for (const u of users) {
      if (!u.createdTs) continue;
      if (earliestTs === null || u.createdTs < earliestTs) earliestTs = u.createdTs;
      const key = toLocalDayKey(new Date(u.createdTs));
      countsByDay.set(key, (countsByDay.get(key) || 0) + 1);
    }

    const buckets = [];
    const totalDays = daysCount
      ? daysCount
      : earliestTs
        ? Math.min(180, Math.max(7, Math.ceil((now.getTime() - earliestTs) / (24 * 60 * 60 * 1000)) + 1))
        : 14;

    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = toLocalDayKey(d);
      buckets.push({
        key,
        label: key,
        shortLabel: formatDayShort(key),
        count: countsByDay.get(key) || 0,
      });
    }
    return buckets;
  }

  if (timeframe === 'monthly') {
    const monthsCount = range === '6m' ? 6 : range === '12m' ? 12 : null;
    const countsByMonth = new Map();
    let earliestDate = null;
    for (const u of users) {
      if (!u.createdTs) continue;
      const dt = new Date(u.createdTs);
      if (!earliestDate || dt < earliestDate) earliestDate = dt;
      const key = toLocalMonthKey(dt);
      countsByMonth.set(key, (countsByMonth.get(key) || 0) + 1);
    }

    const totalMonths = monthsCount
      ? monthsCount
      : earliestDate
        ? Math.min(
            36,
            Math.max(
              6,
              (now.getFullYear() - earliestDate.getFullYear()) * 12 +
                (now.getMonth() - earliestDate.getMonth()) +
                1
            )
          )
        : 6;

    const buckets = [];
    for (let i = totalMonths - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = toLocalMonthKey(d);
      buckets.push({
        key,
        label: key,
        shortLabel: formatMonthShort(key),
        count: countsByMonth.get(key) || 0,
      });
    }
    return buckets;
  }

  // yearly or all
  const countsByYear = new Map();
  for (const u of users) {
    if (!u.createdTs) continue;
    const y = String(new Date(u.createdTs).getFullYear());
    countsByYear.set(y, (countsByYear.get(y) || 0) + 1);
  }
  if (countsByYear.size === 0) {
    const curYear = String(now.getFullYear());
    countsByYear.set(curYear, 0);
  }
  return Array.from(countsByYear.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([year, count]) => ({
      key: year,
      label: year,
      shortLabel: year,
      count,
    }));
}

export async function setUserDeletedStatus(uid, isDeleted) {
  if (!db || !uid) throw new Error('Missing Firestore user ID.');
  const payload = isDeleted
    ? { deleted: true, deletedAt: new Date().toISOString() }
    : { deleted: false, deletedAt: null };
  await setDoc(doc(db, 'users', uid), payload, { merge: true });
  try {
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}

export function buildUserStatsExport(userStats, format = 'csv') {
  const users = userStats?.users || [];
  const stamp = new Date().toISOString().split('T')[0];

  if (format === 'json') {
    const payload = {
      exportedAt: new Date().toISOString(),
      summary: {
        totalUsers: userStats?.totalUsers || 0,
        activeUsers: userStats?.activeUsers ?? (userStats?.totalUsers || 0),
        deletedUsers: userStats?.deletedUsers || 0,
        signupsToday: userStats?.signupsToday || 0,
        signupsLast7d: userStats?.signupsLast7d || 0,
        signupsLast30d: userStats?.signupsLast30d || 0,
        activeCreators: userStats?.activeCreators || 0,
        totalImagesGenerated: userStats?.totalImagesGenerated || 0,
      },
      users: users.map((u) => ({
        uid: u.id,
        name: u.name,
        email: u.email,
        status: u.deleted ? 'Deleted' : 'Active',
        deletedAt: u.deletedAt || null,
        tier: u.tier,
        createdAt: u.createdAt,
        generatedCount: u.generatedCount,
      })),
    };
    return {
      filename: `happygen-users-${stamp}.json`,
      mimeType: 'application/json;charset=utf-8',
      content: JSON.stringify(payload, null, 2),
    };
  }

  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['UID', 'Name', 'Email', 'Status', 'Tier', 'Signed Up At', 'Deleted At', 'Images Generated'].join(',');
  const rows = users.map((u) =>
    [
      u.id,
      u.name,
      u.email,
      u.deleted ? 'Deleted' : 'Active',
      u.tier,
      u.createdAt || '',
      u.deletedAt || '',
      u.generatedCount,
    ].map(esc).join(',')
  );
  return {
    filename: `happygen-users-${stamp}.csv`,
    mimeType: 'text/csv;charset=utf-8',
    content: `\uFEFF${header}\n${rows.join('\n')}`,
  };
}
