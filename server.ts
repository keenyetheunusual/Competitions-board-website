import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

import crypto from 'crypto';
import { executeInterestSubmissionDeletion } from './server/deleteInterestSubmission.js';
import {
  generatePendingUploadDeleteToken,
  verifyPendingUploadOwnership,
} from './server/uploadTokenUtils.js';
import {
  getEoiClosedReason,
  isEffectiveEoiOpen,
} from './src/utils/eoiDeadline.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = parseInt(process.env.PORT || '3000', 10);

app.use(express.json({ limit: '2mb' }));

const COMPETITION_DOCUMENTS_BUCKET = 'competition-documents';
const EOI_STORAGE_BUCKET = 'eoi-documents';
const MAX_HARD_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB server ceiling

// Resolve public Supabase URL and Publishable Key safely from environment
function getPublicSupabaseCredentials() {
  let url = process.env.SUPABASE_URL;
  let key = process.env.SUPABASE_PUBLISHABLE_KEY;

  const isVercelEnv = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

  if ((!url || !key) && !isVercelEnv) {
    try {
      const candidateFiles = ['/proc/self/environ', '/proc/1/environ', '/proc/116/environ'];
      try {
        for (const entry of fs.readdirSync('/proc')) {
          if (/^\d+$/.test(entry)) {
            const p = `/proc/${entry}/environ`;
            if (!candidateFiles.includes(p)) candidateFiles.push(p);
          }
        }
      } catch (_) {}

      for (const envFile of candidateFiles) {
        if (url && key) break;
        try {
          if (fs.existsSync(envFile)) {
            const raw = fs.readFileSync(envFile, 'utf8');
            const entries = raw.split('\0');
            for (const entry of entries) {
              if (!url && entry.startsWith('SUPABASE_URL=')) {
                url = entry.slice('SUPABASE_URL='.length);
              } else if (!key && entry.startsWith('SUPABASE_PUBLISHABLE_KEY=')) {
                key = entry.slice('SUPABASE_PUBLISHABLE_KEY='.length);
              }
            }
          }
        } catch (_) {}
      }
    } catch (_) {}
  }

  const cleanUrl = (url || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
  return {
    url: cleanUrl,
    key: key || '',
  };
}

const { url: supabaseUrl, key: supabaseKey } = getPublicSupabaseCredentials();

let supabaseClient: any = null;
if (supabaseUrl && supabaseKey) {
  try {
    supabaseClient = createClient(supabaseUrl, supabaseKey);
    console.log(`[Supabase] Initialized public client for ${supabaseUrl}`);
  } catch (err) {
    console.error('[Supabase] Failed to initialize public client:', err);
  }
} else {
  console.warn('[Supabase] Credentials missing. SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY not found.');
}

// Strictly server-only Storage client: reads ONLY from process.env.SUPABASE_SERVICE_ROLE_KEY.
// Used solely for private EOI file uploads/cleanup and admin-authorized signed URL downloads.
function initServerStorageClient() {
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }
  try {
    const client = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    console.log('[Supabase] Initialized server-side private EOI storage client.');
    return client;
  } catch {
    console.error('[Supabase] Failed to initialize server-side private EOI storage client.');
    return null;
  }
}

const supabaseAdminClient: any = initServerStorageClient();

// Expose ONLY public client configuration (URL and Publishable key — NEVER serviceRoleKey)
app.get('/api/auth/config', (_req, res) => {
  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({
      configured: false,
      error: 'Supabase credentials missing in server environment.',
    });
  }
  return res.json({
    configured: true,
    supabaseUrl,
    supabaseAnonKey: supabaseKey,
  });
});

// Health check and Supabase connectivity verification
app.get('/api/health', async (_req, res) => {
  if (!supabaseClient) {
    return res.json({
      status: 'pending_configuration',
      connected: false,
      message: 'SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY not available to server.',
    });
  }

  try {
    const { data, error, status } = await supabaseClient
      .from('public_competitions')
      .select('id')
      .limit(1);

    if (error) {
      return res.status(500).json({
        status: 'error',
        connected: false,
        error: error.message,
        code: error.code,
      });
    }

    return res.json({
      status: 'ok',
      connected: true,
      httpStatus: status,
      url: supabaseUrl.replace(/^(https?:\/\/[^/]+).*$/, '$1'),
      message: 'Successfully connected to Supabase public.public_competitions view.',
    });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      connected: false,
      error: err.message || 'Connection test failed',
    });
  }
});

