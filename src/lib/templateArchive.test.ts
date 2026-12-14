import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildArchiveEntries, safeArchiveName, type ArchiveNode } from "./templateArchive.ts";

const folder = (id: string, name: string, parentId: string | null = null): ArchiveNode => ({
  id, name, kind: "FOLDER", parentId, fileUrl: null, fileSize: null,
});
const file = (
  id: string,
  name: string,
  parentId: string | null = null,
  fileUrl: string | null = `https://files.test/${id}.pdf`
): ArchiveNode => ({ id, name, kind: "FILE", parentId, fileUrl, fileSize: 10 });

const paths = (nodes: ArchiveNode[]) => buildArchiveEntries(nodes).map((e) => e.path);

test("المجلدات الفرعية تبقى على ترتيبها", () => {
  assert.deepEqual(
    paths([folder("a", "اللوائح"), folder("b", "المالية", "a"), file("f", "لائحة.pdf", "b"), file("g", "عام.docx")]),
    ["اللوائح/المالية/لائحة.pdf", "عام.docx"]
  );
});

test("اسمان متطابقان في مجلد واحد لا يُسقط أحدهما الآخر", () => {
  assert.deepEqual(paths([file("1", "نموذج.pdf"), file("2", "نموذج.pdf"), file("3", "نموذج.pdf")]), [
    "نموذج.pdf",
    "نموذج (2).pdf",
    "نموذج (3).pdf",
  ]);
  // ويندوز لا يُميّز حالة الأحرف.
  assert.deepEqual(paths([file("1", "Form.pdf"), file("2", "form.PDF")]), ["Form.pdf", "form (2).PDF"]);
});

test("والاسم نفسه في مجلدين مختلفين لا يُرقَّم", () => {
  assert.deepEqual(
    paths([folder("a", "أ"), folder("b", "ب"), file("1", "س.pdf", "a"), file("2", "س.pdf", "b")]),
    ["أ/س.pdf", "ب/س.pdf"]
  );
});

test("مجلدان باسم واحد من موضعين لا يختلطان", () => {
  assert.deepEqual(
    paths([folder("a", "عقود", "x"), folder("b", "عقود", "y"), file("1", "س.pdf", "a"), file("2", "س.pdf", "b")]),
    ["عقود/س.pdf", "عقود (2)/س.pdf"]
  );
});

test("ملفٌ حُدِّد مع مجلده لا ينزل مرتين، ولو تكرّر في المدخل", () => {
  const f = file("f", "س.pdf", "a");
  assert.deepEqual(paths([f, folder("a", "أ", "خارج-التحديد"), f]), ["أ/س.pdf"]);
});

test("اسمٌ بلا امتداد يأخذ امتداد رابطه", () => {
  assert.deepEqual(paths([file("1", "عقد عمل", null, "https://files.test/k.docx?v=1")]), ["عقد عمل.docx"]);
});

test("رموز المسار لا تصنع مجلداً ولا تخرج منه", () => {
  assert.equal(safeArchiveName("../سر"), ".._سر");
  assert.equal(safeArchiveName(".."), "بدون اسم");
  assert.equal(safeArchiveName('عقد 1/2: "نهائي"?'), "عقد 1_2_ _نهائي__");
  assert.equal(safeArchiveName("مجلد. "), "مجلد");
});

test("مجلدٌ فارغ وملفٌ بلا رابط لا ينتجان شيئاً", () => {
  assert.deepEqual(buildArchiveEntries([folder("a", "فارغ"), file("f", "س.pdf", null, null)]), []);
});
