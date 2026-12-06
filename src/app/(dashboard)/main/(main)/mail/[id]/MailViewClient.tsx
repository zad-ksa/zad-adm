"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  Forward,
  History,
  Paperclip,
  Reply,
  ReplyAll,
  Trash2,
} from "lucide-react";
import ComposeModal from "../ComposeModal";
import { ConfirmDialog } from "@/components/console/ConfirmDialog";
import { Avatar, Badge, MONO, Note, btn, cx, toolbarClass } from "@/components/console/ui";
import { markManyAsRead, moveToTrash } from "@/app/actions/mail";
import { notifyMailUnreadChanged } from "@/lib/mailBadge";
import { formatMailDate, htmlToPlainText, splitQuotedHtml } from "../mailUtils";
import { byMailSentAt, mailSentAt } from "@/lib/mailDates";
import { MailAttachments } from "../MailAttachments";

interface MailViewClientProps {
  session: any;
  mail: any;
  employees: any[];
}

type RecipientRow = {
  employeeId: string | null;
  type: string;
  employee?: { name: string } | null;
  /** الطرف الآخر قد يكون عضو جمعية، فأحد الحقلين مملوء والآخر فارغ. */
  charityUserId?: string | null;
  charityUser?: { name: string } | null;
  /** حالُ القراءة لصاحب الصفّ — منها يُعرف ما يُحدَّد مقروءاً عند الفتح. */
  isRead?: boolean;
};

/** اسم المستلم أياً كانت جهته. بلا هذا كان صفّ عضو الجمعية يُقرأ كـ undefined.name. */
function partyName(r: RecipientRow) {
  return r.employee?.name || r.charityUser?.name || "—";
}

type ThreadMessage = {
  id: string;
  senderId: string;
  sender: any;
  recipients: RecipientRow[];
  subject: string;
  body: string;
  attachments: any[];
  createdAt: string | Date;
  /** لحظةُ الاعتماد — وهي لحظةُ الإرسال، وبها تُؤرَّخ الرسالة (`mailSentAt`). */
  approvedAt?: string | Date | null;
  approvedById?: string | null;
  /** معمِّدُ بريدِ الجمعية إلى زاد: عضوٌ لا موظف. */
  approvedByCharityUserId?: string | null;
  approvalState?: string | null;
  /** هوية البريد بين زاد وجمعية: الجمعية الطرف، والخدمة التي خرج باسمها. */
  senderCharityUser?: { id: string; name: string } | null;
  charity?: { id: string; name: string } | null;
  serviceName?: string | null;
};

/** هدفُ المُنشِئ: رسالةٌ من السلسلة، وأيُّ فعلٍ أُريد بها. */
type ComposerTarget = { message: ThreadMessage; all?: boolean; forward?: boolean };

/**
 * شاشةُ قراءةِ رسالةٍ ومحادثتها — بعدّة اللوحة.
 *
 * وكانت تُرسم بتدرّجٍ لونيٍّ في شريطها، وأزرارٍ بزوايا `rounded-xl` وخلفيّةٍ
 * شفّافةٍ من لون الهوية، وسُلّمِ خطٍّ خاصٍّ بالبريد — فبدت من مشروعٍ آخر.
 */