// Fetch competition records from public.public_competitions with related docs and milestones
app.get('/api/competitions', async (_req, res) => {
  if (!supabaseClient) {
    return res.status(503).json({
      error: 'Supabase credentials not configured in server environment.',
      source: 'unconfigured',
      connected: false,
      competitions: [],
    });
  }

  try {
    const [compResult, interestResult] = await Promise.all([
      supabaseClient
        .from('public_competitions')
        .select(`
          *,
          documents:competition_documents(*),
          timeline:competition_milestones(*)
        `)
        .order('registration_deadline', { ascending: true, nullsFirst: false }),
      loadPublicInterestSettingsRows(),
    ]);

    const { data, error, status } = compResult;

    if (error) {
      console.error('[Supabase] Query error:', error);
      return res.status(500).json({
        error: error.message,
        source: 'supabase_error',
        connected: false,
        competitions: [],
      });
    }

    const nowMs = Date.now();
    const eoiInfoMap = new Map<string, { isOpen: boolean; closesAt: string | null }>();
    if (!interestResult.error && Array.isArray(interestResult.rows)) {
      for (const row of interestResult.rows) {
        if (row?.competition_id) {
          const closesAt = row.closes_at ? String(row.closes_at) : null;
          eoiInfoMap.set(String(row.competition_id), {
            isOpen: isEffectiveEoiOpen(Boolean(row.is_open), closesAt, nowMs),
            closesAt,
          });
        }
      }
    }

    const publishedRows = (data || []).filter((comp: any) => comp.is_published !== false);

    const enriched = publishedRows.map((comp: any) => {
      const docs = Array.isArray(comp.documents) ? [...comp.documents] : [];
      docs.sort((a: any, b: any) => {
        const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return String(b.uploaded_at || '').localeCompare(String(a.uploaded_at || ''));
      });

      const enrichedDocs = docs.map((doc: any) => {
        const public_url =
          doc.storage_path && doc.id
            ? `/api/competitions/${encodeURIComponent(comp.id)}/documents/${encodeURIComponent(doc.id)}/download`
            : null;
        return {
          ...doc,
          public_url,
        };
      });

      const timeline = Array.isArray(comp.timeline) ? [...comp.timeline] : [];
      timeline.sort((a: any, b: any) => {
        const aDate = a.milestone_date || '';
        const bDate = b.milestone_date || '';
        if (aDate && bDate && aDate !== bDate) {
          return aDate.localeCompare(bDate);
        }
        if (aDate && !bDate) return -1;
        if (!aDate && bDate) return 1;
        const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return String(a.created_at || '').localeCompare(String(b.created_at || ''));
      });

      const eoiInfo = eoiInfoMap.get(String(comp.id));
      return {
        ...comp,
        eoi_open: Boolean(eoiInfo?.isOpen),
        eoi_closes_at: eoiInfo?.closesAt || null,
        documents: enrichedDocs,
        timeline,
      };
    });

    return res.json({
      competitions: enriched,
      count: enriched.length,
      source: 'supabase',
      connected: true,
      statusCode: status,
    });
  } catch (err: any) {
    console.error('[Server] Unexpected error:', err);
    return res.status(500).json({
      error: err.message || 'Server error while fetching competitions',
      source: 'server_error',
      connected: false,
      competitions: [],
    });
  }
});

// Public short-lived signed download redirect for documents belonging to published competitions
app.get('/api/competitions/:id/documents/:docId/download', async (req, res) => {
  const competitionId = (req.params.id || '').trim();
  const documentId = (req.params.docId || '').trim();

  if (!competitionId || !documentId) {
    return res.status(400).json({
      success: false,
      error: 'Competition ID and document ID are required.',
    });
  }

  if (!supabaseClient) {
    return res.status(503).json({
      success: false,
      error: 'Supabase credentials not configured.',
    });
  }

  if (!supabaseAdminClient) {
    return res.status(503).json({
      success: false,
      error: 'Secure document download service is not configured on the server.',
    });
  }

  try {
    // 1. Verify competition is published (available in public_competitions and not marked unpublished)
    const { data: compRow, error: compErr } = await supabaseClient
      .from('public_competitions')
      .select('*')
      .eq('id', competitionId)
      .maybeSingle();

    if (compErr) {
      return res.status(500).json({
        success: false,
        error: 'Unable to verify competition publication status.',
      });
    }

    if (!compRow || (compRow as any).is_published === false) {
      return res.status(404).json({
        success: false,
        error: 'Competition document not found or unavailable.',
      });
    }

    // 2. Verify document belongs to this published competition and has a server-verified storage_path
    const { data: docRow, error: docErr } = await supabaseClient
      .from('competition_documents')
      .select('id, competition_id, storage_path, filename')
      .eq('id', documentId)
      .eq('competition_id', competitionId)
      .maybeSingle();

    if (docErr) {
      return res.status(500).json({
        success: false,
        error: 'Unable to verify competition document.',
      });
    }

    if (!docRow || !docRow.storage_path) {
      return res.status(404).json({
        success: false,
        error: 'Competition document not found or unavailable.',
      });
    }

    const safeFilename = sanitizeDisplayFilename(docRow.filename || 'document');
    const forceAttachment = String(req.query.download || '') === '1';

    const { data: signedData, error: signErr } = await supabaseAdminClient.storage
      .from(COMPETITION_DOCUMENTS_BUCKET)
      .createSignedUrl(
        docRow.storage_path,
        60,
        forceAttachment ? { download: safeFilename } : undefined
      );

    if (signErr || !signedData?.signedUrl) {
      return res.status(500).json({
        success: false,
        error: 'Could not generate temporary document download link.',
      });
    }

    res.setHeader('Cache-Control', 'no-store, private');
    return res.redirect(302, signedData.signedUrl);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to resolve competition document download.',
    });
  }
});

// Helper: Allowed EOI file type rules with server-side MIME & magic-byte checks
interface FileRule {
  mimes: string[];
  canonicalMime: string;
  checkMagic: (buf: Buffer) => boolean;
}

