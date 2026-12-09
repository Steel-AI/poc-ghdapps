import { useMemo, useState } from 'react';
import { useHub } from '../lib/context';
import { href } from '../lib/route';
import { threads as buildThreads, changes as buildChanges, connections as buildConnections, health as buildHealth, type Change, type Connection } from '../lib/brain';
import { askHubBrain } from '../lib/ask';
import { fmtDate, plural, todayIso } from '../lib/format';
import { River } from '../components/River';
import { Avatar } from '../components/Avatar';

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

function greeting(h: number) { return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

const CHANGE_LABEL: Record<Change['kind'], string> = { opened: 'new tasks', closed: 'closed', insight: 'insights', update: 'project updates', met: 'new people' };

export function Brief() {
  const { data, me, person, go } = useHub();
  const [ask, setAsk] = useState('');
  const [allThreads, setAllThreads] = useState(false);
  const [changeKind, setChangeKind] = useState<Change['kind'] | 'all'>('all');
  const now = useMemo(() => new Date(), []);

  const model = useMemo(() => {
    if (!data) return null;
    const ts = buildThreads(data, now);
    const today = todayIso();
    const mine = data.tasks.filter((t) => t.status === 'open' && (!t.ownerPersonId || t.ownerPersonId === me?.id));
    const overdue = mine.filter((t) => t.due && t.due < today).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''));
    const soon = mine.filter((t) => t.due && t.due >= today && t.due <= todayIso(7)).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''));
    const owed = new Map<string, number>();
    data.commitments.filter((c) => c.status === 'open' && c.direction === 'i owe them' && c.personId).forEach((c) => owed.set(c.personId!, (owed.get(c.personId!) ?? 0) + 1));
    const waiting = [...owed.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    return { ts, overdue, soon, waiting, ch: buildChanges(data, 7, now), cons: buildConnections(data), hl: buildHealth(data, ts, now) };
  }, [data, me, now]);

  if (!data || !model) return null;
  const { ts, overdue, soon, waiting, ch, cons, hl } = model;
  const live = ts.filter((t) => !t.quiet);
  const hottest = live[0]?.project;
  const topWaiter = waiting[0] ? person(waiting[0][0]) : undefined;
  const first = me?.name.split(' ')[0];

  const status = [
    overdue.length ? `${plural(overdue.length, 'thing')} overdue` : 'nothing overdue',
    topWaiter ? `${topWaiter.name.split(' ')[0]} is waiting on ${plural(waiting[0][1], 'item')} from you` : null,
    hottest ? `${hottest.name} is your busiest thread` : null,
  ].filter(Boolean).join(' · ');

  const prompts = [
    'Plan my week',
    hottest ? `What's the state of ${hottest.name}, and what's blocking it?` : 'What should I focus on?',
    topWaiter ? `Prep me for my next conversation with ${topWaiter.name}` : 'What can I close?',
  ];
  const shownThreads = allThreads ? ts : ts.slice(0, 9);
  const shownChanges = ch.items.filter((c) => changeKind === 'all' || c.kind === changeKind).slice(0, 7);

  return (
    <div className="brief">
      <header className="brief-head">
        <div className="brief-date">{WEEKDAY.format(now)}</div>
        <h3 className="brief-title">{greeting(now.getHours())}{first ? `, ${first}` : ''}.</h3>
        <p className="brief-status">{status}.</p>
        <form className="ask" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) askHubBrain(ask.trim()); }}>
          <span className="ask-mark" aria-hidden="true" />
          <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask Hub Brain anything about your work…" aria-label="Ask Hub Brain" autoComplete="off" />
          <button className="btn primary" type="submit" disabled={!ask.trim()}>Ask</button>
        </form>
        <div className="ask-prompts">{prompts.map((p) => <button key={p} className="prompt-chip" onClick={() => askHubBrain(p)}>{p}</button>)}</div>
      </header>

      <section className="health" aria-label="Brain health">
        {hl.map((h) => (
          <a key={h.key} className={`health-tile tone-${h.tone}`} href={h.to}>
            <span className="h-label">{h.label}</span>
            <span className="h-value">{h.value}</span>
            <span className="h-sub">{h.sub}</span>
          </a>
        ))}
      </section>

      <div className="brief-grid">
        <div className="brief-main">
          <section className="panel">
            <div className="panel-head">
              <h4>Threads</h4>
              <span className="panel-sub">Momentum over 12 weeks: meetings, tasks, closures and updates. Hottest at the top.</span>
            </div>
            <River items={shownThreads} now={now} />
            {ts.length > 9 ? <button className="more-btn" onClick={() => setAllThreads(!allThreads)}>{allThreads ? 'Show fewer' : `Show all ${ts.length} threads`}</button> : null}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h4>This week</h4>
              <span className="panel-sub">What changed in the last 7 days</span>
            </div>
            <div className="change-strip" role="group" aria-label="Filter changes">
              <button aria-pressed={changeKind === 'all'} onClick={() => setChangeKind('all')}><b>{ch.items.length}</b> all</button>
              {(Object.keys(CHANGE_LABEL) as Change['kind'][]).map((k) => (
                <button key={k} aria-pressed={changeKind === k} onClick={() => setChangeKind(k)} disabled={!ch.counts[k]}><b>{ch.counts[k]}</b> {CHANGE_LABEL[k]}</button>
              ))}
            </div>
            {shownChanges.length ? (
              <ol className="changes">
                {shownChanges.map((c, i) => (
                  <li key={i} className={`chg chg-${c.kind}`}>
                    <i aria-hidden="true" />
                    {c.to ? <a href={href(c.to)}>{c.text}</a> : <span>{c.text}</span>}
                    <time>{fmtDate(c.when, false)}</time>
                  </li>
                ))}
              </ol>
            ) : <div className="note">A quiet week.</div>}
          </section>
        </div>

        <aside className="brief-side">
          <section className="panel now">
            <div className="panel-head"><h4>Now</h4><a className="panel-link" href={href({ view: 'tasks' })}>All tasks</a></div>
            {overdue.length + soon.length ? (
              <ul className="now-list">
                {[...overdue.slice(0, 4), ...soon.slice(0, 3)].map((t) => (
                  <li key={t.id}>
                    <span className={`due-dot ${t.due! < todayIso() ? 'late' : ''}`} aria-hidden="true" />
                    <a href={href({ view: 'tasks' })} onClick={(e) => { e.preventDefault(); go({ view: t.projectId ? 'project' : 'tasks', id: t.projectId, tab: t.projectId ? 'tasks' : undefined }); }}>{t.text}</a>
                    <time className={t.due! < todayIso() ? 'late' : ''}>{fmtDate(t.due, false)}</time>
                  </li>
                ))}
              </ul>
            ) : <div className="note">Nothing due this week.</div>}
            {waiting.length ? (
              <div className="waiting">
                <div className="mini-h">Waiting on you</div>
                {waiting.map(([pid, n]) => {
                  const p = person(pid); if (!p) return null;
                  return <a key={pid} className="waiter" href={href({ view: 'person', id: pid })}><Avatar name={p.name} entraId={p.entraId} size="sm" /><span>{p.name}</span><b>{n}</b></a>;
                })}
              </div>
            ) : null}
          </section>

          <section className="panel">
            <div className="panel-head"><h4>Connections you might have missed</h4></div>
            {cons.length ? <ul className="cons">{cons.map((c, i) => <ConnectionItem key={i} c={c} />)}</ul> : <div className="note">Nothing new linked up this week.</div>}
          </section>
        </aside>
      </div>
    </div>
  );
}

