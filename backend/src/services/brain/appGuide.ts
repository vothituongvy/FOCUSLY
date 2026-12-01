import GUIDE from '../../data/appGuide.json';
import { bm25, fold, type Doc } from './text';

/**
 * FOCUSLY Brain biết cách dùng chính ứng dụng FOCUSLY (lấy từ trang Hướng dẫn sử dụng).
 * - helpAnswer(): câu hỏi rõ ràng về cách dùng ("làm sao chặn bạn", "Focus Shield là gì") -> trả lời ngay, có bước làm.
 * - helpContext(): đưa các mục hướng dẫn liên quan cho LLM khi câu hỏi có dính tới tính năng của app.
 * Dữ liệu: src/data/appGuide.json (tạo từ web/src/lib/guide.ts – cập nhật khi đổi trang Hướng dẫn).
 */
interface Section {
  id: string;
  title: string;
  intro: string;
  points: string[];
  steps?: string[];
  tip?: string;
  link?: { href: string; label: string };
}
const G = GUIDE as unknown as { vi: Section[]; en: Section[] };

/** Từ khoá người dùng hay gõ nhưng không có nguyên văn trong tiêu đề mục */
const ALIASES: Record<string, string> = {
  'bat-dau': 'bắt đầu mới dùng lần đầu getting started',
  'tap-trung': 'phiên học phiên tập trung pomodoro đồng hồ bấm giờ quick reset nghỉ giải lao focus session timer break',
  'muc-bao-ve': 'focus shield shield nghiêm ngặt strict mức bảo vệ chặn trang chặn web ghim app khoá tab xao nhãng protection',
  'on-tap': 'flashcard bộ thẻ thẻ ghi nhớ ôn tập quiz bộ câu hỏi lặp lại ngắt quãng deck card',
  'tro-choi': 'trò chơi game mini ghép cặp đúng hay sai mưa từ gõ đáp án hít thở sắp xếp màu 2048 sudoku focus garden khu vườn hạt giống trồng cây match true false breathing garden seed',
  'tin-nhan': 'tin nhắn nhắn tin chat nhóm gửi ảnh icon emoji chuyển tiếp thu hồi xoá tin chặn bỏ chặn bong bóng chat message block forward unsend',
  'ban-be': 'bạn bè kết bạn mã kết bạn xếp hạng bạn đồng hành friend leaderboard',
  'cai-dat': 'cài đặt giao diện chế độ tối chế độ sáng dark mode theme ngôn ngữ tiếng anh mật khẩu góp ý báo lỗi settings language',
  'tien-ich': 'tiện ích extension chrome edge cài extension kết nối extension',
  'dien-thoai': 'điện thoại android widget cập nhật app tải app apk phiên bản mới update',
  ai: 'trợ lý ai chat ai hỏi ai brain',
};

const docsFor = (lang: 'vi' | 'en'): Doc[] =>
  G[lang].flatMap((s) => [
    { id: `${s.id}#t`, text: `${s.title}. ${s.title}. ${ALIASES[s.id] ?? ''} ${ALIASES[s.id] ?? ''}. ${s.intro}`, source: s.id },
    ...(s.steps ?? []).map((t, i) => ({ id: `${s.id}#s${i}`, text: `${s.title}: ${t}`, source: s.id })),
    ...s.points.map((t, i) => ({ id: `${s.id}#p${i}`, text: `${s.title}: ${t}`, source: s.id })),
    ...(s.tip ? [{ id: `${s.id}#tip`, text: `${s.title}: ${s.tip}`, source: s.id }] : []),
  ]);
const DOCS = { vi: docsFor('vi'), en: docsFor('en') };

/** Từ ngữ cho thấy người hỏi muốn biết CÁCH DÙNG app */
const HOW = /(\bsao\b|\bntn\b|nhu the nao|the nao|lam sao|lam the nao|cach (dung|lam|bat|tat|tao|them|xoa|doi|gui|chan|mo|ket noi|cai|su dung)|o dau|cho nao|huong dan|chuc nang|tinh nang|dung de lam gi|la gi|co (duoc|the) .* khong|khong (thay|duoc|hien)|bat |tat |how (do|can|to)|where (is|do|can)|what is|feature|tutorial|guide)/;
/** Tên tính năng / màn hình của FOCUSLY */
const APP_WORDS =
  /(focusly|focus shield|shield|nghiem ngat|strict|pomodoro|phien (hoc|tap trung)|tap trung|flashcard|bo the|the ghi nho|on tap|quiz|bo cau hoi|on thi|ky thi|tai lieu|thu vien|ban be|ket ban|xep hang|tin nhan|nhan tin|nhom|chan |bo chan|thu hoi|chuyen tiep|bong bong|phong hoc|lop hoc|giao bai|bao cao tuan|chuoi ngay|streak|nhiem vu|ke hoach|mon hoc|muc tieu|nhat ky phan tam|quick reset|tien ich|extension|widget|thong bao|che do toi|giao dien|ngon ngu|cap nhat|gop y|bao loi|tro choi|game|ghep cap|dung hay sai|khu vuon|hat giong|trong cay|garden|sudoku|2048|hit tho|tro ly ai|dong bo|study room|class|deck|card|friend|block|message|bubble|dark mode|theme|notification|update)/;

