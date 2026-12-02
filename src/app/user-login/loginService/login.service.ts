import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  BehaviorSubject,
  Observable,
  catchError,
  map,
  tap,
  throwError,
} from 'rxjs';
import { ConfigService } from 'src/app/core/services/config/config.service';

@Injectable()
export class loginService {
  _baseURL = this._config.getCommonBaseURL();
  adminUrl = this._config.getAdminBaseUrl();
  _userAuthURL = this._baseURL + 'user/userAuthenticate/';
  redis_session_removal_url = this._baseURL + 'user/userLogout';
  superadmin_auth_url = this._baseURL + 'user/superUserAuthenticate';
  userLogoutPreviousSessionURL =
    this._baseURL + 'user/logOutUserFromConcurrentSession';
  _forgotPasswordURL = this._baseURL + 'user/forgetPassword';
  _validateSecurityQuestionAndAnswerURL =
    this._baseURL + 'user/validateSecurityQuestionAndAnswer';
  _getTransactionIdForChangePasswordURL =
    this._baseURL + 'user/getTransactionIdForChangePassword';
  _authorisedUser = this._baseURL + 'user/getLoginResponse';
  admin_base_path: any;
  newlogin = this._baseURL + 'user/userAuthenticate';
  apiVersionUrl = this.adminUrl + 'version';
  getServiceProviderID_url: any;
  transactionId: any;
  private dologout: any = null;

  // Keys used in storage
  private readonly STORAGE_KEYS = {
    loginData: 'loginData',
    userName: 'userName',
    userID: 'userID',
    fullName: 'fullName',
    privileges: 'previlegeObj',
    key: 'authKey',
  };

  constructor(
    private _httpInterceptor: HttpClient,
    private _config: ConfigService,
  ) {
    this.admin_base_path = this._config.getAdminBaseUrl();
    this.getServiceProviderID_url =
      this.admin_base_path + 'getServiceProviderid';
  }

  logoutUserFromPreviousSession = new BehaviorSubject(this.dologout);
  logoutUserFromPreviousSessions$ =
    this.logoutUserFromPreviousSession.asObservable();
  dologoutUsrFromPreSession(dologout: any) {
    this.dologout = dologout;
    this.logoutUserFromPreviousSession.next(dologout);
  }

  // ---------------------------------------------------------------------
  // Storage helpers
  // (to use sessionStorage instead, replace "localStorage" with
  //  "sessionStorage" in the three methods below)
  // ---------------------------------------------------------------------
  private saveLoginData(data: any): void {
    try {
      localStorage.setItem(this.STORAGE_KEYS.loginData, JSON.stringify(data));
      localStorage.setItem(this.STORAGE_KEYS.userName, data.userName ?? '');
      localStorage.setItem(this.STORAGE_KEYS.userID, String(data.userID ?? ''));
      localStorage.setItem(this.STORAGE_KEYS.fullName, data.fullName ?? '');
      localStorage.setItem(
        this.STORAGE_KEYS.privileges,
        JSON.stringify(data.previlegeObj ?? []),
      );
      if (data.key) {
        localStorage.setItem(this.STORAGE_KEYS.key, data.key);
      }
    } catch (e) {
      console.error('Unable to save login data', e);
    }
  }

  getLoginData(): any | null {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEYS.loginData);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  clearLoginData(): void {
    Object.values(this.STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
  }

  // ---------------------------------------------------------------------
  // Login
  // ---------------------------------------------------------------------
  authenticateUser(
    uname: any,
    pwd: any,
    doLogout: any,
    captchaToken?: string,
  ): Observable<any> {
    const requestBody: any = {
      userName: uname.toLowerCase(),
      password: pwd,
      doLogout: doLogout,
    };

    if (captchaToken) {
      requestBody.captchaToken = captchaToken;
    }

    return this._httpInterceptor
      .post<any>(this.newlogin, requestBody, { withCredentials: true })
      .pipe(
        tap((res) => {
          // Save only on a real, successful login
          if (res?.statusCode === 200 && res?.data?.isAuthenticated) {
            this.saveLoginData(res.data);
          }
        }),
        map(this.extractData),
        catchError(this.handleError),
      );
  }

  public checkAuthorisedUser() {
    return this._httpInterceptor.post(this._authorisedUser, {});
  }

  superAdminAuthenticate(
    uname: string,
    password: any,
    doLogout: any,
    captchaToken?: string,
  ) {
    const requestBody: any = {
      userName: uname.toLowerCase(),
      password: password,
      doLogout: doLogout,
    };

    if (captchaToken) {
      requestBody.captchaToken = captchaToken;
    }

    return this._httpInterceptor
      .post<any>(this.superadmin_auth_url, requestBody, {
        withCredentials: true,
      })
      .pipe(
        tap((res) => {
          if (res?.statusCode === 200 && res?.data?.isAuthenticated) {
            this.saveLoginData(res.data);
          }
        }),
      );
  }

  userLogOutFromPreviousSession(uname: any) {
    return this._httpInterceptor.post(this.userLogoutPreviousSessionURL, {
      userName: uname.toLowerCase(),
    });
  }

  // Logout: also clears the stored login data
  removeTokenFromRedis() {
    return this._httpInterceptor
      .post(this.redis_session_removal_url, {})
      .pipe(tap(() => this.clearLoginData()));
  }

  getSecurityQuestions(uname: any): Observable<any> {
    return this._httpInterceptor.post(this._forgotPasswordURL, {
      userName: uname.toLowerCase(),
    });
  }

  validateSecurityQuestionAndAnswer(ans: any, uname: any): Observable<any> {
    return this._httpInterceptor.post(
      this._validateSecurityQuestionAndAnswerURL,
      { SecurityQuesAns: ans, userName: uname.toLowerCase() },
    );
  }

  getTransactionIdForChangePassword(uname: any): Observable<any> {
    return this._httpInterceptor.post(
      this._getTransactionIdForChangePasswordURL,
      { userName: uname.toLowerCase() },
    );
  }

  getServiceProviderID(providerServiceMapID: any): Observable<any> {
    const url = this.getServiceProviderID_url;
    return this._httpInterceptor.post(url, {
      providerServiceMapID: providerServiceMapID,
    });
  }

  getApiVersionDetails() {
    return this._httpInterceptor.get(this.apiVersionUrl);
  }

  private extractData(res: any) {
    return res;
  }

  public handleError(error: HttpErrorResponse) {
    let errorMessage = 'An error occurred';
    if (error.error instanceof ErrorEvent) {
      // Client-side error
      errorMessage = `Error: ${error.error.message}`;
    } else {
      // Server-side error
      errorMessage = `Error Code: ${error.status}\nMessage: ${error.message}`;
    }
    console.error(errorMessage);
    return throwError(() => errorMessage);
  }
}
