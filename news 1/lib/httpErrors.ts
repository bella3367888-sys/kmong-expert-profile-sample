/** HTTP 상태와 짝지은 오류. lib/errors.ts의 toResponse가 상태 코드로 바꾼다. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "HttpError";
  }
}
export class UnauthorizedError extends HttpError {
  constructor(message = "로그인이 필요해요.") {
    super(401, message);
  }
}
export class ForbiddenError extends HttpError {
  constructor(message = "이 기능을 쓸 권한이 없어요.") {
    super(403, message);
  }
}
export class TooManyError extends HttpError {
  constructor(message = "로그인 시도가 너무 많아요. 15분 뒤에 다시 시도해 주세요.") {
    super(429, message);
  }
}
export class QuotaError extends HttpError {
  constructor(message: string) {
    super(402, message);
  }
}
export class BadRequestError extends HttpError {
  constructor(message: string) {
    super(400, message);
  }
}
export class NotFoundError extends HttpError {
  constructor(message = "찾을 수 없습니다") {
    super(404, message);
  }
}
