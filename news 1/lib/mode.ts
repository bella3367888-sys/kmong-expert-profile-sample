/**
 * solo: 운영자 혼자 쓰는 테스트 모드 (기본). 추가 가입·사용 한도·요금 화면이 꺼진다.
 * service: 여러 기자가 쓰는 서비스 모드. 서버의 .env에 NW_MODE=service를 넣어 켠다.
 */
export type AppMode = "solo" | "service";

export function appMode(): AppMode {
  return process.env.NW_MODE === "service" ? "service" : "solo";
}

export const isSolo = () => appMode() === "solo";