export default function MailViewClient({ session, mail, employees }: MailViewClientProps) {
  const router = useRouter();
  /**
   * ما يُكتب الآن: ردٌّ على رسالةٍ من السلسلة، أو ردٌّ على الكل، أو إعادةُ
   * توجيه. وواحدٌ لا ثلاثة: المُنشِئُ في موضعه من الصفحة، فلو كان لكلِّ فعلٍ
   * حالُه ظهر مُنشِئان تحت بعضهما.
   */
  const [composerTarget, setComposerTarget] = useState<ComposerTarget | null>(null);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const messages: ThreadMessage[] = useMemo(
    () => [
      {
        id: mail.id,
        senderId: mail.senderId,
        sender: mail.sender,
        recipients: mail.recipients,
        subject: mail.subject,
        body: mail.body,
        attachments: mail.attachments,
        createdAt: mail.createdAt,
        approvedAt: mail.approvedAt,
        approvedById: mail.approvedById,
        approvedByCharityUserId: mail.approvedByCharityUserId,
        approvalState: mail.approvalState,
        senderCharityUser: mail.senderCharityUser,
        charity: mail.charity,
        serviceName: mail.serviceName,
      },
      // Replies inherit the thread's subject so a reply-to-a-reply is titled
      // from the conversation rather than from an empty field.
      ...(mail.replies || []).map((r: ThreadMessage) => ({ ...r, subject: r.subject || mail.subject })),
    ]
      // ترتيبُ القراءة ترتيبُ الإرسال: ردٌّ كُتب قبل غيره واعتُمد بعده يأتي
      // بعده — والقاعدةُ ترتِّب الردودَ بـ`createdAt`، وهي لحظةُ الكتابة.
      .sort(byMailSentAt),
    [mail]
  );

  const lastMessageId = messages[messages.length - 1]?.id;
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set([lastMessageId, mail.openedId].filter(Boolean))
  );

  /** هويّةُ ما يُكتب الآن — بها يُركَّب المُنشِئ من جديد كلّما تغيّر الهدف. */
  const composerKey = composerTarget
    ? `${composerTarget.forward ? "forward" : composerTarget.all ? "reply-all" : "reply"}:${composerTarget.message.id}`
    : null;

  const composerRef = useRef<HTMLDivElement | null>(null);
  const openComposer = (target: ComposerTarget) => setComposerTarget(target);

  // ويُنزَل إليه عند فتحه: هو أسفل المحادثة، وقد تكون طويلةً فلا يُرى فيُظنُّ
  // أن الزرَّ لم يعمل.
  useEffect(() => {
    if (!composerKey) return;
    composerRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [composerKey]);

  /** رسالةٌ وصلتني ولم أقرأها بعد. */
  const isMineUnread = (message: ThreadMessage) =>
    (message.recipients || []).some((r) => r.employeeId === session?.id && r.isRead === false);

  /**
   * يُحدِّد مقروءاً ويُخبر شارةَ الشريط — فهي تُرسمها طبقةٌ لا تُعاد عند هذا
   * الفعل، فلو تُركت لتكتشف قالت «غيرُ مقروءة» ورسالةٌ مفتوحةٌ أمام القارئ.
   */
  const markRead = (ids: string[]) => {
    if (ids.length === 0) return;
    markManyAsRead(ids)
      .then(notifyMailUnreadChanged)
      .catch((error) => console.error("Error marking mail as read:", error));
  };

  const toggleExpanded = (id: string) => {
    const willOpen = !expanded.has(id);
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

    // **ما ظهر متنُه قُرئ**: السلسلةُ تُفتح مطويّةً إلا المفتوحةَ والأخيرة، فلو
    // بقي التحديدُ على لحظة الدخول وحدَها لظلّ سطرُ المحادثة في القائمة عريضاً
    // بعد أن يُقرأ ما فيها — القائمةُ تعدُّ السلسلةَ غيرَ مقروءةٍ إن كانت فيها
    // رسالةٌ لم تُقرأ.
    if (!willOpen) return;
    const message = messages.find((m) => m.id === id);
    if (message && isMineUnread(message)) markRead([id]);
  };

  const expandAll = () => setExpanded(new Set(messages.map((m) => m.id)));
  const collapseAll = () => setExpanded(new Set([lastMessageId]));

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      // السلسلةُ كلُّها تُنقل: الصفُّ في القائمة محادثةٌ، ولو نُقلت رسالةٌ
      // منها عاد السطرُ كما هو ببقيّتها.
      for (const message of messages) await moveToTrash(message.id);
      router.push("/main/mail");
    } catch (error) {
      console.error(error);
      setErrorMessage("حدث خطأ أثناء حذف الرسالة");
      setIsDeleting(false);
      setIsConfirmDeleteOpen(false);
    }
  };

  const allExpanded = expanded.size >= messages.length;

  /**
   * فتحُ الرسالة من رابطٍ مباشرٍ يُحدِّدها مقروءةً.
   *
   * وكان التحديدُ في قائمة البريد وحدَها (`handleOpenMail` عند النقر على
   * الصفّ)، فمن وصل من **إشعارٍ** — أو من رابطٍ نُسخ، أو حدَّث الصفحة — قرأ
   * الرسالةَ وبقيت عندَه غيرَ مقروءة، والشارةُ تعدُّها. فالفتحُ هو القراءة
   * أيّاً كان البابُ الذي دخل منه.
   *
   * **والمحدَّدُ ما ظهر متنُه**: المفتوحةُ والأخيرةُ وحدَهما تُفتحان موسَّعتين
   * (`expanded` أعلاه)، وما بقي من السلسلة مطويٌّ لم يُقرأ — فلا يُحدَّد.
   * ولو حُدِّدت السلسلةُ كلُّها لعُدَّت رسائلُ لم تُفتح مقروءة.
   *
   * ويُحسب غيرُ المقروء من البيان الحاضر، فلا يُرسَل طلبٌ إن لم يكن ثَمّ ما
   * يُحدَّث — وفتحُ رسالةٍ مقروءةٍ هو الحالُ الأغلب.
   */
  const marked = useRef(false);
  useEffect(() => {
    if (marked.current) return;
    marked.current = true;

    markRead(messages.filter((m) => expanded.has(m.id) && isMineUnread(m)).map((m) => m.id));
    // مرّةً واحدةً عند الفتح: `marked` يَحرُسها. وما يُوسَّع بعدها يُحدَّد في
    // `toggleExpanded` لا هنا.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-[calc(100dvh-6rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white sm:h-[calc(100dvh-7rem)] lg:h-[calc(100dvh-7.5rem)] dark:border-slate-800 dark:bg-slate-900">
      <div className={toolbarClass}>
        {/* رابطٌ إلى البريد لا `router.back()`.
            فـ`back` يرجع إلى ما قبلَها في السِجلّ أيّاً كان — ومن فتح الرسالةَ
            من إشعارٍ وهو في الرئيسية رجع إلى الرئيسية، لا إلى البريد. وهذه
            صفحةُ رسالةٍ أبوها صندوقُ البريد، فالعودةُ إليه مهما كان البابُ
            الذي دخل منه. */}
        <Link href="/main/mail" className={btn.ghost}>
          <ArrowRight className="size-4" />
          العودة إلى البريد
        </Link>

        {messages.length > 1 && (
          <>
            <Badge tone="brand">{messages.length} رسائل</Badge>
            <button type="button" onClick={() => (allExpanded ? collapseAll() : expandAll())} className={btn.ghost}>
              {allExpanded ? "طي الكل" : "توسيع الكل"}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setIsConfirmDeleteOpen(true)}
          className={cx(btn.iconDanger, "ms-auto")}
          title="نقل إلى المهملات"
          aria-label="نقل إلى المهملات"
        >
          <Trash2 className="size-4" />
        </button>
      </div>

      {errorMessage && (
        <div className="mx-3 mt-3 shrink-0 sm:mx-6">
          <Note tone="danger">{errorMessage}</Note>
        </div>
      )}

      {/* Mail content */}
      {/* The body is the point of this screen — p-8 around it on a laptop was
          two inches of nothing on each side. */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-4">
          <h1 className="text-section font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {mail.subject || "(بدون موضوع)"}
          </h1>

          <div className="space-y-2">
            {messages.map((message) => (
              <ThreadMessageCard
                key={message.id}
                message={message}
                isExpanded={expanded.has(message.id)}
                onToggle={() => toggleExpanded(message.id)}
                onReply={() => openComposer({ message, all: false })}
                onReplyAll={() => openComposer({ message, all: true })}
                onForward={() => openComposer({ message, forward: true })}
                currentUserId={session?.id}
                approverNames={mail.approverNames}
              />
            ))}
          </div>

          {/* المُنشِئُ في موضعه أسفل المحادثة لا في نافذةٍ فوقها — كجيميل:
              ما يُردُّ عليه يبقى مقروءاً وما كُتب أمامَه.
              و`key` ليس زينة: المُنشِئُ يأخذ مستلميه ومتنَه من خاصّياته مرّةً
              عند تركيبه، فلو بقي مركَّباً وتغيّر الهدفُ — «ردّ» ثمّ «ردٌّ على
              الكل»، أو ردٌّ على رسالةٍ أخرى من السلسلة — بقي على حالِ أوّلِ
              فتحٍ وهو ما لم يُطلب. وفي النافذة كان هذا بعيداً: الطبقةُ تحجب
              الأزرار، فلا يُنقر زرٌّ ثانٍ حتى تُغلق. */}
          {composerTarget && (
            <div ref={composerRef}>
              <ComposeModal
                key={composerKey ?? "composer"}
                inline
                isOpen
                onClose={() => setComposerTarget(null)}
                employees={employees}
                replyTo={composerTarget.forward ? undefined : composerTarget.message}
                replyAll={!composerTarget.forward && !!composerTarget.all}
                forwardMail={composerTarget.forward ? composerTarget.message : undefined}
                currentUserId={session?.id}
                onSuccess={(result) => {
                  setComposerTarget(null);
                  if (composerTarget.forward) return;
                  // ردٌّ إلى جمعية وقف عند معمِّده: مكانه تبويب الانتظار، لا هذه الصفحة.
                  if (result?.pending) {
                    router.push("/main/mail?tab=approvals");
                    return;
                  }
                  router.refresh();
                }}
              />
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={isConfirmDeleteOpen}
        title="نقل إلى المهملات"
        message={
          messages.length > 1
            ? `سيتم نقل المحادثة كلها (${messages.length} رسائل) إلى المهملات.`
            : "هل أنت متأكد من نقل هذه الرسالة إلى المهملات؟"
        }
        onCancel={() => setIsConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
        isPending={isDeleting}
      />
    </div>
  );
}

function ThreadMessageCard({
  message,
  isExpanded,
  onToggle,
  onReply,
  onReplyAll,
  onForward,
  currentUserId,
  approverNames,
}: {
  message: ThreadMessage;
  isExpanded: boolean;
  onToggle: () => void;
  onReply: () => void;
  onReplyAll: () => void;
  onForward: () => void;
  currentUserId?: string;
  /** أسماءُ المعمِّدين بمعرِّفاتهم — لسجلّ الرسالة. */
  approverNames?: Record<string, string>;
}) {
  const toRecipients: RecipientRow[] = (message.recipients || []).filter((r: RecipientRow) => r.type === "TO");
  const ccRecipients: RecipientRow[] = (message.recipients || []).filter((r: RecipientRow) => r.type === "CC");

  /**
   * Blind copies. The server has already stripped every row the viewer may
   * not see (stripHiddenBcc), so what arrives here is either the whole list —
   * because this is the sender's own copy — or the viewer's single row.
   */
  const bccRecipients: RecipientRow[] = (message.recipients || []).filter(
    (r: RecipientRow) => r.type === "BCC"
  );
  const isSender = message.senderId === currentUserId;

  /**
   * Who to name on the "إلى" line.
   *
   * A blind-copy-only message has no visible recipient at all, and the line
   * used to render as a bare "إلى:" followed by nothing. For the reader the
   * honest answer is their own name — as far as they can tell, and as far as
   * this message is willing to say, they are the only one who got it.
   */
  const addressedTo =
    toRecipients.length > 0
      ? toRecipients.map(partyName)
      : bccRecipients
          .filter((r) => r.employeeId === currentUserId)
          .map(partyName);

  // "Reply all" only earns its place when there is somebody else to include.
  const otherPeople = [...toRecipients, ...ccRecipients].filter(
    (r: RecipientRow) => r.employeeId !== currentUserId && r.employeeId !== message.senderId
  );
  // في محادثة الخدمة «ردّ» يصل الفريقين كاملين أصلاً، فلا معنى لزرٍّ ثانٍ.
  const canReplyAll = otherPeople.length > 0 && !(message.charity && message.serviceName);

  // The quoted history is split off the body so it collapses behind a control,
  // instead of repeating the whole conversation under every reply.
  const [mainBody, quotedBody] = splitQuotedHtml(message.body || "");

  // الطرف الذي كتب الرسالة: موظف زاد، أو عضو جمعيةٍ يُسبق اسمه باسم جمعيته.
  const senderLabel = message.senderCharityUser
    ? message.charity
      ? message.charity.name + " | " + message.senderCharityUser.name
      : message.senderCharityUser.name
    : message.sender?.name || "غير معروف";
  const [showQuoted, setShowQuoted] = useState(false);
  const [showCc, setShowCc] = useState(false);

  if (!isExpanded) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className={cx(
          "flex h-12 w-full items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 text-right transition-colors",
          "hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/40",
          "outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        )}
      >
        <Avatar name={senderLabel} src={message.sender?.avatarUrl} size="sm" />
        <span className="shrink-0 text-body font-semibold text-slate-800 dark:text-slate-200">{senderLabel}</span>
        <span className="truncate text-meta text-slate-400 dark:text-slate-500">
          {htmlToPlainText(mainBody).slice(0, 140)}
        </span>
        <span className="flex-1" />
        {message.attachments?.length > 0 && (
          <Paperclip className="size-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
        )}
        <span className={cx(MONO, "shrink-0 text-caption text-slate-400 dark:text-slate-500")}>
          {formatMailDate(mailSentAt(message))}
        </span>
        <ChevronDown className="size-4 shrink-0 text-slate-300 dark:text-slate-600" />
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <button type="button" onClick={onToggle} className="flex items-center gap-4 text-right">
          <Avatar name={senderLabel} src={message.sender?.avatarUrl} size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2 text-body font-semibold text-slate-900 dark:text-slate-100">
              {senderLabel}
              {/* البريد بين زاد والجمعيات يخرج باسم خدمةٍ لا باسم كاتبه، فتُذكر الخدمة صراحةً. */}
              {message.serviceName && <Badge tone="brand">زاد | {message.serviceName}</Badge>}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-caption text-slate-500 dark:text-slate-400">
              <span>إلى:</span>
              <span className="text-slate-600 dark:text-slate-300">
                {message.charity && message.recipients?.some((r) => r.charityUserId)
                  ? message.charity.name + (addressedTo.length > 0 ? " — " + addressedTo.join("، ") : "")
                  : addressedTo.length > 0
                    ? addressedTo.join("، ")
                    : "—"}
              </span>
              {ccRecipients.length > 0 && (
                <>
                  <span className="mx-1">|</span>
                  <button
                    type="button"
                    onClick={() => setShowCc((v) => !v)}
                    aria-expanded={showCc}
                    title={showCc ? "إخفاء أسماء النسخة" : "إظهار أسماء النسخة"}
                    className="inline-flex items-center gap-0.5 rounded hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:hover:text-teal-300"
                  >
                    نسخة ({ccRecipients.length})
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showCc ? "rotate-180" : ""}`} />
                  </button>
                  {showCc && (
                    <span className="text-slate-600 dark:text-slate-300">{ccRecipients.map(partyName).join("، ")}</span>
                  )}
                </>
              )}
              {/* Only ever the sender: a recipient's copy contains their own
                  row and nobody else's, and naming them back to themselves
                  here would just repeat the line above. */}
              {isSender && bccRecipients.length > 0 && (
                <>
                  <span className="mx-1">|</span>
                  <span>نسخة مخفية:</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {bccRecipients.map(partyName).join("، ")}
                  </span>
                </>
              )}
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-2">
          {/* «ردّ» هو الفعلُ المقصودُ من هذه الشاشة، فهو وحدَه الأوّلُ. */}
          <button type="button" onClick={onReply} className={btn.primary}>
            <Reply className="size-3.5" />
            رد
          </button>
          {canReplyAll && (
            <button
              type="button"
              onClick={onReplyAll}
              title={`رد على الكل (${otherPeople.length + 1})`}
              className={btn.secondary}
            >
              <ReplyAll className="size-3.5" />
              رد على الكل
            </button>
          )}
          <button type="button" onClick={onForward} className={btn.secondary}>
            <Forward className="size-3.5" />
            إعادة توجيه
          </button>
          <span className={cx(MONO, "whitespace-nowrap text-caption text-slate-400 dark:text-slate-500")}>
            {new Intl.DateTimeFormat("ar-SA", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(
              new Date(mailSentAt(message))
            )}
          </span>
        </div>
      </div>

      <hr className="my-4 border-slate-100 dark:border-slate-800" />

      <div className="mail-prose text-slate-800 dark:text-slate-200" dangerouslySetInnerHTML={{ __html: mainBody }} />

      {quotedBody && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setShowQuoted((v) => !v)}
            aria-expanded={showQuoted}
            title={showQuoted ? "إخفاء النص المقتبس" : "إظهار النص المقتبس"}
            className={cx(btn.ghost, "h-6 tracking-widest")}
          >
            •••
          </button>
          {showQuoted && (
            <div className="mail-prose mt-2 text-slate-800 dark:text-slate-200" dangerouslySetInnerHTML={{ __html: quotedBody }} />
          )}
        </div>
      )}

      <MailAttachments attachments={message.attachments ?? []} className="mt-6" />

      <MailTrail message={message} approverNames={approverNames} isSender={isSender} />
    </div>
  );
}

/** تاريخٌ بساعته — لسجلّ الرسالة، حيث الفرقُ بين تاريخين هو المقصود. */
function trailWhen(value: string | Date | number) {
  return new Intl.DateTimeFormat("ar-SA", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

/**
 * سجلُّ الرسالة — في لوحة زاد وحدَها.
 *
 * والرسالةُ تُؤرَّخ بلحظة إرسالها (`mailSentAt`)، فبريدٌ وقف على التعميد ثلاثةَ
 * أيامٍ يُقرأ بتاريخ اعتماده — وتاريخُ كتابته لا يظهر في الترويسة. فهنا
 * يُقرأ الاثنان ومعهما اسمُ المعمِّد وعددُ من وصلهم: موظفُ زاد يعرف ما جرى
 * للرسالة كلَّه، والجمعيةُ لا ترى من هذا شيئاً — بوّابتُها لا تجلبه أصلاً.
 *
 * ولا يُعرض إلّا ما يُضيف: رسالةٌ خرجت باعتماد كاتبها ليس فيها «أُرسلت
 * للتعميد» — ولحظةُ اعتمادها لحظةُ كتابتها.
 */
function MailTrail({
  message,
  approverNames,
  isSender,
}: {
  message: ThreadMessage;
  approverNames?: Record<string, string>;
  isSender: boolean;
}) {
  const approverId = message.approvedById ?? message.approvedByCharityUserId ?? null;
  const approverName = approverId ? approverNames?.[approverId] : undefined;
  // المعمِّدُ غيرُ الكاتب: هو وحدَه ما يعني أن الرسالة وقفت ثم خرجت.
  const wasHeld =
    !!message.approvedAt && !!approverId && approverId !== message.senderId;
  // عددُ من وصلهم لصاحبِ الرسالة وحدَه: نسخةُ غيرِه مغربَلةٌ من صفوف النسخة
  // المخفيّة (`stripHiddenBcc`)، فالعددُ عنده أقلُّ من الحقيقة — وسجلٌّ يقول
  // رقماً ناقصاً أسوأُ من سجلٍّ لا يقوله.
  const delivered = isSender ? (message.recipients || []).length : 0;

  return (
    <div className="mt-6 border-t border-dashed border-slate-200 pt-3 dark:border-slate-800">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-slate-400 dark:text-slate-500">
        <span className="inline-flex items-center gap-1 font-medium">
          <History className="size-3.5" />
          سجل الرسالة
        </span>
        <span>·</span>
        <span>
          كتبها {message.sender?.name || message.senderCharityUser?.name || "—"}
          {wasHeld && " وأرسلها للتعميد"}
        </span>
        <span>·</span>
        <span className={MONO}>{trailWhen(message.createdAt)}</span>

        {wasHeld && (
          <>
            <span>·</span>
            <span>اعتمدها {approverName || "معمد الخدمة"} وأرسلها</span>
            <span>·</span>
            <span className={MONO}>{trailWhen(message.approvedAt as string | Date)}</span>
          </>
        )}

        {delivered > 0 && (
          <>
            <span>·</span>
            <span>وصلت {delivered} من المستلمين</span>
          </>
        )}
      </div>
    </div>
  );
}
