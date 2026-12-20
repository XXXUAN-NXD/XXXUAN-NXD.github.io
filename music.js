(() => {
  'use strict';

  /* ================= 0. 安全获取 XXXUAN 工具 ================= */
  const XXXUAN = window.XXXUAN || {};
  const normalizeUrl = XXXUAN.normalizeUrl || ((url) => url);
  const setText = XXXUAN.setText || ((el, text) => { if (el) el.textContent = text; });
  const fetchJson = XXXUAN.fetchJson || ((url) => fetch(url).then(r => r.json()));
  const renderError = XXXUAN.renderError || ((container, msg, retry) => {
    if (!container) return;
    container.innerHTML = `<p style="color:#ff6666;text-align:center;width:100%;">${msg}</p>`;
  });
  const trapFocus = XXXUAN.trapFocus || (() => { });
  const ModalManager = XXXUAN.ModalManager || class {
    open(el) { el?.classList?.add('is-open'); }
    close(el) { el?.classList?.remove('is-open'); }
    closeTop() { }
  };
  const hexToRgb = XXXUAN.hexToRgb || ((hex) => {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '0, 255, 204';
    let h = m[1];
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    return `${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}`;
  });

  /* 轻量 toast：替代会阻塞线程的 alert，复用 noscript-warning 的视觉风格 */
  let toastTimer = null;
  function showToast(message) {
    let el = document.getElementById('xxxuan-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'xxxuan-toast';
      el.className = 'noscript-warning';
      el.style.bottom = '120px';
      document.body.appendChild(el);
    }
    el.textContent = message;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el?.remove(); toastTimer = null; }, 3000);
  }

  /* ================= 1. 主题色同步 ================= */
  try {
    const savedColor = localStorage.getItem('archive-theme-color');
    if (savedColor) {
      const rgb = hexToRgb(savedColor);
      document.documentElement.style.setProperty('--accent', savedColor);
      document.documentElement.style.setProperty('--accent-rgb', rgb);
    }
  } catch (e) { console.warn('主题色加载失败:', e); }

  /* ================= 1.5 背景同步（跟随主页） ================= */
  (async () => {
    try {
      if (location.protocol === 'file:') return;
      const savedFile = localStorage.getItem('archive-bg-file'); // 👈 匹配新的 key
      const data = await fetchJson('bg.json');
      if (!Array.isArray(data) || !data.length) return;

      const validList = data.filter(b => b && b.file);
      if (!validList.length) return;

      // 👈 匹配 file
      const bg = (savedFile && validList.find(b => b.file === savedFile)) || validList[0];
      if (!bg || !bg.file) return;

      const file = String(bg.file).trim();
      if (/^(javascript|vbscript|data):/i.test(file)) return;

      const img = new Image();
      img.onload = () => {
        document.documentElement.style.setProperty(
          '--bg-image',
          `url("${file.replace(/"/g, '\\"')}")`
        );
      };
      img.src = file;
    } catch { /* 静默失败，CSS 的 fallback 会兜底 */ }
  })();
  /* ================= 2. DOM 元素（全部加 ?. 保护） ================= */
  const $ = (id) => document.getElementById(id);
  const albumContainer = $('album-container');
  const songsModal = $('songs-modal');
  const closeSongsBtn = $('close-songs');
  const songsContainer = $('songs-container');
  const modalAlbumTitle = $('modal-album-title');
  const randomSongBtn = $('random-song-btn');
  const toggleCoversBtn = $('toggle-covers-btn');
  const copyrightBar = $('modal-copyright-bar');
  const copyrightText = $('modal-copyright-text');
  const searchContainer = $('search-container');
  const searchInput = $('search-input');

  const lyricsModal = $('lyrics-modal');
  const closeLyricsBtn = $('close-lyrics');
  const lyricsTitle = $('lyrics-title');
  const lyricsContent = $('lyrics-content');

  const globalPlayer = $('global-player');
  const mainPlayBtn = $('main-play-btn');
  const playModeBtn = $('play-mode-btn');
  const lyricBtn = $('lyric-btn');
  const prevBtn = $('prev-btn');
  const nextBtn = $('next-btn');

  const playerTitle = $('player-title');
  const playerArtist = $('player-artist');
  const progressInner = $('progress-inner');
  const playerProgress = $('player-progress');
  const timeDisplay = $('time-display');
  const audio = $('global-audio');

  const playerCover = $('player-cover');
  const playerCoverWrap = $('player-cover-wrap');
  const playerNotes = $('player-notes');
  const contextMenu = $('cover-context-menu');
  const viewCoverBtn = $('view-cover-btn');
  const coverLightbox = $('cover-lightbox');
  const coverLightboxImg = $('cover-lightbox-img');
  const leaveModal = $('leave-modal');
  const closeLeaveBtn = $('close-leave');
  const btnLeaveNewTab = $('leave-new-tab');
  const btnLeaveDirect = $('leave-direct');

  /* ================= 3. ModalManager ================= */
  const pageRegions = [
    document.querySelector('.nav-bar'),
    document.querySelector('.album-gallery')
  ].filter(Boolean);
  const modalManager = new ModalManager(pageRegions);

  /* ================= 4. 状态 ================= */
  let musicData = [];
  let currentPlaylist = [];
  let currentSongObj = null;
  let currentAlbum = null;
  const COVER_AUTO_HIDE_THRESHOLD = 20;
  const COVER_UNLOCK_STORAGE_KEY = 'archive-covers-unlocked';
  let coversUnlocked = false;
  try {
    coversUnlocked = localStorage.getItem(COVER_UNLOCK_STORAGE_KEY) === '1';
  } catch { }
  let showCardCovers = false;
  let playMode = 0;

  try {
    const savedMode = parseInt(localStorage.getItem('music-play-mode'), 10);
    if (!isNaN(savedMode)) playMode = Math.min(2, Math.max(0, savedMode));
  } catch { }

  let dislikedSongs = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem('disliked_songs') || '[]');
    if (Array.isArray(saved)) dislikedSongs = new Set(saved);
  } catch { }

  /* ================= 5. 工具 ================= */
  function formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function checkOverflow(el) {
    if (!el) return 0;
    const container = el.parentElement;
    if (!container) return 0;
    if (el.scrollWidth > container.clientWidth) {
      el.classList.add('is-overflowing');
      const distance = el.scrollWidth - container.clientWidth;
      el.style.setProperty('--scroll-distance', `-${distance}px`);
      return distance;
    } else {
      el.classList.remove('is-overflowing');
      return 0;
    }
  }

  let dynamicStyleEl = null;
  const injectedKeyframes = new Set();
  function injectDynamicKeyframes(name, p1, p2, p3) {
    if (!dynamicStyleEl) {
      dynamicStyleEl = document.createElement('style');
      document.head.appendChild(dynamicStyleEl);
    }
    if (injectedKeyframes.has(name)) return;
    dynamicStyleEl.appendChild(document.createTextNode(`
      @keyframes ${name} {
        0% { transform: translateX(0); }
        ${p1}% { transform: translateX(var(--scroll-distance, 0)); }
        ${p2}% { transform: translateX(var(--scroll-distance, 0)); }
        ${p3}% { transform: translateX(0); }
        100% { transform: translateX(0); }
      }
    `));
    injectedKeyframes.add(name);
  }

  function makeCoverPlaceholder() {
    const div = document.createElement('div');
    div.className = 'album-cover';
    div.style.cssText = 'background:linear-gradient(45deg,var(--accent),#0055ff);display:flex;align-items:center;justify-content:center;font-size:30px;';
    div.textContent = '🎵';
    return div;
  }

  function updateModeUI() {
    if (!playModeBtn) return;
    if (playMode === 0) { playModeBtn.textContent = '🔁'; playModeBtn.title = '列表循环'; }
    else if (playMode === 1) { playModeBtn.textContent = '🔂'; playModeBtn.title = '单曲循环'; }
    else { playModeBtn.textContent = '🔀'; playModeBtn.title = '随机播放'; }
  }

  function updateCoverToggleUI() {
    if (!toggleCoversBtn) return;
    toggleCoversBtn.classList.toggle('is-active', showCardCovers);
    toggleCoversBtn.textContent = showCardCovers ? '🚫 隐藏封面' : '🖼️ 显示封面';
    toggleCoversBtn.title = showCardCovers
      ? '隐藏歌曲卡片上的封面'
      : '在歌曲卡片上显示封面';
    toggleCoversBtn.setAttribute('aria-label', toggleCoversBtn.title);
  }

  function syncPlayState() {
    const cards = songsContainer?.querySelectorAll('.song-card') || [];
    cards.forEach((card, index) => {
      const song = currentPlaylist[index];
      const isPlaying = !!(currentSongObj && !audio?.paused && song && song.src === currentSongObj.src);
      card.classList.toggle('playing', isPlaying);
      const icon = card.querySelector('.play-icon');
      if (icon) icon.textContent = isPlaying ? '⏸' : '▶';
    });
    if (currentSongObj && mainPlayBtn) {
      mainPlayBtn.textContent = audio?.paused ? '▶' : '⏸';
    }
  }

  function updatePlayerInfo(song) {
    setText(playerTitle, song.title || '未知曲目');
    setText(playerArtist, song.artist || '未知曲师');
    setText(playerNotes, song.notes || ''); // 👈 新增这行

    // 更新封面
    const safeCover = (song.cover && normalizeUrl(song.cover))
      || (currentAlbum?.album_cover && normalizeUrl(currentAlbum.album_cover))
      || 'music/Musical-XXXUAN.webp';
    if (playerCover) playerCover.src = safeCover;

    requestAnimationFrame(() => {
      const titleDist = checkOverflow(playerTitle);
      const artistDist = checkOverflow(playerArtist);
      const notesDist = checkOverflow(playerNotes); // 👈 加上简介的检测
      const maxDist = Math.max(titleDist, artistDist, notesDist);

      if (maxDist > 0) {
        const scrollTime = Math.max(3, maxDist / 40);
        const totalTime = scrollTime * 2 + 2;
        const p1 = (scrollTime / totalTime) * 100;
        const p2 = ((scrollTime + 1) / totalTime) * 100;
        const p3 = ((scrollTime * 2 + 1) / totalTime) * 100;
        const animationName = 'marquee-player';
        injectDynamicKeyframes(animationName, p1.toFixed(2), p2.toFixed(2), p3.toFixed(2));
        const applyTime = (el) => {
          el.style.setProperty('--total-duration', `${totalTime}s`);
          el.style.setProperty('--anim-name', animationName);
        };
        if (titleDist > 0) applyTime(playerTitle);
        if (artistDist > 0) applyTime(playerArtist);
        if (notesDist > 0) applyTime(playerNotes); // 👈 加上简介的动画应用
      }
    });
  }

  function updateLyricButton(song) {
    if (!lyricBtn) return;
    const hasLyrics = !!(song.lyrics && song.lyrics.trim() !== '');
    lyricBtn.disabled = !hasLyrics;
    lyricBtn.title = hasLyrics ? '查看歌词' : '歌词待上传，请敲打开发者';
  }

  function handlePlayError(err) {
    console.error('播放失败', err);
    syncPlayState();
    showToast('无法播放该音频，请检查路径或网络。');
  }

  /* ================= 6. 加载数据 ================= */
  async function loadMusic() {
    musicData = [];
    try {
      const data = await fetchJson('music.json');
      if (!Array.isArray(data)) throw new Error('请敲打开发者：music.json 顶层必须是数组');

      musicData = data.filter(a => a && typeof a === 'object' && !Array.isArray(a));

      const sortSongs = (songList) => {
        if (!Array.isArray(songList)) return;

        // 使用字母表规则的本地化比较器
        const collator = new Intl.Collator('en', {
          sensitivity: 'base', // 忽略大小写差异
          numeric: true        // 数字按大小排（比如 2 排在 10 前面）
        });

        songList.sort((a, b) => {
          // 优先使用 sort_key，如果没有（比如以后新加的歌忘了填），就回退用 title 转小写
          const keyA = (a.sort_key || a.title || '').toLowerCase().trim();
          const keyB = (b.sort_key || b.title || '').toLowerCase().trim();

          // 此时 keyA 和 keyB 应该都是纯英文小写字母了，直接比大小
          return collator.compare(keyA, keyB);
        });
      };

      const allSongs = [];

      // 1. 先让每个独立的专辑内部按首字母自动排序
      musicData.forEach(album => {
        if (Array.isArray(album.songs) && album.songs.length > 0) {
          sortSongs(album.songs); // 👈 触发专辑内部排序

          album.songs.forEach(song => {
            if (song && typeof song === 'object') {
              allSongs.push(Object.assign({}, song, { _originAlbum: album.album_name }));
            }
          });
        }
      });

      // 2. 再让“全部歌曲”的虚拟专辑也按首字母排序
      sortSongs(allSongs); // 👈 触发全部歌曲排序

      const virtualAlbum = {
        album_name: 'Musical-XXXUAN',
        album_cover: 'music/Musical-XXXUAN.webp',
        description: '全部歌曲',
        copyright: 'Copyrights:音频及图片素材来源于网络，仅供个人编程学习、测试与欣赏使用，请勿用于任何商业用途。\n每次更新后首次加载可能需要较长时间，请耐心等待',
        songs: allSongs,
        isVirtual: true
      };

      musicData.unshift(virtualAlbum);
      renderAlbums();
    } catch (err) {
      console.error('加载音乐数据失败:', err);
      renderError(albumContainer, `加载失败：${err.message}。请检查网络稍后再试。（可选）敲打开发者：检查music.json 路径。`, loadMusic);
    }
  }

  /* ================= 7. 渲染专辑 ================= */
  function renderAlbums() {
    if (!albumContainer) return;
    albumContainer.replaceChildren();
    const frag = document.createDocumentFragment();

    musicData.forEach((album) => {
      const card = document.createElement('div');
      card.className = 'album-card' + (album.isVirtual ? ' all-songs' : '');
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      const nameText = String(album.album_name || '未命名专辑');
      card.setAttribute('aria-label', `打开专辑：${nameText}`);

      const count = Array.isArray(album.songs) ? album.songs.length : 0;
      const coverUrl = album.album_cover ? normalizeUrl(album.album_cover) : null;

      if (coverUrl) {
        const img = document.createElement('img');
        img.className = 'album-cover';
        img.src = coverUrl;
        img.alt = nameText;
        img.addEventListener('error', () => img.replaceWith(makeCoverPlaceholder()));
        card.appendChild(img);
      } else {
        card.appendChild(makeCoverPlaceholder());
      }

      const nameEl = document.createElement('div');
      nameEl.className = 'album-name';
      setText(nameEl, nameText);

      const descEl = document.createElement('div');
      descEl.className = 'album-desc';
      setText(descEl, album.description || '');

      const countEl = document.createElement('div');
      countEl.className = 'album-count';
      setText(countEl, `共 ${count} 首曲目`);

      card.append(nameEl, descEl, countEl);
      card.addEventListener('click', () => openAlbum(album, card));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAlbum(album, card); }
      });
      frag.appendChild(card);
    });
    albumContainer.appendChild(frag);
  }

  /* ================= 8. 打开专辑 ================= */
  function openAlbum(album, triggerEl) {
    const songCount = Array.isArray(album.songs) ? album.songs.length : 0;
    showCardCovers = songCount <= COVER_AUTO_HIDE_THRESHOLD || coversUnlocked;
    updateCoverToggleUI();

    currentAlbum = album;
    setText(modalAlbumTitle, album.album_name || '专辑');
    if (album.copyright) {
      setText(copyrightText, album.copyright);
      if (copyrightBar) copyrightBar.style.display = 'block';
    } else if (copyrightBar) {
      copyrightBar.style.display = 'none';
    }
    if (album.isVirtual && searchContainer) {
      searchContainer.style.display = 'block';
      if (searchInput) searchInput.value = '';
    } else if (searchContainer) {
      searchContainer.style.display = 'none';
    }
    renderSongs(Array.isArray(album.songs) ? album.songs : []);
    modalManager.open(songsModal, { trigger: triggerEl });
  }

    /* ================= 9. 渲染歌曲 ================= */
  function renderSongs(songList) {
    if (!songsContainer) return;
    songsContainer.replaceChildren();
    if (dynamicStyleEl) { dynamicStyleEl.remove(); dynamicStyleEl = null; }
    injectedKeyframes.clear();

    currentPlaylist = Array.isArray(songList) ? songList.slice() : [];

    const randomBtn = document.getElementById('random-song-btn');
    if (randomBtn) randomBtn.disabled = currentPlaylist.length === 0;
    if (toggleCoversBtn) toggleCoversBtn.disabled = currentPlaylist.length === 0;

    if (currentPlaylist.length === 0) {
      const p = document.createElement('p');
      p.style.cssText = 'color:#888; text-align:center; width:100%;';
      p.textContent = '没有找到对应的歌曲。';
      songsContainer.appendChild(p);
      return;
    }

    const frag = document.createDocumentFragment();
    currentPlaylist.forEach((song) => {
      const songCard = document.createElement('div');
      songCard.className = 'song-card';
      songCard.setAttribute('role', 'button');
      songCard.setAttribute('tabindex', '0');
      songCard.setAttribute('aria-label', `播放：${song.title || '未知曲目'}`);

      if (dislikedSongs.has(song.src)) songCard.classList.add('disliked');

      const coverUrl = (song.cover && normalizeUrl(song.cover))
        || (currentAlbum?.album_cover && normalizeUrl(currentAlbum.album_cover)) || null;

      if (showCardCovers && coverUrl) {
        const img = document.createElement('img');
        img.className = 'song-cover-thumb';
        img.src = coverUrl;
        img.alt = String(song.title || '');
        img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
        songCard.appendChild(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'song-cover-thumb';
        ph.style.cssText = 'background:rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:center;font-size:20px;';
        ph.textContent = '🎵';
        songCard.appendChild(ph);
      }

      const info = document.createElement('div');
      info.className = 'song-info';

      const titleRow = document.createElement('div');
      titleRow.className = 'song-title-row';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'marquee-container';
      titleWrap.style.flex = '1';
      const titleEl = document.createElement('p');
      titleEl.className = 'song-title marquee-text';
      setText(titleEl, song.title || '未知曲目');
      titleWrap.appendChild(titleEl);

      const dislikeBtn = document.createElement('button');
      dislikeBtn.className = 'dislike-btn';
      dislikeBtn.title = '标记为不喜欢（跳过）';
      if (dislikedSongs.has(song.src)) {
        dislikeBtn.textContent = '💔';
        dislikeBtn.classList.add('active');
      } else {
        dislikeBtn.textContent = '🤍';
      }

      dislikeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDislike(song, songCard, dislikeBtn);
      });

      titleRow.appendChild(titleWrap);
      titleRow.appendChild(dislikeBtn);
      info.appendChild(titleRow);

      const artistWrap = document.createElement('div');
      artistWrap.className = 'marquee-container';
      const artistEl = document.createElement('p');
      artistEl.className = 'song-artist marquee-text';
      setText(artistEl, song.artist || '未知曲师');
      artistWrap.appendChild(artistEl);
      info.appendChild(artistWrap);

      if (song.notes) {
        const notesWrap = document.createElement('div');
        notesWrap.className = 'marquee-container';
        const notesEl = document.createElement('p');
        notesEl.className = 'song-notes marquee-text';
        setText(notesEl, song.notes);
        notesWrap.appendChild(notesEl);
        info.appendChild(notesWrap);
      }

      songCard.appendChild(info);

      const playIcon = document.createElement('div');
      playIcon.className = 'play-icon';
      playIcon.textContent = '▶';
      songCard.appendChild(playIcon);

      songCard.addEventListener('click', () => togglePlay(song));
      songCard.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePlay(song); }
      });

      frag.appendChild(songCard);
    });

    songsContainer.appendChild(frag);
    syncPlayState();

    requestAnimationFrame(() => {
      const cards = songsContainer.querySelectorAll('.song-card');
      cards.forEach((card, index) => {
        const marquees = card.querySelectorAll('.marquee-text');
        let maxDistance = 0;
        marquees.forEach(el => { const d = checkOverflow(el); if (d > maxDistance) maxDistance = d; });
        if (maxDistance > 0) {
          const scrollTime = Math.max(3, maxDistance / 40);
          const totalTime = scrollTime * 2 + 2;
          const p1 = (scrollTime / totalTime) * 100;
          const p2 = ((scrollTime + 1) / totalTime) * 100;
          const p3 = ((scrollTime * 2 + 1) / totalTime) * 100;
          const animationName = `marquee-card-${index}`;
          injectDynamicKeyframes(animationName, p1.toFixed(2), p2.toFixed(2), p3.toFixed(2));
          marquees.forEach(el => {
            if (el.classList.contains('is-overflowing')) {
              el.style.setProperty('--total-duration', `${totalTime}s`);
              el.style.setProperty('--anim-name', animationName);
            }
          });
        }
      });
    });

    if (currentSongObj) updatePlayerInfo(currentSongObj);
  }
  /* ================= 10. 搜索 ================= */
  // ✨ 新增：净化字符串工具函数（去除所有空格和特殊标点，统一转小写）
  function normalizeStr(str) {
    if (!str) return '';
    // \p{L} 匹配任何语言文字（中英日等），\p{N} 匹配数字。
    // [^\p{L}\p{N}] 就是“除了文字和数字以外的所有东西”（包括空格、符号）。
    return String(str).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  }

  let searchTimer;
  searchInput?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (!currentAlbum || !currentAlbum.isVirtual) return;

      // 👈 改动 1：把搜索词也净化一遍
      const kw = normalizeStr(searchInput.value);
      if (!kw) { renderSongs(currentAlbum.songs); return; }

      const filtered = (currentAlbum.songs || []).filter(song => {
        if (!song) return false;

        // 👈 改动 2：把目标字段净化，并且把 sort_key 加入搜索池
        const titleStr = normalizeStr(song.title);
        const artistStr = normalizeStr(song.artist);
        const notesStr = normalizeStr(song.notes);
        const sortKeyStr = normalizeStr(song.sort_key);

        return titleStr.includes(kw) ||
          artistStr.includes(kw) ||
          notesStr.includes(kw) ||
          sortKeyStr.includes(kw); // 👈 核心：sort_key 进池
      });

      renderSongs(filtered);
    }, 300);
  });
  /* ================= 11. 播放 ================= */
  function toggleDislike(song, card, btn) {
    if (dislikedSongs.has(song.src)) {
      dislikedSongs.delete(song.src);
      card.classList.remove('disliked');
      if (btn) { btn.textContent = '🤍'; btn.classList.remove('active'); }
    } else {
      dislikedSongs.add(song.src);
      card.classList.add('disliked');
      if (btn) { btn.textContent = '💔'; btn.classList.add('active'); }
      if (currentSongObj?.src === song.src) playNext();
    }
    try { localStorage.setItem('disliked_songs', JSON.stringify([...dislikedSongs])); } catch { }
  }

  function togglePlay(song) {
    if (!song?.src || dislikedSongs.has(song.src)) return;
    if (currentSongObj?.src === song.src) {
      if (audio?.paused) audio.play().catch(handlePlayError); else audio.pause();
      return;
    }
    playSong(song);
  }

    function playSong(song) {
    if (!song?.src) return;
    const safeSrc = normalizeUrl(song.src);
    if (!safeSrc) return;
    currentSongObj = song;
    if (audio) audio.src = safeSrc;
    if (timeDisplay) timeDisplay.textContent = '00:00 / 00:00';
    updatePlayerInfo(song);
    updateLyricButton(song);
    audio?.play().catch(handlePlayError);
  }

  function playNext() {
    if (!currentPlaylist.length) return;
    let idx = currentSongObj ? currentPlaylist.findIndex(s => s?.src === currentSongObj.src) : -1;
    let safety = 0, nextIdx = idx;
    do {
      nextIdx = playMode === 2 ? Math.floor(Math.random() * currentPlaylist.length) : (nextIdx + 1) % currentPlaylist.length;
      safety++;
    } while ((dislikedSongs.has(currentPlaylist[nextIdx]?.src) || nextIdx === idx) && safety < currentPlaylist.length * 2);
    const next = currentPlaylist[nextIdx];
    if (next && !dislikedSongs.has(next.src)) playSong(next);
    else if (safety >= currentPlaylist.length * 2) audio?.pause();
  }

  function playPrev() {
    if (!currentPlaylist.length) return;
    let idx = currentSongObj ? currentPlaylist.findIndex(s => s?.src === currentSongObj.src) : -1;
    let safety = 0, prevIdx = idx;
    do {
      prevIdx = playMode === 2 ? Math.floor(Math.random() * currentPlaylist.length) : (prevIdx - 1 + currentPlaylist.length) % currentPlaylist.length;
      safety++;
    } while ((dislikedSongs.has(currentPlaylist[prevIdx]?.src) || prevIdx === idx) && safety < currentPlaylist.length * 2);
    const prev = currentPlaylist[prevIdx];
    if (prev && !dislikedSongs.has(prev.src)) playSong(prev);
    else if (safety >= currentPlaylist.length * 2) audio?.pause();
  }

  /* ================= 12. 播放模式 ================= */
  updateModeUI();
  playModeBtn?.addEventListener('click', () => {
    playMode = (playMode + 1) % 3;
    updateModeUI();
    try { localStorage.setItem('music-play-mode', playMode); } catch { }
  });

  audio?.addEventListener('ended', () => {
    if (playMode === 1 && currentSongObj) { audio.currentTime = 0; audio.play().catch(handlePlayError); }
    else playNext();
  });

  /* ================= 13. 播放器交互 ================= */
  mainPlayBtn?.addEventListener('click', () => {
    if (!currentSongObj) return;
    if (audio?.paused) audio.play().catch(handlePlayError); else audio.pause();
  });
  nextBtn?.addEventListener('click', () => { if (!currentSongObj && currentPlaylist.length) playSong(currentPlaylist[0]); else playNext(); });
  prevBtn?.addEventListener('click', () => { if (!currentSongObj && currentPlaylist.length) playSong(currentPlaylist[0]); else playPrev(); });

  /* ================= 歌曲卡片封面显隐 ================= */
  toggleCoversBtn?.addEventListener('click', () => {
    if (showCardCovers) {
      showCardCovers = false;
      updateCoverToggleUI();
      renderSongs(currentPlaylist);
      return;
    }

    // 列表超过阈值且尚未解锁过全部封面时，才弹确认
    if (!coversUnlocked && currentPlaylist.length > COVER_AUTO_HIDE_THRESHOLD) {
      const ok = window.confirm(
        `此操作将开始下载当前列表的 ${currentPlaylist.length} 张封面，可能造成音频卡顿或中断，是否继续？`
      );
      if (!ok) return;

      coversUnlocked = true;
      try { localStorage.setItem(COVER_UNLOCK_STORAGE_KEY, '1'); } catch { }
    }

    showCardCovers = true;
    updateCoverToggleUI();
    renderSongs(currentPlaylist);
  });

  /* ================= 随机抽取播放 ================= */
  randomSongBtn?.addEventListener('click', () => {
    const candidates = (currentPlaylist || []).filter(
      song => song && song.src && !dislikedSongs.has(song.src)
    );

    if (!candidates.length) {
      showToast('当前列表里没有可抽取的歌曲~');
      return;
    }

    let pool = candidates;
    // 如果有多首，尽量避免抽到当前正在播放的那首
    if (candidates.length > 1 && currentSongObj?.src) {
      const others = candidates.filter(s => s.src !== currentSongObj.src);
      if (others.length) pool = others;
    }

    const picked = pool[Math.floor(Math.random() * pool.length)];
    playSong(picked);

    // 顺手把对应卡片滚到视野中间（如果它在当前列表里）
    const cards = songsContainer?.querySelectorAll('.song-card') || [];
    const idx = currentPlaylist.findIndex(s => s?.src === picked.src);
    if (idx >= 0 && cards[idx]) {
      cards[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  audio?.addEventListener('play', () => { if (mainPlayBtn) mainPlayBtn.textContent = '⏸'; globalPlayer?.classList.add('show'); syncPlayState(); });
  audio?.addEventListener('pause', () => { if (mainPlayBtn) mainPlayBtn.textContent = '▶'; syncPlayState(); });
  audio?.addEventListener('timeupdate', () => {
    if (audio?.duration) {
      progressInner.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
      if (timeDisplay) timeDisplay.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
    }
  });
  audio?.addEventListener('loadedmetadata', () => {
    if (timeDisplay) timeDisplay.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
  });
  playerProgress?.addEventListener('click', (e) => {
    if (!audio?.duration) return;
    const rect = playerProgress.getBoundingClientRect();
    if (!rect.width) return;
    audio.currentTime = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) * audio.duration;
  });

  /* ================= 14. 歌词 ================= */
  lyricBtn?.addEventListener('click', () => {
    if (!currentSongObj?.lyrics) return;
    setText(lyricsTitle, `歌词 - ${currentSongObj.title || '未知曲目'}`);
    lyricsContent.textContent = currentSongObj.lyrics;
    modalManager.open(lyricsModal);
  });

  /* ================= 15. 关闭按钮（空值保护） ================= */
  closeSongsBtn?.addEventListener('click', () => modalManager.close(songsModal));
  closeLyricsBtn?.addEventListener('click', () => modalManager.close(lyricsModal));

  /* ================= 16. 键盘 ================= */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      e.preventDefault();
      e.key === 'ArrowLeft' ? playPrev() : playNext();
      return;
    }
    if (e.key === 'Escape') {
      modalManager.closeTop?.();
      // 👇 这里不需要再手动移除大图的 class 了，因为 modalManager 会栈式管理
      return;
    }
  });

  /* ================= 17. 返回分流 ================= */
  function exitToHome() {
    const targetUrl = 'index.html';
    if (audio?.paused) { window.location.href = targetUrl; return; }

    let vol = audio.volume;
    const fade = setInterval(() => {
      if (vol > 0.05) {
        vol -= 0.05;
        audio.volume = vol;
      } else {
        clearInterval(fade);
        audio.pause();
        window.location.href = targetUrl;
      }
    }, 50);
  }

  $('back-to-home')?.addEventListener('click', (e) => {
    e.preventDefault();

    // 👇 核心判断：如果没有当前歌曲，或者音频是暂停状态（没在播）
    if (!currentSongObj || audio?.paused) {
      // 直接走原来的老路，不弹窗！
      window.location.href = 'index.html';
      return;
    }

    // 只有在真正“边听歌边想走”的时候，才弹窗分流
    modalManager.open(leaveModal);
  });

  closeLeaveBtn?.addEventListener('click', () => modalManager.close(leaveModal));

  btnLeaveDirect?.addEventListener('click', () => {
    modalManager.close(leaveModal);
    exitToHome();
  });

  btnLeaveNewTab?.addEventListener('click', () => {
    modalManager.close(leaveModal);
    window.open('index.html', '_blank');
  });

  /* ================= 18. resize ================= */
  window.addEventListener('resize', () => document.querySelectorAll('.marquee-text').forEach(checkOverflow));

  /* ================= 19. 右键菜单 & 大图 ================= */
  playerCoverWrap?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (contextMenu) {
      contextMenu.style.left = `${e.clientX}px`;
      contextMenu.style.top = `${e.clientY}px`;
      contextMenu.classList.add('show');
    }
  });

  document.addEventListener('click', () => contextMenu?.classList.remove('show'));

  viewCoverBtn?.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    contextMenu?.classList.remove('show');
    if (coverLightboxImg && playerCover?.src) {
      coverLightboxImg.src = playerCover.src;
      // 👇 直接交给 ModalManager 接管！自动处理焦点和背景锁定
      modalManager.open(coverLightbox, { trigger: playerCoverWrap });
    }
  });

  coverLightbox?.addEventListener('click', () => {
    modalManager.close(coverLightbox);
  });

  /* ================= 启动 ================= */
  loadMusic();

})();