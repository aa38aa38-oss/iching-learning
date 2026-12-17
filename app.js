// 易學堂 — 互動邏輯與模擬器引擎

const STORAGE_PROGRESS_KEY = 'iching_academy_progress_v1';
const STORAGE_JOURNAL_KEY = 'iching_academy_journal_v1';
const STORAGE_MASTERY_KEY = 'iching_academy_mastery_v1';

// 全域狀態
let completedLessons = new Set(JSON.parse(localStorage.getItem(STORAGE_PROGRESS_KEY) || '[]'));
let journalEntries = JSON.parse(localStorage.getItem(STORAGE_JOURNAL_KEY) || '[]');
let masteredHexagrams = new Set(JSON.parse(localStorage.getItem(STORAGE_MASTERY_KEY) || '[]'));

// 64卦系列記憶館狀態（預設上火系列，呼應用戶學習法）
const SERIES_DISPLAY_ORDER = ['qian', 'kun', 'dui', 'xun', 'zhen', 'gen', 'li', 'kan'];
let studioAxis = 'upper'; // 'upper' | 'lower'
let studioSeriesId = 'li';
let studioMode = 'stories'; // 'stories' | 'flashcards' | 'quiz'
let flashcardDeck = [];
let flashcardIdx = 0;
let flashcardFlipped = false;
let seriesQuizItems = [];
let seriesQuizIdx = 0;
let seriesQuizScore = 0;
let seriesQuizAnswered = false;

// 各課互動狀態
let selectedTrigramId = 'qian';
let trigramGameStreak = 0;
let currentTrigramTarget = null;

let builderUpper = 'kun';
let builderLower = 'qian'; // 預設「地天泰」讓新手一進來就看到超有名的好卦！
let selectedLinePos = 0;

let demoCoins = [3, 3, 2]; // 3=背(陽), 2=字(陰)
let probSimCounts = { 6: 0, 7: 0, 8: 0, 9: 0 };
let probSimTotal = 0;
// 第四課動爻示範預設本卦：水雷屯 (#3) [1,0,0, 0,1,0] (下震100, 上坎010)
let transformBaseLines = [1, 0, 0, 0, 1, 0];
let transformMovingSet = new Set([0]); // 預設初爻動

// 第五課實戰卜卦狀態
let liveTosses = []; // 每個元素: { coins:[3,2,3], sum:8, baseBit:0, isMoving:false, changedBit:0, label:'少陰' }
let isTossing = false;

// 第六課案例與測驗狀態
let activeCaseIdx = 0;
let finalQuizAnswers = {};

// ============== 共用工具函數 ==============

function renderYaoHTML(bit, isMoving = false, extraClass = '') {
  const movingCls = isMoving ? ' moving' : '';
  if (bit === 1) {
    return `<div class="yao-line${movingCls} ${extraClass}"><div class="yao-yang"></div></div>`;
  }
  return `<div class="yao-line${movingCls} ${extraClass}"><div class="yao-yin"><span></span><span></span></div></div>`;
}

function renderTrigramLinesHTML(bits, small = false) {
  // bits: "100" (index 0=bottom, index 2=top)，顯示時由上往下繪製 (index 2, 1, 0)
  const arr = bits.split('').map(Number);
  const cls = small ? '' : '';
  return [2, 1, 0].map(i => renderYaoHTML(arr[i], false, cls)).join('');
}

function getLinesFromHexagram(hex) {
  const lower = TRIGRAM_MAP[hex.lower].bits.split('').map(Number);
  const upper = TRIGRAM_MAP[hex.upper].bits.split('').map(Number);
  return [...lower, ...upper];
}

function renderCoinHTML(val, index, clickable = false, spinning = false) {
  const isYang = val === 3;
  const cls = `coin ${isYang ? 'yang-face' : 'yin-face'}${spinning ? ' spinning' : ''}`;
  const clickAttr = clickable ? `onclick="toggleDemoCoin(${index})"` : '';
  const topTxt = isYang ? '☀' : '通';
  const botTxt = isYang ? '紋' : '寶';
  const label = isYang ? '背面 (陽・3分)' : '字面 (陰・2分)';
  return `
    <div class="${cls}" ${clickAttr} title="${clickable ? '點擊翻轉這枚銅錢' : ''}">
      <span class="coin-text-top">${topTxt}</span>
      <div class="coin-hole"></div>
      <span class="coin-text-bottom">${botTxt}</span>
      <span class="coin-face-label">${label}</span>
    </div>
  `;
}

// ============== 導覽與進度管理 ==============

function navigateTo(sectionId) {
  document.querySelectorAll('.lesson-section').forEach(sec => {
    sec.classList.toggle('active', sec.id === sectionId);
  });
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.target === sectionId);
  });
  // 手機版收合選單
  document.getElementById('sidebar').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function completeLesson(lessonId, nextTarget) {
  completedLessons.add(lessonId);
  localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify([...completedLessons]));
  updateProgressUI();
  if (nextTarget) navigateTo(nextTarget);
}

function updateProgressUI() {
  const total = 6;
  const doneCount = completedLessons.size;
  document.getElementById('progressText').textContent = `${doneCount} / ${total} 課完成`;
  document.getElementById('progressBarFill').style.width = `${Math.round((doneCount / total) * 100)}%`;
  for (let i = 1; i <= total; i++) {
    const el = document.getElementById(`check-lesson${i}`);
    if (el) el.textContent = completedLessons.has(`lesson${i}`) ? '✓' : '';
  }
}

// ============== 第一課：太極演變器與小測驗 ==============

function renderEvolutionStage(stage) {
  const canvas = document.getElementById('evoCanvas');
  document.querySelectorAll('#evoTabs .stage-tab').forEach(t => {
    t.classList.toggle('active', Number(t.dataset.stage) === stage);
  });

  if (stage === 0) {
    canvas.innerHTML = `
      <div style="font-size:74px;line-height:1.1;margin-bottom:8px;">☯</div>
      <h4 class="serif" style="font-size:20px;margin-bottom:6px;">太極（尚未分化的整體）</h4>
      <p style="font-size:14.5px;color:var(--ink-secondary);max-width:520px;margin:0 auto;">
        一切事物的起點都是混沌一體的「太極」，裡面同時潛藏著陰與陽兩種力量。點擊上方「1. 兩儀」看看它如何一分為二！
      </p>
    `;
  } else if (stage === 1) {
    canvas.innerHTML = `
      <h4 class="serif" style="font-size:20px;margin-bottom:6px;">兩儀（1 條爻 → 2 種基本狀態）</h4>
      <p style="font-size:14px;color:var(--ink-secondary);">太極分化出「陽」與「陰」，這是構成易經最基本的兩個積木。</p>
      <div class="evo-nodes">
        <div class="evo-node">
          <div class="evo-lines">${renderYaoHTML(1)}</div>
          <strong>陽儀（剛・動）</strong>
        </div>
        <div class="evo-node">
          <div class="evo-lines">${renderYaoHTML(0)}</div>
          <strong>陰儀（柔・靜）</strong>
        </div>
      </div>
    `;
  } else if (stage === 2) {
    const four = [
      { name: '太陽', desc: '陽上加陽（如盛夏）', bits: [1, 1] },
      { name: '少陰', desc: '陽上加陰（如秋季）', bits: [1, 0] },
      { name: '少陽', desc: '陰上加陽（如春季）', bits: [0, 1] },
      { name: '太陰', desc: '陰上加陰（如寒冬）', bits: [0, 0] }
    ];
    canvas.innerHTML = `
      <h4 class="serif" style="font-size:20px;margin-bottom:6px;">四象（2 條爻 → 2×2 = 4 種階段）</h4>
      <p style="font-size:14px;color:var(--ink-secondary);">在陰陽之上再各疊加一陰一陽，就呈現出春夏秋冬、成長循環的四種狀態。</p>
      <div class="evo-nodes">
        ${four.map(f => `
          <div class="evo-node">
            <div class="evo-lines">${renderYaoHTML(f.bits[1])}${renderYaoHTML(f.bits[0])}</div>
            <strong>${f.name}</strong>
            <span style="font-size:12px;color:var(--ink-muted);">${f.desc}</span>
          </div>
        `).join('')}
      </div>
    `;
  } else {
    canvas.innerHTML = `
      <h4 class="serif" style="font-size:20px;margin-bottom:6px;">八卦（3 條爻 → 2×2×2 = 8 種自然原型）</h4>
      <p style="font-size:14px;color:var(--ink-secondary);">四象再往上疊加第三條爻，就誕生了代表天、澤、火、雷、風、水、山、地的「八卦」！</p>
      <div class="evo-nodes">
        ${TRIGRAMS.map(t => `
          <div class="evo-node" style="min-width:105px;">
            <div class="evo-lines">${renderTrigramLinesHTML(t.bits)}</div>
            <strong>${t.name}（${t.nature}）</strong>
            <span style="font-size:12px;color:var(--gold);">${t.mnemonic}</span>
          </div>
        `).join('')}
      </div>
    `;
  }
}

