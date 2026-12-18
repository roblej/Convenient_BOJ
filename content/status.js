// Convenient BOJ — 채점 현황 페이지
// 분할 화면의 [제출]로 열린 제출 탭(B)에서만 동작한다.
// 1) 제출 직후 이 페이지가 열리면 포커스를 문제 탭(A)으로 돌려 달라고 백그라운드에 알린다.
// 2) B는 뒤에서 채점 결과를 읽어 storage로 A에 전달하고, 채점이 끝나면 백그라운드가 B를 닫는다.
// 3) 맞았습니다!! 이면 백준허브가 GitHub에 업로드할 때까지 잠시 기다렸다가 닫는다.
(() => {
  if (globalThis.__cbojStatusLoaded) return;
  globalThis.__cbojStatusLoaded = true;
  const ext = globalThis.chrome;
  const FINAL = globalThis.CBOJ_FINAL;
  const parseRow = globalThis.cbojParseRow;
  const send = (msg) => Promise.resolve(ext.runtime.sendMessage(msg)).catch(() => ({}));
  const defaultWait = globalThis.CBOJ_DEFAULTS ? globalThis.CBOJ_DEFAULTS.waitBaekjoonHub : true;
  let waitBaekjoonHub = defaultWait;

  send({ type: 'cboj:is-submit-window' }).then((r) => {
    if (!r || !r.isSubmitWindow) return;
    ext.storage.sync.get({ waitBaekjoonHub: defaultWait }, (sv) => {
      waitBaekjoonHub = !!(sv && sv.waitBaekjoonHub);
      ext.storage.local.get({ cbojWatch: null }, ({ cbojWatch: w }) => {
        if (!w || Date.now() - w.at > 15 * 60 * 1000) return;
        send({ type: 'cboj:submitted' }); // A로 포커스 돌려주기
        watch(w);
      });
    });
  });

  function watch(w) {
    let solId = sessionStorage.getItem('cbojSolId');
    let last = '';
    let lastChange = Date.now();

    const S = globalThis.CBOJ_SEL.status;
    const findRow = () => {
      if (solId) return document.getElementById(S.rowIdPrefix + solId);
      return [...document.querySelectorAll(S.rows)]
        .find((tr) => tr.querySelector(`a[href="/problem/${w.pid}"]`));
    };

    const tick = () => {
      const tr = findRow();
      if (!tr) return;
      const row = parseRow(tr);
      if (!solId) { solId = row.id; sessionStorage.setItem('cbojSolId', solId); }
      const sig = [row.text, row.memory, row.time].join('|');
      if (sig === last) return;
      last = sig;
      lastChange = Date.now();
      const done = FINAL.includes(row.key);
      if (!done) {
        ext.storage.local.set({ cbojJudge: { token: w.token, stage: 'judging', ...row } });
        return;
      }
      observer.disconnect();
      clearInterval(fallback);
      ext.storage.local.remove('cbojWatch');
      sessionStorage.removeItem('cbojSolId');
      if (waitBaekjoonHub && (row.key === 'ac' || row.key === 'pac')) {
        ext.storage.local.set({ cbojJudge: { token: w.token, stage: 'done', ...row, bxh: 'waiting' } });
        send({ type: 'cboj:judge-waiting' });
        waitForBaekjoonHub(solId, w, row, tr);
      } else {
        ext.storage.local.set({ cbojJudge: { token: w.token, stage: 'done', ...row } });
        send({ type: 'cboj:judge-done' }); // 백그라운드가 이 창을 닫는다
      }
    };

    const observer = new MutationObserver(tick);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    // 실시간 갱신이 멈춘 것처럼 보이면 페이지를 다시 불러온다.
    const fallback = setInterval(() => {
      if (Date.now() - lastChange > 6000) location.reload();
    }, 2000);
    tick();
  }

  function waitForBaekjoonHub(solId, w, row, initialTr) {
    const S = globalThis.CBOJ_SEL.status;
    const START_TIMEOUT = 15000; // 백준허브가 시작되는지 기다리는 시간
    const UPLOAD_TIMEOUT = 40000; // 업로드가 시작된 뒤 끝날 때까지 기다리는 시간
    const FAIL_GRACE = 4000; // markuploadfailed 뒤에도 업로드가 마무리될 시간을 조금 더 준다
    let finished = false;
    let uploading = false;
    let startTimer = 0;
    let uploadTimer = 0;
    let failTimer = 0;
    let poll = 0;
    let observer = null;

    const getRow = () => (solId && document.getElementById(S.rowIdPrefix + solId)) || initialTr || null;

    const read = () => {
      const rowEl = getRow();
      if (!rowEl) return { state: 'none', url: '' };
      const el = rowEl.querySelector('#BaekjoonHub_progress_elem');
      const hasDone = !!el && el.classList.contains('markuploaded');
      const hasFailed = !!el && el.classList.contains('markuploadfailed');
      const active = !!el && el.classList.contains('BaekjoonHub_progress');
      let url = '';
      if (hasDone) {
        const anchor = rowEl.querySelector('#BaekjoonHub_progress_anchor_element');
        if (anchor && typeof anchor.href === 'string' && /^https:\/\/github\.com\//.test(anchor.href)) url = anchor.href;
      }
      let state;
      if (hasDone) state = 'done';
      else if (hasFailed) state = 'failed';
      else if (active || el) state = 'uploading';
      else state = 'none';
      return { state, url };
    };

    const write = (bxh, url) => {
      const next = { token: w.token, stage: 'done', ...row, bxh };
      if (url) next.bxhUrl = url;
      ext.storage.local.set({ cbojJudge: next });
    };

    const finish = (bxh, url) => {
      if (finished) return;
      finished = true;
      if (observer) observer.disconnect();
      clearTimeout(startTimer);
      clearTimeout(uploadTimer);
      clearTimeout(failTimer);
      clearInterval(poll);
      write(bxh, url);
      send({ type: 'cboj:judge-done' }); // 백그라운드가 이 창을 닫는다
    };

    const check = () => {
      if (finished) return;
      const { state, url } = read();
      if (state === 'done') {
        clearTimeout(failTimer);
        failTimer = 0;
        finish('done', url);
        return;
      }
      if (state === 'failed') {
        if (!failTimer) {
          failTimer = setTimeout(() => {
            failTimer = 0;
            finish('failed', url);
          }, FAIL_GRACE);
        }
        return;
      }
      if (state === 'uploading' && !uploading) {
        uploading = true;
        clearTimeout(startTimer);
        uploadTimer = setTimeout(() => finish('timeout', url), UPLOAD_TIMEOUT);
        write('uploading', url);
      }
    };

    observer = new MutationObserver(check);
    observer.observe(document.querySelector('#status-table tbody') || document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'href', 'id'] });
    poll = setInterval(check, 500);
    startTimer = setTimeout(() => { if (!uploading) finish('none'); }, START_TIMEOUT);
    check();
  }
})();
