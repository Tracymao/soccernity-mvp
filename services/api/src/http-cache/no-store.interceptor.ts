import { CallHandler, ExecutionContext, Injectable, NestInterceptor, UseInterceptors, applyDecorators } from '@nestjs/common';
import type { Response } from 'express';
import { Observable } from 'rxjs';

// W1-C: a response that is personal to whoever holds a link token (a child's date of birth, a consent state, a roster
// or tournament request) must never be stored by a browser, a proxy or a CDN. `Cache-Control: no-store` says so.
//
// The header is set BEFORE the handler runs, so it is on every outcome, a thrown rejection included (the exception
// filter writes its body onto a response that already carries it). This is the same approach the request-summary
// controller took by hand; it is now one interceptor with one name, applied with @NoStore() to a route or a whole
// controller.
//
// Pragma and Expires are the old HTTP/1.0 spellings, kept because some intermediaries still read only those.
export const NO_STORE_CACHE_CONTROL = 'no-store, no-cache, must-revalidate, private';

@Injectable()
export class NoStoreInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const res = context.switchToHttp().getResponse<Response>();
    res?.setHeader?.('Cache-Control', NO_STORE_CACHE_CONTROL);
    res?.setHeader?.('Pragma', 'no-cache');
    res?.setHeader?.('Expires', '0');
    return next.handle();
  }
}

// Put it on a handler (a token-keyed GET) or on a controller class (every route returns consent data).
export function NoStore(): MethodDecorator & ClassDecorator {
  return applyDecorators(UseInterceptors(NoStoreInterceptor));
}
