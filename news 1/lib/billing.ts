/** 토스 정기결제 키가 모두 있을 때만 결제를 켠다. (Task 15에서 채운다) */
export function billingEnabled(): boolean {
  return Boolean(process.env.TOSS_CLIENT_KEY && process.env.TOSS_SECRET_KEY);
}

export async function chargeDue(_now: Date): Promise<void> {}
