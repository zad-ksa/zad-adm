/**
 * مساراتُ ملفات المكتبة داخل الملف المضغوط — منطقٌ خالصٌ لا يعرف القاعدة.
 *
 * وهو مفصولٌ لأنّه يُخطئ بصمت: ملفان باسمٍ واحد في مجلدٍ واحد — وهو ما تسمح به
 * المكتبة — يكتب ثانيهما فوق أوّلهما في JSZip، فينقص الملف المضغوط ملفاً ولا
 * يقول أحدٌ شيئاً.
 */

export type ArchiveNode = {
  id: string;
  name: string;
  kind: "FOLDER" | "FILE";
  parentId: string | null;
  fileUrl: string | null;
  fileSize: number | null;
};

export type ArchiveEntry = {
  /** المسار داخل الملف المضغوط، بشرطةٍ مائلة بين المجلدات. */
  path: string;
  url: string;
  size: number;
};

const EXTENSION = /\.[a-z0-9]{1,8}$/i;

/**
 * اسمٌ يقبله ويندوز: رموزُه الممنوعة شرطةٌ سفلية، ولا نقطة ولا مسافة في آخره.
 * والشرطةُ المائلة أهمُّها — تُنشئ مجلداً لم يُرده أحد، و`..` تخرج من المجلد.
 */
export function safeArchiveName(name: string): string {
  const clean = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/, "")
    .trim();
  return clean || "بدون اسم";
}

/** الاسمُ بامتداده؛ ومن أُعيدت تسميتُه بلا امتداد يأخذ امتدادَ رابطه. */
function fileNameOf(node: ArchiveNode): string {
  const name = safeArchiveName(node.name);
  if (EXTENSION.test(name)) return name;
  const fromUrl = EXTENSION.exec((node.fileUrl ?? "").split(/[?#]/)[0])?.[0] ?? "";
  return name + fromUrl;
}

/** يُرقَّم المكرَّر «(2)» قبل الامتداد. والمقارنة بلا حالة أحرف، كويندوز. */
function claim(taken: Set<string>, name: string, isFile: boolean): string {
  const ext = isFile ? (EXTENSION.exec(name)?.[0] ?? "") : "";
  const base = name.slice(0, name.length - ext.length);
  let candidate = name;
  for (let i = 2; taken.has(candidate.toLowerCase()); i++) candidate = `${base} (${i})${ext}`;
  taken.add(candidate.toLowerCase());
  return candidate;
}

/**
 * من عقدٍ مسطّحة إلى ملفاتٍ بمساراتها، مع حفظ ترتيب المجلدات.
 *
 * والجذرُ ما ليس أبوه بين العقد. فمن حدّد في نتائج البحث مجلداً وملفاً بداخله
 * لا ينزل الملف مرتين: أبوه حاضر، فمكانه تحته وحده.
 */
export function buildArchiveEntries(nodes: readonly ArchiveNode[]): ArchiveEntry[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const childrenOf = new Map<string | null, ArchiveNode[]>();
  for (const node of byId.values()) {
    const key = node.parentId !== null && byId.has(node.parentId) ? node.parentId : null;
    const siblings = childrenOf.get(key);
    if (siblings) siblings.push(node);
    else childrenOf.set(key, [node]);
  }

  const entries: ArchiveEntry[] = [];
  const walk = (parentKey: string | null, prefix: string) => {
    const taken = new Set<string>();
    for (const node of childrenOf.get(parentKey) ?? []) {
      if (node.kind === "FOLDER") {
        walk(node.id, `${prefix}${claim(taken, safeArchiveName(node.name), false)}/`);
      } else if (node.fileUrl) {
        entries.push({
          path: prefix + claim(taken, fileNameOf(node), true),
          url: node.fileUrl,
          size: node.fileSize ?? 0,
        });
      }
    }
  };
  walk(null, "");
  return entries;
}
