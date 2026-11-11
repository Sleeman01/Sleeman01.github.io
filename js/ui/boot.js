// Boot sequence: a short, skippable uplink log. Resolves when done or skipped.
const LINES = [
  ['', 'BIOS ORBIT-1 v2.6 · haifa-node-01'],
  ['ok', '[ ok ] mounting /home/sleeman'],
  ['ok', '[ ok ] terraform apply · 0 to destroy'],
  ['ok', '[ ok ] kube-apiserver ready · 8 nodes'],
  ['ai', '[ ai ] waking agent crew …'],
  ['ok', '[ ok ] argocd sync · Healthy'],
  ['warn', '[ >> ] establishing uplink'],
];

export function runBoot({ skip = false } = {}) {
  const root = document.getElementById('boot');
  const log = root && root.querySelector('.boot__log');
  const bar = root && root.querySelector('.boot__bar i');
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      document.documentElement.classList.add('booted');
      removeEventListener('keydown', finish); removeEventListener('pointerdown', finish);
      resolve();
    };
    if (!root || skip || sessionStorageGet('booted')) { finish(); return; }
    addEventListener('keydown', finish); addEventListener('pointerdown', finish);
    let i = 0;
    const step = () => {
      if (done) return;
      if (i < LINES.length) {
        const [cls, text] = LINES[i];
        const span = document.createElement('span'); if (cls) span.className = cls; span.textContent = text + '\n';
        log.appendChild(span);
        bar.style.width = `${((i + 1) / LINES.length) * 100}%`;
        i++;
        setTimeout(step, 150 + Math.random() * 90);
      } else {
        sessionStorageSet('booted', '1');
        setTimeout(finish, 260);
      }
    };
    setTimeout(step, 120);
  });
}
function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch { return null; } }
function sessionStorageSet(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } }
