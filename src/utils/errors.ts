export class AppError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code = "APP_ERROR", status = 400) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

export function toSafeErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message.replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]");
  }
  return "Unexpected error";
}

export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}
