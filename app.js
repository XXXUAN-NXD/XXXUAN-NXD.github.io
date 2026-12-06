(() => {
  'use strict';

  const { normalizeUrl, setText, setSanitizedHtml, fetchJson, renderError, trapFocus, ModalManager, hexToRgb, normalizeHex6 } = window.XXXUAN;

  /* ============================================================
     一、28小时制时钟逻辑
     ============================================================ */
  const clockTimeEl = document.getElementById('clock-time');
  const clockDateEl = document.getElementById('clock-date');
  const clockTextEl = document.getElementById('clock-text');

  // 提为模块常量：避免每秒重建
  const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  // 时段文案查表：按小时命中，替代长 if-else
  const TIME_TEXTS = [
    { start: 4, end: 6, text: '难道说还没休息嘛（惊讶）~或者我该说早上好……？' },
    { start: 6, end: 8, text: '一日之计在于晨~今日も今日とて最高です！' },
    { start: 8, end: 12, text: '上午好——不来杯“上午茶”吗？' },
    { start: 12, end: 18, text: '下午好——休息一下吧……啊！难道说是在摸鱼？' },
    { start: 18, end: 24, text: '日落而息，欢迎取回你的时间——或者还有事要忙？' },
    { start: 0, end: 1, text: '位于时间的延长线上——当人们谈起今夜……' },
    { start: 1, end: 4, text: '25点以后的时间只属于还清醒的人——' }
  ];

  function getTimeText(h) {
    for (const seg of TIME_TEXTS) {
      if (h >= seg.start && h < seg.end) return seg.text;
    }
    return '';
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
    clockTextEl.textContent = getTimeText(h);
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
  const BGM_TEXT = 'BGM：25時の情熱Inst. -カンザキイオリ\n©SEGA / ©Colorful Palette Inc.';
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
    musicBtn.textContent = playing ? '⏸ 夜幕の静謐戻る' : '▶ ２５時の旋律';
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
    document.querySelector('.color-picker-wrap')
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

  // ============================================================
  // 访客统计（防刷版：同一天只计一次）
  // ============================================================
  // 说明：用 localStorage 记录当天日期，当天已访问过就不再请求，
  // 防止同一访客反复刷新/多开被恶意多刷。无痕模式下 localStorage 会抛
  // 异常，直接 catch 跳过、不计数，同样起到防刷作用。
  try {
    const today = new Date().toDateString();
    const lastVisit = localStorage.getItem('archive-last-visit');

    // 只有当天没访问过，才发送一次计数请求
    if (lastVisit !== today) {
      localStorage.setItem('archive-last-visit', today);
      const silentCounter = new Image();
      // 想让一次访问记 5，把下面地址末尾加回 ?num=5 即可
      silentCounter.src = 'https://count.moeyy.cn/@xxxuan-archive-v2';
    }
  } catch (e) {
    // 隐私模式/禁用存储时无法读写 localStorage，则不统计，防止被恶意多刷
    console.log('隐私模式下，不增加访问量');
  }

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

})();