const FILE_TYPE_RULES: Record<string, FileRule> = {
  pdf: {
    mimes: ['application/pdf'],
    canonicalMime: 'application/pdf',
    checkMagic: (buf) => buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-',
  },
  doc: {
    mimes: ['application/msword', 'application/octet-stream'],
    canonicalMime: 'application/msword',
    checkMagic: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0xd0 &&
      buf[1] === 0xcf &&
      buf[2] === 0x11 &&
      buf[3] === 0xe0 &&
      buf[4] === 0xa1 &&
      buf[5] === 0xb1 &&
      buf[6] === 0x1a &&
      buf[7] === 0xe1,
  },
  docx: {
    mimes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
      'application/octet-stream',
    ],
    canonicalMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    checkMagic: (buf) =>
      buf.length >= 4 &&
      buf[0] === 0x50 &&
      buf[1] === 0x4b &&
      (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07),
  },
  txt: {
    mimes: ['text/plain', 'application/octet-stream'],
    canonicalMime: 'text/plain',
    checkMagic: (buf) => {
      const sample = buf.subarray(0, Math.min(buf.length, 4096));
      for (let i = 0; i < sample.length; i++) {
        if (sample[i] === 0x00) return false;
      }
      return true;
    },
  },
  rtf: {
    mimes: ['application/rtf', 'text/rtf', 'application/octet-stream'],
    canonicalMime: 'application/rtf',
    checkMagic: (buf) => buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '{\\rtf',
  },
  jpg: {
    mimes: ['image/jpeg', 'image/jpg'],
    canonicalMime: 'image/jpeg',
    checkMagic: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  jpeg: {
    mimes: ['image/jpeg', 'image/jpg'],
    canonicalMime: 'image/jpeg',
    checkMagic: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  png: {
    mimes: ['image/png'],
    canonicalMime: 'image/png',
    checkMagic: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  webp: {
    mimes: ['image/webp'],
    canonicalMime: 'image/webp',
    checkMagic: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
};

function sanitizeDisplayFilename(raw: string): string {
  const baseName = path.basename((raw || 'document').replace(/[\r\n\0]/g, '')).trim();
  return baseName.slice(0, 180) || 'document';
}

// Verify caller holds a valid Supabase Auth JWT AND exists in public.admin_users
async function verifyAdminFromRequest(req: express.Request): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  userClient?: any;
  userId?: string;
}> {
  if (!supabaseUrl || !supabaseKey) {
    return { ok: false, status: 503, error: 'Supabase credentials not configured.' };
  }

  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Missing administrator authorization token.' };
  }

  const userClient = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser(token);
  if (userErr || !userData?.user?.id) {
    return { ok: false, status: 401, error: 'Invalid or expired administrator session.' };
  }

  const { data: adminRow, error: adminErr } = await userClient
    .from('admin_users')
    .select('user_id, role')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (adminErr || !adminRow || (adminRow.role !== 'admin' && adminRow.role !== 'super_admin')) {
    return { ok: false, status: 403, error: 'Administrator privileges required.' };
  }

  return { ok: true, userClient, userId: userData.user.id };
}

let lastOpportunisticCleanupMs = 0;

async function cleanupAbandonedPendingUploads(olderThanHours = 24): Promise<{
  cleanedCount: number;
  error?: string;
}> {
  if (!supabaseAdminClient) {
    return { cleanedCount: 0, error: 'Server storage configuration is unavailable.' };
  }

  const hours = Math.max(1, Math.min(720, Math.floor(olderThanHours)));
  const cutoffIso = new Date(Date.now() - hours * 3600 * 1000).toISOString();

  const { data: staleRows, error: fetchErr } = await supabaseAdminClient
    .from('competition_interest_uploads')
    .select('id, storage_path')
    .eq('status', 'pending')
    .lt('created_at', cutoffIso)
    .limit(100);

  if (fetchErr) {
    return { cleanedCount: 0, error: fetchErr.message };
  }

  if (!staleRows || staleRows.length === 0) {
    return { cleanedCount: 0 };
  }

  const paths = staleRows.map((r: any) => r.storage_path).filter(Boolean);
  if (paths.length > 0) {
    await supabaseAdminClient.storage.from(EOI_STORAGE_BUCKET).remove(paths);
  }

  const ids = staleRows.map((r: any) => r.id);
  const { error: delErr } = await supabaseAdminClient
    .from('competition_interest_uploads')
    .delete()
    .in('id', ids)
    .eq('status', 'pending');

  if (delErr) {
    return { cleanedCount: 0, error: delErr.message };
  }

  return { cleanedCount: ids.length };
}

function isMissingRelationOrTableError(error: any): boolean {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  const code = String(error.code || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    (msg.includes('does not exist') && !msg.includes('closes_at')) ||
    msg.includes('could not find the table') ||
    (msg.includes('schema cache') && !msg.includes('closes_at'))
  );
}

function isMissingClosesAtColumnError(error: any): boolean {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  const code = String(error.code || '');
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('closes_at')
  );
}

/**
 * Loads public EOI settings rows safely across pre-migration (no closes_at column)
 * and post-migration schemas without ever exposing private columns like whatsapp_group_url.
 */