function ConnectionItem({ c }: { c: Connection }) {
  let body, prompt: string;
  if (c.kind === 'person-project') {
    body = <><a href={href({ view: 'person', id: c.person.id })}>{c.person.name}</a> has been in <b>{c.meetings}</b> meetings about <a href={href({ view: 'project', id: c.project.id })}>{c.project.name}</a> but has no role, task or commitment on it.</>;
    prompt = `What role does ${c.person.name} play in ${c.project.name}, based on our meetings? Should they own anything?`;
  } else if (c.kind === 'project-project') {
    body = <><a href={href({ view: 'project', id: c.a.id })}>{c.a.name}</a> and <a href={href({ view: 'project', id: c.b.id })}>{c.b.name}</a> share themes ({c.themes.join(', ')}) but have never come up in the same meeting.</>;
    prompt = `Compare ${c.a.name} and ${c.b.name}. Where do they overlap, and should they be connected?`;
  } else {
    const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);
    body = <>An open question may already be answered. <span className="con-q">“{clip(c.question.text, 140)}”</span> <span className="con-a">Insight, {fmtDate(c.insight.sourceDate, false)}: “{clip(c.insight.text, 140)}”</span></>;
    prompt = `Does this insight answer this open question? Question: "${c.question.text}". Insight: "${c.insight.text}"`;
  }
  return (
    <li className={`con con-${c.kind}`}>
      <span className="con-kind" aria-hidden="true">{c.kind === 'person-project' ? 'person' : c.kind === 'project-project' ? 'overlap' : 'answer?'}</span>
      <p>{body}</p>
      <button className="ghost-btn ask-btn" onClick={() => askHubBrain(prompt)}>Ask Hub Brain</button>
    </li>
  );
}
