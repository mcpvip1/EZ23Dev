import { MessageCircle, Phone, Send } from 'lucide-react';
import { sanitizeContactUrl } from '../saasLogic';
import type { SupportContacts } from '../types';

export default function ContactAdminButtons({
  contacts,
  compact = false,
}: {
  contacts: SupportContacts;
  compact?: boolean;
}) {
  const links = [
    {
      key: 'phone',
      label: contacts.phone ? `Call ${contacts.phone}` : 'Call Admin',
      href: sanitizeContactUrl(contacts.phone, 'phone'),
      icon: Phone,
      cls: 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700',
    },
    {
      key: 'viber',
      label: 'Viber',
      href: sanitizeContactUrl(contacts.viber, 'viber'),
      icon: MessageCircle,
      cls: 'bg-violet-600/90 hover:bg-violet-500 text-white border-violet-500/60',
    },
    {
      key: 'telegram',
      label: 'Telegram',
      href: sanitizeContactUrl(contacts.telegram, 'telegram'),
      icon: Send,
      cls: 'bg-sky-600/90 hover:bg-sky-500 text-white border-sky-500/60',
    },
    {
      key: 'messenger',
      label: 'Messenger',
      href: sanitizeContactUrl(contacts.messenger, 'messenger'),
      icon: MessageCircle,
      cls: 'bg-blue-600/90 hover:bg-blue-500 text-white border-blue-500/60',
    },
  ].filter((item) => Boolean(item.href));

  if (links.length === 0) {
    return (
      <p className="text-xs text-slate-400">
        Admin contact details can be configured in Admin Dashboard → Settings.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {links.map((item) => {
        const Icon = item.icon;
        return (
          <a
            key={item.key}
            href={item.href!}
            target={item.key === 'phone' ? undefined : '_blank'}
            rel={item.key === 'phone' ? undefined : 'noopener noreferrer'}
            className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold whitespace-nowrap transition-colors ${
              compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm'
            } ${item.cls}`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </a>
        );
      })}
    </div>
  );
}