async function loadPublicInterestSettingsRows(competitionId?: string): Promise<{
  rows: Array<{
    competition_id: string;
    is_open: boolean;
    closes_at: string | null;
    custom_questions: any[];
    updated_at?: string;
  }>;
  schemaPending?: boolean;
  error?: string;
}> {
  if (!supabaseClient) {
    return { rows: [], error: 'Supabase credentials not configured.' };
  }

  let query = supabaseClient
    .from('public_competition_interest_settings')
    .select('competition_id, is_open, closes_at, custom_questions, updated_at');

  if (competitionId) {
    query = query.eq('competition_id', competitionId);
  }

  const { data, error } = await query;

  if (!error) {
    return {
      rows: (data || []).map((row: any) => ({
        competition_id: String(row.competition_id),
        is_open: Boolean(row.is_open),
        closes_at: row.closes_at ? String(row.closes_at) : null,
        custom_questions: Array.isArray(row.custom_questions) ? row.custom_questions : [],
        updated_at: row.updated_at || undefined,
      })),
    };
  }

  if (isMissingRelationOrTableError(error)) {
    return { rows: [], schemaPending: true };
  }

  if (!isMissingClosesAtColumnError(error)) {
    return { rows: [], error: error.message || 'Failed to load EOI settings.' };
  }

  // Graceful fallback when public_competition_interest_settings view does not yet expose closes_at
  let fallbackQuery = supabaseClient
    .from('public_competition_interest_settings')
    .select('competition_id, is_open, custom_questions, updated_at');

  if (competitionId) {
    fallbackQuery = fallbackQuery.eq('competition_id', competitionId);
  }

  const { data: fbData, error: fbError } = await fallbackQuery;
  if (fbError) {
    if (isMissingRelationOrTableError(fbError)) {
      return { rows: [], schemaPending: true };
    }
    return { rows: [], error: fbError.message || 'Failed to load EOI settings.' };
  }

  const closesAtByComp = new Map<string, string | null>();
  if (supabaseAdminClient) {
    try {
      let adminDeadlineQuery = supabaseAdminClient
        .from('competition_interest_settings')
        .select('competition_id, closes_at');
      if (competitionId) {
        adminDeadlineQuery = adminDeadlineQuery.eq('competition_id', competitionId);
      }
      const { data: dlData, error: dlErr } = await adminDeadlineQuery;
      if (!dlErr && Array.isArray(dlData)) {
        for (const r of dlData) {
          if (r?.competition_id) {
            closesAtByComp.set(
              String(r.competition_id),
              r.closes_at ? String(r.closes_at) : null
            );
          }
        }
      }
    } catch {
      // Table may not have closes_at column yet before migration; ignore safely
    }
  }

  return {
    rows: (fbData || []).map((row: any) => ({
      competition_id: String(row.competition_id),
      is_open: Boolean(row.is_open),
      closes_at: closesAtByComp.get(String(row.competition_id)) ?? null,
      custom_questions: Array.isArray(row.custom_questions) ? row.custom_questions : [],
      updated_at: row.updated_at || undefined,
    })),
  };
}

// Public summary of EOI open/closed status for published competitions only (zero private fields)
app.get('/api/interest/statuses', async (_req, res) => {
  if (!supabaseClient) {
    return res.status(503).json({
      configured: false,
      statuses: {},
      deadlines: {},
      error: 'Supabase credentials not configured.',
    });
  }

  try {
    const [compResult, interestResult] = await Promise.all([
      supabaseClient.from('public_competitions').select('id, is_published'),
      loadPublicInterestSettingsRows(),
    ]);

    if (compResult.error) {
      return res.status(500).json({
        configured: false,
        statuses: {},
        deadlines: {},
        error: compResult.error.message,
      });
    }

    if (interestResult.schemaPending) {
      return res.json({
        configured: false,
        schemaPending: true,
        statuses: {},
        deadlines: {},
      });
    }

    if (interestResult.error) {
      return res.status(500).json({
        configured: false,
        statuses: {},
        deadlines: {},
        error: interestResult.error,
      });
    }

    const publishedIds = new Set<string>(
      (compResult.data || [])
        .filter((c: any) => c && c.id && c.is_published !== false)
        .map((c: any) => String(c.id))
    );

    const nowMs = Date.now();
    const statuses: Record<string, boolean> = {};
    const deadlines: Record<string, string | null> = {};
    publishedIds.forEach((id) => {
      statuses[id] = false;
      deadlines[id] = null;
    });

    for (const row of interestResult.rows) {
      const compId = row.competition_id;
      if (compId && publishedIds.has(compId)) {
        statuses[compId] = isEffectiveEoiOpen(row.is_open, row.closes_at, nowMs);
        deadlines[compId] = row.closes_at || null;
      }
    }

    return res.json({
      configured: true,
      statuses,
      deadlines,
    });
  } catch (err: any) {
    return res.status(500).json({
      configured: false,
      statuses: {},
      deadlines: {},
      error: err.message || 'Failed to load public EOI statuses.',
    });
  }
});

// Public Expression of Interest form configuration (strictly excludes whatsapp_group_url & submissions)
app.get('/api/competitions/:id/interest', async (req, res) => {
  const competitionId = (req.params.id || '').trim();
  if (!competitionId) {
    return res.status(400).json({ error: 'Competition ID is required.' });
  }

  if (!supabaseClient) {
    return res.status(503).json({
      configured: false,
      error: 'Supabase credentials not configured.',
      settings: { competitionId, isOpen: false, closesAt: null, customQuestions: [] },
    });
  }

  try {
    const interestResult = await loadPublicInterestSettingsRows(competitionId);

    if (interestResult.schemaPending) {
      return res.json({
        configured: false,
        schemaPending: true,
        uploadsConfigured: Boolean(supabaseAdminClient),
        settings: {
          competitionId,
          isOpen: false,
          closesAt: null,
          closedReason: 'MANUAL_CLOSED',
          customQuestions: [],
        },
      });
    }

    if (interestResult.error) {
      return res.status(500).json({
        configured: false,
        error: interestResult.error,
        settings: { competitionId, isOpen: false, closesAt: null, customQuestions: [] },
      });
    }

    const row = interestResult.rows[0];
    if (!row) {
      return res.json({
        configured: false,
        uploadsConfigured: Boolean(supabaseAdminClient),
        settings: {
          competitionId,
          isOpen: false,
          closesAt: null,
          closedReason: 'MANUAL_CLOSED',
          customQuestions: [],
        },
      });
    }

    const nowMs = Date.now();
    const effectiveOpen = isEffectiveEoiOpen(row.is_open, row.closes_at, nowMs);
    const closedReason = getEoiClosedReason(row.is_open, row.closes_at, nowMs);

    return res.json({
      configured: true,
      uploadsConfigured: Boolean(supabaseAdminClient),
      settings: {
        competitionId: row.competition_id,
        isOpen: effectiveOpen,
        closesAt: row.closes_at || null,
        closedReason,
        customQuestions: row.custom_questions,
        updatedAt: row.updated_at || undefined,
      },
    });
  } catch (err: any) {
    return res.status(500).json({
      configured: false,
      error: err.message || 'Failed to load interest form configuration',
      settings: { competitionId, isOpen: false, closesAt: null, customQuestions: [] },
    });
  }
});

