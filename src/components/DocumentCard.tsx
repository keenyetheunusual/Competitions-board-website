import React, { useState } from 'react';
import { CompetitionDocument } from '../types/competition';
import { Download, Check, AlertCircle, FileCheck2, Scale, ExternalLink, Loader2 } from 'lucide-react';

interface DocumentCardProps {
  document: CompetitionDocument;
  onResolveUrl?: (download?: boolean) => Promise<string | null>;
}

export const DocumentCard: React.FC<DocumentCardProps> = ({ document, onResolveUrl }) => {
  const [downloadState, setDownloadState] = useState<'idle' | 'downloading' | 'success' | 'sample' | 'error'>('idle');
  const [openingTab, setOpeningTab] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasLiveFile = Boolean(document.publicUrl || (onResolveUrl && document.storagePath));
  const isSampleOnly = !document.publicUrl && !document.storagePath;

  const resolveTargetUrl = async (forDownload = true): Promise<string | null> => {
    if (onResolveUrl) {
      return await onResolveUrl(forDownload);
    }
    if (document.publicUrl) {
      if (forDownload && document.publicUrl.startsWith('/api/')) {
        const sep = document.publicUrl.includes('?') ? '&' : '?';
        return `${document.publicUrl}${sep}download=1`;
      }
      return document.publicUrl;
    }
    return null;
  };

  const handleDownloadClick = async () => {
    setErrorMessage(null);

    if (isSampleOnly) {
      setDownloadState('sample');
      setTimeout(() => setDownloadState('idle'), 4000);
      return;
    }

    if (!hasLiveFile) {
      setErrorMessage('Document download link is currently unavailable.');
      setDownloadState('error');
      return;
    }

    setDownloadState('downloading');

    try {
      const targetUrl = await resolveTargetUrl(true);
      if (!targetUrl) {
        throw new Error('Secure document link could not be generated.');
      }

      // Fetch file bytes so browser prompts clean download with original filename
      const response = await fetch(targetUrl);
      if (!response.ok) {
        throw new Error(`Document service returned HTTP ${response.status}`);
      }

      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = blobUrl;
      link.download = document.filename || 'document';
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1500);

      setDownloadState('success');
      setTimeout(() => setDownloadState('idle'), 3000);
    } catch (err: any) {
      // Fallback: trigger direct anchor navigation if blob fetch was blocked
      try {
        const targetUrl = await resolveTargetUrl(true);
        if (targetUrl) {
          const link = window.document.createElement('a');
          link.href = targetUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.download = document.filename || 'document';
          window.document.body.appendChild(link);
          link.click();
          link.remove();
          setDownloadState('success');
          setTimeout(() => setDownloadState('idle'), 3000);
          return;
        }
      } catch (_) {}

      setErrorMessage(err?.message || 'Unable to download document.');
      setDownloadState('error');
    }
  };

  const handleOpenInNewTab = async () => {
    if (!onResolveUrl || openingTab) return;
    setErrorMessage(null);
    setOpeningTab(true);
    try {
      const targetUrl = await resolveTargetUrl(false);
      if (!targetUrl) {
        throw new Error('Secure document link could not be generated.');
      }
      const link = window.document.createElement('a');
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      window.document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to open document.');
      setDownloadState('error');
    } finally {
      setOpeningTab(false);
    }
  };

  const iconBtn =
    'inline-flex items-center justify-center w-9 h-9 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-50 hover:bg-slate-100 dark:hover:bg-ink-inset transition-colors duration-200 shrink-0 cursor-pointer disabled:opacity-50';

  return (
    <div className="group py-4 flex items-start gap-4">
      <span className="mt-0.5 w-9 h-9 rounded-md bg-slate-100 dark:bg-ink-inset flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-400 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
        {document.type === 'Moot Problem' ? <Scale className="w-[18px] h-[18px]" /> : <FileCheck2 className="w-[18px] h-[18px]" />}
      </span>

      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-medium text-slate-900 dark:text-slate-100 leading-snug">{document.title}</p>
        <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400 truncate">
          {document.type}
          <span className="text-slate-300 dark:text-slate-600"> · </span>
          <span className="font-mono text-xs" title={document.filename}>{document.size}</span>
        </p>
        {document.description && (
          <p className="mt-1.5 text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2 max-w-[60ch]">
            {document.description}
          </p>
        )}

        {downloadState === 'sample' && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400 animate-fadeIn">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
            This is a sample entry, so there's no file to download.
          </p>
        )}
        {downloadState === 'error' && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-rose-700 dark:text-rose-400 animate-fadeIn">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
            <span>
              {errorMessage || 'Download failed.'}{' '}
              <button type="button" onClick={handleDownloadClick} className="font-semibold underline cursor-pointer">
                Try again
              </button>
            </span>
          </p>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {hasLiveFile && onResolveUrl ? (
          <button type="button" onClick={handleOpenInNewTab} disabled={openingTab} aria-label={`Open ${document.title} in a new tab`} title="Open in new tab" className={iconBtn}>
            {openingTab ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
          </button>
        ) : (
          hasLiveFile &&
          document.publicUrl && (
            <a href={document.publicUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${document.title} in a new tab`} title="Open in new tab" className={iconBtn}>
              <ExternalLink className="w-4 h-4" />
            </a>
          )
        )}
        <button
          type="button"
          onClick={handleDownloadClick}
          disabled={downloadState === 'downloading'}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md text-[13px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-ink-inset hover:bg-slate-200 dark:hover:bg-ink-hover transition-colors duration-200 cursor-pointer disabled:opacity-60"
        >
          {downloadState === 'downloading' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : downloadState === 'success' ? (
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          <span className="hidden sm:inline">
            {downloadState === 'downloading' ? 'Downloading' : downloadState === 'success' ? 'Downloaded' : 'Download'}
          </span>
        </button>
      </div>
    </div>
  );
};
