(() => {
  'use strict';

  const { normalizeUrl, setText, setSanitizedHtml, fetchJson, renderError, trapFocus, ModalManager, hexToRgb, normalizeHex6 } = window.XXXUAN;

  /* ============================================================
     一、28小时制时钟逻辑
     ============================================================ */
  const clockTimeEl = document.getElementById('clock-time');
  const clockDateEl = document.getElementById('clock-date');
  const clockTextEl = document.getElementById('clock-text');

  const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  // 👇 把所有时间换成“从 0 点开始的分钟数”，方便精确到 11:30
  const TIME_TEXTS = [
    { start: 240, end: 360, text: '难道说还没休息嘛（惊讶）~或者我该说早上好……？' }, // 4:00 - 6:00
    { start: 360, end: 480, text: '一日之计在于晨~今日も今日とて最高です！' },         // 6:00 - 8:00
    { start: 480, end: 690, text: '上午好——不来杯“上午茶”吗？' },                   // 8:00 - 11:30
    { start: 690, end: 750, text: '很高兴在饭点看见你，快给我看看有什么好吃的——原来没有我的嘛……' },     // 11:30 - 12:30 (新增)
    { start: 750, end: 1080, text: '下午好——休息一下吧……啊！难道说是在摸鱼？' },     // 12:30 - 18:00
    { start: 1080, end: 1440, text: '日落而息，欢迎取回你的时间——或者还有事要忙？' }, // 18:00 - 24:00
    { start: 0, end: 60, text: '位于时间的延长线上——当人们谈起今夜……' },            // 0:00 - 1:00
    { start: 60, end: 240, text: '25点以后的时间只属于还清醒的人——' }                // 1:00 - 4:00
  ];

  // 👇 新增：彩蛋文案池
  const EASTER_EGG_TEXTS = [
    '不管各位的世界有没有昼夜的概念总之祝你早上中午晚上好！',
    'おはこんにかんばちは~'
  ];

  // 👇 时钟状态记录
  let currentSegmentIndex = -1; // 当前处于第几个时间段
  let isEasterEggActive = false; // 当前时间段是否触发了彩蛋
  let currentEasterEggText = ''; // 当前触发的彩蛋内容

  // 获取当前时间段文本和索引
  function getTimeText(h, m) {
    const totalMinutes = h * 60 + m;
    for (let i = 0; i < TIME_TEXTS.length; i++) {
      const seg = TIME_TEXTS[i];
      if (totalMinutes >= seg.start && totalMinutes < seg.end) {
        return { text: seg.text, index: i };
      }
    }
    return { text: '', index: -1 };
  }

  const pad2 = (n) => String(n).padStart(2, '0');

  function updateClock() {
    const now = new Date();
    const h = now.getHours();
    const m = now.getMinutes();
    const s = now.getSeconds();

    // 0-3 点显示为 24-27 点，日期回退一天
    const isLateNight = h < 4;
    const displayH = isLateNight ? h + 24 : h;
    const displayDate = isLateNight
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
      : now;

    clockTimeEl.textContent = `${pad2(displayH)}:${pad2(m)}:${pad2(s)}`;
    clockDateEl.textContent = `${displayDate.getFullYear()}年${displayDate.getMonth() + 1}月${displayDate.getDate()}日 ${WEEKDAYS[displayDate.getDay()]}`;

    // 👇 时钟文案核心逻辑
    const result = getTimeText(h, m);

    // 如果跨越了新的时间段（或者第一次加载），掷一次 5% 的骰子
    if (result.index !== currentSegmentIndex) {
      currentSegmentIndex = result.index;

      // 1% 概率触发彩蛋
      isEasterEggActive = Math.random() < 0.01;

      if (isEasterEggActive) {
        // 如果中了，随机选一句彩蛋文案
        currentEasterEggText = EASTER_EGG_TEXTS[Math.floor(Math.random() * EASTER_EGG_TEXTS.length)];
      }
    }

    // 根据是否触发彩蛋，决定显示什么
    if (isEasterEggActive) {
      clockTextEl.textContent = currentEasterEggText;
    } else {
      clockTextEl.textContent = result.text;
    }
  }

  let clockTimer = null;

  function scheduleNextClockTick() {
    if (clockTimer) clearTimeout(clockTimer);
    const delay = 1000 - (Date.now() % 1000);
    clockTimer = setTimeout(() => {
      updateClock();
      scheduleNextClockTick();
    }, delay);
  }

  function startClock() {
    updateClock();
    scheduleNextClockTick();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) startClock();
  });

  startClock();

  /* ============================================================
     二、BGM 控制
     ============================================================ */
  const bgm = document.getElementById('bgm');
  const musicBtn = document.getElementById('music-btn');
  const bgmInfo = document.getElementById('bgm-info');
  const BGM_TEXT = 'BGM：25時の情熱Inst. -カンザキイオリ\nCopyrights: © SEGA / © Colorful Palette Inc.';
  let bgmToggling = false;
  let bgmErrorTimer = null;

  function showBgmInfo(text) {
    bgmInfo.textContent = text;
    bgmInfo.hidden = false;
    bgmInfo.classList.add('show');
    bgmInfo.setAttribute('aria-hidden', 'false');
  }

  function hideBgmInfo() {
    bgmInfo.classList.remove('show');
    bgmInfo.setAttribute('aria-hidden', 'true');
    // 等淡出过渡结束再 hidden，避免打断动画
    setTimeout(() => {
      if (!bgmInfo.classList.contains('show')) bgmInfo.hidden = true;
    }, 400);
  }

  function setBgmUI(playing) {
    musicBtn.textContent = playing ? '⏸ 静謐戻る' : '▶ ２５時の旋律';
    musicBtn.setAttribute('aria-pressed', String(playing));
    if (playing) {
      if (bgmErrorTimer) { clearTimeout(bgmErrorTimer); bgmErrorTimer = null; }
      showBgmInfo(BGM_TEXT);
    } else if (!bgmErrorTimer) {
      hideBgmInfo();
    }
  }

  function showBgmError() {
    if (bgmErrorTimer) clearTimeout(bgmErrorTimer);
    showBgmInfo('音频加载失败，请检查网络后重试');
    bgmErrorTimer = setTimeout(() => {
      bgmErrorTimer = null;
      if (bgm.paused) hideBgmInfo();
    }, 3000);
  }

  bgm.addEventListener('play', () => setBgmUI(true));
  bgm.addEventListener('pause', () => setBgmUI(false));

  bgm.addEventListener('error', () => {
    console.error('BGM 播放出错');
    setBgmUI(false);
    showBgmError();
  }, true);

  musicBtn.addEventListener('click', async () => {
    if (bgmToggling) return;
    bgmToggling = true;
    musicBtn.disabled = true;
    try {
      if (!bgm.paused) { bgm.pause(); return; }
      await bgm.play();
    } catch (err) {
      console.error('BGM 播放失败：', err);
      setBgmUI(false);
      showBgmError();
    } finally {
      bgmToggling = false; musicBtn.disabled = false;
    }
  });

  /* ============================================================
     三、渐弱跳转音乐馆
     ============================================================ */
  const FADE_STEP = 0.05;
  const FADE_INTERVAL = 50;

  let leavingToMusic = false;

  document.getElementById('go-to-music').addEventListener('click', () => {
    if (leavingToMusic) return;
    leavingToMusic = true;

    if (bgm.paused) {
      window.location.href = 'music.html';
      return;
    }

    const originalVolume = bgm.volume;
    let vol = originalVolume;
    const fadeOut = setInterval(() => {
      vol = Math.max(0, vol - FADE_STEP);
      bgm.volume = vol;
      if (vol <= 0) {
        clearInterval(fadeOut);
        bgm.pause();
        bgm.volume = originalVolume; // 还原，避免下次进来是静音
        window.location.href = 'music.html';
      }
    }, FADE_INTERVAL);
  });

  /* ============================================================
     四、通用工具
     工具函数已迁移到 common.js，通过 window.XXXUAN 引入
     ============================================================ */

  /* ============================================================
     五、弹窗统一管理（ModalManager 由公共层提供）
     ============================================================ */
  const pageRegions = [
    document.querySelector('.content'),
    document.querySelector('.projects'),
    document.querySelector('.music-btn'),
    document.querySelector('.color-picker-wrap'),
    document.querySelector('.ui-toggle-wrap')   // 👈 新增
  ].filter(Boolean);

  const modalManager = new ModalManager(pageRegions);

  /* ============================================================
     六、数据统计模块加载
     ============================================================ */
  const SITE_START_MS = new Date(2026, 9, 19).getTime(); // 2026-10-19 网站建立

  function calculateDays() {
    const now = new Date();
    const nowMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const days = Math.floor((nowMs - SITE_START_MS) / (1000 * 60 * 60 * 24));
    document.getElementById('stat-days').textContent = Math.max(0, days + 1) + ' DAYS';
  }
  calculateDays();

  async function loadConfig() {
    try {
      const data = await fetchJson('config.json');
      if (data && data.version) {
        document.getElementById('stat-version').textContent = 'v' + String(data.version);
      }
    } catch (err) {
      console.error('加载版本号失败：', err);
    }
  }
  loadConfig();

  /* ============================================================
     六·五、更新日志模块
     ============================================================ */
  const changelogModal = document.getElementById('changelog-modal');
  let changelogLoaded = false;

  async function loadChangelog() {
    const container = document.getElementById('changelog-container');
    try {
      if (location.protocol === 'file:') throw new Error('请用 Live Server 或部署到线上。');
      const data = await fetchJson('changelog.json');
      container.replaceChildren();

      if (!Array.isArray(data) || data.length === 0) {
        const p = document.createElement('p');
        p.className = 'essay-empty';
        p.textContent = '暂无日志。';
        container.appendChild(p);
        return;
      }

      const frag = document.createDocumentFragment();
      data.forEach((log) => {
        if (!log || typeof log !== 'object') return;

        const row = document.createElement('div');
        row.className = 'terminal-row'; // 复用终端监控的虚线样式
        row.style.flexDirection = 'column';
        row.style.alignItems = 'flex-start';

        const ver = document.createElement('h3');
        ver.style.cssText = 'color: var(--accent); margin: 0 0 10px; font-size: 20px;';
        setText(ver, `${log.version || '未知版本'} (${log.date || '未知日期'})`);

        const list = document.createElement('ul');
        list.style.cssText = 'color: #fff; margin: 0; padding-left: 20px; line-height: 1.8; font-size: 15px;';
        if (Array.isArray(log.items)) {
          log.items.forEach((item) => {
            const li = document.createElement('li');
            setText(li, String(item));
            list.appendChild(li);
          });
        }

        row.append(ver, list);
        frag.appendChild(row);
      });

      container.appendChild(frag);
    } catch (err) {
      console.error('加载更新日志失败：', err);
      renderError(container, `加载日志失败：${err.message}`, loadChangelog);
    }
  }

  const openChangelogBtn = document.getElementById('open-changelog');
  if (openChangelogBtn && changelogModal) {
    openChangelogBtn.addEventListener('click', (e) => {
      modalManager.open(changelogModal, { trigger: e.currentTarget });
      if (!changelogLoaded) { changelogLoaded = true; loadChangelog(); }
    });
    document.getElementById('close-changelog').addEventListener('click', () => modalManager.close(changelogModal));
  }

  /* ============================================================
     七、自我介绍模块
     ============================================================ */
  const introModal = document.getElementById('intro-modal');
  let introLoaded = false;

  async function loadIntro() {
    const introArea = document.getElementById('intro-content-area');
    try {
      if (location.protocol === 'file:') throw new Error('请用 Live Server 或部署到线上。');
      const data = await fetchJson('intro.json');
      if (!data || typeof data !== 'object' || typeof data.content !== 'string') {
        throw new Error('intro.json 格式不正确（应为 { "content": "..." }）');
      }
      setSanitizedHtml(introArea, data.content);
      introLoaded = true;
    } catch (err) {
      console.error('加载自我介绍失败：', err);
      introLoaded = false;
      renderError(introArea, `数据加载失败：${err.message}`, loadIntro);
    }
  }

  /* ============================================================
     七·五、字数统计工具
     ============================================================ */
  const WORD_COUNT_STRIP_RE = /[\s\n\r\t，。！？、,.!?;；：“”"'‘’（）()《》「」]/g;

  function getWordCount(html) {
    if (!html) return 0;
    // 去掉 HTML 标签（保留换行），再剔除空白与标点后统计字符数
    const text = html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
    return text.replace(WORD_COUNT_STRIP_RE, '').length;
  }

  /* ============================================================
     卡片构建工具（作品 / 随笔通用）
     ============================================================ */
  function createCard({ title, ariaLabel, metaText, summary, onActivate }) {
    const card = document.createElement('div');
    card.className = 'essay-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', ariaLabel);

    const h3 = document.createElement('h3');
    setText(h3, title);
    card.appendChild(h3);

    if (metaText) {
      const meta = document.createElement('span');
      meta.className = 'essay-date';
      setText(meta, metaText);
      card.appendChild(meta);
    }

    if (summary != null) {
      const p = document.createElement('p');
      setText(p, summary);
      card.appendChild(p);
    }

    card.addEventListener('click', () => onActivate(card));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onActivate(card);
      }
    });
    return card;
  }

  /* ============================================================
     八、创意工坊模块
     ============================================================ */
  const worksModal = document.getElementById('works-modal');
  const catalogModal = document.getElementById('catalog-modal');
  const detailView = document.getElementById('essay-detail-view');
  const detailBackBtn = document.getElementById('detail-back-btn');
  const worksListContainer = document.getElementById('works-list-container');
  const catalogListContainer = document.getElementById('catalog-list-container');
  const catalogTitle = document.getElementById('catalog-title');

  let worksData = [];
  let worksLoaded = false;

  function renderWorks() {
    worksListContainer.replaceChildren();

    if (!worksData.length) {
      const p = document.createElement('p');
      p.className = 'essay-empty';
      p.textContent = '这里还空空如也……';
      worksListContainer.appendChild(p);
      return;
    }

    const frag = document.createDocumentFragment();
    worksData.forEach((work, index) => {
      const title = String(work.title || '无标题');
      const chapterCount = Array.isArray(work.chapters) ? work.chapters.length : 0;
      const totalCount = (work.chapters || []).reduce((sum, ch) => sum + getWordCount(ch.content), 0);
      frag.appendChild(createCard({
        title,
        ariaLabel: `查看作品：${title}`,
        metaText: `共 ${chapterCount} 个章节 · ${totalCount} 字`,
        summary: work.summary || '',
        onActivate: (card) => openCatalog(index, card)
      }));
    });
    worksListContainer.appendChild(frag);
  }

  async function loadWorks() {
    try {
      if (location.protocol === 'file:') throw new Error('请用 Live Server 或部署到线上。');
      const data = await fetchJson('works.json');
      if (!Array.isArray(data)) throw new Error('请敲打开发者：“JSON 顶层必须是数组”');
      worksData = data.filter(item => item && typeof item === 'object' && !Array.isArray(item));
      worksLoaded = true;
      renderWorks();
    } catch (err) {
      console.error('加载工坊失败：', err);
      worksLoaded = false;
      renderError(worksListContainer, `数据加载失败：${err.message}`, () => {
        loadWorks();
      });
    }
  }

  function openCatalog(workIndex, triggerEl) {
    const work = worksData[workIndex];
    if (!work) return;

    catalogTitle.textContent = `${work.title || '无标题'} - 目录`;
    catalogListContainer.replaceChildren();

    if (!Array.isArray(work.chapters) || !work.chapters.length) {
      const p = document.createElement('p');
      p.className = 'essay-empty';
      p.textContent = '这部作品还没有添加章节。';
      catalogListContainer.appendChild(p);
    } else {
      const frag = document.createDocumentFragment();
      work.chapters.forEach((chapter) => {
        const chapterTitle = String(chapter.title || '无标题');
        const chapterCount = getWordCount(chapter.content);
        frag.appendChild(createCard({
          title: chapterTitle,
          ariaLabel: `阅读章节：${chapterTitle}`,
          metaText: `${chapter.date || ''}${chapter.date ? ' · ' : ''}${chapterCount} 字`,
          onActivate: (card) => openWorkDetail(chapter, work.title, card)
        }));
      });
      catalogListContainer.appendChild(frag);
    }

    modalManager.open(catalogModal, { trigger: triggerEl });
  }

  function openWorkDetail(chapter, workTitle, triggerEl) {
    const wordCount = getWordCount(chapter.content);
    setText(document.getElementById('detail-title'), chapter.title || '无标题');
    setText(
      document.getElementById('detail-date'),
      `${chapter.date || ''} | 所属作品：${workTitle} · ${wordCount} 字`
    );
    setSanitizedHtml(document.getElementById('detail-body'), chapter.content || '');

    modalManager.open(detailView, {
      trigger: triggerEl,
      backLabel: '← 返回目录'
    });
  }

  /* ============================================================
     九、随笔模块
     ============================================================ */
  const essayModal = document.getElementById('essay-modal');
  const listContainer = document.getElementById('essay-list-container');
  let essaysData = [];
  let essaysLoaded = false;

  function openEssayDetail(index, triggerEl) {
    const essay = essaysData[index];
    if (!essay) return;

    const count = getWordCount(essay.content);
    setText(document.getElementById('detail-title'), essay.title || '无标题');
    setText(
      document.getElementById('detail-date'),
      `${essay.date || ''}${essay.date ? ' · ' : ''}${count} 字`
    );
    setSanitizedHtml(document.getElementById('detail-body'), essay.content || '');

    modalManager.open(detailView, {
      trigger: triggerEl,
      backLabel: '← 返回列表'
    });
  }

  function renderEssays() {
    listContainer.replaceChildren();

    if (!essaysData.length) {
      const p = document.createElement('p');
      p.className = 'essay-empty';
      p.textContent = '这里还空空如也……';
      listContainer.appendChild(p);
      return;
    }

    const frag = document.createDocumentFragment();
    essaysData.forEach((essay, index) => {
      const title = String(essay.title || '无标题');
      const count = getWordCount(essay.content);
      frag.appendChild(createCard({
        title,
        ariaLabel: `阅读随笔：${title}`,
        metaText: `${essay.date || ''}${essay.date ? ' · ' : ''}${count} 字`,
        summary: essay.summary || '',
        onActivate: (card) => openEssayDetail(index, card)
      }));
    });
    listContainer.appendChild(frag);
  }

  async function loadEssays() {
    try {
      if (location.protocol === 'file:') throw new Error('请用 Live Server 或部署到线上。');
      const data = await fetchJson('essays.json');
      if (!Array.isArray(data)) throw new Error('JSON 顶层必须是数组');
      essaysData = data.filter(item => item && typeof item === 'object' && !Array.isArray(item));
      essaysLoaded = true;
      renderEssays();
    } catch (err) {
      console.error('加载随笔失败：', err);
      essaysLoaded = false;
      renderError(listContainer, `数据加载失败：${err.message}`, () => {
        loadEssays();
      });
    }
  }

  /* ============================================================
     十、友情链接模块
     ============================================================ */
  const linksModal = document.getElementById('links-modal');
  const linksContainer = document.getElementById('links-container');
  let linksLoaded = false;

  async function loadLinks() {
    try {
      if (location.protocol === 'file:') throw new Error('请用 Live Server 或部署到线上。');
      const data = await fetchJson('links.json');
      linksContainer.replaceChildren();

      const navContainer = document.getElementById('links-nav');
      if (navContainer) navContainer.replaceChildren();

      if (!Array.isArray(data) || data.length === 0) {
        const p = document.createElement('p');
        p.className = 'essay-empty';
        p.textContent = '这里还空空如也……';
        linksContainer.appendChild(p);
        return;
      }

      const frag = document.createDocumentFragment();
      let validCount = 0;

      data.forEach((group, index) => {
        if (!group || !Array.isArray(group.links)) return;

        const categoryId = `link-group-${index}`;

        // 1. 生成顶部的快捷跳转按钮
        if (navContainer) {
          const btn = document.createElement('button');
          btn.className = 'links-nav-btn';
          btn.type = 'button';
          btn.textContent = group.category || '未命名分类';
          btn.addEventListener('click', () => {
            document.getElementById(categoryId)
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
          navContainer.appendChild(btn);
        }

        // 2. 生成分类区块
        const groupWrap = document.createElement('div');
        groupWrap.className = 'link-group';
        groupWrap.id = categoryId;

        const titleEl = document.createElement('h3');
        titleEl.className = 'link-category-title';
        titleEl.textContent = group.category || '未命名分类';
        groupWrap.appendChild(titleEl);

        group.links.forEach((link) => {
          if (!link || typeof link !== 'object') return;
          const safeUrl = normalizeUrl(link.url);
          if (!safeUrl) return;

          const a = document.createElement('a');
          a.href = safeUrl;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.className = 'friend-link';

          const infoDiv = document.createElement('div');
          infoDiv.className = 'friend-info';

          const nameSpan = document.createElement('span');
          nameSpan.className = 'friend-name';
          nameSpan.textContent = link.name || '未命名站点';

          const urlSpan = document.createElement('span');
          urlSpan.className = 'friend-url';
          urlSpan.textContent = safeUrl;

          infoDiv.append(nameSpan, urlSpan);

          const descSpan = document.createElement('span');
          descSpan.className = 'friend-desc';
          descSpan.textContent = link.desc ? `${link.desc} →` : '访问 →';

          a.append(infoDiv, descSpan);
          groupWrap.appendChild(a);
          validCount += 1;
        });

        frag.appendChild(groupWrap);
      });

      if (!validCount) {
        const p = document.createElement('p');
        p.className = 'essay-empty';
        p.textContent = '这里还空空如也……';
        linksContainer.appendChild(p);
        return;
      }

      linksContainer.appendChild(frag);
      linksLoaded = true;
    } catch (err) {
      console.error('加载友链失败：', err);
      linksLoaded = false;
      renderError(linksContainer, `友链数据加载失败：${err.message}`, () => {
        loadLinks();
      });
    }
  }

  /* ============================================================
   十·一、小游戏模块
   ============================================================ */
  const gamesModal = document.getElementById('games-modal');
  const gamesListContainer = document.getElementById('games-list-container');
  let gamesLoaded = false;

  function renderGames() {
    const data = window.__gamesData || [];
    gamesListContainer.replaceChildren();

    if (!data.length) {
      const p = document.createElement('p');
      p.className = 'essay-empty';
      p.textContent = '这里还空空如也……';
      gamesListContainer.appendChild(p);
      return;
    }

    const frag = document.createDocumentFragment();
    data.forEach(game => {
      const title = String(game.title || '无标题');
      const safeUrl = normalizeUrl(game.url);
      frag.appendChild(createCard({
        title,
        ariaLabel: `启动小游戏：${title}`,
        metaText: game.tag || '小游戏',
        summary: game.desc || '',
        onActivate: () => {
          if (!safeUrl) {
            alert('游戏地址无效');
            return;
          }
          window.open(safeUrl, '_blank', 'noopener,noreferrer');
        }
      }));
    });
    gamesListContainer.appendChild(frag);
  }

  async function loadGames() {
    try {
      if (location.protocol === 'file:') throw new Error('请用 Live Server 或部署到线上。');
      const data = await fetchJson('games.json');
      if (!Array.isArray(data)) throw new Error('games.json 顶层必须是数组');
      window.__gamesData = data.filter(item => item && typeof item === 'object' && !Array.isArray(item));
      gamesLoaded = true;
      renderGames();
    } catch (err) {
      console.error('加载小游戏失败：', err);
      gamesLoaded = false;
      renderError(gamesListContainer, `小游戏数据加载失败：${err.message}`, () => loadGames());
    }
  }

  /* ============================================================
     十一、UI 交互 + 懒加载接入
     ============================================================ */
  function bindOpenClose(openId, closeId, modal, loadFn, loadedFlag) {
    const openBtn = document.getElementById(openId);
    const closeBtn = document.getElementById(closeId);
    openBtn?.addEventListener('click', (e) => {
      modalManager.open(modal, { trigger: e.currentTarget });
      if (loadFn && !loadedFlag()) { loadedFlag(); loadFn(); }
    });
    closeBtn?.addEventListener('click', () => modalManager.close(modal));
  }

  bindOpenClose('open-essays', 'close-essay', essayModal, loadEssays, () => essaysLoaded);
  bindOpenClose('open-works', 'close-works', worksModal, loadWorks, () => worksLoaded);
  bindOpenClose('open-intro', 'close-intro', introModal, loadIntro, () => introLoaded);
  bindOpenClose('open-links', 'close-links', linksModal, loadLinks, () => linksLoaded);
  bindOpenClose('open-games', 'close-games', gamesModal, loadGames, () => gamesLoaded);

  const statsModal = document.getElementById('stats-modal');
  document.getElementById('open-stats').addEventListener('click', (e) => {
    modalManager.open(statsModal, { trigger: e.currentTarget });
  });
  document.getElementById('close-stats').addEventListener('click', () => modalManager.close(statsModal));
  document.getElementById('close-catalog').addEventListener('click', () => modalManager.close(catalogModal));

  detailBackBtn.addEventListener('click', () => modalManager.closeTop());

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (modalManager.top) modalManager.closeTop();
      return;
    }
    const top = modalManager.top;
    if (top) trapFocus(top.el, e);
  });

  /* ============================================================
     十二、自定义主题色模块
     ============================================================ */
  const colorPicker = document.getElementById('theme-color-picker');
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');

  function applyThemeColor(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return;
    document.documentElement.style.setProperty('--accent', hex);
    document.documentElement.style.setProperty('--accent-rgb', rgb);
    if (themeColorMeta) themeColorMeta.setAttribute('content', hex);
  }

  let savedColor = null;
  try { savedColor = localStorage.getItem('archive-theme-color'); } catch { /* 忽略隐私模式异常 */ }
  const normalizedSaved = normalizeHex6(savedColor);
  if (normalizedSaved && hexToRgb(normalizedSaved)) {
    applyThemeColor(normalizedSaved);
    colorPicker.value = normalizedSaved;
  }

  // 仅监听 input：拖动过程实时生效；change 在取色器关闭时再落盘一次即可
  colorPicker.addEventListener('input', (e) => {
    applyThemeColor(e.target.value);
  });
  colorPicker.addEventListener('change', (e) => {
    try { localStorage.setItem('archive-theme-color', e.target.value); } catch { /* 忽略 */ }
  });

  /* ============================================================
     十三、动态背景模块
     ============================================================ */
  const BG_STORAGE_KEY = 'archive-bg-file'; // 👈 改个名字，避免跟以前存的 id 冲突
  const bgModal = document.getElementById('bg-modal');
  const bgListContainer = document.getElementById('bg-list-container');
  const bgNoteEl = document.querySelector('.bg-note');

  let bgList = [];
  let bgLoaded = false;
  let bgLoading = false;
  let currentBgFile = null; // 👈 记录当前文件的路径

  function isSafeBgUrl(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const s = raw.trim();
    if (/^(javascript|vbscript|data):/i.test(s)) return null;
    return s;
  }

  function applyBackground(bg) {
    if (!bg || !bg.file) return;
    const finalUrl = isSafeBgUrl(bg.file);
    if (!finalUrl) return;

    const img = new Image();
    img.onload = () => {
      document.documentElement.style.setProperty(
        '--bg-image',
        `url("${finalUrl.replace(/"/g, '\\"')}")`
      );
    };
    img.onerror = () => console.warn('背景图加载失败：', finalUrl);
    img.src = finalUrl;

    if (bgNoteEl && bg.credit) setText(bgNoteEl, bg.credit);

    currentBgFile = bg.file; // 👈 记录当前文件路径
    try { localStorage.setItem(BG_STORAGE_KEY, bg.file); } catch { }
  }

  function getSavedBgFile() {
    try { return localStorage.getItem(BG_STORAGE_KEY); } catch { return null; }
  }

  async function loadBackgrounds() {
    if (bgLoading) return;
    bgLoading = true;
    try {
      if (location.protocol === 'file:') throw new Error('请用 Live Server 或部署到线上。');
      const data = await fetchJson('bg.json');
      // 👈 过滤掉没有 file 字段的异常数据
      bgList = data.filter(item => item && typeof item === 'object' && item.file);
      if (!bgList.length) throw new Error('bg.json 中没有有效条目');

      const savedFile = getSavedBgFile();
      // 👈 优先匹配存下的 file，否则用第一条
      const target = (savedFile && bgList.find(b => b.file === savedFile)) || bgList[0];
      applyBackground(target);
      bgLoaded = true;
    } catch (err) {
      console.error('加载背景失败：', err);
      bgList = [];
      bgLoaded = false;
      throw err;
    } finally {
      bgLoading = false;
    }
  }

  function renderBgGallery() {
    if (!bgListContainer) return;
    bgListContainer.replaceChildren();

    if (!bgList.length) {
      const p = document.createElement('p');
      p.className = 'essay-empty';
      p.textContent = '暂无可用背景。';
      bgListContainer.appendChild(p);
      return;
    }

    const frag = document.createDocumentFragment();
    bgList.forEach(bg => {
      const card = document.createElement('div');
      card.className = 'bg-card' + (bg.file === currentBgFile ? ' is-active' : '');
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', `预览背景：${bg.name || bg.file}`);

      const nameEl = document.createElement('div');
      nameEl.className = 'bg-name';
      setText(nameEl, bg.name || bg.file);

      const creditEl = document.createElement('div');
      creditEl.className = 'bg-credit';
      setText(creditEl, bg.credit || '');

      card.append(nameEl, creditEl);

      const activate = () => renderBgPreview(bg);
      card.addEventListener('click', activate);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
      });

      frag.appendChild(card);
    });
    bgListContainer.appendChild(frag);
  }

  function renderBgPreview(bg) {
    if (!bgListContainer) return;
    bgListContainer.replaceChildren();

    const wrap = document.createElement('div');
    wrap.className = 'bg-preview';

    const imgWrap = document.createElement('div');
    imgWrap.className = 'bg-preview-img-wrap';

    const img = document.createElement('img');
    img.className = 'bg-preview-img';
    img.alt = String(bg.name || '');
    img.decoding = 'async';

    img.addEventListener('load', () => {
      imgWrap.classList.add('is-loaded');
    });

    img.addEventListener('error', () => {
      img.remove();
      imgWrap.classList.add('is-error');
    });

    img.src = bg.file;
    imgWrap.appendChild(img);

    const meta = document.createElement('div');
    meta.className = 'bg-preview-meta';

    const nameEl = document.createElement('div');
    nameEl.className = 'bg-name';
    setText(nameEl, bg.name || bg.file);

    const creditEl = document.createElement('div');
    creditEl.className = 'bg-credit';
    setText(creditEl, bg.credit || '');

    meta.append(nameEl, creditEl);

    const actions = document.createElement('div');
    actions.className = 'bg-preview-actions';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'bg-preview-btn';
    backBtn.textContent = '← 返回';
    backBtn.addEventListener('click', () => renderBgGallery());

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'bg-preview-btn apply';

    const isCurrent = bg.file === currentBgFile;
    applyBtn.textContent = isCurrent ? '✓ 当前使用中' : '应用此背景';

    if (isCurrent) {
      applyBtn.disabled = true;
    } else {
      applyBtn.addEventListener('click', () => {
        applyBackground(bg);
        renderBgGallery();
      });
    }

    actions.append(backBtn, applyBtn);
    wrap.append(imgWrap, meta, actions);
    bgListContainer.appendChild(wrap);
  }

  const openBgBtn = document.getElementById('open-bg');
  if (openBgBtn && bgModal) {
    const openBg = async () => {
      modalManager.open(bgModal, { trigger: openBgBtn });
      if (!bgLoaded) {
        try { await loadBackgrounds(); }
        catch (err) {
          renderError(bgListContainer, `背景数据加载失败：${err.message}`, () => {
            bgListContainer.replaceChildren();
            openBg();
          });
          return;
        }
      }
      renderBgGallery();
    };
    openBgBtn.addEventListener('click', openBg);
    document.getElementById('close-bg')?.addEventListener('click', () => modalManager.close(bgModal));

    bgModal?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && bgListContainer?.querySelector('.bg-preview')) {
        e.preventDefault();
        e.stopPropagation();
        renderBgGallery();
      }
    });
  }

  // 启动时预加载背景（不打开弹窗）
  (async () => {
    try {
      if (location.protocol === 'file:') return;
      await loadBackgrounds();
    } catch { /* 静默失败 */ }
  })();

  /* ============================================================
     十四、隐藏 UI 模式
     ============================================================ */
  const uiToggleWrap = document.getElementById('ui-toggle-wrap');
  let uiHidden = false;
  let restoreClickHandler = null;
  let restoreHintEl = null;
  let restoreHintTimer = null;

  function showRestoreHint() {
    if (restoreHintEl) return;
    restoreHintEl = document.createElement('div');
    restoreHintEl.className = 'restore-hint';
    restoreHintEl.textContent = '点击任意处恢复界面（或按 Alt + D）';
    document.body.appendChild(restoreHintEl);
    restoreHintTimer = setTimeout(hideRestoreHint, 1000);
  }

  function hideRestoreHint() {
    if (restoreHintTimer) { clearTimeout(restoreHintTimer); restoreHintTimer = null; }
    if (restoreHintEl) { restoreHintEl.remove(); restoreHintEl = null; }
  }

  function hideUI() {
    if (uiHidden) return;
    while (modalManager.top) modalManager.closeTop();
    uiHidden = true;
    document.body.classList.add('ui-hidden');
    showRestoreHint();
    restoreClickHandler = () => restoreUI();
    // 延迟到下一轮事件循环再绑，避免当前点击事件立刻触发恢复
    setTimeout(() => {
      if (uiHidden && restoreClickHandler) {
        document.addEventListener('click', restoreClickHandler);
      }
    }, 0);
  }

  function restoreUI() {
    if (!uiHidden) return;
    uiHidden = false;
    document.body.classList.remove('ui-hidden');
    hideRestoreHint();
    if (restoreClickHandler) {
      document.removeEventListener('click', restoreClickHandler);
      restoreClickHandler = null;
    }
  }

  function toggleUI() {
    if (uiHidden) restoreUI(); else hideUI();
  }

  if (uiToggleWrap) {
    uiToggleWrap.addEventListener('click', (e) => {
      e.stopPropagation();
      hideUI();
    });
    uiToggleWrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        hideUI();
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'd' || e.key === 'D')) {
      e.preventDefault();
      toggleUI();
    }
  });

})();
