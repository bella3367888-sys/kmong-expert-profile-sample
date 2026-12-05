// 사용법: npm run import-pc -- <PC판 data 폴더 경로>
// 서버의 운영자(첫 가입자) 계정으로 PC판 기사와 문체 예시를 옮긴다.
import { getDb } from "../lib/db";
import { importPc } from "../lib/importPc";

const dir = process.argv[2];
if (!dir) {
  console.error("PC판 data 폴더 경로를 적어 주세요. 예: npm run import-pc -- ./old-data");
  process.exit(1);
}
const admin = getDb().prepare("SELECT id, email FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1").get() as { id: string; email: string } | undefined;
if (!admin) {
  console.error("운영자 계정이 없습니다. 먼저 서비스에 가입해 주세요.");
  process.exit(1);
}
const r = importPc(dir, admin.id);
console.log(`옮김 완료: 기사 ${r.articles}건, 문체 예시 ${r.styleSamples}편 → ${admin.email}`);
