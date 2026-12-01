/**
 * Đồng bộ nội dung trang "Hướng dẫn sử dụng" (web/src/lib/guide.ts) sang
 * backend/src/data/appGuide.json để Trợ lý AI trả lời được cách dùng FOCUSLY.
 * Chạy sau mỗi lần sửa guide.ts:  node scripts/sync-app-guide.cjs
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const ts = require(path.join(root, 'web/node_modules/typescript'));
const src = fs.readFileSync(path.join(root, 'web/src/lib/guide.ts'), 'utf8').replace(/^import .*$/m, '');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const m = { exports: {} };
new Function('module', 'exports', 'require', js)(m, m.exports, require);
const out = {};
for (const lang of Object.keys(m.exports.GUIDE)) out[lang] = m.exports.GUIDE[lang].map(({ icon, ...s }) => s);
fs.writeFileSync(path.join(root, 'backend/src/data/appGuide.json'), JSON.stringify(out, null, 1));
console.log('✓ appGuide.json:', Object.entries(out).map(([k, v]) => `${k} ${v.length} mục`).join(', '));
