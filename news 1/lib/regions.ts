/** 서남부권 출입 지역 (설계서 6.2). 가입 때 고르고 보도자료 목록의 기본 필터로 쓴다. */
export const REGIONS = ["전남(광역)", "목포", "무안", "신안", "영암", "해남", "강진", "장흥", "진도", "완도", "함평", "영광"] as const;
export type Region = (typeof REGIONS)[number];