function checkMiniQuiz(id, isCorrect, btnEl, feedbackText) {
  const parent = btnEl.parentElement;
  parent.querySelectorAll('.quiz-option').forEach(b => {
    b.classList.remove('correct', 'wrong');
  });
  btnEl.classList.add(isCorrect ? 'correct' : 'wrong');
  const fb = document.getElementById(`${id}-feedback`);
  fb.innerHTML = `<div class="highlight-box ${isCorrect ? 'bamboo' : 'cinnabar'}" style="margin:0;">${isCorrect ? '✅ ' : '💡 '}${feedbackText}</div>`;
}

// ============== 第二課：八卦探索器與速記小遊戲 ==============

function renderTrigramExplorer() {
  const grid = document.getElementById('trigramGrid');
  grid.innerHTML = TRIGRAMS.map(t => `
    <div class="trigram-tile ${t.id === selectedTrigramId ? 'selected' : ''}" onclick="selectTrigram('${t.id}')">
      <span class="trigram-symbol">${t.symbol}</span>
      <strong class="serif" style="font-size:17px;">${t.name}卦</strong>
      <div style="font-size:12.5px;color:var(--ink-secondary);">${t.natureIcon} ${t.nature}｜${t.mnemonic}</div>
    </div>
  `).join('');

  const t = TRIGRAM_MAP[selectedTrigramId];
  document.getElementById('trigramDetail').innerHTML = `
    <div class="trigram-visual-big">
      <div class="evo-lines" style="gap:9px;">
        ${t.bits.split('').reverse().map(b => renderYaoHTML(Number(b))).join('')}
      </div>
      <div style="font-size:22px;font-weight:700;color:${t.color};" class="serif">${t.name}為${t.nature} ${t.natureIcon}</div>
      <span class="chip" style="margin:0;">口訣：${t.mnemonic}</span>
    </div>
    <div>
      <h4 class="serif" style="font-size:21px;margin-bottom:6px;">${t.name}卦（${t.symbol}）— ${t.attribute}</h4>
      <p style="font-size:14.5px;color:var(--ink-secondary);margin-bottom:10px;">
        <strong>形狀記憶法：</strong>${t.mnemonicDesc}
      </p>
      <p style="font-size:14.5px;color:var(--ink-primary);">
        <strong>現代生活聯想：</strong>${t.modernMetaphor}
      </p>
      <div class="trigram-meta-grid">
        <div class="meta-pill"><span>自然象徵</span><strong>${t.natureIcon} ${t.nature}</strong></div>
        <div class="meta-pill"><span>家庭角色</span><strong>${t.family}</strong></div>
        <div class="meta-pill"><span>對應方位</span><strong>${t.direction}</strong></div>
        <div class="meta-pill"><span>人體部位</span><strong>${t.body}</strong></div>
      </div>
    </div>
  `;
}

function selectTrigram(id) {
  selectedTrigramId = id;
  renderTrigramExplorer();
}

function nextTrigramQuestion() {
  const target = TRIGRAMS[Math.floor(Math.random() * TRIGRAMS.length)];
  currentTrigramTarget = target;

  // 隨機挑 3 個干擾項
  const others = TRIGRAMS.filter(t => t.id !== target.id)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  const options = [target, ...others].sort(() => Math.random() - 0.5);

  document.getElementById('tgSymbol').textContent = target.symbol;
  document.getElementById('tgHint').textContent = `口訣提示：想一想「${target.mnemonic[0]}__」？`;
  document.getElementById('tgFeedback').textContent = '';

  document.getElementById('tgOptions').innerHTML = options.map(opt => `
    <button class="quiz-option" style="text-align:center;margin-bottom:0;" onclick="answerTrigramGame('${opt.id}', this)">
      <strong class="serif" style="font-size:17px;">${opt.name}</strong>（${opt.natureIcon} ${opt.nature}）
    </button>
  `).join('');
}

function answerTrigramGame(choiceId, btnEl) {
  const fb = document.getElementById('tgFeedback');
  const allBtns = document.querySelectorAll('#tgOptions .quiz-option');
  allBtns.forEach(b => b.disabled = true);

  if (choiceId === currentTrigramTarget.id) {
    trigramGameStreak++;
    btnEl.classList.add('correct');
    fb.style.color = 'var(--bamboo)';
    fb.textContent = `🎉 答對了！${currentTrigramTarget.symbol} 就是「${currentTrigramTarget.name}為${currentTrigramTarget.nature}」（${currentTrigramTarget.mnemonic}）！`;
  } else {
    trigramGameStreak = 0;
    btnEl.classList.add('wrong');
    fb.style.color = 'var(--cinnabar)';
    fb.textContent = `💡 再記一次：${currentTrigramTarget.symbol} 是「${currentTrigramTarget.name}為${currentTrigramTarget.nature}」— ${currentTrigramTarget.mnemonic}。`;
  }
  document.getElementById('tgScore').textContent = `目前連勝：${trigramGameStreak} 題`;
  setTimeout(nextTrigramQuestion, 1500);
}

// ============== 第三課：互動組卦台與六爻位階 ==============

