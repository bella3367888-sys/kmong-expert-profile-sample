"use client";
import { useRef, useState } from "react";

const ACCEPT = ".hwp,.hwpx,.pdf,.docx,.jpg,.jpeg,.png,.gif";

export default function DropZone({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => list && onChange([...files, ...Array.from(list)]);
  return (
    <div>
      <div
        className={`drop${over ? " over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
      >
        <p style={{ margin: "0 0 8px" }}>보도자료 파일(한글·PDF·워드)과 사진을 여기에 끌어다 놓으세요</p>
        <button type="button" onClick={() => input.current?.click()}>파일 고르기</button>
        <input ref={input} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </div>
      {files.length > 0 && (
        <ul className="small" style={{ paddingLeft: 18 }}>
          {files.map((f, i) => (
            <li key={i}>
              {f.name}{" "}
              <button type="button" className="small" onClick={() => onChange(files.filter((_, j) => j !== i))}>빼기</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