// Secure private EOI file upload endpoint (validates form open, deadline, question config, extension, MIME, magic bytes, size)
app.post(
  '/api/competitions/:id/interest/upload',
  express.raw({ type: () => true, limit: '25mb' }),
  async (req, res) => {
    const competitionId = (req.params.id || '').trim();
    if (!competitionId) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Competition ID is required.',
      });
    }

    if (!supabaseClient) {
      return res.status(503).json({
        success: false,
        code: 'SERVER_ERROR',
        error: 'Supabase credentials not configured.',
      });
    }

    if (!supabaseAdminClient) {
      return res.status(503).json({
        success: false,
        code: 'UPLOAD_CONFIG_PENDING',
        error:
          'Private file uploads are not yet enabled on the server. Please try again later or contact the Competitions Board.',
      });
    }

    const questionId = String(req.header('x-question-id') || '').trim();
    const encodedFilename = String(req.header('x-file-name') || '').trim();
    let decodedFilename = 'document';
    try {
      decodedFilename = decodeURIComponent(encodedFilename);
    } catch (_) {
      decodedFilename = encodedFilename;
    }
    const safeFilename = sanitizeDisplayFilename(decodedFilename);
    const declaredMime = String(
      req.header('x-file-mime') || req.header('content-type') || ''
    )
      .split(';')[0]
      .trim()
      .toLowerCase();

    if (!questionId || !/^[A-Za-z0-9_-]{1,80}$/.test(questionId)) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Invalid or missing question ID.',
      });
    }

    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Uploaded file is empty or unreadable.',
      });
    }

    try {
      // 1. Verify competition is published, EOI form is manually open, and deadline has not passed
      const interestResult = await loadPublicInterestSettingsRows(competitionId);

      if (interestResult.error) {
        return res.status(500).json({
          success: false,
          code: 'SERVER_ERROR',
          error: interestResult.error,
        });
      }

      const settingsData = interestResult.rows[0];
      const uploadCheckNowMs = Date.now();
      if (
        !settingsData ||
        !isEffectiveEoiOpen(settingsData.is_open === true, settingsData.closes_at, uploadCheckNowMs)
      ) {
        const closedReason = settingsData
          ? getEoiClosedReason(settingsData.is_open === true, settingsData.closes_at, uploadCheckNowMs)
          : 'MANUAL_CLOSED';
        return res.status(403).json({
          success: false,
          code: 'INTEREST_CLOSED',
          closedReason,
          closesAt: settingsData?.closes_at || null,
          error:
            closedReason === 'DEADLINE_EXPIRED'
              ? 'The Expression of Interest deadline for this competition has passed.'
              : 'Expressions of interest are closed for this competition.',
        });
      }

      // 2. Verify question exists and is a configured file_upload question
      const questions = Array.isArray(settingsData.custom_questions)
        ? settingsData.custom_questions
        : [];
      const question = questions.find((q: any) => q && q.id === questionId);
      if (!question || question.type !== 'file_upload') {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          error: 'This question is not configured to accept file uploads.',
        });
      }

      // 3. Validate file size against question limit (bounded to 20 MB ceiling)
      const maxSizeMb = Math.max(1, Math.min(20, Number(question.maxFileSizeMb) || 5));
      const maxBytes = Math.min(maxSizeMb * 1024 * 1024, MAX_HARD_FILE_SIZE_BYTES);
      if (req.body.length > maxBytes) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          error: `File size exceeds the maximum allowed limit of ${maxSizeMb} MB.`,
        });
      }

      // 4. Validate file extension, MIME type, and file magic bytes
      const rawExt = path.extname(safeFilename).toLowerCase().replace(/^\./, '');
      const allowedTypes: string[] =
        Array.isArray(question.allowedFileTypes) && question.allowedFileTypes.length > 0
          ? question.allowedFileTypes.map((t: string) => String(t).toLowerCase().replace(/^\./, '').trim())
          : ['pdf', 'doc', 'docx'];

      // Allow jpg/jpeg interchangeably if either is enabled
      const expandedAllowed = new Set<string>(allowedTypes);
      if (expandedAllowed.has('jpg')) expandedAllowed.add('jpeg');
      if (expandedAllowed.has('jpeg')) expandedAllowed.add('jpg');

      if (!rawExt || !expandedAllowed.has(rawExt)) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          error: `File type ".${rawExt || 'unknown'}" is not allowed. Accepted types: ${allowedTypes
            .map((t) => `.${t}`)
            .join(', ')}.`,
        });
      }

      const rule = FILE_TYPE_RULES[rawExt];
      if (!rule) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          error: `Unsupported file extension ".${rawExt}".`,
        });
      }

      if (declaredMime && declaredMime !== 'application/octet-stream' && !rule.mimes.includes(declaredMime)) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          error: `MIME type "${declaredMime}" does not match ".${rawExt}" file requirements.`,
        });
      }

      if (!rule.checkMagic(req.body)) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          error: `File contents do not match a valid .${rawExt.toUpperCase()} document.`,
        });
      }

      // 5. Generate safe server-controlled UUID storage path & pending delete token
      const safeCompSegment = competitionId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
      const storagePath = `pending/${safeCompSegment}/${questionId}/${crypto.randomUUID()}.${rawExt}`;
      const { deleteToken, deleteTokenHash } = generatePendingUploadDeleteToken();

      const { error: uploadErr } = await supabaseAdminClient.storage
        .from(EOI_STORAGE_BUCKET)
        .upload(storagePath, req.body, {
          contentType: rule.canonicalMime,
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadErr) {
        return res.status(500).json({
          success: false,
          code: 'SERVER_ERROR',
          error: uploadErr.message || 'Failed to store uploaded document.',
        });
      }

      // 6. Track pending upload row (enables atomic RPC validation & abandoned cleanup)
      const { data: uploadRow, error: dbErr } = await supabaseAdminClient
        .from('competition_interest_uploads')
        .insert([
          {
            competition_id: competitionId,
            question_id: questionId,
            storage_bucket: EOI_STORAGE_BUCKET,
            storage_path: storagePath,
            original_filename: safeFilename,
            mime_type: rule.canonicalMime,
            file_size_bytes: req.body.length,
            status: 'pending',
            delete_token_hash: deleteTokenHash,
          },
        ])
        .select('id, original_filename, mime_type, file_size_bytes')
        .single();

      if (dbErr || !uploadRow) {
        await supabaseAdminClient.storage.from(EOI_STORAGE_BUCKET).remove([storagePath]);
        const errMsg = String(dbErr?.message || '');
        const isSchemaMissing =
          String(dbErr?.code || '') === '42P01' ||
          String(dbErr?.code || '') === 'PGRST205' ||
          errMsg.toLowerCase().includes('does not exist');
        return res.status(isSchemaMissing ? 503 : 500).json({
          success: false,
          code: isSchemaMissing ? 'SCHEMA_PENDING' : 'SERVER_ERROR',
          error: isSchemaMissing
            ? 'The Phase 5B.1 upload tracking table is not yet created in Supabase.'
            : dbErr?.message || 'Failed to record uploaded file metadata.',
        });
      }

      // Opportunistically purge stale abandoned uploads older than 24h at most every 6h
      const nowMs = Date.now();
      if (nowMs - lastOpportunisticCleanupMs > 6 * 3600 * 1000) {
        lastOpportunisticCleanupMs = nowMs;
        cleanupAbandonedPendingUploads(24).catch(() => {});
      }

      return res.status(201).json({
        success: true,
        file: {
          uploadId: uploadRow.id,
          originalFilename: uploadRow.original_filename,
          mimeType: uploadRow.mime_type,
          fileSizeBytes: uploadRow.file_size_bytes,
          deleteToken,
        },
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        code: 'SERVER_ERROR',
        error: err.message || 'Unexpected error during file upload.',
      });
    }
  }
);

