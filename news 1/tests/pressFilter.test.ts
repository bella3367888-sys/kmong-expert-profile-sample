import { describe, it, expect } from "vitest";
import { isPressCandidate, matchAgency, attachmentKind } from "@/lib/pressFilter";
import type { Agency } from "@/lib/types";

const agencies: Agency[] = [
  { id: "m", name: "목포시", category: "행정", senders: ["@mokpo.go.kr"], aliases: [] },
  { id: "s", name: "목포수협", category: "수산·해양", senders: ["press@suhyup.kr"], aliases: [] },
];

describe("attachmentKind", () => {
  it("문서·사진·기타를 나눈다", () => {
    expect(attachmentKind("보도자료.HWP")).toBe("doc");
    expect(attachmentKind("a.hwpx")).toBe("doc");
    expect(attachmentKind("a.pdf")).toBe("doc");
    expect(attachmentKind("a.docx")).toBe("doc");
    expect(attachmentKind("사진1.JPG")).toBe("photo");
    expect(attachmentKind("a.png")).toBe("photo");
    expect(attachmentKind("a.zip")).toBe("other");
  });
});

describe("isPressCandidate", () => {
  it("제목에 보도자료가 있으면 후보", () => {
    expect(isPressCandidate({ subject: "[보도자료] 수협 위판", from: "x@y.kr", attachments: [] }, [])).toBe(true);
    expect(isPressCandidate({ subject: "보도 자료 송부", from: "x@y.kr", attachments: [] }, [])).toBe(true);
    expect(isPressCandidate({ subject: "(보도참고) 일정", from: "x@y.kr", attachments: [] }, [])).toBe(true);
  });
  it("문서 첨부가 있으면 후보", () => {
    expect(isPressCandidate({ subject: "회의 안내", from: "x@y.kr", attachments: [{ fileName: "a.hwp", mime: "", size: 1, kind: "doc" }] }, [])).toBe(true);
  });
  it("사진만 있으면 후보 아님", () => {
    expect(isPressCandidate({ subject: "사진", from: "f@naver.com", attachments: [{ fileName: "a.jpg", mime: "", size: 1, kind: "photo" }] }, [])).toBe(false);
  });
  it("출입처 발신자면 후보", () => {
    expect(isPressCandidate({ subject: "안내", from: "team@mokpo.go.kr", attachments: [] }, agencies)).toBe(true);
  });
  it("일반 메일은 후보 아님", () => {
    expect(isPressCandidate({ subject: "점심", from: "friend@naver.com", attachments: [] }, agencies)).toBe(false);
  });
});

describe("matchAgency", () => {
  it("도메인 또는 주소로 출입처를 찾는다 (대소문자 무시)", () => {
    expect(matchAgency("Team@Mokpo.go.kr", agencies)).toBe("m");
    expect(matchAgency("press@suhyup.kr", agencies)).toBe("s");
    expect(matchAgency("other@suhyup.kr", agencies)).toBeNull();
    expect(matchAgency("x@sub.mokpo.go.kr", agencies)).toBeNull();
  });
});
