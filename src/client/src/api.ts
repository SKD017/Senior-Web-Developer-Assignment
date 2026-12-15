import {
  ApiError,
  type AttendanceRecordView,
  type AttendanceStatus,
  type AuditLogEntry,
  type AuthenticatedUser,
  type ClassSummary,
  type CorrectionRequestView,
  type CorrectionStatus,
  type DecisionAction,
  type DemoAccount,
} from './types.ts';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error?.code || 'REQUEST_FAILED';
    const message = data?.error?.message || `Request failed with status ${res.status}`;
    throw new ApiError(res.status, code, message);
  }
  return data as T;
}

export const api = {
  getDemoAccounts: () =>
    requestJson<{ accounts: DemoAccount[] }>('/api/auth/demo-accounts'),

  login: (email: string, password: string) =>
    requestJson<{ user: AuthenticatedUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () =>
    requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  me: () => requestJson<{ user: AuthenticatedUser }>('/api/auth/me'),

  getClasses: () => requestJson<{ classes: ClassSummary[] }>('/api/classes'),

  getClassAttendance: (classId: string, date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return requestJson<{ records: AttendanceRecordView[] }>(
      `/api/classes/${encodeURIComponent(classId)}/attendance${qs}`
    );
  },

  getCorrections: (status?: CorrectionStatus) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson<{ requests: CorrectionRequestView[] }>(`/api/corrections${qs}`);
  },

  createCorrection: (payload: {
    attendanceRecordId: string;
    proposedStatus: AttendanceStatus;
    reason: string;
  }) =>
    requestJson<{ request: CorrectionRequestView }>('/api/corrections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAuditTrail: (requestId: string) =>
    requestJson<{ request: CorrectionRequestView; auditTrail: AuditLogEntry[] }>(
      `/api/corrections/${encodeURIComponent(requestId)}/audit`
    ),

  decideCorrection: (
    requestId: string,
    payload: { action: DecisionAction; decisionNote?: string }
  ) =>
    requestJson<{ request: CorrectionRequestView; attendanceUpdated: boolean }>(
      `/api/corrections/${encodeURIComponent(requestId)}/decide`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};
