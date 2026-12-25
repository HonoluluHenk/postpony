import type { App } from '../../app';
import { recheckSchedule } from '../captain/recheck-schedule';
import { runCaptainCommand } from '../captain/run-captain-command';
import { opponentCaptain } from './render-opponent';

/** The Opponent Captain's Schedule Check on demand, own side only (ADR-0026). */
export const handleOpponentRefreshPost = (app: App): Promise<Response> =>
  runCaptainCommand(app, opponentCaptain, (_rules, session) =>
    recheckSchedule(app, session, { kind: 'opponent-recheck' }),
  );
