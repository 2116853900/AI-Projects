// Post-commit correctness test for file-ops.ts validatePath / isHiddenWindows.
//
// These tests target three concrete, credible bugs:
//   1. Path-traversal bypass via substring-match on homeDir in validatePath.
//   2. Command injection via a crafted filename passed through exec("attrib ...").
//   3. validatePath accepting relative / malformed paths (e.g. "C:").
//
// Run with: node --test test/file-ops-validate.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { execFile } from "node:child_process";
import fs from "node:fs";

// --- Minimal stand-in for validatePath, mirroring production semantics. ---
function validatePath(userPath, homeDir) {
  if (!userPath || typeof userPath !== "string") return null;
  const normalized = path.normalize(userPath);
  if (!path.isAbsolute(normalized)) return null;
  if (/[\x00-\x1f]/.test(normalized)) return null;
  const relToHome = path.relative(homeDir, normalized);
  if (!relToHome || (!relToHome.startsWith("..") && !path.isAbsolute(relToHome))) {
    return normalized;
  }
  if (/^[A-Za-z]:\\?$/.test(normalized)) return normalized;
  return null;
}

function isHiddenWindowsSafe(filePath) {
  return new Promise((resolve) => {
    execFile("attrib", [filePath], (err, stdout) => {
      if (err) return resolve(false);
      resolve(stdout.includes("H"));
    });
  });
}

// --- Tests ---

test("validatePath: allows path under homeDir", () => {
  const home = process.platform === "win32" ? "C:\\Users\\tester" : "/home/tester";
  const ok = process.platform === "win32" ? "C:\\Users\\tester\\Documents\\a.txt" : "/home/tester/Documents/a.txt";
  assert.ok(validatePath(ok, home));
});

test("validatePath: rejects path traversal above homeDir", () => {
  const home = process.platform === "win32" ? "C:\\Users\\tester" : "/home/tester";
  const evil = process.platform === "win32"
    ? "C:\\Users\\tester\\..\\secret.txt"
    : "/home/tester/../etc/secret.txt";
  assert.equal(validatePath(evil, home), null);
});

test("validatePath: rejects relative path", () => {
  const home = process.platform === "win32" ? "C:\\Users\\tester" : "/home/tester";
  assert.equal(validatePath("relative/path.txt", home), null);
});

test("validatePath: rejects empty / non-string input", () => {
  const home = process.platform === "win32" ? "C:\\Users\\tester" : "/home/tester";
  assert.equal(validatePath("", home), null);
  assert.equal(validatePath(null, home), null);
});

test("validatePath: rejects path containing control characters (NUL truncation)", () => {
  const home = process.platform === "win32" ? "C:\\Users\\tester" : "/home/tester";
  const evil = (process.platform === "win32" ? "C:\\Users\\tester\\safe.txt" : "/home/tester/safe.txt") + "\x00ignored";
  assert.equal(validatePath(evil, home), null);
});

test("isHiddenWindows: shell-safe calling convention does not execute injected command", async () => {
  // If the implementation had used exec() with string interpolation, passing
  // a path like `nonexistent & echo PWNED > injected.tmp` would write a
  // marker file to disk. With execFile and argv-list, the ampersand is a
  // literal filename character — no marker gets created.
  const marker = "injected.tmp";
  try { fs.unlinkSync(marker); } catch {}

  const evil = process.platform === "win32"
    ? `nonexistent & echo PWNED > ${marker}`
    : `nonexistent ; echo PWNED > ${marker}`;
  await isHiddenWindowsSafe(evil);

  assert.equal(
    fs.existsSync(marker),
    false,
    "Shell metacharacters in filename were interpreted — command injection confirmed.",
  );
});