// Allow student to remove their own uncommitted pending upload before submission
app.delete('/api/competitions/:id/interest/upload/:uploadId', async (req, res) => {
  const competitionId = (req.params.id || '').trim();
  const uploadId = (req.params.uploadId || '').trim();
  const deleteToken = String(req.header('x-delete-token') || '').trim();

  if (!competitionId || !uploadId || !deleteToken) {
    return res.status(400).json({
      success: false,
      error: 'Competition ID, upload ID, and delete token are required.',
    });
  }

  if (!supabaseAdminClient) {
    return res.status(503).json({
      success: false,
      error: 'Server storage client not configured.',
    });
  }

  try {
    const { data: row, error: fetchErr } = await supabaseAdminClient
      .from('competition_interest_uploads')
      .select('id, storage_path, status, submission_id, delete_token_hash, competition_id')
      .eq('id', uploadId)
      .eq('competition_id', competitionId)
      .maybeSingle();

    if (fetchErr || !row) {
      return res.status(404).json({ success: false, error: 'Pending upload not found.' });
    }

    if (!verifyPendingUploadOwnership(row, deleteToken)) {
      return res.status(403).json({
        success: false,
        error: 'Not authorized to remove this file.',
      });
    }

    await supabaseAdminClient.storage.from(EOI_STORAGE_BUCKET).remove([row.storage_path]);
    await supabaseAdminClient
      .from('competition_interest_uploads')
      .delete()
      .eq('id', uploadId)
      .eq('status', 'pending');

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to delete pending upload.',
    });
  }
});

