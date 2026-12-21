// Blog body renderer: the Markdown subset the admin writes (## h2, ### h3, "- " lists, **bold**, [text](url), paragraphs), as React elements, never as HTML.
import React from 'react';
import { Link } from 'react-router-dom';
import { publicLang, useLocalePath } from '../../utils/locale';

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
const p = 'mt-4 text-[1.0625rem] leading-relaxed text-gray-700 dark:text-gray-300';
const a = 'font-medium text-orange-600 underline underline-offset-2 hover:text-orange-700 dark:text-orange-400';

function inline(text: string, lp: (path: string) => string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    out.push(text.slice(last, m.index));
    const [, bold, label, href] = m;
    const key = m.index;
    if (bold) out.push(<strong key={key} className="font-semibold text-gray-900 dark:text-gray-50">{inline(bold, lp)}</strong>);
    else if (/^https?:\/\//i.test(href)) out.push(<a key={key} href={href} className={a} target="_blank" rel="noopener noreferrer">{label}</a>);
    // Relative link: a public page gets the reader's language prefix
    else if (/^\/(?!\/)/.test(href)) out.push(<Link key={key} to={publicLang(lp(href)) ? lp(href) : href} className={a}>{label}</Link>);
    else out.push(label); // javascript:, data:, //host…: text only
    last = key + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const lp = useLocalePath();
  const blocks: React.ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = () => {
    const k = blocks.length;
    if (para.length) blocks.push(<p key={k} className={p}>{inline(para.join(' '), lp)}</p>);
    if (list.length) blocks.push(<ul key={k} className={`${p} list-disc space-y-1.5 ps-6`}>{list.map((li, i) => <li key={i}>{inline(li, lp)}</li>)}</ul>);
    para = [];
    list = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const h = /^(#{2,3}) (.+)/.exec(line);
    if (!line || h || line.startsWith('- ') !== list.length > 0) flush();
    if (h) blocks.push(h[1] === '##'
      ? <h2 key={blocks.length} className="mt-12 font-display text-2xl sm:text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] first:mt-0">{inline(h[2], lp)}</h2>
      : <h3 key={blocks.length} className="mt-8 text-xl font-semibold leading-snug first:mt-0">{inline(h[2], lp)}</h3>);
    else if (line.startsWith('- ')) list.push(line.slice(2));
    else if (line) para.push(line);
  }
  flush();
  return <>{blocks}</>;
}
