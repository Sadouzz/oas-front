import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

export const userErrorInterceptor: HttpInterceptorFn = (request, next) =>
  next(request).pipe(catchError((error: unknown) => {
    if (!(error instanceof HttpErrorResponse) || (error.status !== 0 && error.status < 500)) {
      return throwError(() => error);
    }

    const message = error.status === 0
      ? "Connexion au service impossible. Vérifiez votre connexion et réessayez."
      : "Le service est temporairement indisponible. Réessayez ou contactez le support.";
    const response = new HttpErrorResponse({
      status: error.status,
      statusText: error.statusText,
      url: error.url ?? undefined,
      headers: error.headers,
      error: { message, correlationId: error.error?.correlationId },
    });
    Object.assign(response, { message });
    return throwError(() => response);
  }));
