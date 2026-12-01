import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { api } from '../api';
import { CatchFlow, Different, Net, NewForYou, Reef, Years } from '../components/HomeParts';
import { useOnItsWay } from '../components/Nav';
import { ProfileButton } from '../components/Profile';
import { TogetherRow } from '../components/Together';
import { Empty, Spinner } from '../components/ui';
import { t } from '../i18n';

export function Home() {
  // The server gives the Home it kept at once; while it builds a newer one, ask again shortly.
  const home = useQuery({ queryKey: ['home'], queryFn: api.home, staleTime: 60_000, refetchInterval: (q) => (q.state.data?.stale ? 1500 : false) });
  const onItsWay = useOnItsWay();
  if (home.isLoading) return <Spinner />;
  if (!home.data) return <Empty>{t("Couldn't load your music")}</Empty>;
  const { greeting, rows } = home.data;
  const by = Object.fromEntries(rows.map((r) => [r.id, r])) as Partial<Record<string, (typeof rows)[number]>>;
  return (
    <div className="page">
      <div className="home-head">
        <h1 className="hello">{greeting}</h1>
        <div className="home-head__end">
          <div className="mobile-only">
            <Link className="icon-btn icon-btn--count" to="/getting" aria-label={t('On its way')}>
              <Activity size={22} />
              {onItsWay > 0 && <span className="nav__count">{onItsWay}</span>}
            </Link>
          </div>
          <ProfileButton />
        </div>
      </div>
      <TogetherRow />
      {/* Today's catch, what you come back to, what's new, your artists, your years, something different. */}
      {by.catch?.kind === 'mixes' && <CatchFlow title={by.catch.title} mixes={by.catch.items} />}
      {by.net?.kind === 'net' && <Net title={by.net.title} items={by.net.items} />}
      <NewForYou title={t('New for you')} newest={by.newest?.kind === 'albums' ? by.newest.items : []} discover={by.discover?.kind === 'world' ? by.discover.items : []} />
      {by.reef?.kind === 'reef' && <Reef title={by.reef.title} artists={by.reef.items} />}
      {by.top?.kind === 'mixes' && <Years title={by.top.title} years={by.top.items} />}
      {by.random?.kind === 'albums' && <Different title={by.random.title} albums={by.random.items} />}
      {!rows.length && <Empty>{t('Your library is empty')}</Empty>}
    </div>
  );
}