function renderHexBuilder() {
  const upperPicker = document.getElementById('upperPicker');
  const lowerPicker = document.getElementById('lowerPicker');

  upperPicker.innerHTML = TRIGRAMS.map(t => `
    <button class="picker-btn ${t.id === builderUpper ? 'active' : ''}" onclick="setBuilderTrigram('upper','${t.id}')">
      <div style="font-size:20px;line-height:1.1;">${t.symbol}</div>
      <div style="font-size:12px;">${t.name}(${t.nature})</div>
    </button>
  `).join('');

  lowerPicker.innerHTML = TRIGRAMS.map(t => `
    <button class="picker-btn ${t.id === builderLower ? 'active' : ''}" onclick="setBuilderTrigram('lower','${t.id}')">
      <div style="font-size:20px;line-height:1.1;">${t.symbol}</div>
      <div style="font-size:12px;">${t.name}(${t.nature})</div>
    </button>
  `).join('');

  const hex = HEXAGRAM_BY_TRIGRAMS[`${builderUpper}_${builderLower}`];
  const upT = TRIGRAM_MAP[builderUpper];
  const lowT = TRIGRAM_MAP[builderLower];
  const lines = getLinesFromHexagram(hex);

  document.getElementById('hexBuilderResult').innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:22px;align-items:center;margin-bottom:16px;">
      <div style="background:var(--bg-card);border:1px solid var(--border-soft);border-radius:var(--radius-md);padding:16px 20px;text-align:center;min-width:160px;">
        <div class="hex-stack" style="gap:6px;">
          ${[5,4,3,2,1,0].map(i => `
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:11px;color:${i >= 3 ? 'var(--cinnabar)' : 'var(--bamboo)'};width:28px;">${LINE_POSITIONS[i].name}</span>
              ${renderYaoHTML(lines[i])}
            </div>
          `).join('')}
        </div>
        <div style="font-size:12px;color:var(--ink-muted);margin-top:8px;">上${upT.name}(${upT.nature}) ＋ 下${lowT.name}(${lowT.nature})</div>
      </div>

      <div style="flex:1;min-width:220px;">
        <div style="font-size:12.5px;color:var(--gold);font-weight:700;">第 ${hex.num} 卦</div>
        <h4 class="serif" style="font-size:28px;margin:2px 0 6px;">${hex.symbol} ${hex.fullName}（${hex.name}卦）</h4>
        <div style="font-size:13.5px;color:var(--ink-secondary);margin-bottom:8px;"><strong>原文卦辭：</strong>${hex.judgment}</div>
        <div class="keyword-chips">
          ${hex.keywords.map(k => `<span class="chip">${k}</span>`).join('')}
        </div>
      </div>
    </div>

    <p style="font-size:14.5px;margin-bottom:12px;"><strong>🌿 卦象白話拆解：</strong>${hex.summary}</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
      <div class="meta-pill"><span>💼 事業與決策</span>${hex.career}</div>
      <div class="meta-pill"><span>💬 人際與感情</span>${hex.relationship}</div>
      <div class="meta-pill"><span>🧭 行動建議</span>${hex.advice}</div>
    </div>
  `;
}

function setBuilderTrigram(pos, id) {
  if (pos === 'upper') builderUpper = id;
  else builderLower = id;
  renderHexBuilder();
}

function randomHexagram() {
  builderUpper = TRIGRAMS[Math.floor(Math.random() * 8)].id;
  builderLower = TRIGRAMS[Math.floor(Math.random() * 8)].id;
  renderHexBuilder();
}

function renderPositionExplorer() {
  const stack = document.getElementById('positionInteractiveStack');
  // 範例用「水雷屯」或標準六爻線條呈現，讓用戶點選每一爻
  const sampleBits = [1, 0, 1, 0, 1, 0];
  stack.innerHTML = [5, 4, 3, 2, 1, 0].map(i => `
    <div class="hex-line-row interactive ${i === selectedLinePos ? 'selected-pos' : ''}" onclick="selectLinePos(${i})">
      <span class="line-label">${LINE_POSITIONS[i].name}</span>
      ${renderYaoHTML(sampleBits[i], i === selectedLinePos)}
      <span class="line-marker" style="font-size:12px;color:${i >= 3 ? 'var(--cinnabar)' : 'var(--bamboo)'};width:66px;">
        ${i >= 3 ? '上卦(外)' : '下卦(內)'}
      </span>
    </div>
  `).join('');

  const pos = LINE_POSITIONS[selectedLinePos];
  document.getElementById('positionDetailBox').innerHTML = `
    <span class="section-tag" style="margin-bottom:8px;">第 ${selectedLinePos + 1} 階・${pos.role}</span>
    <h4 class="serif" style="font-size:23px;margin-bottom:8px;">${pos.name}：${pos.stage}</h4>
    <p style="font-size:14.5px;margin-bottom:14px;">${pos.summary}</p>
    <div class="highlight-box bamboo" style="margin:0;">
      <strong>🎯 實戰解卦提示：</strong>${pos.tip}
    </div>
  `;
}

function selectLinePos(idx) {
  selectedLinePos = idx;
  renderPositionExplorer();
}

// ============== 第四課：銅錢實驗室與動爻變卦 ==============

function renderDemoCoins() {
  const row = document.getElementById('demoCoinsRow');
  row.innerHTML = demoCoins.map((val, i) => renderCoinHTML(val, i, true, false)).join('');

  const sum = demoCoins.reduce((a, b) => a + b, 0);
  const infoMap = {
    6: { title: '老陰（6 分・三字面）', prob: '1/8（12.5%）', bit: 0, moving: true, mark: '× 動爻', desc: '陰氣走到極致！本卦畫「陰爻 (⚋)」，但因為物極必反，在變卦中會翻轉成「陽爻 (⚊)」。' },
    7: { title: '少陽（7 分・一背兩字）', prob: '3/8（37.5%）', bit: 1, moving: false, mark: '靜爻', desc: '穩定的陽爻！本卦與變卦都保持「陽爻 (⚊)」，不發生變化。' },
    8: { title: '少陰（8 分・兩背一字）', prob: '3/8（37.5%）', bit: 0, moving: false, mark: '靜爻', desc: '穩定的陰爻！本卦與變卦都保持「陰爻 (⚋)」，不發生變化。' },
    9: { title: '老陽（9 分・三背面）', prob: '1/8（12.5%）', bit: 1, moving: true, mark: '○ 動爻', desc: '陽氣走到極致！本卦畫「陽爻 (⚊)」，但因為物極必反，在變卦中會翻轉成「陰爻 (⚋)」。' }
  };
  const info = infoMap[sum];

  document.getElementById('demoCoinResult').innerHTML = `
    <div style="font-size:15px;color:var(--ink-secondary);margin-bottom:8px;">
      算式：<strong>${demoCoins.join(' + ')} = ${sum} 分</strong>　｜　出現機率：<strong style="color:var(--gold);">${info.prob}</strong>
    </div>
    <div style="display:flex;align-items:center;justify-content:center;gap:14px;margin:10px 0;">
      ${renderYaoHTML(info.bit, info.moving, 'large')}
      <span style="font-weight:700;font-size:18px;color:${info.moving ? 'var(--cinnabar)' : 'var(--ink-primary)'};" class="serif">
        ${info.title}（${info.mark}）
      </span>
    </div>
    <p style="font-size:14px;color:var(--ink-secondary);max-width:540px;margin:6px auto 0;">${info.desc}</p>
  `;
}

function renderCoinProbabilityChart() {
  const rows = [
    { score: 6, name: '老陰（× 動爻）', fraction: '1/8', pct: 12.5, moving: true, combos: '1 種組合：(2, 2, 2) 三枚皆正面' },
    { score: 7, name: '少陽（靜爻）', fraction: '3/8', pct: 37.5, moving: false, combos: '3 種組合：(2, 2, 3)、(2, 3, 2)、(3, 2, 2) 兩正一反' },
    { score: 8, name: '少陰（靜爻）', fraction: '3/8', pct: 37.5, moving: false, combos: '3 種組合：(3, 3, 2)、(3, 2, 3)、(2, 3, 3) 一正兩反' },
    { score: 9, name: '老陽（○ 動爻）', fraction: '1/8', pct: 12.5, moving: true, combos: '1 種組合：(3, 3, 3) 三枚皆背面' }
  ];

  const chart = document.getElementById('coinProbChart');
  if (!chart) return;

  chart.innerHTML = rows.map(r => {
    const simCount = probSimCounts[r.score];
    const simPct = probSimTotal > 0 ? ((simCount / probSimTotal) * 100).toFixed(1) : null;
    // 用 50% 當滿格讓 12.5% 與 37.5% 的 1:3 視覺對比更鮮明
    const theoryWidth = (r.pct / 50) * 100;
    const simWidth = simPct !== null ? Math.min(100, (Number(simPct) / 50) * 100) : 0;

    return `
      <div class="prob-row ${r.moving ? 'is-moving' : ''}">
        <div class="prob-row-head">
          <div>
            <strong class="serif" style="font-size:16px;color:${r.moving ? 'var(--cinnabar)' : 'var(--ink-primary)'};">
              ${r.score} 分・${r.name}
            </strong>
          </div>
          <div style="font-size:13.5px;font-weight:700;">
            理論機率：${r.fraction}（${r.pct.toFixed(1)}%）
            ${simPct !== null ? `<span style="color:var(--gold);margin-left:10px;">｜ 實測：${simCount} 次（${simPct}%）</span>` : ''}
          </div>
        </div>
        <div class="prob-bar-track" title="理論機率 ${r.pct}%">
          <div class="prob-bar-fill ${r.moving ? 'moving' : 'static'}" style="width:${theoryWidth}%;"></div>
        </div>
        ${simPct !== null ? `
          <div class="prob-bar-track" style="height:7px;margin-top:5px;" title="模擬實測 ${simPct}%">
            <div class="prob-bar-fill sim" style="width:${simWidth}%;"></div>
          </div>
        ` : ''}
        <div class="prob-combos">${r.combos}</div>
      </div>
    `;
  }).join('');

  const statusEl = document.getElementById('simStatusText');
  if (statusEl) {
    if (probSimTotal === 0) {
      statusEl.textContent = '尚未開始模擬（點擊按鈕大量擲銅錢，觀察實測比例如何逼近理論值！）';
    } else {
      const movingPct = (((probSimCounts[6] + probSimCounts[9]) / probSimTotal) * 100).toFixed(1);
      const staticPct = (((probSimCounts[7] + probSimCounts[8]) / probSimTotal) * 100).toFixed(1);
      const yinPct = (((probSimCounts[6] + probSimCounts[8]) / probSimTotal) * 100).toFixed(1);
      const yangPct = (((probSimCounts[7] + probSimCounts[9]) / probSimTotal) * 100).toFixed(1);
      statusEl.innerHTML = `已累計模擬 <strong>${probSimTotal.toLocaleString()}</strong> 次 — 實測靜爻 <strong>${staticPct}%</strong> / 動爻 <strong>${movingPct}%</strong>；陰爻 <strong>${yinPct}%</strong> / 陽爻 <strong>${yangPct}%</strong>`;
    }
  }
}

function runCoinProbabilitySim(times) {
  for (let i = 0; i < times; i++) {
    const sum = (Math.random() < 0.5 ? 2 : 3) + (Math.random() < 0.5 ? 2 : 3) + (Math.random() < 0.5 ? 2 : 3);
    probSimCounts[sum]++;
    probSimTotal++;
  }
  renderCoinProbabilityChart();
}

function resetCoinProbabilitySim() {
  probSimCounts = { 6: 0, 7: 0, 8: 0, 9: 0 };
  probSimTotal = 0;
  renderCoinProbabilityChart();
}

function toggleDemoCoin(idx) {
  demoCoins[idx] = demoCoins[idx] === 3 ? 2 : 3;
  renderDemoCoins();
}

function renderTransformArena() {
  const baseHex = getHexagramByLines(transformBaseLines);
  const changedLines = transformBaseLines.map((b, i) => transformMovingSet.has(i) ? (b === 1 ? 0 : 1) : b);
  const changedHex = getHexagramByLines(changedLines);
  const movingIndices = [...transformMovingSet].sort((a, b) => a - b);

  document.getElementById('transformArena').innerHTML = `
    <div style="text-align:center;">
      <div style="font-size:12.5px;color:var(--ink-muted);font-weight:700;">本卦（當下現況・點任一爻設為動爻）</div>
      <h4 class="serif" style="font-size:22px;margin:4px 0 12px;">${baseHex.symbol} ${baseHex.fullName}</h4>
      <div class="hex-stack">
        ${[5,4,3,2,1,0].map(i => {
          const isM = transformMovingSet.has(i);
          const mark = isM ? (transformBaseLines[i] === 1 ? '○ 動' : '× 動') : '';
          return `
            <div class="hex-line-row interactive" onclick="toggleTransformMoving(${i})" title="點擊切換是否為動爻">
              <span class="line-label">${LINE_POSITIONS[i].name}</span>
              ${renderYaoHTML(transformBaseLines[i], isM)}
              <span class="line-marker">${mark}</span>
            </div>
          `;
        }).join('')}
      </div>
      <div style="font-size:13px;color:var(--ink-secondary);margin-top:10px;">${baseHex.keywords.join('・')}</div>
    </div>

    <div class="transform-arrow">
      ${movingIndices.length > 0 ? '➔' : '＝'}
      <div style="font-size:12px;color:var(--ink-muted);font-weight:500;">${movingIndices.length} 個動爻</div>
    </div>

    <div style="text-align:center;">
      <div style="font-size:12.5px;color:var(--ink-muted);font-weight:700;">${movingIndices.length > 0 ? '變卦（未來趨勢・動爻已翻轉）' : '靜卦（無動爻，不產生變卦）'}</div>
      <h4 class="serif" style="font-size:22px;margin:4px 0 12px;color:${movingIndices.length > 0 ? 'var(--cinnabar)' : 'var(--ink-primary)'};">
        ${changedHex.symbol} ${changedHex.fullName}
      </h4>
      <div class="hex-stack">
        ${[5,4,3,2,1,0].map(i => {
          const isM = transformMovingSet.has(i);
          return `
            <div class="hex-line-row">
              <span class="line-label">${LINE_POSITIONS[i].name}</span>
              ${renderYaoHTML(changedLines[i], isM)}
              <span class="line-marker" style="color:var(--bamboo);">${isM ? '已變' : ''}</span>
            </div>
          `;
        }).join('')}
      </div>
      <div style="font-size:13px;color:var(--ink-secondary);margin-top:10px;">${changedHex.keywords.join('・')}</div>
    </div>
  `;

  const guide = getInterpretationGuide(movingIndices);
  document.getElementById('transformRuleBox').innerHTML = `
    <strong>📜 解卦焦點（朱熹斷卦法）：${guide.ruleTitle}</strong><br />
    ${guide.ruleDetail}
  `;
}

function toggleTransformMoving(idx) {
  if (transformMovingSet.has(idx)) transformMovingSet.delete(idx);
  else transformMovingSet.add(idx);
  renderTransformArena();
}

// ============== 第五課：實戰卜卦模擬室 ==============

function setPresetQuestion(text) {
  const input = document.getElementById('divQuestionInput');
  input.value = text;
  checkQuestionQuality();
}

function checkQuestionQuality() {
  const val = document.getElementById('divQuestionInput').value.trim();
  const hint = document.getElementById('questionQualityHint');
  if (!val) {
    hint.textContent = '';
    return;
  }
  if (val.length < 8) {
    hint.innerHTML = '💡 <span style="color:var(--gold);">小建議：問題可以寫得更具體一點（加上你的選項或時間範圍，解卦會更精準喔！）</span>';
  } else if (/發財|中樂透|這輩子|永遠/.test(val)) {
    hint.innerHTML = '💡 <span style="color:var(--cinnabar);">小建議：試著把範圍縮小到「未來 3～6 個月」且「你自己可以採取行動」的具體決策！</span>';
  } else {
    hint.innerHTML = '✅ <span style="color:var(--bamboo);">這是一個很清晰的好問題！深呼吸靜心後，就可以開始搖出第一爻。</span>';
  }
}

function renderLiveCoins(coins = [3, 2, 3], spinning = false) {
  document.getElementById('liveCoinsRow').innerHTML = coins.map((c, i) => renderCoinHTML(c, i, false, spinning)).join('');
}

function generateSingleToss() {
  const coins = [0, 1, 2].map(() => (Math.random() < 0.5 ? 3 : 2));
  const sum = coins[0] + coins[1] + coins[2];
  const baseBit = (sum === 7 || sum === 9) ? 1 : 0;
  const isMoving = (sum === 6 || sum === 9);
  const changedBit = isMoving ? (baseBit === 1 ? 0 : 1) : baseBit;
  const labelMap = { 6: '老陰 (× 動爻)', 7: '少陽 (靜爻)', 8: '少陰 (靜爻)', 9: '老陽 (○ 動爻)' };
  return { coins, sum, baseBit, isMoving, changedBit, label: labelMap[sum] };
}

function tossOneLine() {
  if (isTossing || liveTosses.length >= 6) return;
  isTossing = true;
  const toss = generateSingleToss();
  renderLiveCoins(toss.coins, true);

  setTimeout(() => {
    liveTosses.push(toss);
    isTossing = false;
    updateLiveDivinationUI();
  }, 660);
}

function quickCompleteDivination() {
  if (isTossing) return;
  while (liveTosses.length < 6) {
    liveTosses.push(generateSingleToss());
  }
  renderLiveCoins(liveTosses[5].coins, false);
  updateLiveDivinationUI();
}

function resetDivination() {
  liveTosses = [];
  isTossing = false;
  renderLiveCoins([3, 2, 3], false);
  document.getElementById('divResultContainer').style.display = 'none';
  updateLiveDivinationUI();
}

function updateLiveDivinationUI() {
  const count = liveTosses.length;
  document.getElementById('tossProgressLabel').textContent = `${count} / 6 爻`;

  const btn = document.getElementById('tossCoinBtn');
  const quickBtn = document.getElementById('quickDivBtn');
  if (count < 6) {
    btn.disabled = false;
    quickBtn.disabled = false;
    btn.textContent = `🪙 搖出第 ${count + 1} 爻（${LINE_POSITIONS[count].name}）`;
  } else {
    btn.disabled = true;
    quickBtn.disabled = true;
    btn.textContent = '✨ 六爻已成！請查看下方教學解卦報告';
  }

  const logEl = document.getElementById('tossLog');
  logEl.innerHTML = liveTosses.map((t, idx) => `
    <div class="toss-log-item ${t.isMoving ? 'is-moving' : ''}">
      <div><strong>${LINE_POSITIONS[idx].name}</strong>（${t.coins.map(c => c === 3 ? '背' : '字').join('・')} = ${t.sum}分）</div>
      <div style="display:flex;align-items:center;gap:12px;">
        ${renderYaoHTML(t.baseBit, t.isMoving)}
        <span style="min-width:96px;text-align:right;font-weight:700;color:${t.isMoving ? 'var(--cinnabar)' : 'var(--ink-secondary)'};">${t.label}</span>
      </div>
    </div>
  `).join('');

  if (count === 6) {
    renderDivinationReport();
  }
}

function renderDivinationReport() {
  const baseLines = liveTosses.map(t => t.baseBit);
  const changedLines = liveTosses.map(t => t.changedBit);
  const movingIndices = liveTosses.map((t, i) => t.isMoving ? i : -1).filter(i => i !== -1);

  const baseHex = getHexagramByLines(baseLines);
  const changedHex = getHexagramByLines(changedLines);
  const baseUp = TRIGRAM_MAP[baseHex.upper];
  const baseLow = TRIGRAM_MAP[baseHex.lower];
  const guide = getInterpretationGuide(movingIndices);
  const question = document.getElementById('divQuestionInput').value.trim() || '（未輸入特定問題・練習起卦）';

  const container = document.getElementById('divResultContainer');
  container.style.display = 'block';
  container.innerHTML = `
    <div class="card" style="border:2px solid var(--cinnabar);">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
        <div>
          <span class="section-tag">步驟三・結構化教學解卦報告</span>
          <h3 class="serif" style="font-size:24px;">所問之事：「${escapeHTML(question)}」</h3>
        </div>
        <button class="btn btn-bamboo btn-sm" id="saveJournalBtn" onclick="saveCurrentReading()">💾 儲存到卜卦練習日誌</button>
      </div>

      <div class="transform-arena" style="margin-bottom:18px;">
        <div style="text-align:center;">
          <div style="font-size:12.5px;color:var(--ink-muted);font-weight:700;">本卦（當下現況）</div>
          <h4 class="serif" style="font-size:24px;margin:4px 0 10px;">${baseHex.symbol} 第${baseHex.num}卦・${baseHex.fullName}</h4>
          <div class="hex-stack">
            ${[5,4,3,2,1,0].map(i => `
              <div class="hex-line-row">
                <span class="line-label">${LINE_POSITIONS[i].name}</span>
                ${renderYaoHTML(baseLines[i], liveTosses[i].isMoving)}
                <span class="line-marker">${liveTosses[i].isMoving ? (baseLines[i] === 1 ? '○ 動' : '× 動') : ''}</span>
              </div>
            `).join('')}
          </div>
          <div class="keyword-chips" style="justify-content:center;">
            ${baseHex.keywords.map(k => `<span class="chip">${k}</span>`).join('')}
          </div>
        </div>

        <div class="transform-arrow">
          ${movingIndices.length > 0 ? '➔' : '＝'}
          <div style="font-size:12px;color:var(--ink-muted);">${movingIndices.length} 動爻</div>
        </div>

        <div style="text-align:center;">
          <div style="font-size:12.5px;color:var(--ink-muted);font-weight:700;">${movingIndices.length > 0 ? '變卦（未來發展趨勢）' : '靜卦（局勢相對穩定）'}</div>
          <h4 class="serif" style="font-size:24px;margin:4px 0 10px;color:${movingIndices.length > 0 ? 'var(--cinnabar)' : 'var(--ink-primary)'};">
            ${changedHex.symbol} 第${changedHex.num}卦・${changedHex.fullName}
          </h4>
          <div class="hex-stack">
            ${[5,4,3,2,1,0].map(i => `
              <div class="hex-line-row">
                <span class="line-label">${LINE_POSITIONS[i].name}</span>
                ${renderYaoHTML(changedLines[i], liveTosses[i].isMoving)}
                <span class="line-marker" style="color:var(--bamboo);">${liveTosses[i].isMoving ? '變' : ''}</span>
              </div>
            `).join('')}
          </div>
          <div class="keyword-chips" style="justify-content:center;">
            ${changedHex.keywords.map(k => `<span class="chip">${k}</span>`).join('')}
          </div>
        </div>
      </div>

      <div class="highlight-box cinnabar">
        <strong>① 先看這次的解卦重點：${guide.ruleTitle}</strong><br />
        ${guide.ruleDetail}
      </div>

      <div style="margin:16px 0;">
        <h4 class="serif" style="font-size:18px;margin-bottom:8px;">② 本卦拆解：${baseHex.fullName}（上${baseUp.name}${baseUp.nature} ＋ 下${baseLow.name}${baseLow.nature}）</h4>
        <p style="font-size:14.5px;margin-bottom:8px;">
          ・<strong>下卦（內在/自己）是「${baseLow.name}（${baseLow.nature}）」</strong>：代表你內在呈現「${baseLow.attribute}」的狀態。<br />
          ・<strong>上卦（外在/環境）是「${baseUp.name}（${baseUp.nature}）」</strong>：代表外部局勢呈現「${baseUp.attribute}」的氛圍。<br />
          ・<strong>整體意象：</strong>${baseHex.summary}
        </p>
      </div>

      ${movingIndices.length > 0 ? `
        <div style="margin:16px 0;">
          <h4 class="serif" style="font-size:18px;margin-bottom:8px;">③ 動爻變化點與變卦趨勢（→ ${changedHex.fullName}）</h4>
          ${movingIndices.map(idx => `
            <div class="meta-pill" style="margin-bottom:8px;">
              <strong>${LINE_POSITIONS[idx].name}（${LINE_POSITIONS[idx].stage}）動：</strong>${LINE_POSITIONS[idx].tip}
            </div>
          `).join('')}
          <p style="font-size:14.5px;margin-top:8px;">
            <strong>變卦「${changedHex.fullName}」指向的趨勢：</strong>${changedHex.summary}
          </p>
        </div>
      ` : ''}

      <div class="highlight-box bamboo" style="margin-top:16px;">
        <strong>④ 實用行動指南與自我反思</strong><br />
        ・<strong>事業/決策參考：</strong>${movingIndices.length >= 3 ? changedHex.career : baseHex.career}<br />
        ・<strong>人際/情感參考：</strong>${movingIndices.length >= 3 ? changedHex.relationship : baseHex.relationship}<br />
        ・<strong>核心行動建議：</strong>${baseHex.advice}${movingIndices.length > 0 ? ` 同時朝向「${changedHex.keywords[0]}」的方向調整：${changedHex.advice}` : ''}
      </div>
    </div>
  `;
  container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function saveCurrentReading() {
  if (liveTosses.length !== 6) return;
  const baseHex = getHexagramByLines(liveTosses.map(t => t.baseBit));
  const changedHex = getHexagramByLines(liveTosses.map(t => t.changedBit));
  const movingCount = liveTosses.filter(t => t.isMoving).length;
  const question = document.getElementById('divQuestionInput').value.trim() || '練習起卦';

  journalEntries.unshift({
    date: new Date().toLocaleString('zh-TW', { hour12: false }),
    question,
    baseName: `${baseHex.symbol} ${baseHex.fullName}`,
    changedName: movingCount > 0 ? `${changedHex.symbol} ${changedHex.fullName}` : '靜卦（無變卦）',
    movingCount
  });
  journalEntries = journalEntries.slice(0, 12);
  localStorage.setItem(STORAGE_JOURNAL_KEY, JSON.stringify(journalEntries));
  renderJournal();

  const btn = document.getElementById('saveJournalBtn');
  if (btn) {
    btn.textContent = '✓ 已儲存至日誌';
    btn.disabled = true;
  }
}

function renderJournal() {
  const list = document.getElementById('journalList');
  if (!journalEntries.length) {
    list.innerHTML = `<p style="font-size:13.5px;color:var(--ink-muted);">尚無卜卦練習紀錄。完成上方六次搖卦後，可點擊「儲存到卜卦練習日誌」。</p>`;
    return;
  }
  list.innerHTML = journalEntries.map(e => `
    <div class="toss-log-item" style="margin-bottom:8px;flex-wrap:wrap;gap:8px;">
      <div>
        <div style="font-weight:700;">${escapeHTML(e.question)}</div>
        <div style="font-size:12px;color:var(--ink-muted);">${e.date}</div>
      </div>
      <div style="font-size:13.5px;font-weight:600;color:var(--cinnabar);">
        ${e.baseName} ${e.movingCount > 0 ? `➔ ${e.changedName}` : '（靜卦）'}
      </div>
    </div>
  `).join('');
}

function clearJournal() {
  journalEntries = [];
  localStorage.removeItem(STORAGE_JOURNAL_KEY);
  renderJournal();
}

// ============== 第六課：案例工坊與總測驗 ==============

function renderCaseTabs() {
  const tabs = document.getElementById('caseTabs');
  tabs.innerHTML = CASE_STUDIES.map((c, idx) => `
    <button class="stage-tab ${idx === activeCaseIdx ? 'active' : ''}" onclick="selectCase(${idx})">
      案例 ${idx + 1}：${c.category}
    </button>
  `).join('');
  renderCaseContent();
}

function selectCase(idx) {
  activeCaseIdx = idx;
  renderCaseTabs();
}

function renderCaseContent() {
  const c = CASE_STUDIES[activeCaseIdx];
  const orig = HEXAGRAM_BY_NUM[c.originalHexNum];
  const chg = HEXAGRAM_BY_NUM[c.changedHexNum];

  document.getElementById('caseContent').innerHTML = `
    <div style="background:var(--bg-paper);border:1px solid var(--border-soft);border-radius:var(--radius-md);padding:20px;">
      <span class="chip" style="margin-bottom:8px;display:inline-block;">${c.category}</span>
      <h4 class="serif" style="font-size:21px;margin-bottom:8px;">${c.title}</h4>
      <p style="font-size:14.5px;color:var(--ink-secondary);margin-bottom:10px;"><strong>情境背景：</strong>${c.background}</p>
      <div class="highlight-box" style="margin-bottom:14px;">
        <strong>所問問題：</strong>${c.question}<br />
        <strong>占得卦象：</strong>${orig.symbol} <strong>${orig.fullName}</strong>（${LINE_POSITIONS[c.movingLineIndex].name}動） ➔ 變卦 ${chg.symbol} <strong>${chg.fullName}</strong>
      </div>

      <p style="font-weight:700;margin-bottom:10px;">🤔 換你來當解卦老師：${c.challengeQuestion}</p>
      <div id="caseOptions">
        ${c.options.map((opt, idx) => `
          <button class="quiz-option" onclick="answerCase(${idx}, this)">${opt.text}</button>
        `).join('')}
      </div>
      <div id="caseFeedback" style="margin-top:12px;"></div>
    </div>
  `;
}

function answerCase(optIdx, btnEl) {
  const c = CASE_STUDIES[activeCaseIdx];
  const opt = c.options[optIdx];
  document.querySelectorAll('#caseOptions .quiz-option').forEach(b => b.classList.remove('correct', 'wrong'));
  btnEl.classList.add(opt.correct ? 'correct' : 'wrong');

  document.getElementById('caseFeedback').innerHTML = `
    <div class="highlight-box ${opt.correct ? 'bamboo' : 'cinnabar'}">
      <strong>${opt.correct ? '✅ 判斷精準！' : '💡 再想想看：'}</strong>${opt.feedback}
    </div>
    <div style="background:var(--bg-card);border:1px solid var(--border-soft);border-radius:var(--radius-sm);padding:16px;margin-top:12px;">
      <strong class="serif" style="font-size:16px;display:block;margin-bottom:8px;">📖 老師的完整拆解示範：</strong>
      ${c.teacherAnalysis.map(line => `<p style="font-size:14px;margin-bottom:6px;">${line}</p>`).join('')}
    </div>
  `;
}

function renderFinalQuiz() {
  const container = document.getElementById('finalQuizContainer');
  container.innerHTML = QUIZ_QUESTIONS.map((item, qIdx) => `
    <div style="margin-bottom:20px;padding-bottom:16px;border-bottom:1px solid var(--border-soft);">
      <p style="font-weight:700;margin-bottom:10px;">Q${qIdx + 1}. ${item.q}</p>
      <div id="fq-opts-${qIdx}">
        ${item.options.map((opt, oIdx) => `
          <button class="quiz-option" onclick="answerFinalQuiz(${qIdx}, ${oIdx}, this)">${String.fromCharCode(65 + oIdx)}. ${opt}</button>
        `).join('')}
      </div>
      <div id="fq-fb-${qIdx}" style="font-size:13.5px;margin-top:6px;"></div>
    </div>
  `).join('');
}

function answerFinalQuiz(qIdx, oIdx, btnEl) {
  const item = QUIZ_QUESTIONS[qIdx];
  const isCorrect = oIdx === item.answer;
  finalQuizAnswers[qIdx] = isCorrect;

  const optsWrap = document.getElementById(`fq-opts-${qIdx}`);
  optsWrap.querySelectorAll('.quiz-option').forEach((b, i) => {
    b.disabled = true;
    if (i === item.answer) b.classList.add('correct');
    else if (i === oIdx && !isCorrect) b.classList.add('wrong');
  });

  document.getElementById(`fq-fb-${qIdx}`).innerHTML = `
    <div class="highlight-box ${isCorrect ? 'bamboo' : 'cinnabar'}" style="margin:0;">
      <strong>${isCorrect ? '✅ 答對了！' : '❌ 差一點！'}</strong>${item.explanation}
    </div>
  `;

  if (Object.keys(finalQuizAnswers).length === QUIZ_QUESTIONS.length) {
    const score = Object.values(finalQuizAnswers).filter(Boolean).length;
    const scoreBox = document.getElementById('finalQuizScoreBox');
    scoreBox.style.display = 'block';
    const badge = score >= 7 ? '🏆 易學入門大師！你已經完全掌握易經卜卦的基本原理與應用心法！'
      : score >= 5 ? '🌟 表現很棒！核心概念都已掌握，可以把答錯的觀念再複習一下。'
      : '🌱 很棒的開始！建議回到前面的互動實驗室再玩一次，很快就能融會貫通！';
    scoreBox.innerHTML = `<strong style="font-size:17px;">測驗完成！你的成績：${score} / ${QUIZ_QUESTIONS.length} 題</strong><br />${badge}`;
  }
}

// ============== 64 卦白話速查圖鑑彈窗 ==============

function renderCatalog(keyword = '') {
  const kw = keyword.trim().toLowerCase();
  const filtered = HEXAGRAMS.filter(h => {
    if (!kw) return true;
    const up = TRIGRAM_MAP[h.upper];
    const low = TRIGRAM_MAP[h.lower];
    const haystack = `${h.num} ${h.name} ${h.fullName} ${h.keywords.join(' ')} ${h.summary} ${up.name}${up.nature} ${low.name}${low.nature}`.toLowerCase();
    return haystack.includes(kw);
  });

  document.getElementById('catalogGrid').innerHTML = filtered.map(h => `
    <div class="hex-mini-card" onclick="previewCatalogHex(${h.num})">
      <div style="font-size:11px;color:var(--ink-muted);">第 ${h.num} 卦</div>
      <div style="font-size:32px;line-height:1.15;">${h.symbol}</div>
      <strong class="serif" style="font-size:15px;">${h.fullName}</strong>
      <div style="font-size:11.5px;color:var(--gold);margin-top:2px;">${h.keywords[0]}</div>
    </div>
  `).join('');
}

function previewCatalogHex(num) {
  const h = HEXAGRAM_BY_NUM[num];
  const up = TRIGRAM_MAP[h.upper];
  const low = TRIGRAM_MAP[h.lower];
  const preview = document.getElementById('catalogDetailPreview');
  preview.style.display = 'block';
  preview.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <h4 class="serif" style="font-size:22px;">${h.symbol} 第${h.num}卦・${h.fullName}（上${up.name}${up.nature}／下${low.name}${low.nature}）</h4>
      <button class="btn btn-secondary btn-sm" onclick="document.getElementById('catalogDetailPreview').style.display='none'">收合</button>
    </div>
    <p style="font-size:13.5px;color:var(--ink-secondary);margin-bottom:6px;"><strong>卦辭：</strong>${h.judgment}</p>
    <p style="font-size:14.5px;margin-bottom:8px;">${h.summary}</p>
    <p style="font-size:13.5px;"><strong>💼 事業：</strong>${h.career}　｜　<strong>💬 感情：</strong>${h.relationship}</p>
    <p style="font-size:13.5px;color:var(--bamboo);margin-top:4px;"><strong>🧭 建議：</strong>${h.advice}</p>
  `;
  preview.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function escapeHTML(str) {
  return str.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

// ============== 64 卦系列圖像記憶館 ==============

function getSeriesHexagrams(axis, trigramId) {
  return SERIES_DISPLAY_ORDER.map(otherId => {
    const key = axis === 'upper' ? `${trigramId}_${otherId}` : `${otherId}_${trigramId}`;
    return HEXAGRAM_BY_TRIGRAMS[key];
  }).filter(Boolean);
}

function saveMastery() {
  localStorage.setItem(STORAGE_MASTERY_KEY, JSON.stringify([...masteredHexagrams]));
}

function toggleMasteredHex(num) {
  if (masteredHexagrams.has(num)) masteredHexagrams.delete(num);
  else masteredHexagrams.add(num);
  saveMastery();
  renderStudio();
}

function setStudioAxis(axis) {
  studioAxis = axis;
  document.getElementById('axisUpperBtn').classList.toggle('active', axis === 'upper');
  document.getElementById('axisLowerBtn').classList.toggle('active', axis === 'lower');
  document.getElementById('seriesPickerLabel').textContent =
    axis === 'upper'
      ? '選擇你想先攻克的「上卦能量系列」（點選切換 8 卦）：'
      : '選擇你想先攻克的「下卦能量系列」（點選切換 8 卦）：';
  initStudioDeckAndQuiz();
  renderStudio();
}

function selectStudioSeries(trigramId) {
  studioSeriesId = trigramId;
  initStudioDeckAndQuiz();
  renderStudio();
}

function setStudioMode(mode) {
  studioMode = mode;
  document.querySelectorAll('#studioModeTabs .stage-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });
  if (mode === 'flashcards') {
    initFlashcardDeck(false);
  } else if (mode === 'quiz') {
    initSeriesQuiz();
  }
  renderStudioModeContent();
}

function initStudioDeckAndQuiz() {
  initFlashcardDeck(false);
  initSeriesQuiz();
}

function initFlashcardDeck(shuffle = false) {
  flashcardDeck = [...getSeriesHexagrams(studioAxis, studioSeriesId)];
  if (shuffle) {
    flashcardDeck.sort(() => Math.random() - 0.5);
  }
  flashcardIdx = 0;
  flashcardFlipped = false;
}

function initSeriesQuiz() {
  const list = getSeriesHexagrams(studioAxis, studioSeriesId);
  seriesQuizItems = [...list]
    .sort(() => Math.random() - 0.5)
    .map((hex, idx) => {
      const others = list.filter(h => h.num !== hex.num).sort(() => Math.random() - 0.5).slice(0, 3);
      const options = [hex, ...others].sort(() => Math.random() - 0.5);
      return {
        hex,
        options,
        type: idx % 2 === 0 ? 'scene' : 'combo'
      };
    });
  seriesQuizIdx = 0;
  seriesQuizScore = 0;
  seriesQuizAnswered = false;
}

function renderStudio() {
  const totalMastered = masteredHexagrams.size;
  const pct = Math.round((totalMastered / 64) * 100);
  const badge = document.getElementById('studioMasteryBadge');
  if (badge) badge.textContent = `${totalMastered}/64`;
  const progText = document.getElementById('studioProgressText');
  if (progText) progText.textContent = `${totalMastered} / 64 卦（${pct}%）`;
  const progBar = document.getElementById('studioProgressBarFill');
  if (progBar) progBar.style.width = `${pct}%`;

  // 渲染 8 系列選擇器
  const grid = document.getElementById('seriesSelectorGrid');
  if (!grid) return;
  grid.innerHTML = SERIES_DISPLAY_ORDER.map(id => {
    const t = TRIGRAM_MAP[id];
    const hexList = getSeriesHexagrams(studioAxis, id);
    const doneInSeries = hexList.filter(h => masteredHexagrams.has(h.num)).length;
    const isActive = id === studioSeriesId;
    const allDone = doneInSeries === 8;
    const prefix = studioAxis === 'upper' ? '上' : '下';
    return `
      <button class="series-btn ${isActive ? 'active' : ''} ${allDone ? 'all-mastered' : ''}" onclick="selectStudioSeries('${id}')">
        <span style="font-size:24px;line-height:1.1;">${t.natureIcon}</span>
        <strong class="serif" style="font-size:15px;">${prefix}${t.nature}（${t.name}）</strong>
        <span class="series-count">${allDone ? '✓ 8/8' : `${doneInSeries}/8`}</span>
      </button>
    `;
  }).join('');

  // 系列總覽說明
  const activeT = TRIGRAM_MAP[studioSeriesId];
  const prefix = studioAxis === 'upper' ? '上' : '下';
  document.getElementById('seriesBanner').innerHTML = `
    <strong>${activeT.natureIcon} 目前學習系列：「${prefix}${activeT.nature}（${activeT.name}${activeT.symbol}）」八卦組</strong><br />
    ${SERIES_THEMES[studioAxis][studioSeriesId]}
  `;

  renderStudioModeContent();
}

function renderStudioModeContent() {
  const container = document.getElementById('studioModeContent');
  if (!container) return;

  if (studioMode === 'stories') {
    const list = getSeriesHexagrams(studioAxis, studioSeriesId);
    container.innerHTML = `
      <div class="story-cards-grid">
        ${list.map(h => {
          const st = HEXAGRAM_STORIES[h.num];
          const upT = TRIGRAM_MAP[h.upper];
          const lowT = TRIGRAM_MAP[h.lower];
          const lines = getLinesFromHexagram(h);
          const isDone = masteredHexagrams.has(h.num);
          return `
            <div class="story-card ${isDone ? 'mastered' : ''}">
              <div class="story-card-header">
                <div>
                  <span class="energy-formula-pill">
                    上 ${upT.natureIcon}${upT.nature}(${upT.name}) ＋ 下 ${lowT.natureIcon}${lowT.nature}(${lowT.name})
                  </span>
                  <h4 class="serif" style="font-size:21px;margin-top:6px;">
                    ${h.symbol} 第${h.num}卦・${h.fullName}
                  </h4>
                </div>
                <div class="story-mini-hex" title="六爻由下往上">
                  ${[5,4,3,2,1,0].map(i => renderYaoHTML(lines[i])).join('')}
                </div>
              </div>

              <div class="story-visual-box">
                <div class="story-scene-icon">${st.icon}</div>
                <div>
                  <div style="font-size:11.5px;color:var(--ink-muted);font-weight:700;">🖼️ 腦中圖像畫面</div>
                  <strong style="font-size:14.5px;color:var(--ink-primary);">${st.scene}</strong>
                </div>
              </div>

              <div class="story-hook">💡 ${st.hook}</div>
              <p class="story-body">${st.story}</p>

              <div style="display:flex;justify-content:space-between;align-items:center;padding-top:8px;border-top:1px solid var(--border-soft);gap:8px;">
                <span style="font-size:12px;color:var(--ink-muted);">${h.keywords.join('・')}</span>
                <button class="btn btn-sm ${isDone ? 'btn-bamboo' : 'btn-secondary'}" onclick="toggleMasteredHex(${h.num})">
                  ${isDone ? '✓ 已記住' : '標記已記住'}
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div style="text-align:center;margin-top:20px;">
        <button class="btn btn-primary" onclick="setStudioMode('flashcards')">🃏 看完這 8 個故事了！立刻用翻牌閃卡複習 →</button>
      </div>
    `;
  } else if (studioMode === 'flashcards') {
    const h = flashcardDeck[flashcardIdx];
    const st = HEXAGRAM_STORIES[h.num];
    const upT = TRIGRAM_MAP[h.upper];
    const lowT = TRIGRAM_MAP[h.lower];
    const lines = getLinesFromHexagram(h);
    const isDone = masteredHexagrams.has(h.num);

    container.innerHTML = `
      <div class="flashcard-stage">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:13.5px;color:var(--ink-secondary);">
          <span>卡片進度：<strong>${flashcardIdx + 1} / ${flashcardDeck.length}</strong> ${isDone ? '（<span style="color:var(--bamboo);font-weight:700;">✓ 已記住</span>）' : ''}</span>
          <button class="btn btn-secondary btn-sm" onclick="shuffleStudioFlashcards()">🔀 打亂順序</button>
        </div>

        <div class="flashcard-box ${flashcardFlipped ? 'flipped' : ''}" onclick="flipStudioFlashcard()">
          ${!flashcardFlipped ? `
            <span class="energy-formula-pill" style="font-size:14px;padding:6px 14px;margin-bottom:14px;">
              上卦 ${upT.natureIcon} ${upT.nature}（${upT.name}） ＋ 下卦 ${lowT.natureIcon} ${lowT.nature}（${lowT.name}）
            </span>
            <div class="hex-stack" style="gap:7px;margin:10px 0 16px;">
              ${[5,4,3,2,1,0].map(i => renderYaoHTML(lines[i])).join('')}
            </div>
            <p style="font-size:15px;font-weight:600;color:var(--ink-primary);">想一想：這兩個能量相遇會形成什麼畫面？是哪一卦？</p>
            <p style="font-size:13px;color:var(--cinnabar);margin-top:8px;">👆 點擊卡片翻面看解答與故事</p>
          ` : `
            <div style="font-size:46px;line-height:1.1;margin-bottom:6px;">${st.icon}</div>
            <h4 class="serif" style="font-size:26px;color:var(--cinnabar);margin-bottom:6px;">${h.symbol} ${h.fullName}（第 ${h.num} 卦）</h4>
            <div style="font-size:15px;font-weight:700;margin-bottom:10px;">🖼️ ${st.scene}</div>
            <div class="story-hook" style="text-align:left;width:100%;margin-bottom:10px;">💡 ${st.hook}</div>
            <p style="font-size:13.8px;color:var(--ink-secondary);text-align:left;">${st.story}</p>
          `}
        </div>

        <div class="btn-row" style="justify-content:center;">
          <button class="btn btn-secondary" onclick="prevStudioFlashcard()">← 上一張</button>
          <button class="btn btn-secondary" onclick="flipStudioFlashcard()">🔄 ${flashcardFlipped ? '翻回正面' : '翻面看答案'}</button>
          <button class="btn btn-bamboo" onclick="markFlashcardMasteredAndNext(${h.num})">✓ 記住了，下一張 →</button>
        </div>
      </div>
    `;
  } else {
    // 系列速測挑戰
    if (seriesQuizIdx >= seriesQuizItems.length) {
      const activeT = TRIGRAM_MAP[studioSeriesId];
      const prefix = studioAxis === 'upper' ? '上' : '下';
      container.innerHTML = `
        <div style="text-align:center;padding:26px 16px;background:var(--bg-paper);border-radius:var(--radius-md);border:1px solid var(--border-soft);">
          <div style="font-size:54px;margin-bottom:8px;">${seriesQuizScore >= 7 ? '🏆' : '🌟'}</div>
          <h4 class="serif" style="font-size:24px;margin-bottom:8px;">
            「${prefix}${activeT.nature}系列」速測完成！得分：${seriesQuizScore} / ${seriesQuizItems.length}
          </h4>
          <p style="font-size:14.5px;color:var(--ink-secondary);margin-bottom:18px;">
            ${seriesQuizScore === 8 ? '太神了！這個系列的 8 卦你已經完全印在腦海裡，可以挑戰下一個能量系列囉！' : '很棒的練習！多看一次答錯的圖像故事，馬上就能記牢！'}
          </p>
          <div class="btn-row" style="justify-content:center;">
            <button class="btn btn-primary" onclick="restartSeriesQuiz()">↺ 再測一次本系列</button>
            <button class="btn btn-bamboo" onclick="markCurrentSeriesAllMastered()">✓ 將本系列 8 卦全部標記已記住</button>
          </div>
        </div>
      `;
      return;
    }

    const q = seriesQuizItems[seriesQuizIdx];
    const st = HEXAGRAM_STORIES[q.hex.num];
    const upT = TRIGRAM_MAP[q.hex.upper];
    const lowT = TRIGRAM_MAP[q.hex.lower];

    const promptHTML = q.type === 'scene'
      ? `
        <div style="font-size:38px;margin-bottom:6px;">${st.icon}</div>
        <div style="font-size:13px;color:var(--gold);font-weight:700;margin-bottom:4px;">看圖像畫面猜卦象</div>
        <h4 class="serif" style="font-size:21px;margin-bottom:8px;">「${st.scene}」</h4>
        <p style="font-size:14px;color:var(--ink-secondary);">${st.story.replace(new RegExp(q.hex.name, 'g'), '「？」')}</p>
      `
      : `
        <div style="font-size:13px;color:var(--gold);font-weight:700;margin-bottom:6px;">看上下能量組合猜卦象</div>
        <h4 class="serif" style="font-size:23px;margin-bottom:8px;">
          上卦 ${upT.natureIcon} ${upT.nature}（${upT.name}） ＋ 下卦 ${lowT.natureIcon} ${lowT.nature}（${lowT.name}）
        </h4>
        <p style="font-size:14px;color:var(--ink-secondary);">關鍵字提示：${q.hex.keywords.join('・')}</p>
      `;

    container.innerHTML = `
      <div style="max-width:640px;margin:0 auto;">
        <div style="display:flex;justify-content:space-between;font-size:13.5px;color:var(--ink-secondary);margin-bottom:12px;">
          <span>第 <strong>${seriesQuizIdx + 1} / ${seriesQuizItems.length}</strong> 題</span>
          <span>目前答對：<strong>${seriesQuizScore}</strong> 題</span>
        </div>

        <div style="background:var(--bg-paper);border:1px solid var(--border-soft);border-radius:var(--radius-md);padding:20px;text-align:center;margin-bottom:16px;">
          ${promptHTML}
        </div>

        <div id="seriesQuizOptions">
          ${q.options.map(opt => `
            <button class="quiz-option" onclick="answerSeriesQuiz(${opt.num}, this)">
              <strong class="serif" style="font-size:16px;">${opt.symbol} ${opt.fullName}</strong>
              <span style="font-size:13px;color:var(--ink-secondary);margin-left:8px;">— ${opt.keywords[0]}</span>
            </button>
          `).join('')}
        </div>
        <div id="seriesQuizFeedback" style="margin-top:12px;"></div>
      </div>
    `;
  }
}

function flipStudioFlashcard() {
  flashcardFlipped = !flashcardFlipped;
  renderStudioModeContent();
}

function shuffleStudioFlashcards() {
  initFlashcardDeck(true);
  renderStudioModeContent();
}

function prevStudioFlashcard() {
  flashcardIdx = (flashcardIdx - 1 + flashcardDeck.length) % flashcardDeck.length;
  flashcardFlipped = false;
  renderStudioModeContent();
}

function markFlashcardMasteredAndNext(num) {
  masteredHexagrams.add(num);
  saveMastery();
  flashcardIdx = (flashcardIdx + 1) % flashcardDeck.length;
  flashcardFlipped = false;
  renderStudio();
}

function answerSeriesQuiz(chosenNum, btnEl) {
  if (seriesQuizAnswered) return;
  seriesQuizAnswered = true;
  const q = seriesQuizItems[seriesQuizIdx];
  const isCorrect = chosenNum === q.hex.num;
  if (isCorrect) {
    seriesQuizScore++;
    masteredHexagrams.add(q.hex.num);
    saveMastery();
  }

  document.querySelectorAll('#seriesQuizOptions .quiz-option').forEach(b => {
    b.disabled = true;
    if (b.textContent.includes(q.hex.fullName)) b.classList.add('correct');
    else if (b === btnEl && !isCorrect) b.classList.add('wrong');
  });

  const st = HEXAGRAM_STORIES[q.hex.num];
  document.getElementById('seriesQuizFeedback').innerHTML = `
    <div class="highlight-box ${isCorrect ? 'bamboo' : 'cinnabar'}">
      <strong>${isCorrect ? '✅ 答對了！（已自動標記為已記住）' : `❌ 正確答案是：${q.hex.fullName}`}</strong><br />
      💡 ${st.hook}
    </div>
    <div style="text-align:right;margin-top:10px;">
      <button class="btn btn-primary btn-sm" onclick="nextSeriesQuizQuestion()">
        ${seriesQuizIdx + 1 < seriesQuizItems.length ? '下一題 →' : '查看測驗成績 →'}
      </button>
    </div>
  `;
}

function nextSeriesQuizQuestion() {
  seriesQuizIdx++;
  seriesQuizAnswered = false;
  renderStudio();
}

function restartSeriesQuiz() {
  initSeriesQuiz();
  renderStudioModeContent();
}

function markCurrentSeriesAllMastered() {
  getSeriesHexagrams(studioAxis, studioSeriesId).forEach(h => masteredHexagrams.add(h.num));
  saveMastery();
  renderStudio();
}

// ============== 初始化 ==============

document.addEventListener('DOMContentLoaded', () => {
  // 側邊欄點擊事件
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.target));
  });

  // 手機選單
  document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // 第一課演變器分頁
  document.querySelectorAll('#evoTabs .stage-tab').forEach(tab => {
    tab.addEventListener('click', () => renderEvolutionStage(Number(tab.dataset.stage)));
  });

  // 第五課提問品質即時檢測
  document.getElementById('divQuestionInput').addEventListener('input', checkQuestionQuality);

  // 64卦速查圖鑑彈窗
  const modal = document.getElementById('catalogModal');
  document.getElementById('openCatalogBtn').addEventListener('click', () => {
    modal.classList.add('open');
    renderCatalog(document.getElementById('catalogSearch').value);
  });
  document.getElementById('closeCatalogBtn').addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('open'); });
  document.getElementById('catalogSearch').addEventListener('input', e => renderCatalog(e.target.value));

  // 初始化所有模組畫面
  updateProgressUI();
  renderEvolutionStage(0);
  renderTrigramExplorer();
  nextTrigramQuestion();
  renderHexBuilder();
  renderPositionExplorer();
  initStudioDeckAndQuiz();
  renderStudio();
  renderDemoCoins();
  renderCoinProbabilityChart();
  renderTransformArena();
  renderLiveCoins([3, 2, 3], false);
  renderJournal();
  renderCaseTabs();
  renderFinalQuiz();
});
