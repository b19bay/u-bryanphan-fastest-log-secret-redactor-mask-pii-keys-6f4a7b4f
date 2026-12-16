import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

// The three patterns name only ASCII characters, and every match is pure
// ASCII, so working on the input decoded as latin1 (one char per byte) and
// writing it back as latin1 is byte-identical to working on decoded UTF-8:
// non-ASCII bytes pass through untouched, CR and a missing final LF included.

// Characters allowed in an email local part: [A-Za-z0-9._%+-]
const LOCAL = new Uint8Array(256);
for (let c = 0; c < 256; c++) {
  const letter = (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  const digit = c >= 48 && c <= 57;
  if (letter || digit || c === 46 || c === 95 || c === 37 || c === 43 || c === 45) {
    LOCAL[c] = 1;
  }
}

// The email pattern /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
// scanned from the '@' instead of from every position (the plain pattern
// retries its greedy local part at each word character). For a given '@'
// the domain half is matched by the pattern's own domain regex, which keeps
// its greedy give-back exactly (a@b.co1 -> [EMAIL]1). The local half is the
// maximal run of local characters ending at the '@', clamped to the end of
// the previous match, because the leftmost match using this '@' starts at
// the beginning of that run. A '@' with no local character before it, or
// whose domain does not match, cannot start a match, so scanning resumes
// just after it; a match resumes just after its last letter. That is the
// same leftmost, non-overlapping sequence the global pattern produces.
function redactEmails(s) {
  const domain = /@[A-Za-z0-9.-]+\.[A-Za-z][A-Za-z]+/g;
  let m;
  let out = '';
  let last = 0; // first index not yet copied to out
  let pos = 0; // matches may not start before here
  let any = false;
  while ((m = domain.exec(s)) !== null) {
    const at = m.index;
    let start = at;
    while (start > pos && LOCAL[s.charCodeAt(start - 1)]) start--;
    if (start < at) {
      const end = at + m[0].length;
      out += s.slice(last, start) + '[EMAIL]';
      any = true;
      last = end;
      pos = end;
      domain.lastIndex = end;
    } else {
      domain.lastIndex = at + 1;
    }
  }
  return any ? out + s.slice(last) : s;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];

let text = readFileSync(inDir + '/' + name, 'latin1');
// Keys first: /(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, with the first twelve
// body characters unrolled and [\w-] for the same ASCII class.
text = text.replace(
  /(?:[sp]k|mfk)_[\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-]*/g,
  '[KEY]',
);
text = redactEmails(text);
// Cards last: /\b(?:\d{4}[- ]?){3}\d{4}\b/g, unrolled digit by digit;
// each gap is either one '-' or space, or nothing.
text = text.replace(
  /\b\d\d\d\d(?:[- ]\d\d\d\d|\d\d\d\d)(?:[- ]\d\d\d\d|\d\d\d\d)(?:[- ]\d\d\d\d|\d\d\d\d)\b/g,
  '[CARD]',
);

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, text, 'latin1');
