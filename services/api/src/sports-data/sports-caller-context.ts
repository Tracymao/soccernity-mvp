import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { Observable } from 'rxjs';

// Who a sports request is for, carried down to the one place that spends the paid upstream budget
// (SportsDataBudgetService.reserveRequest) without threading a flag through every service method.
//
// SportsCallerContextInterceptor runs on the two sports controllers: it records whether the request has a signed-in
// caller (request.user, set by OptionalJwtAuthGuard) for the whole of that request's handler. A call made outside a
// request (the kickoff sweep, the fixture refresh, the Competition scheduler) has no context and counts as internal.

interface SportsCaller {
  anonymous: boolean;
}

const storage = new AsyncLocalStorage<SportsCaller>();

/** True only inside a request that has no signed-in caller. */
export function isAnonymousSportsCaller(): boolean {
  return storage.getStore()?.anonymous === true;
}

export function runAsSportsCaller<T>(anonymous: boolean, fn: () => T): T {
  return storage.run({ anonymous }, fn);
}

@Injectable()
export class SportsCallerContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<{ user?: unknown }>();
    const anonymous = !request.user;
    return new Observable((subscriber) => runAsSportsCaller(anonymous, () => next.handle().subscribe(subscriber)));
  }
}
