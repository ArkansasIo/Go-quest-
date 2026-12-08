// Crash-safe storage for the realm server's realm.json (accounts, sessions, cloud saves and the rest).
//
//   write()   writes a temporary file, syncs it to disk, then renames it over realm.json, so a crash or
//             power cut leaves either the old file or the new one, never half of one
//   backup()  copies the current realm.json into backups/ (realm-<UTC time>.json), keeping the newest few
//   load()    reads realm.json. If it is unreadable, it is renamed to realm.json.corrupt-<time> (so starting
//             the server never overwrites the only copy of player data) and the newest readable backup is
//             used. A finished temporary file left by a crash mid-save is used when realm.json is missing
//             or unreadable. Deleting realm.json on purpose still resets the realm: backups are only
//             restored when realm.json is there but unreadable.
'use strict';
const fs = require('fs'), path = require('path');

function createStore({ file, backupDir = path.join(path.dirname(file), 'backups'), keepBackups = 24, log = null } = {}) {
  const tmp = file + '.tmp';
  const note = (level, msg, data) => { if (log && log[level]) log[level](msg, data); };
  // realm data is always an object; `null`, an array or a bare value is as unusable as broken JSON
  const readJson = (f) => {
    const v = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('realm data is not an object');
    return v;
  };
  const stamp = (t = new Date()) => t.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  /** Writes `text` to `target` through a synced temporary file and an atomic rename. */
  function writeAtomic(target, text) {
    const part = target + '.tmp';
    const fd = fs.openSync(part, 'w');
    try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(part, target);
    // sync the folder too, so the rename itself survives a power cut (not possible on Windows)
    try { const dfd = fs.openSync(path.dirname(target), 'r'); try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); } } catch (e) { /* best effort */ }
  }

  function write(data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeAtomic(file, JSON.stringify(data));
  }

  /** Newest first. */
  function listBackups() {
    try { return fs.readdirSync(backupDir).filter((n) => /^realm-\d{8}T\d{6}Z\.json$/.test(n)).sort().reverse().map((n) => path.join(backupDir, n)); }
    catch (e) { return []; }
  }

  /** Copies the current realm.json into the backup folder and prunes old copies. Returns the backup path. */
  function backup(now = new Date()) {
    if (!fs.existsSync(file)) return null;
    fs.mkdirSync(backupDir, { recursive: true });
    const target = path.join(backupDir, `realm-${stamp(now)}.json`);
    writeAtomic(target, fs.readFileSync(file, 'utf8'));
    for (const old of listBackups().slice(keepBackups)) { try { fs.unlinkSync(old); } catch (e) { /* already gone */ } }
    return target;
  }

  /**
   * Returns { data, source } where source is 'file', 'tmp', 'backup:<name>' or 'empty'. `data` is the
   * stored object (or null when nothing usable was found).
   */
  function load(now = new Date()) {
    let mainBroken = false;
    if (fs.existsSync(file)) {
      try { return { data: readJson(file), source: 'file' }; }
      catch (e) {
        mainBroken = true;
        const aside = `${file}.corrupt-${stamp(now)}`;
        try { fs.renameSync(file, aside); note('error', 'realm data unreadable; moved aside and kept', { file, keptAs: aside, err: e }); }
        catch (err) { note('error', 'realm data unreadable and could not be moved aside', { file, err }); throw err; }
      }
    }
    // a crash between writing the temporary file and renaming it leaves a complete .tmp behind
    if (fs.existsSync(tmp)) {
      try { const data = readJson(tmp); note('warn', 'recovered realm data from an unfinished save', { file: tmp }); return { data, source: 'tmp' }; }
      catch (e) { note('warn', 'ignoring an unreadable unfinished save', { file: tmp }); }
    }
    if (!mainBroken) return { data: null, source: 'empty' };
    for (const b of listBackups()) {
      try { const data = readJson(b); note(mainBroken ? 'error' : 'warn', 'restored realm data from a backup', { file: b }); return { data, source: 'backup:' + path.basename(b) }; }
      catch (e) { note('warn', 'skipping an unreadable backup', { file: b }); }
    }
    return { data: null, source: 'empty' };
  }

  return { file, backupDir, load, write, backup, listBackups };
}

module.exports = { createStore };