const sectionById = (lang: 'vi' | 'en', id: string) => G[lang].find((s) => s.id === id);

function rank(question: string, lang: 'vi' | 'en') {
  // dòng tiêu đề (kèm từ khoá) quan trọng hơn từng ý lẻ
  const hits = bm25(DOCS[lang], question)
    .map((h) => (h.doc.id.endsWith('#t') ? { ...h, score: h.score * 1.6 } : h))
    .sort((a, b) => b.score - a.score);
  // điểm mục = ý khớp nhất + một phần các ý khớp tiếp theo (tránh mục dài thắng chỉ vì nhiều ý)
  const per = new Map<string, number[]>();
  for (const h of hits.slice(0, 20)) per.set(h.doc.source!, [...(per.get(h.doc.source!) ?? []), h.score]);
  const sections = [...per.entries()].map(([id, sc]) => [id, sc[0] + 0.25 * (sc[1] ?? 0) + 0.15 * (sc[2] ?? 0)] as [string, number]).sort((a, b) => b[1] - a[1]);
  return { hits, sections };
}

/** Câu trả lời trực tiếp cho câu hỏi cách dùng app, hoặc null nếu không chắc */
export function helpAnswer(question: string, vi: boolean): string | null {
  const q = fold(question);
  if (!APP_WORDS.test(q) || !HOW.test(q)) return null;
  const lang = vi ? 'vi' : 'en';
  const { hits, sections } = rank(question, lang);
  if (!sections.length || sections[0][1] < 3) return null;
  const sec = sectionById(lang, sections[0][0]);
  if (!sec) return null;
  // các ý khớp nhất trong mục (giữ thứ tự gốc), luôn kèm các bước nếu có
  const inSec = hits.filter((h) => h.doc.source === sec.id && h.doc.id.includes('#p'));
  const top = inSec[0]?.score ?? 0;
  const best = new Set(inSec.filter((h) => h.score >= top * 0.6).slice(0, 3).map((h) => h.doc.id));
  const points = sec.points.filter((_, i) => best.has(`${sec.id}#p${i}`));
  const lines = [`**${sec.title}**`, sec.intro, ''];
  if (sec.steps?.length) lines.push(vi ? '**Cách làm:**' : '**How to:**', ...sec.steps.map((s, i) => `${i + 1}. ${s}`), '');
  const shown = points.length ? points : sec.steps?.length ? [] : sec.points.slice(0, 4);
  if (shown.length) lines.push(...shown.map((p) => `- ${p}`), '');
  if (sec.tip) lines.push(`💡 ${sec.tip}`, '');
  const more = sections.slice(1, 3).map(([id]) => sectionById(lang, id)?.title).filter(Boolean);
  if (more.length) lines.push(vi ? `_Xem thêm trong Hướng dẫn: ${more.join(' · ')}_` : `_See also in the Guide: ${more.join(' · ')}_`);
  else lines.push(vi ? '_Xem đầy đủ ở mục Hướng dẫn sử dụng._' : '_See the full Guide for more._');
  return lines.join('\n').trim();
}

/** Ngữ cảnh "cách dùng FOCUSLY" cho LLM (rỗng nếu câu hỏi không liên quan tới app) */
export function helpContext(question: string, vi: boolean): string {
  const q = fold(question);
  if (!APP_WORDS.test(q)) return '';
  const lang = vi ? 'vi' : 'en';
  const { sections } = rank(question, lang);
  const top = sections.filter(([, s]) => s >= 2).slice(0, 2);
  return top
    .map(([id]) => {
      const s = sectionById(lang, id)!;
      return [`## ${s.title}`, s.intro, ...(s.steps ?? []).map((x, i) => `${i + 1}. ${x}`), ...s.points.map((p) => `- ${p}`), s.tip ? `Mẹo: ${s.tip}` : ''].filter(Boolean).join('\n');
    })
    .join('\n\n')
    .slice(0, 4000);
}
