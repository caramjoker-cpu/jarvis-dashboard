'use strict';
const tournaments = {
  all: 'Toutes',
  liga: 'Liga Portugal',
  portugal: 'Coupe du Portugal',
  league: 'Coupe de la Ligue',
  europe: 'Europe',
};
let activeCup = 'all';
let expandedMatches = {};
function competitionType(title) {
  const name = String(title)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/taca d[ea] liga|allianz cup|league cup|coupe de la ligue/.test(name)) return 'league';
  if (/taca de portugal|portuguese cup|coupe du portugal/.test(name)) return 'portugal';
  if (/champions league|europa league|conference league|uefa|ligue des champions/.test(name)) return 'europe';
  if (/primeira liga|liga portugal/.test(name)) return 'liga';
}
function cupTitle(type, name) {
  if (type !== 'europe') return tournaments[type];
  const label = /champions/i.test(name)
    ? 'Ligue des champions'
    : /conference/i.test(name)
      ? 'Ligue Conférence'
      : /europa/i.test(name)
        ? 'Ligue Europa'
        : name;
  return label + (/qualifying/i.test(name) ? ' · Qualifications' : '');
}
function espnSchedule(data) {
  if (String(data?.team?.id) !== '1929' || !Array.isArray(data.events)) throw Error('ESPN');
  return data.events.flatMap((event) => {
    const name = event.league?.name || event.season?.displayName;
    const type = competitionType(name);
    const game = event.competitions?.[0],
      status = game?.status?.type;
    const side = (key) => game?.competitors?.find((c) => c.homeAway === key);
    const home = side('home'),
      away = side('away');
    if (
      !type ||
      !home ||
      !away ||
      ![home, away].some((c) => String(c.team?.id) === '1929') ||
      !status ||
      /cancel|postpon|abandon/i.test(status.name)
    )
      return [];
    const round = event.seasonType?.name || '';
    const stage =
      {
        Quarterfinals: 'Quarts de finale',
        Semifinals: 'Demi-finales',
        Final: 'Finale',
        'League Phase': 'Phase de ligue',
        'Round of 16': 'Huitièmes de finale',
      }[round] ||
      round.match(/^(\d+)(?:st|nd|rd|th) Round$/)?.[1]?.concat('ᵉ tour') ||
      '';
    return [
      {
        type,
        competition: cupTitle(type, name),
        utcDate: event.date,
        stage,
        status: status.completed
          ? 'FINISHED'
          : status.state === 'in'
            ? 'LIVE'
            : event.timeValid === false
              ? 'SCHEDULED'
              : 'TIMED',
        home: home.team.displayName,
        away: away.team.displayName,
        homeScore: home.score?.value,
        awayScore: away.score?.value,
        penalties:
          status.name === 'STATUS_FINAL_PEN'
            ? home.winner
              ? home.team.displayName
              : away.winner
                ? away.team.displayName
                : ''
            : '',
        venue: game.venue?.fullName,
      },
    ];
  });
}
function leagueSchedule(data) {
  if (!Array.isArray(data?.events)) throw Error('Taça da Liga');
  return data.events
    .filter(
      (m) =>
        String(m.idLeague) === '4509' &&
        [m.idHomeTeam, m.idAwayTeam].map(String).includes('134108') &&
        !/postpon|cancel|PST|CANC|ABD/i.test(m.strStatus),
    )
    .map((m) => {
      const done = ['FT', 'AET', 'PEN', 'Match Finished'].includes(m.strStatus);
      const score = (s) => (/^\d+$/.test(String(s)) ? Number(s) : null);
      const stamp = m.strTimestamp || m.dateEvent + 'T' + (m.strTime || '12:00:00');
      return {
        type: 'league',
        competition: tournaments.league,
        utcDate: /Z$|[+-]\d\d:\d\d$/.test(stamp) ? stamp : stamp + 'Z',
        status: done
          ? 'FINISHED'
          : !m.strTime || m.strPostponed === 'yes'
            ? 'SCHEDULED'
            : /^(1H|HT|2H|ET)$/.test(m.strStatus)
              ? 'LIVE'
              : 'TIMED',
        home: m.strHomeTeam,
        away: m.strAwayTeam,
        homeScore: score(m.intHomeScore),
        awayScore: score(m.intAwayScore),
      };
    });
}
// Chaque flux a sa propre copie de secours. Un incident sur un fournisseur
// ne doit ni supprimer le classement, ni masquer une coupe encore disponible.
async function getFootball(signal) {
  const today = new Date(),
    year = today.getFullYear() - (today.getMonth() < 6 ? 1 : 0);
  const espn = 'https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/1929/schedule';
  const sources = [
    ['relay', BENFICA_ENDPOINT, 'Classement'],
    ['past', espn, 'Résultats ESPN'],
    ['next', espn + '?fixture=true', 'Calendrier ESPN'],
    [
      'league',
      'https://www.thesportsdb.com/api/v1/json/123/eventsseason.php?id=4509&s=' + year + '-' + (year + 1),
      'Coupe de la Ligue',
    ],
  ];
  const previous = football.data?.sources || {};
  const missing = [];
  let available = 0;
  const results = await Promise.all(
    sources.map(async ([key, url, label]) => {
      try {
        let data;
        try {
          data = await requestJSON(url, signal);
        } catch {
          if (key !== 'relay') throw Error('Indisponible');
        }
        if (key === 'relay' && (!validFootball(data) || !data.standings.length)) {
          try {
            const table = await requestJSON(
              'https://site.api.espn.com/apis/v2/sports/soccer/por.1/standings',
              signal,
            );
            const entries = table.children?.[0]?.standings?.entries;
            if (!Array.isArray(entries) || !entries.length) throw Error('Classement indisponible');
            const standings = entries.map((e) => {
              const stat = (key) => e.stats.find((s) => s.name === key)?.value;
              return {
                team: e.team.displayName,
                position: stat('rank'),
                played: stat('gamesPlayed'),
                points: stat('points'),
              };
            });
            data = { ...(validFootball(data) ? data : { nextMatches: [], lastMatches: [] }), standings };
          } catch (error) {
            if (!validFootball(data) || !(data.lastMatches.length || data.nextMatches.length)) throw error;
            data.standings = previous.relay?.standings || [];
            missing.push(data.standings.length ? 'Classement en mémoire' : 'Classement indisponible');
          }
        }
        if (key === 'relay') {
          if (!validFootball(data)) throw Error('Liga');
          const games = [...data.lastMatches.map((m) => ({ ...m, status: 'FINISHED' })), ...data.nextMatches];
          const matches = games.map((m) => {
            const type = competitionType(m.competition);
            return { ...m, type, competition: cupTitle(type, m.competition) };
          });
          available++;
          return { matches, standings: data.standings };
        }
        const matches = key === 'league' ? leagueSchedule(data) : espnSchedule(data);
        available++;
        return { matches };
      } catch {
        const saved = previous[key];
        missing.push(label + (saved ? ' en mémoire' : ' indisponible'));
        return saved || null;
      }
    }),
  );
  if (!available) throw Error('Calendriers inaccessibles.');
  const sourcesData = Object.fromEntries(sources.map(([k], i) => [k, results[i]]).filter(([, data]) => data));
  const games = [];
  for (const { matches } of results.filter(Boolean))
    for (const m of matches) {
      if (
        !m.type ||
        !m.home ||
        !m.away ||
        !Number.isFinite(Date.parse(m.utcDate)) ||
        /cancel|postpon/i.test(m.status)
      )
        continue;
      // Les libellés des équipes diffèrent. Benfica ne joue qu’une fois
      // dans une même compétition sur deux jours, même si l’horaire change.
      const i = games.findIndex(
        (g) => g.type === m.type && Math.abs(Date.parse(g.utcDate) - Date.parse(m.utcDate)) < 48 * 3600000,
      );
      if (i < 0) games.push(m);
      else if (
        games[i].status !== 'FINISHED' &&
        (m.status !== 'SCHEDULED' || games[i].status === 'SCHEDULED')
      )
        games[i] = m;
    }
  return {
    sources: sourcesData,
    missing,
    standings: results[0]?.standings || [],
    lastMatches: games.filter((m) => m.status === 'FINISHED'),
    nextMatches: games.filter((m) => m.status !== 'FINISHED'),
  };
}
function matchList(past = false, filter = 'all') {
  return (football.data?.[past ? 'lastMatches' : 'nextMatches'] || [])
    .filter(
      (m) =>
        (filter === 'all' || filter === m.type) && (past || Date.parse(m.utcDate) > Date.now() - 3 * 3600000),
    )
    .sort((a, b) => (past ? -1 : 1) * (Date.parse(a.utcDate) - Date.parse(b.utcDate)));
}
function matchRows(past) {
  const games = matchList(past, activeCup);
  const rows = games
    .slice(0, expandedMatches[past] ? games.length : 5)
    .map((m) => {
      const scored =
        (past || m.status === 'LIVE') && Number.isInteger(m.homeScore) && Number.isInteger(m.awayScore);
      return `<div class="game" data-kind="${m.type}">
  <div class="gameInfo"><span>${esc(m.competition)}${m.stage ? ' · ' + esc(m.stage) : ''}</span><time>${esc(matchTime(m))}</time></div>
  <div class="teams"><strong>${esc(team(m.home))}</strong><b>${scored ? m.homeScore + ' – ' + m.awayScore : '–'}</b><strong>${esc(team(m.away))}</strong></div>
  ${m.penalties ? '<small>' + esc(team(m.penalties)) + ' aux tirs au but</small>' : ''}</div>`;
    })
    .join('');
  const more =
    games.length > 5
      ? `<button class="btn" data-action="more-games" data-past="${past}">${expandedMatches[past] ? 'Réduire' : 'Voir les ' + games.length + ' matchs'}</button>`
      : '';
  return (
    rows + more ||
    `<p class="soft">${football.loading ? 'Chargement…' : past ? 'Aucun résultat disponible.' : 'Aucune rencontre annoncée pour le moment.'}</p>`
  );
}
function stadium() {
  const lamps = Array.from(
    { length: 31 },
    (_, i) => `<circle cx="${5 * i + 6}" cy="${71 - 18 * Math.sin((i * Math.PI) / 26)}" r=".9"/>`,
  ).join('');
  return `<svg viewBox="0 0 160 110" aria-hidden="true">
    <defs>
      <linearGradient id="stands" x2="0" y2="1">
        <stop stop-color="#f77589" stop-opacity=".85"/><stop offset="1" stop-color="#8d294e" stop-opacity="0"/>
      </linearGradient>
      <pattern id="seats" width="6" height="4" patternUnits="userSpaceOnUse" patternTransform="skewY(-7)">
        <path stroke="#ffaebe" stroke-width="1" opacity=".6" d="M1 0h3"/>
      </pattern>
      <radialGradient id="lights"><stop stop-color="#ff93ac" stop-opacity=".55"/><stop offset="1" stop-color="#ff93ac" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="93" cy="50" rx="70" ry="50" fill="url(#lights)"/>
    <path d="M0 72 Q75 19 168 73 L170 90 Q68 72 0 88Z" fill="url(#stands)" opacity=".8"/>
    <path d="M12 69 Q70 31 171 72 L160 81 Q67 53 12 82Z" fill="#341f39"/>
    <path d="M0 76 Q64 43 165 73 V110 H0Z" fill="url(#seats)"/>
    <g fill="none" stroke="#ff8fa9">
      <path d="M0 72 Q75 18 174 76 M6 75 Q78 41 164 72 M3 89 Q78 55 168 81 M0 103 Q78 63 167 91" opacity=".67"/>
      <path d="M27 58 Q56 -15 116 49 M28 59 Q58 -9 114 49 M125 56 Q141 18 180 24" stroke-width="1.5"/>
      <path d="M35 42 V58 M43 32 V54 M51 25 V51 M60 20 V49 M70 18 V47 M80 20 V47 M90 26 V48 M100 33 V48 M110 43 V50" opacity=".65" stroke-width=".65"/>
    </g>
    <g fill="#ffcbd0">${lamps}</g>
    <path d="M0 104 Q99 73 160 94 V110 H0Z" fill="#1e1a2a"/>
  </svg>`;
}
function benficaPage() {
  const standings = football.data?.standings || [];
  const missing = football.data?.missing || [];
  const table = standings.length
    ? `<table><thead><tr><th>Rang</th><th>Club</th><th>MJ</th><th>Pts</th></tr></thead><tbody>${standings.map((r) => `<tr class="${/benfica/i.test(r.team) ? 'club' : ''}"><td>${esc(r.position)}</td><td>${esc(r.team)}</td><td>${esc(r.played)}</td><td>${esc(r.points)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="soft">Classement indisponible.</p>';
  const next = matchList(false, activeCup)[0];
  const last = matchList(true, activeCup)[0];
  const item = next || last;
  const focus = item
    ? `<div class="cupFeature"><div><small>${next ? 'Prochain match' : 'Dernier résultat'} · ${esc(item.competition)}</small>
 <h2>${esc(team(item.home))} ${!next && Number.isInteger(item.homeScore) && Number.isInteger(item.awayScore) ? item.homeScore + ' – ' + item.awayScore : '–'} ${esc(team(item.away))}</h2>
 <span>${esc(matchTime(item))}${item.venue ? ' · ' + esc(item.venue) : ''}</span></div>${stadium()}</div>`
    : '';
  return (
    `<section class="card clubDashboard"><div class="cupTabs" role="group" aria-label="Compétitions">${Object.entries(
      tournaments,
    )
      .map(
        ([id, title]) =>
          `<button class="btn" data-cup="${id}" aria-pressed="${id === activeCup}">${title}</button>`,
      )
      .join('')}</div>
 ${focus}
 <div class="clubFooter"><span class="sub">${esc(freshness(football))} · Heure locale · ESPN, TheSportsDB et football-data.org</span>${tool('refresh-benfica', 'refresh-cw', 'Actualiser les matchs')}<a class="tool" aria-label="Site officiel de Benfica" href="https://www.slbenfica.pt/" target="_blank" rel="noopener noreferrer">${icon('external-link', 18)}</a></div>
 ${missing.length ? '<div class="alert">' + esc(missing.join(' · ')) + '</div>' : ''}</section>` +
    card('Calendrier', matchRows(false), true, 'fixtures') +
    card('Résultats', matchRows(true), true, 'fixtures') +
    `<section class="card league clubDashboard"><details ${activeCup === 'liga' ? 'open' : ''}><summary>Classement · Liga Portugal</summary>${table}</details></section>`
  );
}
document.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-cup]'),
    more = event.target.closest('[data-action="more-games"]');
  if (!tab && !more) return;
  if (tab) {
    activeCup = tab.dataset.cup;
    expandedMatches = {};
  }
  if (more) expandedMatches[more.dataset.past] = !expandedMatches[more.dataset.past];
  replaceContents('cards', benficaPage());
});
