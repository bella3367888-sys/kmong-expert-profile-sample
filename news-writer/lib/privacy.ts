const RRN = /\b\d{6}-[1-4]\d{6}\b/g;
// 휴대폰(010 등)·지역번호(02, 061 등)·대표번호(1588 등) / 구분자: - . ) 공백
const PHONE = /(?<!\d)(?:0\d{1,2}[-.)\s]?\d{3,4}[-.\s]\d{4}|1(?:5|6|8)\d{2}-\d{4})(?!\d)/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export function maskPII(text: string): string {
  return text.replace(RRN, "[주민번호]").replace(PHONE, "[전화번호]").replace(EMAIL, "[이메일]");
}
