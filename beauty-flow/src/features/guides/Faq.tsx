import React from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { PlanType, PLAN_LIMITS, DURATION_PRICES, DURATION_DISCOUNTS } from '../subscription/types';
import { formatPrice } from '../../utils/currency';
import { CONTACT_EMAIL, container } from '../marketing/components/site';

type Item = { q: string; a: string };

/** Pre-signup FAQ (guides namespace), native <details> disclosure, same look as the pricing FAQ. Prices and limits come from the real plan tables. */
const Faq: React.FC<{ className?: string }> = ({ className }) => {
  const { t } = useTranslation('guides');
  const free = PLAN_LIMITS[PlanType.FREE];
  const raw: unknown = t('faq.items', {
    returnObjects: true,
    freeAppointments: free.appointments,
    freeClients: free.clients,
    freeServices: free.services,
    starter: formatPrice(DURATION_PRICES[PlanType.STARTER]?.monthly ?? 0, 'DZD'),
    pro: formatPrice(DURATION_PRICES[PlanType.PRO]?.monthly ?? 0, 'DZD'),
    discount: DURATION_DISCOUNTS.yearly,
    email: CONTACT_EMAIL,
  });
  const items = Array.isArray(raw) ? (raw as Item[]) : [];
  if (!items.length) return null;

  return (
    <section className={clsx('border-t border-gray-200 py-20 sm:py-24 dark:border-gray-800', className)}>
      <div className={clsx(container, 'grid gap-10 lg:grid-cols-12')}>
        <div className="lg:col-span-4">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em]">{t('faq.title')}</h2>
          <p className="mt-4 text-gray-600 dark:text-gray-300">
            {t('ui.faqMore')}{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-orange-600 hover:text-orange-700 dark:text-orange-400">{CONTACT_EMAIL}</a>
          </p>
        </div>
        <div className="lg:col-span-8 divide-y divide-gray-200 border-y border-gray-200 dark:divide-gray-800 dark:border-gray-800">
          {items.map((it, i) => (
            <details key={it.q} className="group" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-base font-semibold text-gray-900 dark:text-gray-50 [&::-webkit-details-marker]:hidden">
                {it.q}
                <ChevronDownIcon className="size-5 shrink-0 text-gray-400 transition-transform duration-150 ease-out group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="pb-5 pe-8 leading-relaxed text-gray-600 dark:text-gray-300">{it.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Faq;
