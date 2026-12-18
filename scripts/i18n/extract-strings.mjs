// Lists the site's English copy that has no Hindi yet in src/i18n/hi.json.
//   node scripts/i18n/extract-strings.mjs              -> count and the first missing strings
//   node scripts/i18n/extract-strings.mjs out.json     -> write the missing ones (string -> file) for translation
// It reads JSX text, text-like props and fields (title, label, description...), template
// strings and the glossary. `Updated ${n} min ago` and JSX "Updated {n} min ago" both become
// "Updated {0} min ago", the form src/i18n/dom-translate.ts looks up with the numbers taken out.
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const REPO = process.cwd() + "/";
const ts = createRequire(REPO + "package.json")("typescript");
const files = execSync("git ls-files 'src/**/*.tsx' 'src/**/*.ts' && git ls-files --others --exclude-standard 'src/**/*.tsx' 'src/**/*.ts'", { cwd: REPO, encoding: "utf8" })
  .split("\n").filter((f) => f && !f.includes("/test/") && !f.endsWith(".d.ts") && !f.includes("integrations/") && !f.includes("i18n/"));
const TEXT_PROPS = /^(title|description|label|placeholder|aria-label|alt|eyebrow|subtitle|heading|caption|text|short|long|q|a|question|answer|note|hint|summary|body|cta|ctaLabel|tagline|blurb|empty|emptyText|emptyTitle|explainer|sub|desc|detail|tooltip|help|message|lede|intro|what|why|how|meta|badge|unit|suffix|prefix|footnote|source|subtext|kicker|action|actionLabel|loadingText|fallback|headline|reason|tip|info|label2|titleText)$/;
const SKIP_ATTRS = /^(className|class|href|to|id|key|src|srcSet|type|role|rel|target|name|value|htmlFor|variant|size|side|align|style|data-.*|d|viewBox|fill|stroke|as|lang|dir|autoComplete|inputMode|pattern|method|action|encType|sizes|loading|decoding|fetchPriority)$/;
const SKIP_CALLS = /^(cn|clsx|cva|twMerge|console\.\w+|fetch|useQuery|supabase.*|navigate|new URL|URL|encodeURIComponent|setSearchParams|localStorage\.\w+|sessionStorage\.\w+|document\.\w+|t|getTerm|format\w*|Intl\..*|toLocale\w*|addEventListener|querySelector\w*|matchMedia|RegExp|split|join|replace\w*|startsWith|endsWith|includes|indexOf|test|match|padStart|toFixed)$/;
const out = new Map();
const keep = (s) => /[A-Za-z]{2}/.test(s) && !/^[A-Z0-9_./:-]+$/.test(s) && !/^(https?:|mailto:|tel:|\/|#|\.|[a-z][\w-]*:)/.test(s) && !(/^[a-z][\w-]*$/.test(s)) && !/^[\w-]+\.(png|jpe?g|svg|webp|json|ts|tsx)$/.test(s) && !/[{};]\s*$/.test(s.replace(/\{\d+\}/g, ""));
const add = (raw, f) => { const s = raw.replace(/\s+/g, " ").trim(); if (s && keep(s) && !out.has(s)) out.set(s, f); };
const tmpl = (n) => { if (ts.isTemplateExpression(n)) { let s = n.head.text; n.templateSpans.forEach((sp, i) => { s += `{${i}}` + sp.literal.text; }); return s; } return null; };
const calleeName = (c) => c.expression.getText().replace(/\s+/g, "");
function inSkippedContext(n) {
  for (let p = n.parent; p; p = p.parent) {
    if (ts.isJsxAttribute(p)) { const nm = p.name.getText(); return SKIP_ATTRS.test(nm) || !(TEXT_PROPS.test(nm) || /Label$|Text$|Title$/.test(nm)); }
    if (ts.isCallExpression(p)) { const nm = calleeName(p); if (SKIP_CALLS.test(nm) || SKIP_CALLS.test(nm.split(".").pop())) return true; }
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isElementAccessExpression(p) || ts.isTypeNode(p) || ts.isCaseClause(p)) return true;
    if (ts.isBinaryExpression(p) && /^(===|!==|==|!=|in)$/.test(p.operatorToken.getText())) return true;
    if (ts.isPropertyAssignment(p) && p.initializer !== n && !ts.isParenthesizedExpression(n)) {}
    if (ts.isPropertyAssignment(p)) { const nm = p.name.getText().replace(/["']/g, ""); return !(TEXT_PROPS.test(nm) || /Label$|Text$|Title$/.test(nm)); }
    if (ts.isJsxExpression(p) && p.parent && (ts.isJsxElement(p.parent) || ts.isJsxFragment(p.parent))) return false;
    if (ts.isVariableDeclaration(p) || ts.isReturnStatement(p) || ts.isArrayLiteralExpression(p) || ts.isConditionalExpression(p) || ts.isBinaryExpression(p) || ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression?.(p) || ts.isArrowFunction(p) || ts.isTemplateSpan(p) || ts.isJsxExpression(p)) continue;
    return true;
  }
  return true;
}
for (const f of files) {
  const src = ts.createSourceFile(f, readFileSync(REPO + f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isJsxText(n)) add(n.text, f);
    else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) { if (!inSkippedContext(n)) add(n.text, f); }
    else if (ts.isTemplateExpression(n)) { if (!inSkippedContext(n)) add(tmpl(n), f); }
    if (ts.isCallExpression(n) && f.endsWith("lib/glossary.ts") && n.expression.getText() === "g") {
      [1, 3, 4].forEach((i) => { const a = n.arguments[i]; if (a && (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a))) add(a.text, f); });
    }
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
      // "Updated {mins} min ago": React renders separate text nodes; keep the whole sentence too.
      const kids = n.children.filter((c) => !(ts.isJsxText(c) && c.containsOnlyTriviaWhiteSpaces));
      if (kids.length > 1 && kids.some((c) => ts.isJsxText(c)) && kids.every((c) => ts.isJsxText(c) || (ts.isJsxExpression(c) && c.expression && !ts.isJsxElement(c.expression) && !ts.isConditionalExpression(c.expression) && !ts.isBinaryExpression(c.expression) && !ts.isCallExpression(c.expression) || (ts.isJsxExpression(c) && c.expression && ts.isCallExpression(c.expression) && !/map$/.test(calleeName(c.expression)))))) {
        let s = "", i = 0; for (const c of kids) s += ts.isJsxText(c) ? c.text : (ts.isStringLiteral(c.expression) ? c.expression.text : `{${i++}}`);
        if (i > 0) add(s, f);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(src);
}
const hindi = existsSync(REPO + "src/i18n/hi.json") ? JSON.parse(readFileSync(REPO + "src/i18n/hi.json", "utf8")) : {};
const missing = [...out].filter(([s]) => !(s in hindi));
console.log(`${out.size} strings in ${files.length} files; ${missing.length} without Hindi`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(Object.fromEntries(missing), null, 1));
else missing.slice(0, 20).forEach(([s, f]) => console.log(`  ${f}: ${s.slice(0, 100)}`));
