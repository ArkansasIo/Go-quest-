#!/usr/bin/env node
/**
 * Packages the web build for itch.io: zips dist/ so that index.html sits at the top of the
 * archive, which is what itch.io's HTML player looks for. Run `npm run build:itch`.
 *
 * Writes itch/lanterns-of-aelmoor-web.zip. Uses only Node's own zlib, so it needs no packages.
 */
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync, existsSync } from 'fs';
import { join, relative, resolve, sep } from 'path';
import { fileURLToPath } from 'url';
import { deflateRawSync } from 'zlib';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = join(root, 'dist');
const outDir = join(root, 'itch');
const out = join(outDir, 'lanterns-of-aelmoor-web.zip');

/** itch.io's limits for an HTML game (https://itch.io/docs/creators/html5). */
const MAX_FILES = 1000;
const MAX_FILE_BYTES = 200 * 1024 * 1024;
const MAX_TOTAL_BYTES = 500 * 1024 * 1024;

const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [ path ];
});

const crcTable = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return c >>> 0;
});
const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) {
        c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
};

let files;
try {
    files = walk(dist).sort();
} catch {
    console.error('No dist/ folder. Run `npm run build` first (or use `npm run build:itch`).');
    process.exit(1);
}
if (!files.some((f) => relative(dist, f) === 'index.html')) {
    console.error('dist/index.html is missing: the build did not finish.');
    process.exit(1);
}

// A ZIP can be structurally valid and still show a white screen if its HTML entry point
// points at missing JS/CSS files. Validate every local entry-point reference before packaging.
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const entryReferences = [
    ...[ ...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi) ].map((match) => match[1]),
    ...[ ...html.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["']/gi) ].map((match) => match[1]),
];
const missingEntryFiles = entryReferences.filter((reference) => {
    if (/^(?:[a-z]+:|\/\/|#|data:)/i.test(reference)) {
        return false;
    }
    const clean = decodeURIComponent(reference.split(/[?#]/, 1)[0]);
    const target = resolve(dist, clean);
    return (!target.startsWith(dist + sep) && target !== join(dist, 'index.html')) || !existsSync(target);
});
if (missingEntryFiles.length) {
    console.error('The itch.io entry page references missing files:\n  ' + missingEntryFiles.join('\n  '));
    process.exit(1);
}
if (!entryReferences.some((reference) => /\.js(?:[?#]|$)/i.test(reference))) {
    console.error('The itch.io entry page has no JavaScript module. Refusing to package a blank game.');
    process.exit(1);
}

const problems = [];
if (files.length > MAX_FILES) {
    problems.push(`${files.length} files (itch.io allows ${MAX_FILES})`);
}
let total = 0;
const local = [];
const central = [];
let offset = 0;
const DOS_TIME = 0;
const DOS_DATE = (1 << 5) | 1; // 1980-01-01, so the zip is the same on every build
for (const file of files) {
    const name = relative(dist, file).split(sep).join('/');
    const data = readFileSync(file);
    total += data.length;
    if (data.length > MAX_FILE_BYTES) {
        problems.push(`${name} is ${(data.length / 1048576).toFixed(1)} MB (itch.io allows 200 MB per file)`);
    }
    const packed = deflateRawSync(data, { level: 9 });
    const useDeflate = packed.length < data.length;
    const body = useDeflate ? packed : data;
    const crc = crc32(data);
    const nameBuf = Buffer.from(name, 'utf8');

    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x0800, 6); // UTF-8 names
    head.writeUInt16LE(useDeflate ? 8 : 0, 8);
    head.writeUInt16LE(DOS_TIME, 10);
    head.writeUInt16LE(DOS_DATE, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(body.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(nameBuf.length, 26);
    head.writeUInt16LE(0, 28);
    local.push(head, nameBuf, body);

    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(useDeflate ? 8 : 0, 10);
    dir.writeUInt16LE(DOS_TIME, 12);
    dir.writeUInt16LE(DOS_DATE, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(body.length, 20);
    dir.writeUInt32LE(data.length, 24);
    dir.writeUInt16LE(nameBuf.length, 28);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, nameBuf);

    offset += head.length + nameBuf.length + body.length;
}
if (total > MAX_TOTAL_BYTES) {
    problems.push(`${(total / 1048576).toFixed(1)} MB unpacked (itch.io allows 500 MB)`);
}
if (problems.length) {
    console.error(`The build is too big for itch.io's HTML player:\n  ${problems.join('\n  ')}`);
    process.exit(1);
}

const centralBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralBuf.length, 12);
end.writeUInt32LE(offset, 16);

mkdirSync(outDir, { recursive: true });
const zip = Buffer.concat([ ...local, centralBuf, end ]);
writeFileSync(out, zip);
console.log(`Wrote ${relative(root, out)}: ${files.length} files, ${(total / 1048576).toFixed(1)} MB unpacked, ${(zip.length / 1048576).toFixed(1)} MB zipped.`);
console.log('Upload it on itch.io as a "HTML" project and tick "This file will be played in the browser".');