// Admin-only short-lived signed download URL for private EOI submitted files
app.post('/api/admin/interest/files/signed-url', async (req, res) => {
  const authCheck = await verifyAdminFromRequest(req);
  if (!authCheck.ok) {
    return res.status(authCheck.status || 403).json({
      success: false,
      error: authCheck.error || 'Unauthorized.',
    });
  }

  const uploadId = typeof req.body?.uploadId === 'string' ? req.body.uploadId.trim() : '';
  const submissionId = typeof req.body?.submissionId === 'string' ? req.body.submissionId.trim() : '';
  const requestedPath = typeof req.body?.storagePath === 'string' ? req.body.storagePath.trim() : '';

  if (!uploadId && !requestedPath) {
    return res.status(400).json({ success: false, error: 'File reference is required.' });
  }

  const storageClient = supabaseAdminClient || authCheck.userClient;

  try {
    let verifiedPath = '';
    let downloadFilename = 'document';

    if (uploadId) {
      const { data: uploadRow, error: upErr } = await authCheck.userClient
        .from('competition_interest_uploads')
        .select('storage_path, original_filename, status, submission_id')
        .eq('id', uploadId)
        .maybeSingle();

      if (!upErr && uploadRow?.storage_path) {
        verifiedPath = uploadRow.storage_path;
        downloadFilename = uploadRow.original_filename || 'document';
      }
    }

    // Fallback check against verified submission JSONB answers
    if (!verifiedPath && submissionId) {
      const { data: subRow } = await authCheck.userClient
        .from('competition_interest_submissions')
        .select('answers')
        .eq('id', submissionId)
        .maybeSingle();

      if (subRow?.answers && typeof subRow.answers === 'object') {
        for (const val of Object.values(subRow.answers)) {
          if (Array.isArray(val)) {
            const matchFile = val.find(
              (item: any) =>
                item &&
                typeof item === 'object' &&
                ((uploadId && item.uploadId === uploadId) ||
                  (requestedPath && item.storagePath === requestedPath))
            ) as any;
            if (matchFile?.storagePath) {
              verifiedPath = matchFile.storagePath;
              downloadFilename = matchFile.originalFilename || 'document';
              break;
            }
          }
        }
      }
    }

    if (!verifiedPath) {
      return res.status(404).json({
        success: false,
        error: 'Submitted document record could not be verified.',
      });
    }

    const { data: signedData, error: signErr } = await storageClient.storage
      .from(EOI_STORAGE_BUCKET)
      .createSignedUrl(verifiedPath, 60, {
        download: downloadFilename,
      });

    if (signErr || !signedData?.signedUrl) {
      return res.status(500).json({
        success: false,
        error: signErr?.message || 'Could not generate signed download URL.',
      });
    }

    return res.json({
      success: true,
      signedUrl: signedData.signedUrl,
      expiresIn: 60,
      filename: downloadFilename,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to generate download link.',
    });
  }
});

// Admin-only endpoint to clean up abandoned pending EOI uploads older than N hours (default 24h)
app.post('/api/admin/interest/cleanup-uploads', async (req, res) => {
  const authCheck = await verifyAdminFromRequest(req);
  if (!authCheck.ok) {
    return res.status(authCheck.status || 403).json({
      success: false,
      error: authCheck.error || 'Unauthorized.',
    });
  }

  const olderThanHours = Number(req.body?.olderThanHours) || 24;
  const result = await cleanupAbandonedPendingUploads(olderThanHours);
  if (result.error) {
    return res.status(500).json({ success: false, error: result.error });
  }
  return res.json({ success: true, cleanedCount: result.cleanedCount });
});

// Admin-only individual EOI submission deletion (verifies DB records, deletes private eoi-documents files first, then DB rows)
app.delete('/api/admin/interest/submissions/:submissionId', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, private');

  const authCheck = await verifyAdminFromRequest(req);
  if (!authCheck.ok) {
    return res.status(authCheck.status || 403).json({
      success: false,
      error: authCheck.error || 'Unauthorized.',
    });
  }

  if (!supabaseAdminClient) {
    return res.status(503).json({
      success: false,
      error:
        'Server admin credentials are not configured, so private EOI document deletion cannot be completed safely.',
    });
  }

  try {
    const result = await executeInterestSubmissionDeletion(
      supabaseAdminClient,
      req.params.submissionId,
      EOI_STORAGE_BUCKET
    );

    if (!result.ok) {
      return res.status(result.status).json({
        success: false,
        code: result.code,
        partialStorageDeleted: Boolean(result.partialStorageDeleted),
        error: result.error || 'Failed to delete Expression of Interest submission.',
      });
    }

    return res.status(200).json({
      success: true,
      deletedSubmissionId: result.deletedSubmissionId,
      deletedUploadRecordsCount: result.deletedUploadRecordsCount ?? 0,
      deletedStorageFilesCount: result.deletedStorageFilesCount ?? 0,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Unexpected server error deleting submission.',
    });
  }
});

// Admin-only short-lived signed download URL for private competition documents (published or draft)
app.post('/api/admin/documents/signed-url', async (req, res) => {
  const authCheck = await verifyAdminFromRequest(req);
  if (!authCheck.ok) {
    return res.status(authCheck.status || 403).json({
      success: false,
      error: authCheck.error || 'Unauthorized.',
    });
  }

  const competitionId = typeof req.body?.competitionId === 'string' ? req.body.competitionId.trim() : '';
  const documentId = typeof req.body?.documentId === 'string' ? req.body.documentId.trim() : '';
  const wantDownload = req.body?.download !== false;

  if (!competitionId || !documentId) {
    return res.status(400).json({
      success: false,
      error: 'Competition ID and document ID are required.',
    });
  }

  const storageClient = supabaseAdminClient || authCheck.userClient;

  try {
    const { data: docRow, error: docErr } = await authCheck.userClient
      .from('competition_documents')
      .select('id, competition_id, storage_path, filename')
      .eq('id', documentId)
      .eq('competition_id', competitionId)
      .maybeSingle();

    if (docErr) {
      return res.status(500).json({
        success: false,
        error: docErr.message || 'Failed to verify document record.',
      });
    }

    if (!docRow || !docRow.storage_path) {
      return res.status(404).json({
        success: false,
        error: 'Competition document record could not be found.',
      });
    }

    const safeFilename = sanitizeDisplayFilename(docRow.filename || 'document');
    const { data: signedData, error: signErr } = await storageClient.storage
      .from(COMPETITION_DOCUMENTS_BUCKET)
      .createSignedUrl(
        docRow.storage_path,
        60,
        wantDownload ? { download: safeFilename } : undefined
      );

    if (signErr || !signedData?.signedUrl) {
      return res.status(500).json({
        success: false,
        error: signErr?.message || 'Could not generate signed document URL.',
      });
    }

    res.setHeader('Cache-Control', 'no-store, private');
    return res.json({
      success: true,
      signedUrl: signedData.signedUrl,
      expiresIn: 60,
      filename: safeFilename,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to generate signed document link.',
    });
  }
});

