export * from '../../shared/types.ts';

export interface DemoAccount {
  school: string;
  role: 'TEACHER' | 'PRINCIPAL';
  name: string;
  email: string;
  classes: string;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
