import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Maximize2,
  Minimize2,
  RotateCw,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatDateTime, formatMoney } from '../saasLogic';
import { adminApprovePayment, adminRejectPayment, getSlipSignedUrl } from '../saasService';
import type { AdminPaymentQueueItem } from '../types';

const REJECT_PRESETS = [
  'စလစ်ပုံ မကြည်လင်ပါ (Slip screenshot is blurry)',
  'ငွေပမာဏ မကိုက်ညီပါ (Transfer amount mismatch)',
  'ငွေဝင်စာရင်း မတွေ့ရှိပါ (Transfer not found in account)',
  'စလစ်အဟောင်းဖြစ်နေပါသည် (Duplicate / reused payment slip)',
];

export default function SlipViewerModal({
  item,
  onClose,
  onProcessed,
}: {
  item: AdminPaymentQueueItem;
  onClose: () => void;
  onProcessed: (msg: string) => void;
}) {
  const [signedUrl, setSignedUrl] = useState('');
  const [loadingImg, setLoadingImg] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);

  const [overrideDays, setOverrideDays] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingImg(true);
    void getSlipSignedUrl(item.slip_image_path)
      .then((u) => {
        if (active) setSignedUrl(u);
      })
      .catch(() => {
        if (active) setSignedUrl('');
      })
      .finally(() => {
        if (active) setLoadingImg(false);
      });
    return () => {
      active = false;
    };
  }, [item.slip_image_path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleApprove = async () => {
    setBusy(true);
    setErr(null);
    try {
      const parsedDays = overrideDays.trim() ? parseInt(overrideDays.trim(), 10) : null;
      await adminApprovePayment(
        item.request_id,
        parsedDays && parsedDays > 0 ? parsedDays : null,
        adminNote.trim(),
      );
      onProcessed(`Approved @${item.username} (${item.plan_name})`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Approval failed');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      setErr('Please select or type a rejection reason.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await adminRejectPayment(item.request_id, rejectReason.trim());
      onProcessed(`Rejected slip for @${item.username}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Rejection failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="slip-review-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5 backdrop-blur-xs"
    >
      <div
        className={`flex flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#111b2e] text-slate-100 shadow-2xl ${
          fullscreen ? 'h-[95dvh] w-[96vw]' : 'max-h-[92dvh] w-full max-w-5xl'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 id="slip-review-title" className="text-base font-extrabold text-white">
              Slip Review · @{item.username} ({item.full_name})
            </h2>
            <p className="text-xs text-slate-400">
              {item.plan_name} · {formatMoney(item.amount, item.currency)} · Ref{' '}
              <span className="font-mono text-indigo-300">{item.transaction_ref}</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Close slip review modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Duplicate Transaction Ref Alert */}
        {item.duplicate_ref_count > 0 && (
          <div
            role="alert"
            className="flex items-center gap-2.5 border-b border-rose-500/40 bg-rose-600/20 px-5 py-2.5 text-xs font-bold text-rose-100"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>
              DUPLICATE TRANSACTION REF ALERT: Transaction ID &quot;{item.transaction_ref}&quot; appears in{' '}
              {item.duplicate_ref_count} other pending/approved payment request(s)! Verify bank statement carefully before approving.
            </span>
          </div>
        )}

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Left: Interactive Signed-URL Slip Viewer */}
          <div className="flex flex-col border-b border-slate-800 bg-[#0b1220] lg:col-span-7 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-2">
              <span className="font-mono text-xs text-slate-400">
                Zoom {Math.round(zoom * 100)}% · {rotation}°
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
                  aria-label="Zoom out"
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                  aria-label="Zoom in"
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  aria-label="Rotate 90 degrees"
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen((f) => !f)}
                  aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                >
                  {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex min-h-72 flex-1 items-center justify-center overflow-auto p-4">
              {loadingImg ? (
                <div className="h-64 w-48 animate-pulse rounded-xl bg-slate-800" />
              ) : signedUrl ? (
                <img
                  src={signedUrl}
                  alt={`Payment slip ${item.transaction_ref}`}
                  referrerPolicy="no-referrer"
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    transition: 'transform 150ms ease',
                  }}
                  className="max-h-[55dvh] max-w-full rounded-lg object-contain shadow-lg"
                />
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center text-xs text-slate-400">
                  No slip image attached (e.g. Manual direct activation).
                </div>
              )}
            </div>
          </div>

          {/* Right: Metadata & Approve / Reject Actions */}
          <div className="flex flex-col justify-between p-5 lg:col-span-5 space-y-4">
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs">
                <div>
                  <p className="text-slate-400">Customer</p>
                  <p className="font-bold text-white">{item.full_name}</p>
                  <p className="font-mono text-slate-400">@{item.username}</p>
                </div>
                <div>
                  <p className="text-slate-400">Phone / Business</p>
                  <p className="font-mono font-semibold text-white">{item.phone || '—'}</p>
                  <p className="text-slate-400">{item.business_name || '—'}</p>
                </div>
                <div className="pt-2 border-t border-slate-800">
                  <p className="text-slate-400">Sender Account</p>
                  <p className="font-semibold text-white">{item.sender_account_name}</p>
                  <p className="font-mono text-slate-400">{item.sender_phone || '—'}</p>
                </div>
                <div className="pt-2 border-t border-slate-800">
                  <p className="text-slate-400">Amount & Ref</p>
                  <p className="font-mono font-bold text-emerald-300 tabular-nums">
                    {formatMoney(item.amount, item.currency)}
                  </p>
                  <p className="font-mono font-bold text-indigo-300">{item.transaction_ref}</p>
                </div>
              </div>

              <div className="text-xs text-slate-300 space-y-1">
                <p>
                  <span className="text-slate-400">Plan:</span>{' '}
                  <strong className="text-white">
                    {item.plan_name} ({item.is_lifetime ? 'Lifetime' : `${item.duration_days} days`})
                  </strong>
                </p>
                <p>
                  <span className="text-slate-400">Submitted:</span>{' '}
                  <span className="font-mono tabular-nums">{formatDateTime(item.created_at)}</span>
                </p>
                {item.user_note && (
                  <p>
                    <span className="text-slate-400">User Note:</span> {item.user_note}
                  </p>
                )}
              </div>

              {err && (
                <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/15 p-2.5 text-xs text-rose-200">
                  {err}
                </div>
              )}

              {item.status === 'pending' ? (
                <div className="space-y-3 border-t border-slate-800 pt-3">
                  {!showRejectBox ? (
                    <>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="override-days" className="mb-1 block text-xs font-semibold text-slate-300">
                            Override Days (Optional)
                          </label>
                          <input
                            id="override-days"
                            type="number"
                            min={1}
                            value={overrideDays}
                            onChange={(e) => setOverrideDays(e.target.value)}
                            placeholder={`Default ${item.duration_days}`}
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="approve-note" className="mb-1 block text-xs font-semibold text-slate-300">
                            CRM Note (Optional)
                          </label>
                          <input
                            id="approve-note"
                            type="text"
                            value={adminNote}
                            onChange={(e) => setAdminNote(e.target.value)}
                            placeholder="e.g. +5 bonus days"
                            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApprove()}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{busy ? 'Processing...' : 'Approve & Unlock'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setShowRejectBox(true)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2.5 text-sm font-bold text-rose-200 hover:bg-rose-500/25"
                        >
                          <XCircle className="h-4 w-4" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-xs font-bold text-rose-200">Select or enter rejection reason:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {REJECT_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRejectReason(preset)}
                            className={`rounded-lg border px-2.5 py-1 text-left text-xs transition-colors ${
                              rejectReason === preset
                                ? 'border-rose-400 bg-rose-600 text-white'
                                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Type custom rejection reason..."
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-xs text-white focus:border-rose-500 focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleReject()}
                          className="flex-1 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                        >
                          {busy ? 'Rejecting...' : 'Confirm Reject'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRejectBox(false)}
                          className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                        >
                          Back
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
                  <p className="font-bold text-white uppercase">Status: {item.status}</p>
                  {item.reviewed_at && (
                    <p className="text-slate-400">Reviewed: {formatDateTime(item.reviewed_at)}</p>
                  )}
                  {item.reject_reason && (
                    <p className="mt-1 text-rose-300">Reason: {item.reject_reason}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
