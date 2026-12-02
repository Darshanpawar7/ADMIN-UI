import { Router } from '@angular/router';
import { AuthGuard } from './auth-guard.services';

describe('AuthGuard', () => {
  let guard: AuthGuard;
  let navigate: jasmine.Spy;

  beforeEach(() => {
    navigate = jasmine.createSpy('navigate');
    guard = new AuthGuard(
      { navigate } as unknown as Router,
      { getCommonBaseURL: () => '' } as any,
      {} as any,
      {} as any,
    );
    sessionStorage.removeItem('authToken');
  });

  it('allows a route when an auth token is present', () => {
    sessionStorage.setItem('authToken', 'valid-token');

    expect(guard.canActivate({}, {})).toBeTrue();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('redirects to login when no auth token is present', () => {
    expect(guard.canActivate({}, {})).toBeFalse();
    expect(navigate).toHaveBeenCalledWith(['/login'], { replaceUrl: true });
  });
});
