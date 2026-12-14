import { downloadHref } from "@/components/FileOpenDownload";
import { safeArchiveName, type ArchiveEntry } from "@/lib/templateArchive";

/** طلباتٌ متوازية: واحدٌ بعد واحد يُبطئ ستين ملفاً، وكلُّها معاً تُغرق الاتصال. */
const PARALLEL = 4;

/**
 * يجلب الملفات ويحفظها ملفاً مضغوطاً واحداً، ويعيد مسارات ما تعذّر جلبه.
 *
 * والجلبُ عبر `/api/files/download` لا من رابط الملف: نطاقُ الملفات لا يُرسل
 * ترويسة CORS، فيحجب المتصفحُ قراءةَ ما فيه مباشرةً.
 */
export async function downloadArchive(
  name: string,
  entries: readonly ArchiveEntry[],
  onProgress: (done: number) => void
): Promise<{ failed: string[] }> {
  // تُجلب المكتبة عند الضغط لا عند فتح الصفحة.
  const { default: JSZip } = await import("jszip");
  const blobs: (Blob | null)[] = new Array(entries.length).fill(null);

  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < entries.length) {
      const i = next++;
      blobs[i] = await fetchFile(entries[i].url);
      onProgress(++done);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));

  const zip = new JSZip();
  const failed: string[] = [];
  entries.forEach((entry, i) => {
    const blob = blobs[i];
    if (blob) zip.file(entry.path, blob);
    else failed.push(entry.path);
  });
  if (failed.length === entries.length) return { failed };

  // بلا ضغط (STORE، وهو الافتراض): ملفات PDF وOffice مضغوطةٌ أصلاً.
  save(await zip.generateAsync({ type: "blob" }), `${safeArchiveName(name)}.zip`);
  return { failed };
}

/** محاولتان: انقطاعٌ عابر في ملفٍ من ستين لا يستحق ملفاً مضغوطاً ناقصاً. */
async function fetchFile(url: string): Promise<Blob | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(downloadHref(url));
      if (res.ok) return await res.blob();
    } catch {
      /* يُعاد مرةً، ثم يُعدّ متعذّراً. */
    }
  }
  return null;
}

function save(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // مهلةٌ قبل الإبطال: سفاري يبدأ القراءة بعد النقرة لا معها.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
