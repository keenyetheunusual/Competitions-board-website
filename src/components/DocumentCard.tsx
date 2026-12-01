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

  const getBadgeStyle = (type: CompetitionDocument['type']) => {
    switch (type) {
      case 'Moot Problem':
        return 'bg-amber-50 text-amber-900 border-amber-300';
      case 'Competition Rules':
        return 'bg-blue-50 text-blue-900 border-blue-200';
      case 'Clarifications':
        return 'bg-purple-50 text-purple-900 border-purple-200';
      case 'Memorial Template':
        return 'bg-emerald-50 text-emerald-900 border-emerald-200';
      case 'Scoresheet Guidelines':
        return 'bg-indigo-50 text-indigo-900 border-indigo-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4.5 hover:shadow-md transition-all duration-200 flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-3 mb-2.5">
          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-[#0B2545] shrink-0 border border-slate-200/80">
            {document.type === 'Moot Problem' ? (
              <Scale className="w-5 h-5 text-amber-600" />
            ) : (
              <FileCheck2 className="w-5 h-5 text-[#0B2545]" />
            )}
          </div>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getBadgeStyle(
              document.type
            )}`}
          >
            {document.type}
          </span>
        </div>

        <h4 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug mb-1">
          {document.title}
        </h4>

        {document.description && (
          <p className="text-xs text-slate-500 line-clamp-2 mb-3 leading-relaxed">
            {document.description}
          </p>
        )}
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100">
        <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
          <span className="font-mono text-[11px] text-slate-600 truncate max-w-[170px]" title={document.filename}>
            {document.filename}
          </span>
          <span className="font-medium text-slate-400 shrink-0">
            {document.size}
          </span>
        </div>

        {downloadState === 'sample' ? (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-2.5 text-xs flex items-start gap-2 animate-fadeIn">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[11px]">Sample Preview Document</p>
              <p className="text-[10px] text-amber-800 leading-tight">
                This sample preview entry does not reference an uploaded file in Supabase Storage.
              </p>
            </div>
          </div>
        ) : downloadState === 'error' ? (
          <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-lg p-2.5 text-xs space-y-1.5 animate-fadeIn">
            <div className="flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="text-[11px] font-medium">{errorMessage || 'Download failed'}</span>
            </div>
            <button
              onClick={handleDownloadClick}
              className="text-[11px] font-bold underline text-rose-800 hover:text-rose-950 cursor-pointer"
            >
              Retry Download
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadClick}
              disabled={downloadState === 'downloading'}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-50 hover:bg-[#0B2545] hover:text-white text-[#0B2545] border border-slate-200 hover:border-[#0B2545] transition-all duration-150 cursor-pointer shadow-2xs group disabled:opacity-60"
            >
              {downloadState === 'downloading' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B2545] group-hover:text-amber-400" />
                  <span>Downloading...</span>
                </>
              ) : downloadState === 'success' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 group-hover:text-emerald-300" />
                  <span>Downloaded</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400 transition-colors" />
                  <span>Download Document</span>
                </>
              )}
            </button>

            {hasLiveFile && onResolveUrl ? (
              <button
                type="button"
                onClick={handleOpenInNewTab}
                disabled={openingTab}
                title="Open in new tab"
                className="p-2 rounded-lg bg-slate-50 hover:bg-slate-200 text-slate-600 hover:text-[#0B2545] border border-slate-200 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                {openingTab ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="w-3.5 h-3.5" />
                )}
              </button>
            ) : (
              hasLiveFile &&
              document.publicUrl && (
                <a
                  href={document.publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open in new tab"
                  className="p-2 rounded-lg bg-slate-50 hover:bg-slate-200 text-slate-600 hover:text-[#0B2545] border border-slate-200 transition-colors shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
};
