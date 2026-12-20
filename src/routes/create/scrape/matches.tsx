import { Temporal } from '@js-temporal/polyfill';
import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../../../app';
import type { Match, PlayerOnTeam } from '../../../lib/click-tt-scraper';
import { weekdayLabel } from '../../../lib/temporal-utils';
import type { AppLocale } from '../../../locales';
import { pageLayout } from '../../layouts/main';

export interface ScrapeMatchRow extends Match {
  opponentTeamtable: string;
  /** Picked now, the match's Postponement would start with its Planning Window ended. */
  planningWindowEnded: boolean;
}

export interface ScrapeMatchesPageProps extends ViewContext {
  title?: string;
  matches: readonly ScrapeMatchRow[];
  players: readonly PlayerOnTeam[];
  leagueName: string;
  groupName: string;
  teamName: string;
  teamtable: string;
  championship: string;
  group: string;
}

/** The match's weekday in the UI's own labels (click-tt sends its own, e.g. "Sat."); the scraper guarantees `dd.mm.yyyy`. */
function weekdayOf(match: Match, locale: AppLocale): string {
  return weekdayLabel(Temporal.PlainDate.from(match.date.split('.').reverse().join('-')), locale);
}

export function ScrapeMatchesPage(props: ScrapeMatchesPageProps): JSX.Element {
  const content = (
    <div id="create-section" class="padding small-round surface-variant">
      <p>
        <strong>{props.teamName}</strong>
        {' — '}
        {props.groupName}
        {' — '}
        {props.leagueName}
      </p>

      {props.matches.length === 0 ? (
        <p>{props.t('scrape_no_matches')}</p>
      ) : (
        <table class="border match-picker">
          <thead>
            <tr>
              <th scope="col">{props.t('scrape_match_date')}</th>
              <th scope="col">{props.t('scrape_match_time')}</th>
              <th scope="col">{props.t('scrape_match_home')}</th>
              <th scope="col">{props.t('scrape_match_guest')}</th>
              <th scope="col">
                <span class="visually-hidden">{props.t('scrape_match_note')}</span>
              </th>
              <th scope="col">
                <span class="visually-hidden">{props.t('scrape_match_actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {props.matches.map((m, index) => (
              <tr>
                <td class="match-picker__date">
                  {weekdayOf(m, props.locale)} {m.date}
                </td>
                <td
                  class={
                    m.time === undefined
                      ? 'match-picker__time match-picker__time--unset'
                      : 'match-picker__time'
                  }
                >
                  {m.time ?? <span class="visually-hidden">{props.t('time_not_set')}</span>}
                  {m.postponed === true && (
                    <>
                      {' '}
                      <span class="chip">{props.t('scrape_match_postponed')}</span>
                    </>
                  )}
                </td>
                <td class="match-picker__home">{m.homeTeam}</td>
                <td class="match-picker__guest">{m.guestTeam}</td>
                <td class="match-picker__note">
                  {m.planningWindowEnded && (
                    // Focusable so keyboard users reveal the tooltip too (the vote tooltips' pattern).
                    <span
                      class="chip match-picker__warning"
                      tabindex={0}
                      aria-describedby={`match-note-${String(index)}`}
                    >
                      {props.t('scrape_match_window_ended')}
                      <span class="tooltip" role="tooltip" id={`match-note-${String(index)}`}>
                        {props.t('scrape_match_window_ended_tooltip')}
                      </span>
                    </span>
                  )}
                </td>
                <td class="match-picker__action">
                  <form method="post" action="/create/scrape/match">
                    <input type="hidden" name="date" value={m.date} />
                    {m.time !== undefined && <input type="hidden" name="time" value={m.time} />}
                    <input type="hidden" name="homeTeam" value={m.homeTeam} />
                    <input type="hidden" name="guestTeam" value={m.guestTeam} />
                    <input type="hidden" name="groupName" value={props.groupName} />
                    <input type="hidden" name="leagueName" value={props.leagueName} />
                    <input type="hidden" name="championship" value={props.championship} />
                    <input type="hidden" name="group" value={props.group} />
                    <input type="hidden" name="teamName" value={props.teamName} />
                    <input type="hidden" name="teamtable" value={props.teamtable} />
                    <input type="hidden" name="opponentTeamtable" value={m.opponentTeamtable} />
                    {props.players.map((player) => (
                      <input type="hidden" name="playerName" value={player.name} />
                    ))}
                    <button
                      type="submit"
                      class="small"
                      aria-describedby={
                        m.planningWindowEnded ? `match-note-${String(index)}` : undefined
                      }
                    >
                      {props.t('scrape_select')}
                      <span class="visually-hidden">
                        {' '}
                        {m.homeTeam} – {m.guestTeam}, {weekdayOf(m, props.locale)} {m.date}
                      </span>
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div class="right-align">
        <a
          href={`/create/scrape/teams?championship=${encodeURIComponent(props.championship)}&group=${encodeURIComponent(props.group)}&groupName=${encodeURIComponent(props.groupName)}&leagueName=${encodeURIComponent(props.leagueName)}`}
        >
          {props.t('scrape_back')}
        </a>
      </div>
    </div>
  );

  return pageLayout(props, content, props.title ?? props.t('scrape_choose_match'));
}
