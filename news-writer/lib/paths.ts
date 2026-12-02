import path from "node:path";

export function dataDir(): string {
  return process.env.NW_DATA_DIR ?? path.join(process.cwd(), "data");
}
