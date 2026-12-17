import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';

// W1-C: the three anonymous guardian-link routes (consent resend, withdrawal request, reinstatement request) answer
// before any lookup, write or send happens, so the response, and the time it takes, cannot depend on whether the email
// belongs to nobody, an adult, or a minor in any consent state.
//
// The task runs on the next turn of the event loop, after the controller has returned. A failure is logged (the label
// only: never an email address or an id) and sent to Sentry; it is never thrown, so there is no unhandled rejection.
// A synchronous throw from the task is caught the same way.
const logger = new Logger('GuardianBackground');

export function runInBackground(label: string, task: () => Promise<unknown>): void {
  setImmediate(() => {
    Promise.resolve()
      .then(task)
      .catch((err: unknown) => {
        logger.error(`Background task "${label}" failed: ${(err as Error)?.message ?? String(err)}`);
        Sentry.captureException(err, { tags: { guardian_background_task: label } });
      });
  });
}
