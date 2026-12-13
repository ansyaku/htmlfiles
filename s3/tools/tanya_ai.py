#!/usr/bin/env python3
"""Kirim satu prompt ke Codex (ChatGPT, dengan web search) dan Gemini (agy) sekaligus, tunggu keduanya.

  python3 s3/tools/tanya_ai.py prompt.md            # hasil: prompt.codex.txt dan prompt.gemini.txt di sebelah prompt.md
  python3 s3/tools/tanya_ai.py prompt.md --only codex

Tips prompt yang terbukti jalan:
  - Minta keluaran "Return ONLY a JSON array: [{...}]" + field "url" dan "evidence" (kutipan singkat) supaya bisa dicek.
  - Satu baris per item dengan id (mis. nomor krow kampus) supaya mudah dicocokkan balik.
  - Jangan masukkan data pribadi (agama, nama, email, dsb.) ke prompt.
  - Bandingkan dua jawaban; pakai yang cocok + ada kutipan, cek sendiri yang berbeda (curl halaman sumbernya).
"""
import subprocess, sys, os, threading, time
GEMINI_MODEL = 'gemini-4-neon-high'
p = sys.argv[1]; base = os.path.splitext(p)[0]; only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
prompt = open(p).read()
def codex():
    with open(p) as f:
        subprocess.run(['codex', '--search', 'exec', '--skip-git-repo-check', '-s', 'read-only', '-o', base + '.codex.txt', '-'],
                       stdin=f, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def gemini():
    r = subprocess.run(['agy', '--model', GEMINI_MODEL, '-p', prompt], capture_output=True, text=True)
    open(base + '.gemini.txt', 'w').write(r.stdout + r.stderr)
jobs = [threading.Thread(target=f) for n, f in (('codex', codex), ('gemini', gemini)) if only in (None, n)]
t0 = time.time(); [j.start() for j in jobs]; [j.join() for j in jobs]
print(f'selesai dalam {time.time()-t0:.0f} detik →', ', '.join(x for x in (base + '.codex.txt', base + '.gemini.txt') if os.path.exists(x)))
