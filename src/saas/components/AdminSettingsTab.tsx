import React, { useState } from 'react';
import {
  CreditCard,
  Download,
  Megaphone,
  Plus,
  QrCode,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { buildRevenueCsv, formatDateTime, formatMoney } from '../saasLogic';
import {
  adminDeleteAnnouncement,
  adminSaveSystemSettings,
  adminUpsertAnnouncement,
  adminUpsertPaymentAccount,
  adminUpsertPlan,
  uploadPaymentQrImage,
} from '../saasService';
import type {
  AdminAuditLog,
  AdminPaymentQueueItem,
  AnnouncementLevel,
  AppAnnouncement,
  PaymentAccount,
  PaymentCurrency,
  SubscriptionPlan,
  SupportContacts,
  TrialConfig,
} from '../types';

export default function AdminSettingsTab({
  plans,
  accounts,
  trialConfig,
  supportContacts,
  announcements,
  approvedPayments,
  auditLogs,
  onReload,
  onNotify,
}: {
  plans: SubscriptionPlan[];
  accounts: PaymentAccount[];
  trialConfig: TrialConfig;
  supportContacts: SupportContacts;
  announcements: AppAnnouncement[];
  approvedPayments: AdminPaymentQueueItem[];
  auditLogs: AdminAuditLog[];
  onReload: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [subTab, setSubTab] = useState<'plans' | 'accounts' | 'general' | 'announcements' | 'audit'>('plans');

  // Plan editor state
  const [planForm, setPlanForm] = useState<{
    id?: string;
    code: string;
    name: string;
    name_my: string;
    description: string;
    duration_days: number;
    price_mmk: number;
    price_thb: number;
    is_lifetime: boolean;
    is_popular: boolean;
    is_active: boolean;
    sort_order: number;
  }>({
    code: '',
    name: '',
    name_my: '',
    description: '',
    duration_days: 30,
    price_mmk: 15000,
    price_thb: 150,
    is_lifetime: false,
    is_popular: false,
    is_active: true,
    sort_order: plans.length + 1,
  });

  // Payment Account editor state
  const [acctForm, setAcctForm] = useState<{
    id?: string;
    provider: string;
    account_name: string;
    account_number: string;
    currency: PaymentCurrency;
    qr_image_url: string;
    instructions: string;
    is_active: boolean;
    sort_order: number;
  }>({
    provider: 'KBZPay',
    account_name: '',
    account_number: '',
    currency: 'MMK',
    qr_image_url: '',
    instructions: '',
    is_active: true,
    sort_order: accounts.length + 1,
  });
  const [uploadingQr, setUploadingQr] = useState(false);

  // General settings state
  const [trialDays, setTrialDays] = useState(trialConfig.default_trial_days);
  const [contacts, setContacts] = useState<SupportContacts>({ ...supportContacts });

  // Announcement form state
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annLevel, setAnnLevel] = useState<AnnouncementLevel>('info');
  const [annEndsAt, setAnnEndsAt] = useState('');

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planForm.code.trim() || !planForm.name.trim()) {
      onNotify('Plan code and name are required.', true);
      return;
    }
    try {
      await adminUpsertPlan(planForm);
      onNotify(`Saved plan "${planForm.name}"`);
      setPlanForm({
        code: '',
        name: '',
        name_my: '',
        description: '',
        duration_days: 30,
        price_mmk: 15000,
        price_thb: 150,
        is_lifetime: false,
        is_popular: false,
        is_active: true,
        sort_order: plans.length + 2,
      });
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save plan', true);
    }
  };

  const handleTogglePlan = async (p: SubscriptionPlan) => {
    try {
      await adminUpsertPlan({ ...p, is_active: !p.is_active });
      onNotify(`${p.name} ${p.is_active ? 'disabled' : 'enabled'}`);
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update plan', true);
    }
  };

  const handleQrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    try {
      const url = await uploadPaymentQrImage(file);
      setAcctForm((prev) => ({ ...prev, qr_image_url: url }));
      onNotify('QR image uploaded to payment-qr bucket');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'QR upload failed', true);
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acctForm.provider.trim() || !acctForm.account_name.trim() || !acctForm.account_number.trim()) {
      onNotify('Provider, account name, and account number are required.', true);
      return;
    }
    try {
      await adminUpsertPaymentAccount(acctForm);
      onNotify(`Saved ${acctForm.provider} account`);
      setAcctForm({
        provider: 'KBZPay',
        account_name: '',
        account_number: '',
        currency: 'MMK',
        qr_image_url: '',
        instructions: '',
        is_active: true,
        sort_order: accounts.length + 2,
      });
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save payment account', true);
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminSaveSystemSettings({ default_trial_days: Number(trialDays) || 7 }, contacts);
      onNotify('Saved Trial Days & Support Contacts');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings', true);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) {
      onNotify('Announcement title and message are required.', true);
      return;
    }
    try {
      await adminUpsertAnnouncement({
        title: annTitle.trim(),
        message: annMessage.trim(),
        level: annLevel,
        is_active: true,
        ends_at: annEndsAt ? new Date(annEndsAt).toISOString() : null,
      });
      setAnnTitle('');
      setAnnMessage('');
      setAnnEndsAt('');
      onNotify('Global announcement published');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to publish announcement', true);
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildRevenueCsv(approvedPayments);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `easy2d-revenue-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${approvedPayments.length} approved revenue records to CSV`);
  };

  const subTabs = [
    { id: 'plans' as const, label: 'Subscription Plans', icon: CreditCard },
    { id: 'accounts' as const, label: 'Payment Accounts & QR', icon: QrCode },
    { id: 'general' as const, label: 'Trial & Contacts', icon: Settings },
    { id: 'announcements' as const, label: 'Announcements', icon: Megaphone },
    { id: 'audit' as const, label: 'Revenue CSV & Audit Log', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 p-1.5">
        {subTabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                subTab === t.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. SUBSCRIPTION PLANS */}
      {subTab === 'plans' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-7">
            <h3 className="text-sm font-extrabold text-white">Active & Inactive Plans</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#111b2e]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-900/80 text-slate-400">
                  <tr>
                    <th className="px-3.5 py-2.5">Code / Plan</th>
                    <th className="px-3 py-2.5 text-right">Days</th>
                    <th className="px-3 py-2.5 text-right">MMK</th>
                    <th className="px-3 py-2.5 text-right">THB</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {plans.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-800/40">
                      <td className="px-3.5 py-2.5">
                        <p className="font-bold text-white">
                          {p.name} {p.is_popular ? '★' : ''}
                        </p>
                        <p className="font-mono text-slate-400">
                          {p.code} · {p.is_active ? 'Active' : 'Disabled'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                        {p.is_lifetime ? 'Lifetime' : p.duration_days}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-300">
                        {Number(p.price_mmk).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-300">
                        {Number(p.price_thb).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setPlanForm({ ...p })}
                          className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTogglePlan(p)}
                          className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          {p.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form
            onSubmit={handleSavePlan}
            className="space-y-3 rounded-xl border border-slate-800 bg-[#111b2e] p-4 lg:col-span-5"
          >
            <h3 className="text-sm font-extrabold text-white">
              {planForm.id ? `Edit Plan (${planForm.code})` : 'Create Subscription Plan'}
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Code *</label>
                <input
                  type="text"
                  value={planForm.code}
                  onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })}
                  placeholder="PRO_30D"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Duration Days *</label>
                <input
                  type="number"
                  min={1}
                  value={planForm.duration_days}
                  onChange={(e) => setPlanForm({ ...planForm, duration_days: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Name (EN) *</label>
                <input
                  type="text"
                  value={planForm.name}
                  onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                  placeholder="1 Month Pro"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Name (Myanmar)</label>
                <input
                  type="text"
                  value={planForm.name_my}
                  onChange={(e) => setPlanForm({ ...planForm, name_my: e.target.value })}
                  placeholder="၁ လစာ"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Price (MMK)</label>
                <input
                  type="number"
                  min={0}
                  value={planForm.price_mmk}
                  onChange={(e) => setPlanForm({ ...planForm, price_mmk: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Price (THB)</label>
                <input
                  type="number"
                  min={0}
                  value={planForm.price_thb}
                  onChange={(e) => setPlanForm({ ...planForm, price_thb: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Description</label>
              <input
                type="text"
                value={planForm.description}
                onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                placeholder="Save 15% — Popular choice"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-slate-300">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={planForm.is_popular}
                  onChange={(e) => setPlanForm({ ...planForm, is_popular: e.target.checked })}
                />
                <span>Popular</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={planForm.is_lifetime}
                  onChange={(e) => setPlanForm({ ...planForm, is_lifetime: e.target.checked })}
                />
                <span>Lifetime</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={planForm.is_active}
                  onChange={(e) => setPlanForm({ ...planForm, is_active: e.target.checked })}
                />
                <span>Active</span>
              </label>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-500"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{planForm.id ? 'Update Plan' : 'Add Plan'}</span>
              </button>
              {planForm.id && (
                <button
                  type="button"
                  onClick={() =>
                    setPlanForm({
                      code: '',
                      name: '',
                      name_my: '',
                      description: '',
                      duration_days: 30,
                      price_mmk: 15000,
                      price_thb: 150,
                      is_lifetime: false,
                      is_popular: false,
                      is_active: true,
                      sort_order: plans.length + 1,
                    })
                  }
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* 2. PAYMENT ACCOUNTS & QR */}
      {subTab === 'accounts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <h3 className="text-sm font-extrabold text-white">Receiving Payment Accounts</h3>
            <div className="space-y-2.5">
              {accounts.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111b2e] p-3.5"
                >
                  <div className="flex items-center gap-3">
                    {a.qr_image_url ? (
                      <img
                        src={a.qr_image_url}
                        alt={`${a.provider} QR`}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 rounded-lg bg-white object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-500">
                        <QrCode className="h-6 w-6" />
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-bold text-white">
                        {a.provider} · {a.currency} {!a.is_active && '(Disabled)'}
                      </p>
                      <p className="text-xs text-slate-300">{a.account_name}</p>
                      <p className="font-mono text-xs font-bold text-emerald-300">{a.account_number}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAcctForm({ ...a })}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminUpsertPaymentAccount({ ...a, is_active: !a.is_active });
                        onNotify(`${a.provider} ${a.is_active ? 'disabled' : 'enabled'}`);
                        await onReload();
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      {a.is_active ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleSaveAccount}
            className="space-y-3 rounded-xl border border-slate-800 bg-[#111b2e] p-4 lg:col-span-5"
          >
            <h3 className="text-sm font-extrabold text-white">
              {acctForm.id ? 'Edit Payment Account' : 'Add Payment Account'}
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Provider *</label>
                <input
                  type="text"
                  value={acctForm.provider}
                  onChange={(e) => setAcctForm({ ...acctForm, provider: e.target.value })}
                  placeholder="KBZPay / WavePay"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Currency</label>
                <select
                  value={acctForm.currency}
                  onChange={(e) => setAcctForm({ ...acctForm, currency: e.target.value as PaymentCurrency })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="MMK">MMK</option>
                  <option value="THB">THB</option>
                  <option value="USD">USD</option>
                  <option value="CNY">CNY</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Account Holder Name *</label>
              <input
                type="text"
                value={acctForm.account_name}
                onChange={(e) => setAcctForm({ ...acctForm, account_name: e.target.value })}
                placeholder="U Kyaw Zin"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Account Number *</label>
              <input
                type="text"
                value={acctForm.account_number}
                onChange={(e) => setAcctForm({ ...acctForm, account_number: e.target.value })}
                placeholder="09-XXXXXXXXX"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">QR Image (`payment-qr` bucket)</label>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingQr ? 'Uploading...' : 'Upload QR'}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleQrFileUpload} className="sr-only" />
                </label>
                {acctForm.qr_image_url && (
                  <span className="truncate text-xs text-emerald-300">QR attached</span>
                )}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Transfer Instructions</label>
              <textarea
                rows={2}
                value={acctForm.instructions}
                onChange={(e) => setAcctForm({ ...acctForm, instructions: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-500"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{acctForm.id ? 'Update Account' : 'Add Payment Account'}</span>
            </button>
          </form>
        </div>
      )}

      {/* 3. GENERAL SETTINGS (TRIAL DAYS & SUPPORT CONTACTS) */}
      {subTab === 'general' && (
        <form
          onSubmit={handleSaveGeneral}
          className="max-w-2xl space-y-4 rounded-xl border border-slate-800 bg-[#111b2e] p-5"
        >
          <h3 className="text-sm font-extrabold text-white">Default Trial & Admin Support Contacts</h3>
          <div>
            <label htmlFor="cfg-trial-days" className="mb-1 block text-xs font-semibold text-slate-300">
              Default Free Trial Days (New Signups)
            </label>
            <input
              id="cfg-trial-days"
              type="number"
              min={0}
              max={90}
              value={trialDays}
              onChange={(e) => setTrialDays(Number(e.target.value))}
              className="w-36 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="cfg-phone" className="mb-1 block text-xs font-semibold text-slate-300">
                Support Phone
              </label>
              <input
                id="cfg-phone"
                type="text"
                value={contacts.phone}
                onChange={(e) => setContacts({ ...contacts, phone: e.target.value })}
                placeholder="09-795001234"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cfg-viber" className="mb-1 block text-xs font-semibold text-slate-300">
                Viber Number / Link
              </label>
              <input
                id="cfg-viber"
                type="text"
                value={contacts.viber}
                onChange={(e) => setContacts({ ...contacts, viber: e.target.value })}
                placeholder="09795001234"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cfg-telegram" className="mb-1 block text-xs font-semibold text-slate-300">
                Telegram Handle / URL
              </label>
              <input
                id="cfg-telegram"
                type="text"
                value={contacts.telegram}
                onChange={(e) => setContacts({ ...contacts, telegram: e.target.value })}
                placeholder="@easy2dpro_admin"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cfg-messenger" className="mb-1 block text-xs font-semibold text-slate-300">
                Messenger Page / URL
              </label>
              <input
                id="cfg-messenger"
                type="text"
                value={contacts.messenger}
                onChange={(e) => setContacts({ ...contacts, messenger: e.target.value })}
                placeholder="easy2dpro.official"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
          >
            <Save className="h-4 w-4" />
            <span>Save System Settings</span>
          </button>
        </form>
      )}

      {/* 4. GLOBAL ANNOUNCEMENTS */}
      {subTab === 'announcements' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-7">
            <h3 className="text-sm font-extrabold text-white">Published Announcements</h3>
            {announcements.length === 0 ? (
              <p className="rounded-xl border border-slate-800 bg-[#111b2e] p-5 text-xs text-slate-400">
                No announcements yet. Publish a banner to broadcast promos or maintenance notices.
              </p>
            ) : (
              announcements.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#111b2e] p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      {a.title} · <span className="text-xs uppercase text-indigo-300">{a.level}</span>{' '}
                      {!a.is_active && <span className="text-xs text-slate-500">(Paused)</span>}
                    </p>
                    <p className="mt-1 text-xs text-slate-300">{a.message}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Ends: {a.ends_at ? formatDateTime(a.ends_at) : 'No expiry'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminUpsertAnnouncement({ ...a, is_active: !a.is_active });
                        onNotify(`Announcement ${a.is_active ? 'paused' : 'activated'}`);
                        await onReload();
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200"
                    >
                      {a.is_active ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${a.title}`}
                      onClick={async () => {
                        await adminDeleteAnnouncement(a.id);
                        onNotify('Announcement deleted');
                        await onReload();
                      }}
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleCreateAnnouncement}
            className="space-y-3 rounded-xl border border-slate-800 bg-[#111b2e] p-4 lg:col-span-5"
          >
            <h3 className="text-sm font-extrabold text-white">Broadcast New Banner</h3>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Title *</label>
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Thingyan Promo / Maintenance Notice"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Message *</label>
              <textarea
                rows={3}
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Write Burmese or English announcement message..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Severity</label>
                <select
                  value={annLevel}
                  onChange={(e) => setAnnLevel(e.target.value as AnnouncementLevel)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="info">Info</option>
                  <option value="success">Success / Promo</option>
                  <option value="warning">Warning</option>
                  <option value="danger">Urgent / Maintenance</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Auto-Expire (Optional)</label>
                <input
                  type="datetime-local"
                  value={annEndsAt}
                  onChange={(e) => setAnnEndsAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Publish Announcement</span>
            </button>
          </form>
        </div>
      )}

      {/* 5. REVENUE CSV EXPORT & IMMUTABLE ADMIN AUDIT LOG */}
      {subTab === 'audit' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111b2e] p-4">
            <div>
              <h3 className="text-sm font-extrabold text-white">Approved Revenue Export</h3>
              <p className="text-xs text-slate-400">
                {approvedPayments.length} approved transactions ready for accounting export.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <Download className="h-4 w-4" />
              <span>Download Revenue CSV</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#111b2e] overflow-hidden">
            <div className="border-b border-slate-800 px-4 py-3">
              <h3 className="text-sm font-extrabold text-white">Immutable Admin Audit Log</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-900/80 text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-3 py-2.5">Action</th>
                    <th className="px-3 py-2.5">Target User</th>
                    <th className="px-3 py-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono text-slate-400 whitespace-nowrap tabular-nums">
                        {formatDateTime(log.created_at)}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-indigo-300 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-200 whitespace-nowrap">
                        @
                        {log.target_username ||
                          (typeof log.details?.username === 'string' && log.details.username) ||
                          log.target_user_id?.slice(0, 8) ||
                          '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 max-w-md truncate">
                        {log.details && typeof log.details === 'object'
                          ? Object.entries(log.details)
                              .filter(([, v]) => v !== '' && v !== null && v !== undefined)
                              .map(([k, v]) =>
                                k === 'amount' && log.details.currency
                                  ? formatMoney(Number(v), String(log.details.currency))
                                  : `${k}: ${String(v)}`,
                              )
                              .join(' · ')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                  {auditLogs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                        No audit events recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