// Public Expression of Interest submission (enforced in DB via submit_competition_interest RPC)
app.post('/api/competitions/:id/interest', async (req, res) => {
  const competitionId = (req.params.id || '').trim();
  if (!competitionId) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'Competition ID is required.',
    });
  }

  if (!supabaseClient) {
    return res.status(503).json({
      success: false,
      code: 'SERVER_ERROR',
      error: 'Supabase credentials not configured.',
    });
  }

  const body = req.body || {};
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
  const level = typeof body.level === 'string' ? body.level.trim() : '';
  const answers =
    body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers)
      ? body.answers
      : {};

  if (!fullName || fullName.length < 2) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'Please enter your full name.',
    });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'Please enter a valid email address.',
    });
  }
  if (!phoneNumber || phoneNumber.length < 5) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'Please enter a valid phone number.',
    });
  }
  if (!level) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'Please select your academic level.',
    });
  }

  try {
    // Enforce publication, manual open status, and server-side deadline expiry before invoking RPC
    const interestCheck = await loadPublicInterestSettingsRows(competitionId);
    if (!interestCheck.schemaPending && !interestCheck.error) {
      const settingsRow = interestCheck.rows[0];
      const nowMs = Date.now();
      if (!settingsRow || !isEffectiveEoiOpen(settingsRow.is_open, settingsRow.closes_at, nowMs)) {
        const closedReason = settingsRow
          ? getEoiClosedReason(settingsRow.is_open, settingsRow.closes_at, nowMs)
          : 'MANUAL_CLOSED';
        return res.status(403).json({
          success: false,
          code: 'INTEREST_CLOSED',
          closedReason,
          closesAt: settingsRow?.closes_at || null,
          error:
            closedReason === 'DEADLINE_EXPIRED'
              ? 'The Expression of Interest deadline for this competition has passed.'
              : 'Expressions of interest are no longer being accepted for this competition.',
        });
      }
    }

    const { data, error } = await supabaseClient.rpc('submit_competition_interest', {
      p_competition_id: competitionId,
      p_full_name: fullName,
      p_email: email,
      p_phone_number: phoneNumber,
      p_level: level,
      p_answers: answers,
    });

    if (error) {
      const msg = String(error.message || '');
      const code = String(error.code || '');

      if (
        code === '42883' ||
        code === 'PGRST202' ||
        msg.toLowerCase().includes('could not find the function') ||
        msg.toLowerCase().includes('does not exist')
      ) {
        return res.status(503).json({
          success: false,
          code: 'SCHEMA_PENDING',
          error:
            'The Expression of Interest database setup has not been completed yet. Please contact the Competitions Board.',
        });
      }

      if (code === '23505' || msg.includes('DUPLICATE_SUBMISSION')) {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_SUBMISSION',
          error:
            'An expression of interest using this email address has already been submitted for this competition.',
        });
      }

      if (msg.includes('INTEREST_CLOSED')) {
        const isDeadlineClosed = /deadline|passed|expired/i.test(msg);
        return res.status(403).json({
          success: false,
          code: 'INTEREST_CLOSED',
          closedReason: isDeadlineClosed ? 'DEADLINE_EXPIRED' : 'MANUAL_CLOSED',
          error: isDeadlineClosed
            ? 'The Expression of Interest deadline for this competition has passed.'
            : 'Expressions of interest are no longer being accepted for this competition.',
        });
      }

      if (msg.includes('VALIDATION_ERROR')) {
        const cleanMsg = msg.replace(/^.*VALIDATION_ERROR:\s*/i, '').trim();
        return res.status(400).json({
          success: false,
          code: 'VALIDATION_ERROR',
          error: cleanMsg || 'Please complete all required fields.',
        });
      }

      if (code === '23502' || code === '23503' || code === '23514') {
        console.error('[EOI Submit] Database constraint error:', {
          code,
          message: msg,
          competitionId,
        });
        return res.status(500).json({
          success: false,
          code: 'SERVER_ERROR',
          error:
            'Unable to finalize your submission right now due to an upload tracking configuration error. Please contact the Competitions Board.',
        });
      }

      return res.status(400).json({
        success: false,
        code: 'SERVER_ERROR',
        error: msg || 'Failed to submit expression of interest.',
      });
    }

    return res.status(201).json({
      success: true,
      submissionId: data?.submission_id,
      competitionId: data?.competition_id || competitionId,
      submittedAt: data?.submitted_at,
      whatsappGroupUrl: data?.whatsapp_group_url || null,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      error: err.message || 'Unexpected error submitting expression of interest.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, port },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[Server] Running on http://0.0.0.0:${port}`);
  });
}

function isRunningAsStandaloneEntry(): boolean {
  if (
    process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
  ) {
    return false;
  }

  try {
    const entryArg = process.argv[1];
    if (!entryArg) return false;
    const resolvedEntry = fs.realpathSync(path.resolve(entryArg));
    const resolvedCurrent = fs.realpathSync(path.resolve(__filename));
    return resolvedEntry === resolvedCurrent;
  } catch {
    return false;
  }
}

if (isRunningAsStandaloneEntry()) {
  startServer();
}

export default app;
