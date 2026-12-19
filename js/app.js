import './firebase-init.js?v=20261128-kit4';
import { loadMessengerStickerCatalog, applyStickerArt } from './emote-catalog.js';
import { setupFanStats } from './fan-stats-ui.js?v=20261122-pass4';

const api = () => window.messenger;
const $ = (selector) => document.querySelector(selector);
const MESSAGE_PAGE_SIZE = 20;
const ROOM_TOOLS_PIP_STORAGE_KEY = 'streamerMessenger.roomToolsPip';
const MOBILE_ROOM_TOOLS_OPEN_STORAGE_KEY = 'streamerMessenger.mobileRoomToolsOpen';
const ROOM_TOOLS_PIP_BASE_WIDTH = 500;
const ROOM_TOOLS_PIP_MIN_WIDTH = 340;
const ROOM_TOOLS_PIP_MAX_WIDTH = 750;
function loadMobileRoomToolsOpenPreference() {
  try {
    const value = window.localStorage.getItem(MOBILE_ROOM_TOOLS_OPEN_STORAGE_KEY);
    return value === null ? true : value === 'true';
  } catch (_) { return true; }
}
function loadRoomToolsPipPreferences() {
  try {
    const value = JSON.parse(window.localStorage.getItem(ROOM_TOOLS_PIP_STORAGE_KEY) || 'null');
    if (!value || !Number.isFinite(Number(value.left)) || !Number.isFinite(Number(value.top))) return null;
    const storedWidth = Number(value.width);
    const legacyScale = Number(value.scale);
    const width = Number.isFinite(storedWidth)
      ? storedWidth
      : ROOM_TOOLS_PIP_BASE_WIDTH * (Number.isFinite(legacyScale) ? legacyScale : 1);
    return {
      left: Number(value.left),
      top: Number(value.top),
      width: Math.min(ROOM_TOOLS_PIP_MAX_WIDTH, Math.max(ROOM_TOOLS_PIP_MIN_WIDTH, width)),
      collapsed: value.collapsed === true
    };
  } catch (_) { return null; }
}
let roomToolsPipPreferences = loadRoomToolsPipPreferences();
const state = { session: null, rooms: [], myRooms: [], myRoomsUid: '', myRoomsLoaded: false, myRoomsPromise: null, room: null, pendingStreamerRoom: null, streamerLinkHandled: false, autoRoomEnsureUid: '', autoRoomEnsurePromise: null, isOwner: false, chatFullscreenOwned: false, chatFullscreenRecovery: false, chatAppFullscreenFallback: false, selectedFanUid: '', fanSearchQuery: '', fans: [], blockedFans: [], applications: [], knownApplicationUids: new Set(), unseenApplicationUids: new Set(), unseenApplicationRoomId: '', asideTab: 'fans', applicationStatusUnsubscribers: [], ownerApplicationsUnsubscribe: null, ownerApplicationsRoomId: '', messages: [], olderMessages: [], olderPrivateMessages: [], olderBroadcastMessages: [], liveMessages: [], hasOlderMessages: false, hasOlderPrivateMessages: false, hasOlderBroadcastMessages: false, olderMessagesExhausted: false, olderPrivateMessagesExhausted: false, olderBroadcastMessagesExhausted: false, archivedMessageMore: { owner: null, private: null, broadcast: null }, loadingOlderMessages: false, optimisticMessages: [], unsubscribers: [], galleryImages: new Map(), galleryStreamerId: '', galleryTargetUid: '', imageUrls: new Map(), roomselfUrls: new Map(), roomselfTargetUid: '', linkPreviewCache: new Map(), roomMarketStocks: {}, roomMarketQuotes: {}, roomMarketPriceHistory: {}, roomMarketInvalidStockIds: new Set(), roomMarketSparklineSeeded: new Set(), roomMarketQuoteUnsubscribers: new Map(), roomMarketStockCatalog: [], roomMarketSelectedStockId: '', roomMarketTrading: false, pinnedMessagePointer: null, pinnedMessageDetails: null, pinnedMessageLoading: false, pinnedMessageLoadToken: 0, pinActionPending: false, miniGame: null, miniGameSelectedLane: -1, miniGameSelectedId: '', miniGameMutationPending: false, miniGameCollapsed: false, roomToolsPipCollapsed: false, roomToolsPipWidth: roomToolsPipPreferences ? roomToolsPipPreferences.width : ROOM_TOOLS_PIP_BASE_WIDTH, activeRoomTool: '', roomToolTabKeys: '', renderedMiniGameId: '', roomVideoSourceCard: null, currentReply: null, newMessagePreview: null, activeView: 'directory', mobileRoomToolsOpen: true, seenMessageIds: new Set(), regenerateRoomPassword: false };
state.mobileRoomToolsOpen = loadMobileRoomToolsOpenPreference();
let archivedInitialLoadRoomId = '';
// 저장된 설정이 없으면 PC에서는 접힌 채로 시작해 방 상단 버튼을 가리지 않는다(2026-11-22).
state.roomToolsPipCollapsed = isDesktopRoomToolsPip() && (!roomToolsPipPreferences || roomToolsPipPreferences.collapsed);
let roomToolsSlideResizeObserver = null;
let lastMiniGamePathAnimationKey = '';
Object.assign(state, { roomVideoMode: 'personal', watchParty: null, watchPartyServerOffset: 0, watchPartyTimer: 0, watchPartyStartTimer: 0, watchPartyEndTimer: 0, watchPartyArmedId: '', watchPartyPlayingId: '', watchPartyMutationPending: false, watchPartyInitialLoad: true });
const adminState = { reportStatus: 'pending', reportCursor: null, reportHasMore: false, reports: [], reportsLoading: false, banCursor: null, banHasMore: false, bans: [], bansLoaded: false, bansLoading: false, currentReport: null, testAccounts: [], testRoom: null, testAccountsLoaded: false, testAccountsLoading: false, visitorsLoading: false, usageLoading: false, usageReport: null, usageCachedAt: 0 };
const dialogs = ['auth-dialog', 'profile-dialog', 'application-dialog', 'room-settings-dialog', 'image-picker-dialog', 'emote-picker-dialog', 'room-clips-dialog', 'room-watch-party-dialog', 'image-viewer-dialog', 'roomself-dialog', 'verification-dialog', 'generic-dialog', 'notice-dialog', 'my-rooms-dialog'];
let roomClipSearchTimer = 0;
let roomClipRequestToken = 0;
let roomClipPage = 0;
let roomClipHasMore = false;
let roomClipLoading = false;
let roomClipQuery = '';
let roomClipItems = [];
let roomClipType = 'review'; // 'review'(다시보기) | 'clip'(클립)
const ROOM_VOD_TYPE_LABEL = { review: '다시보기', clip: '클립', favorites: '즐겨찾기 영상' };
// 조사: 다시보기를/가, 클립을/이
const ROOM_VOD_OBJ = { review: '다시보기를', clip: '클립을', favorites: '즐겨찾기 영상을' };
const ROOM_VOD_SUBJ = { review: '다시보기가', clip: '클립이', favorites: '즐겨찾기 영상이' };
// 관리자 고스트 모드면 이 방의 호출에 ghost:true를 붙인다(서버가 관리자인지 다시 확인, 읽기 전용 기능만 통과).
const call = (name, data) => api().call(name, state.ghost && data && state.room && data.roomId === state.room.roomId ? { ...data, ghost: true } : data);
const escapeText = (v) => String(v == null ? '' : v);
const TOOLTIP_SELECTOR = 'button, a, input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="menuitem"], summary, [tabindex]:not([tabindex="-1"])';
let toastTimer = 0;
let imageViewerToken = 0;
let donationStatusRequestId = 0;
let asideSwipeStart = null;
let asideSwipeSuppressClickUntil = 0;
let mobileChatViewportFrame = 0;
let mobileChatRestingViewportHeight = 0;
let mobileChatKeyboardScrollTimer = 0;
let mobileChatFollowLatestOnKeyboard = false;
let mobileQuickMenuCloseTimer = 0;
let mobileQuickMenuTransitionToken = 0;
const mobileQuickActionOrigins = new Map();
let emotePickerRequestId = 0;
const OWNED_EMOTE_CACHE_TTL_MS = 30_000;
let ownedEmoteCacheUid = '';
let ownedEmoteLoadedAt = 0;
let ownedEmoteRequest = null;
state.emoteCatalog = [];
state.ownedEmoteIds = new Set();
state.emoteCatalogPromise = loadMessengerStickerCatalog().then((catalog) => {
  state.emoteCatalog = catalog;
  preloadStickerArtwork(catalog);
  if (state.room) renderTimeline({ preservePosition: true });
  return catalog;
}).catch((error) => {
  console.warn('메신저 스티커 카탈로그를 불러오지 못했습니다.', error);
  return [];
});

function syncMobileChatViewport() {
  const mobile = window.matchMedia('(max-width: 680px)').matches;
  const hasActiveChat = state.activeView === 'chat' && !!state.room;
  const chatOpen = mobile && hasActiveChat;
  const browserChromeRecovery = chatOpen && state.chatFullscreenRecovery;
  const root = document.documentElement;
  const body = document.body;
  root.classList.toggle('mobile-chat-locked', chatOpen && !browserChromeRecovery);
  body.classList.toggle('messenger-chat-browser-recovery', browserChromeRecovery);
  body.classList.toggle('messenger-chat-app-fullscreen', chatOpen && state.chatAppFullscreenFallback && !browserChromeRecovery);
  if (!chatOpen) {
    if (!hasActiveChat) state.chatFullscreenRecovery = false;
    body.classList.remove('messenger-keyboard-open');
    window.clearTimeout(mobileChatKeyboardScrollTimer);
    mobileChatKeyboardScrollTimer = 0;
    mobileChatFollowLatestOnKeyboard = false;
    body.style.removeProperty('--messenger-chat-viewport-height');
    body.style.removeProperty('--messenger-chat-viewport-offset-top');
    body.style.removeProperty('--messenger-chat-keyboard-inset');
    body.style.removeProperty('--messenger-chat-composer-height');
    mobileChatRestingViewportHeight = 0;
    syncMobileRoomToolsOverlay();
    return;
  }

  const visualViewport = window.visualViewport;
  const viewportOffsetTop = visualViewport?.offsetTop || 0;
  const visualViewportHeight = visualViewport?.height || window.innerHeight;
  const layoutViewportHeight = Math.max(0, window.innerHeight - viewportOffsetTop);
  const inputFocused = document.activeElement?.id === 'message-input';
  if (!mobileChatRestingViewportHeight) mobileChatRestingViewportHeight = visualViewportHeight;
  const viewportHeightDrop = mobileChatRestingViewportHeight - visualViewportHeight;
  const rawKeyboardInset = Math.max(0, Math.round(layoutViewportHeight - visualViewportHeight));
  const keyboardResizeDetected = !!(visualViewport && visualViewport.scale <= 1.05
    && (viewportHeightDrop > 120 || rawKeyboardInset > 120));
  const keyboardOpen = inputFocused && keyboardResizeDetected;
  // Whale can leave a small gap between visualViewport.height and the resized
  // layout viewport while the keyboard is open. Use that remaining layout area
  // when the difference is small; large differences indicate an overlay keyboard.
  const useLayoutViewportHeight = keyboardOpen && rawKeyboardInset > 0 && rawKeyboardInset <= 120;
  const viewportHeight = useLayoutViewportHeight ? layoutViewportHeight : visualViewportHeight;
  const keyboardInset = Math.max(0, Math.round(layoutViewportHeight - viewportHeight));
  // Some mobile browsers resize the visual viewport before dispatching focusin.
  // Keep the expanded height as the baseline until the keyboard has fully closed.
  if (!keyboardResizeDetected && (visualViewportHeight > mobileChatRestingViewportHeight || !inputFocused)) {
    mobileChatRestingViewportHeight = visualViewportHeight;
  }

  body.style.setProperty('--messenger-chat-viewport-height', `${Math.round(viewportHeight)}px`);
  body.style.setProperty('--messenger-chat-viewport-offset-top', `${Math.round(viewportOffsetTop)}px`);
  body.style.setProperty('--messenger-chat-keyboard-inset', `${keyboardInset}px`);
  body.classList.toggle('messenger-keyboard-open', keyboardOpen);
  if (keyboardOpen && mobileChatFollowLatestOnKeyboard) {
    window.clearTimeout(mobileChatKeyboardScrollTimer);
    mobileChatKeyboardScrollTimer = window.setTimeout(() => {
      mobileChatKeyboardScrollTimer = 0;
      if (!isActiveMobileChat() || !document.body.classList.contains('messenger-keyboard-open')) return;
      const timeline = $('#timeline');
      if (timeline) timeline.scrollTop = timeline.scrollHeight;
    }, 140);
  } else if (!keyboardOpen) {
    window.clearTimeout(mobileChatKeyboardScrollTimer);
    mobileChatKeyboardScrollTimer = 0;
  }
  if (keyboardOpen) {
    if (document.body.classList.contains('messenger-quick-menu-open')) setMobileQuickMenuOpen(false, false);
  }
  const composerHeight = $('.chat-composer-wrap')?.getBoundingClientRect().height || 86;
  body.style.setProperty('--messenger-chat-composer-height', `${Math.ceil(composerHeight)}px`);
  syncMobileRoomToolsOverlay();
}

function scheduleMobileChatViewportSync() {
  if (mobileChatViewportFrame) cancelAnimationFrame(mobileChatViewportFrame);
  mobileChatViewportFrame = requestAnimationFrame(() => {
    mobileChatViewportFrame = 0;
    syncMobileChatViewport();
  });
}

function isMobileChatLayout() {
  return window.matchMedia('(max-width: 680px)').matches;
}

function isActiveMobileChat() {
  return isMobileChatLayout() && state.activeView === 'chat' && !!state.room;
}

// ⋯ 더보기: 항목을 누르거나 바깥을 누르면 닫는다(2026-11-22).
document.addEventListener('click', (event) => {
  const more = document.getElementById('chat-more');
  if (!more || !more.open) return;
  if (!more.contains(event.target) || event.target.closest('.chat-more-box > *')) more.open = false;
});

function syncMobileQuickActionPlacement() {
  const isMobile = isMobileChatLayout();
  const isInChat = isActiveMobileChat();
  const placements = [
    ['#profile-button', '#mobile-account-quick-actions'],
    ['#my-rooms-button', '#mobile-navigation-quick-actions'],
    ['#create-room-button', '#mobile-navigation-quick-actions'],
    ['#notification-button', '#mobile-app-quick-actions'],
    ['#admin-tab-button', '#mobile-app-quick-actions'],
    ['#toggle-streamer-aside', '#mobile-management-quick-actions', true],
    ['#open-mini-game', '#mobile-tools-quick-actions', true],
    ['#chat-donation-link', '#mobile-tools-quick-actions', true],
    ['#chat-fanpage-link', '#mobile-tools-quick-actions', true],
    ['#room-state-pill', '#mobile-conversation-quick-actions', true],
    ['#export-chat-button', '#mobile-conversation-quick-actions', true],
    ['#member-action', '#mobile-conversation-quick-actions', true],
    ['#room-menu-button', '#mobile-conversation-quick-actions', true],
  ];

  for (const [selector, targetSelector, chatOnly = false] of placements) {
    const element = $(selector);
    const target = $(targetSelector);
    if (!element || !target) continue;
    let origin = mobileQuickActionOrigins.get(element);
    if (!origin) {
      const placeholder = document.createComment(`original position for ${selector}`);
      element.parentNode.insertBefore(placeholder, element);
      origin = { placeholder };
      mobileQuickActionOrigins.set(element, origin);
    }
    const shouldRelocate = isMobile && (!chatOnly || isInChat);
    if (shouldRelocate) target.appendChild(element);
    else if (origin.placeholder.parentNode && element.parentNode !== origin.placeholder.parentNode) {
      origin.placeholder.parentNode.insertBefore(element, origin.placeholder.nextSibling);
    }
  }

  const trigger = $('#toggle-mobile-quick-menu');
  if (trigger) {
    trigger.hidden = !isMobile;
    trigger.title = isInChat
      ? '계정, 방 이동, 앱 설정과 채팅방 기능을 엽니다'
      : '계정, 방 이동, 앱 설정 메뉴를 엽니다';
  }
  const managementSection = $('#mobile-management-menu-section');
  if (managementSection) managementSection.hidden = !state.isOwner;
  for (const section of document.querySelectorAll('[data-mobile-menu-section]')) {
    if (section === managementSection && !state.isOwner) continue;
    section.hidden = false;
    const hasVisibleAction = Array.from(section.querySelectorAll('button, a, .room-state-pill'))
      .some((action) => !action.hidden);
    section.hidden = !hasVisibleAction;
  }
  if (!isMobile) setMobileQuickMenuOpen(false, false);
}

function setMobileQuickMenuOpen(open, restoreFocus = true) {
  const panel = $('#mobile-quick-menu');
  const backdrop = $('#mobile-quick-menu-backdrop');
  const trigger = $('#toggle-mobile-quick-menu');
  if (!panel || !backdrop || !trigger) return;
  const shouldOpen = isMobileChatLayout() && !!open;
  clearTimeout(mobileQuickMenuCloseTimer);
  mobileQuickMenuTransitionToken += 1;
  const transitionToken = mobileQuickMenuTransitionToken;

  if (shouldOpen) {
    if ($('.chat-layout')?.classList.contains('is-aside-open')) setAsideDrawerOpen(false, false);
    panel.hidden = false;
    backdrop.hidden = false;
    panel.inert = false;
    $('#page-shell').inert = true;
    $('#room-tools-sticky-slot').inert = true;
    document.body.classList.add('messenger-quick-menu-open');
    trigger.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      if (transitionToken !== mobileQuickMenuTransitionToken || !document.body.classList.contains('messenger-quick-menu-open')) return;
      panel.classList.add('is-open');
      backdrop.classList.add('is-open');
      $('#close-mobile-quick-menu')?.focus();
    });
    return;
  }

  document.body.classList.remove('messenger-quick-menu-open');
  $('#page-shell').inert = false;
  $('#room-tools-sticky-slot').inert = false;
  panel.inert = true;
  panel.classList.remove('is-open');
  backdrop.classList.remove('is-open');
  trigger.setAttribute('aria-expanded', 'false');
  mobileQuickMenuCloseTimer = setTimeout(() => {
    if (transitionToken !== mobileQuickMenuTransitionToken) return;
    panel.hidden = true;
    backdrop.hidden = true;
  }, 230);
  if (restoreFocus && !trigger.hidden) trigger.focus();
}

function syncMobileRoomToolsOverlay() {
  const slot = $('#room-tools-sticky-slot');
  const trigger = $('#toggle-mobile-room-tools');
  const dot = $('#mobile-room-tools-live-dot');
  if (!slot || !trigger) return;
  const hasTools = !!state.room && availableRoomToolSlides().length > 0;
  const mobileChat = isActiveMobileChat();
  if (!mobileChat) {
    trigger.hidden = true;
    slot.classList.remove('is-keyboard-pinned');
    slot.style.removeProperty('--mobile-room-tools-top');
    slot.style.removeProperty('--mobile-room-tools-width');
    if (isDesktopRoomToolsPip() && !slot.hidden) restoreRoomToolsPipPosition();
    return;
  }

  trigger.hidden = !hasTools;
  const keyboardOpen = document.body.classList.contains('messenger-keyboard-open');
  const pinToolsForKeyboard = keyboardOpen && hasTools && state.mobileRoomToolsOpen;
  slot.classList.toggle('is-keyboard-pinned', pinToolsForKeyboard);
  const isOpen = hasTools && state.mobileRoomToolsOpen;
  slot.hidden = !isOpen;
  trigger.setAttribute('aria-expanded', String(isOpen));
  const label = isOpen ? '채팅 도구 접기' : '채팅 도구 펼치기';
  trigger.setAttribute('aria-label', label);
  trigger.title = isOpen ? '채팅 도구를 닫습니다' : '채팅 도구를 표시합니다';
  const icon = trigger.querySelector('[aria-hidden="true"]');
  if (icon) icon.textContent = isOpen ? '⌃' : '▤';
  if (dot) dot.hidden = !state.miniGame;
  if (!isOpen) return;

  const header = $('#chat-header');
  const composer = $('.chat-composer-wrap');
  const viewportHeight = window.visualViewport?.height || window.innerHeight;
  const headerBottom = Math.ceil(header?.getBoundingClientRect().bottom || 120);
  const top = pinToolsForKeyboard ? 0 : Math.max(62, headerBottom + 6);
  const composerTop = composer?.getBoundingClientRect().top || viewportHeight - 96;
  const isMobile = isActiveMobileChat();
  const switcherHeight = isMobile || $('#room-tools-switcher').hidden ? 0 : 48;
  const launcherNavigationHeight = isMobile || $('#room-tools-home-button').hidden ? 0 : 34;
  const toolbarHeight = isMobile ? 38 : 0;
  const availableHeight = Math.max(108, composerTop - top - switcherHeight - launcherNavigationHeight - toolbarHeight - 16);
  const width = Math.max(190, Math.min(window.innerWidth - 16, availableHeight * 16 / 9));
  slot.style.setProperty('--mobile-room-tools-top', `${top}px`);
  slot.style.setProperty('--mobile-room-tools-width', `${width}px`);
  slot.style.setProperty('--mobile-room-tools-max-height', `${Math.max(120, composerTop - top - 8)}px`);
}

function setMobileRoomToolsOpen(open) {
  if (!isActiveMobileChat()) return;
  state.mobileRoomToolsOpen = !!open;
  try { window.localStorage.setItem(MOBILE_ROOM_TOOLS_OPEN_STORAGE_KEY, String(state.mobileRoomToolsOpen)); } catch (_) { /* Storage may be unavailable in private browsing. */ }
  syncMobileRoomToolsOverlay();
}

function canRequestPageFullscreen() {
  return typeof document.documentElement.requestFullscreen === 'function' && document.fullscreenEnabled !== false;
}

function renderChatFullscreenButton() {
  const button = $('#toggle-chat-fullscreen');
  if (!button) return;
  const chatOpen = state.activeView === 'chat' && !!state.room;
  const isFullscreen = !!document.fullscreenElement || state.chatAppFullscreenFallback;
  const label = isFullscreen ? '전체 화면 종료' : '메신저 전체 화면으로 보기';
  button.hidden = !(chatOpen && isMobileChatLayout());
  button.setAttribute('aria-label', label);
  button.dataset.tooltip = label;
  const icon = button.querySelector('[aria-hidden="true"]');
  if (icon) icon.textContent = isFullscreen ? '⤢' : '⛶';
}

function beginChatFullscreenRequest() {
  const hadFullscreen = !!document.fullscreenElement;
  if (!isMobileChatLayout() || hadFullscreen || !canRequestPageFullscreen()) {
    return { hadFullscreen, request: Promise.resolve(false) };
  }

  let request;
  try {
    request = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch (error) {
    try { request = document.documentElement.requestFullscreen(); }
    catch (_) { request = Promise.reject(error); }
  }
  return {
    hadFullscreen: false,
    request: Promise.resolve(request).then(() => true, () => false)
  };
}

async function settleChatFullscreenRequest(attempt, keepFullscreen) {
  if (!attempt) return false;
  const entered = await attempt.request;
  if (keepFullscreen) {
    if (entered && !attempt.hadFullscreen) state.chatFullscreenOwned = true;
  } else if (entered && !attempt.hadFullscreen && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
    try { await document.exitFullscreen(); } catch (_) { /* The browser may already have left fullscreen. */ }
  }
  renderChatFullscreenButton();
  return entered || attempt.hadFullscreen;
}

function exitChatFullscreen() {
  const shouldExit = state.chatFullscreenOwned;
  state.chatFullscreenOwned = false;
  state.chatFullscreenRecovery = false;
  state.chatAppFullscreenFallback = false;
  document.body.classList.remove('messenger-chat-app-fullscreen');
  if (shouldExit && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
    try {
      const result = document.exitFullscreen();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch (_) { /* The browser may already have left fullscreen. */ }
  }
  renderChatFullscreenButton();
}

async function enterChatFullscreenFromButton() {
  if (state.activeView !== 'chat' || !state.room) return;
  if (document.fullscreenElement) {
    const ownedFullscreen = state.chatFullscreenOwned;
    state.chatFullscreenRecovery = true;
    state.chatAppFullscreenFallback = false;
    state.chatFullscreenOwned = false;
    try { await document.exitFullscreen(); }
    catch (_) {
      state.chatFullscreenRecovery = false;
      state.chatFullscreenOwned = ownedFullscreen;
      showToast('전체 화면을 종료하지 못했습니다. 브라우저의 뒤로 가기 또는 전체 화면 종료 기능을 이용해 주세요.');
    }
    renderChatFullscreenButton();
    syncMobileChatViewport();
    return;
  }
  if (state.chatAppFullscreenFallback) {
    state.chatAppFullscreenFallback = false;
    state.chatFullscreenRecovery = false;
    renderChatFullscreenButton();
    syncMobileChatViewport();
    return;
  }
  const attempt = beginChatFullscreenRequest();
  const entered = await settleChatFullscreenRequest(attempt, true);
  if (entered) {
    state.chatFullscreenRecovery = false;
    state.chatAppFullscreenFallback = false;
    syncMobileChatViewport();
  } else {
    state.chatAppFullscreenFallback = true;
    state.chatFullscreenRecovery = false;
    syncMobileChatViewport();
    showToast('브라우저 전체 화면을 사용할 수 없어 메신저 화면을 넓혔어요. 상단 버튼으로 돌아갈 수 있어요.');
  }
  renderChatFullscreenButton();
}

function notifyChatFullscreenFallback(enteredFullscreen) {
  if (!isMobileChatLayout() || enteredFullscreen || document.fullscreenElement) return;
  if (canRequestPageFullscreen()) {
    showToast('브라우저가 자동 전체 화면을 허용하지 않았어요. 채팅방 상단의 ⛶ 버튼을 눌러 전환해 주세요.');
  } else {
    showToast('이 브라우저는 페이지 전체 화면을 지원하지 않아 일반 화면으로 열었어요.');
  }
}

function tooltipText(value) { return String(value || '').replace(/\s+/g, ' ').trim(); }

function inferTooltip(element) {
  const ariaLabel = tooltipText(element.getAttribute('aria-label'));
  if (ariaLabel) return ariaLabel;
  if (element.labels && element.labels.length) {
    const label = tooltipText(Array.from(element.labels, (item) => item.innerText || item.textContent).join(' '));
    if (label) return label;
  }
  const ownText = tooltipText(element.innerText || element.textContent);
  if (ownText) return ownText;
  const value = tooltipText(element.value);
  if (value) return value;
  const placeholder = tooltipText(element.getAttribute('placeholder'));
  if (placeholder) return placeholder;
  const selectedOption = element instanceof HTMLSelectElement ? tooltipText(element.selectedOptions[0]?.textContent) : '';
  if (selectedOption) return selectedOption;
  const id = tooltipText(element.id).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ');
  return id ? id.charAt(0).toLocaleUpperCase('ko-KR') + id.slice(1) : '';
}

function ensureTooltip(element) {
  const title = tooltipText(element.getAttribute('title'));
  const existing = tooltipText(element.dataset.tooltip);
  const generated = element.dataset.autoTooltip === 'true';
  const label = title || (existing && !generated ? existing : inferTooltip(element));
  if (!label) return;
  if (element.dataset.tooltip !== label) element.dataset.tooltip = label;
  if (!title && !existing || generated && !title) element.dataset.autoTooltip = 'true';
  else delete element.dataset.autoTooltip;
  if (element.hasAttribute('title')) element.removeAttribute('title');
}

function ensureTooltipsIn(root) {
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  if (root.nodeType === Node.ELEMENT_NODE && root.matches(TOOLTIP_SELECTOR)) ensureTooltip(root);
  root.querySelectorAll(TOOLTIP_SELECTOR).forEach(ensureTooltip);
}

function applyChatTooltips(room) {
  const roomName = room.roomType === 'admin' ? '관리자 채팅방' : `${room.streamerNickname || '스트리머'} 채팅방`;
  const labels = {
    '#back-to-directory': '채팅방 목록으로 돌아가기',
    '#toggle-streamer-aside': '대화 관리 열기',
    '#close-streamer-aside': '대화 관리 닫기',
    '#chat-aside-backdrop': '대화 관리 닫기',
    '#export-chat-button': `${roomName} 대화 저장하기`,
    '#room-menu-button': `${roomName} 대화 신고하기`,
    '#room-settings-button': `${roomName} 설정 열기`,
    '#fan-stats-button': `${roomName} 팬 활동 통계 보기`,
    '#add-room-stock': '스트리머 주식시장에서 종목을 골라 채팅방 거래 시작하기',
    '#open-mini-game': '채팅방에서 사다리타기 미니게임을 열고 함께 참여하기',
    '#fan-search': '팬 닉네임 또는 SOOP 아이디로 대화 검색하기',
    '#message-audience': '메시지를 방 전체에 보낼지 팬 한 명에게 보낼지 선택하기',
    '#direct-recipient': '메시지를 받을 팬 선택하기',
    '#toggle-attachment-tools': '갤러리 이미지나 스트리머 다시보기·클립 선택하기',
    '#open-emote-picker': '감정표현 스티커를 채팅 메시지로 전송하기 · 단축키 E 또는 ㄷ',
    '#open-image-picker': '스트리머 갤러리에서 이미지를 골라 채팅방에 보내기',
    '#message-input': '채팅 메시지 입력하기',
    '#send-message': '입력한 메시지 보내기',
    '#cancel-reply': '답장 작성 취소하기',
  };
  for (const [selector, label] of Object.entries(labels)) {
    const element = $(selector);
    if (element) element.title = label;
  }
  ensureTooltipsIn($('#chat-view'));
}

ensureTooltipsIn(document);
new MutationObserver((records) => {
  records.forEach((record) => {
    if (record.type === 'characterData') ensureTooltipsIn(record.target.parentElement);
    else if (record.type === 'childList') record.addedNodes.forEach(ensureTooltipsIn);
    else if (record.type === 'attributes') ensureTooltipsIn(record.target);
  });
}).observe(document.body, { childList: true, characterData: true, attributes: true, attributeFilter: ['title'], subtree: true });

const tooltipNode = document.createElement('div');
tooltipNode.id = 'app-tooltip';
tooltipNode.className = 'app-tooltip';
tooltipNode.setAttribute('role', 'tooltip');
tooltipNode.hidden = true;
document.body.appendChild(tooltipNode);
let activeTooltipTarget = null;
let tooltipTimer = 0;

function tooltipTargetFrom(target) {
  return target instanceof Element ? target.closest(TOOLTIP_SELECTOR) : null;
}

function hideTooltip() {
  window.clearTimeout(tooltipTimer);
  tooltipTimer = 0;
  if (activeTooltipTarget) {
    const ids = (activeTooltipTarget.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== tooltipNode.id);
    if (ids.length) activeTooltipTarget.setAttribute('aria-describedby', ids.join(' '));
    else activeTooltipTarget.removeAttribute('aria-describedby');
  }
  activeTooltipTarget = null;
  tooltipNode.hidden = true;
  if (tooltipNode.parentElement !== document.body) document.body.appendChild(tooltipNode);
}

function showTooltip(target) {
  if (!target || !target.isConnected) return;
  ensureTooltip(target);
  const text = tooltipText(target.dataset.tooltip);
  if (!text) return;
  const containingDialog = target.closest('dialog[open]');
  const topDialog = Array.from(document.querySelectorAll('dialog[open]')).at(-1);
  const portal = containingDialog || topDialog || document.body;
  if (tooltipNode.parentElement !== portal) portal.appendChild(tooltipNode);
  activeTooltipTarget = target;
  tooltipNode.textContent = text;
  const describedBy = new Set((target.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
  describedBy.add(tooltipNode.id);
  target.setAttribute('aria-describedby', Array.from(describedBy).join(' '));
  tooltipNode.hidden = false;
  requestAnimationFrame(() => {
    if (activeTooltipTarget !== target || tooltipNode.hidden) return;
    const targetRect = target.getBoundingClientRect();
    const tooltipRect = tooltipNode.getBoundingClientRect();
    const margin = 8;
    const left = Math.min(Math.max(margin, targetRect.left + (targetRect.width - tooltipRect.width) / 2), window.innerWidth - tooltipRect.width - margin);
    const above = targetRect.top - tooltipRect.height - 9;
    const below = Math.min(targetRect.bottom + 9, window.innerHeight - tooltipRect.height - margin);
    // 위쪽 안내 문구를 가리지 않도록 아래에 띄우는 요소(체험 카드 등, 2026-11-22)
    const preferBelow = !!target.closest('[data-tooltip-below]') && targetRect.bottom + 9 + tooltipRect.height <= window.innerHeight - margin;
    const top = preferBelow ? below : above >= margin ? above : below;
    tooltipNode.style.left = `${left}px`;
    tooltipNode.style.top = `${Math.max(margin, top)}px`;
  });
}

function scheduleTooltip(target, delay = 280) {
  window.clearTimeout(tooltipTimer);
  tooltipTimer = window.setTimeout(() => showTooltip(target), delay);
}

document.addEventListener('pointerover', (event) => {
  const target = tooltipTargetFrom(event.target);
  if (!target || target === activeTooltipTarget) return;
  hideTooltip();
  scheduleTooltip(target);
}, true);
document.addEventListener('pointerout', (event) => {
  const target = tooltipTargetFrom(event.target);
  const nextTarget = tooltipTargetFrom(event.relatedTarget);
  if (target === activeTooltipTarget && nextTarget !== target) hideTooltip();
}, true);
document.addEventListener('pointerdown', hideTooltip, true);
document.addEventListener('focusin', (event) => {
  const target = tooltipTargetFrom(event.target);
  if (!target || target === activeTooltipTarget || !target.matches(':focus-visible')) return;
  hideTooltip();
  scheduleTooltip(target, 180);
}, true);
document.addEventListener('focusout', (event) => {
  const target = tooltipTargetFrom(event.target);
  const nextTarget = tooltipTargetFrom(event.relatedTarget);
  if (target === activeTooltipTarget && nextTarget !== target) hideTooltip();
}, true);
window.addEventListener('scroll', hideTooltip, true);
window.addEventListener('resize', hideTooltip);

async function registerGalleryImageWithRetry(payload, onRetry) {
  const deadline = Date.now() + 180000;
  const retryableCodes = new Set(['unavailable', 'deadline-exceeded', 'internal', 'unknown', 'resource-exhausted', 'aborted']);
  let lastError;
  for (let attempt = 1; attempt <= 3 && Date.now() < deadline; attempt += 1) {
    const remaining = deadline - Date.now();
    let timeoutId;
    try {
      return await Promise.race([
        call('registerImage', payload),
        new Promise((_, reject) => { timeoutId = setTimeout(() => { const error = new Error('갤러리 등록 응답을 기다리는 시간이 초과되었습니다.'); error.code = 'functions/deadline-exceeded'; reject(error); }, Math.min(60000, remaining)); }),
      ]);
    } catch (error) {
      lastError = error;
      const code = String(error && error.code || '').replace(/^functions\//, '');
      if (attempt >= 3 || !retryableCodes.has(code) || Date.now() >= deadline) throw error;
      onRetry(attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, Math.min(attempt * 1500, Math.max(0, deadline - Date.now()))));
    } finally {
      clearTimeout(timeoutId);
    }
  }
  throw lastError || new Error('갤러리에 사진을 등록하지 못했습니다.');
}

function showToast(message) {
  const toast = $('#app-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.remove('visible');
  requestAnimationFrame(() => toast.classList.add('visible'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('visible');
    setTimeout(() => { toast.hidden = true; }, 220);
  }, 2600);
}

function showError(error, fallback = '요청을 처리하지 못했습니다.') {
  const message = error && error.message ? error.message.replace(/^Firebase: /, '') : fallback;
  const dialog = $('#notice-dialog');
  if (!dialog) { showToast(message || fallback); return; }
  $('#notice-message').textContent = message || fallback;
  if (!dialog.open) dialog.showModal();
}

function avatarUrl(soopId) {
  const id = String(soopId || '').trim().toLowerCase();
  if (!/^[a-z0-9]{2,30}$/.test(id)) return '';
  return `https://stimg.sooplive.com/LOGO/${id.slice(0, 2)}/${id}/${id}.jpg`;
}

function stationUrl(soopId) {
  const id = String(soopId || '').trim().toLowerCase();
  return /^[a-z0-9]{2,30}$/.test(id) ? `https://www.sooplive.com/station/${encodeURIComponent(id)}` : '';
}

function soopSupportUrl(soopId) {
  const id = String(soopId || '').trim().toLowerCase();
  return /^[a-z0-9]{2,30}$/.test(id) ? `https://m.sooplive.co.kr/item/a/starballoongift?szBjId=${encodeURIComponent(id)}` : '';
}

async function openDonationDialog() {
  if (!state.room) return;
  const room = state.room;
  const soopId = String(room.streamerSoopId || '').trim().toLowerCase();
  const stationSupportUrl = soopSupportUrl(soopId);
  if (!stationSupportUrl) { showError({ message: 'SOOP 후원 링크를 만들 수 없습니다.' }); return; }
  const requestId = ++donationStatusRequestId;
  const nickname = room.streamerNickname || '스트리머';
  $('#donation-title').textContent = `${nickname}에게 후원하기`;
  $('#donation-copy').textContent = 'SOOP 방송 상태를 확인하고 있어요. 잠시만 기다려 주세요.';
  const openLink = $('#donation-open-link');
  openLink.removeAttribute('href');
  openLink.setAttribute('aria-disabled', 'true');
  openLink.tabIndex = -1;
  openLink.textContent = '방송 상태 확인 중…';
  openLink.setAttribute('aria-label', `${nickname}의 SOOP 방송 상태 확인 중`);
  openDialog('donation-dialog');

  let liveStatus = null;
  let statusUnavailable = false;
  try {
    liveStatus = await call('messengerGetStreamerLiveStatus', { roomId: room.roomId });
  } catch (error) {
    console.warn('SOOP 방송 상태를 확인하지 못해 방송국 후원 링크를 사용합니다.', error);
    statusUnavailable = true;
  }
  if (requestId !== donationStatusRequestId || !$('#donation-dialog').open || state.room?.roomId !== room.roomId) return;

  const broadcastId = String(liveStatus && liveStatus.broadcastId || '').trim();
  const isLive = liveStatus?.isLive === true && /^\d{1,20}$/.test(broadcastId) && broadcastId !== '0';
  const url = isLive
    ? `https://play.sooplive.com/${encodeURIComponent(soopId)}/${encodeURIComponent(broadcastId)}`
    : stationSupportUrl;
  openLink.href = url;
  openLink.removeAttribute('aria-disabled');
  openLink.tabIndex = 0;
  if (isLive) {
    openLink.textContent = 'SOOP 라이브 방송 열기 ↗';
    openLink.setAttribute('aria-label', `${nickname}의 SOOP 라이브 방송에서 별풍선 후원하기`);
    openLink.title = 'SOOP 라이브 방송의 별풍선 버튼에서 후원할 수 있어요';
    $('#donation-copy').textContent = '현재 라이브 중이에요. 라이브 방송으로 이동한 뒤 SOOP 화면의 별풍선 버튼을 눌러 후원해 주세요. 후원 후 돌아와 완료 알림을 보내면 스트리머에게 채팅으로 전달돼요.';
  } else {
    openLink.textContent = 'SOOP 방송국 후원창 열기 ↗';
    openLink.setAttribute('aria-label', `${nickname}의 SOOP 방송국 후원창을 새 탭으로 열기`);
    openLink.title = 'SOOP 방송국 후원창을 새 탭으로 열기';
    $('#donation-copy').textContent = statusUnavailable
      ? '라이브 상태를 확인하지 못해 방송국 후원창으로 연결해요. 후원 후 돌아와 완료 알림을 보내면 스트리머에게 채팅으로 전달돼요.'
      : '현재 라이브 중이 아니에요. SOOP 방송국 후원창으로 연결해요. 후원 후 돌아와 완료 알림을 보내면 스트리머에게 채팅으로 전달돼요.';
  }
}

async function sendDonationNotice() {
  const button = $('#donation-notice-button');
  if (!state.room || !state.session || button.disabled) return;
  const nickname = String(state.session.profile && state.session.profile.nickname || '참여자')
    .replace(/[\r\n]+/g, ' ').slice(0, 30);
  const notice = `🎁 ${nickname}님이 SOOP 후원 완료를 알렸어요. (참여자 직접 등록 · 후원 여부 자동 확인 안 됨)`;
  button.disabled = true;
  try {
    const sent = await sendMessage('text', '', '', notice, state.isOwner ? 'broadcast' : null);
    if (sent) {
      closeDialog('donation-dialog');
      showToast('후원 완료 알림을 채팅방에 보냈어요.');
    }
  } finally {
    button.disabled = false;
  }
}

function renderStreamerAvatar(host, src, nickname) {
  host.replaceChildren();
  const fallback = String(nickname || '✦').slice(0, 1);
  if (!src) { host.textContent = fallback; return; }
  const img = document.createElement('img'); img.src = src; img.alt = '';
  img.addEventListener('error', () => { host.replaceChildren(); host.textContent = fallback; }, { once: true });
  host.appendChild(img);
}

// 로그인·스트리머 인증 창은 시리즈 공통 부품이 띄운다(2026-11-28).
function openDialog(id) {
  if (id === 'auth-dialog' || id === 'verification-dialog') { window.messengerLogin?.open(id === 'verification-dialog' ? { streamer: true } : {}); return; }
  const dialog = document.getElementById(id); if (dialog && !dialog.open) dialog.showModal(); }
function closeDialog(id) { const dialog = document.getElementById(id); if (dialog && dialog.open) dialog.close(); }
// 입장 대기 화면(2026-11-22): 작은 '입장하는 중…' 대신 방 이름과 빈 말풍선 뼈대를 먼저 보여 준다.
function setRoomEntryLoading(loading, room = null) {
  const overlay = $('#room-entry-overlay');
  if (loading) {
    $('#room-entry-name').textContent = (room && room.streamerNickname) || '채팅방';
    const avatar = $('#room-entry-avatar'); avatar.replaceChildren();
    const src = room && (room.streamerAvatarUrl || (room.streamerSoopId ? avatarUrl(room.streamerSoopId) : ''));
    if (src) { const img = document.createElement('img'); img.src = src; img.alt = ''; avatar.appendChild(img); }
  }
  overlay.hidden = !loading;
}

// 미리 깨우기(2026-11-22): 들어간 방이 있거나 내 방이 있으면 입장 때 쓰는 서버 함수를 미리 깨운다.
// 탭마다 10분에 한 번만. 서버는 로그인만 확인하고 DB는 읽지 않는다.
const WARMUP_KEY = 'streamerMessenger.warmupAt';
const WARMUP_GAP_MS = 10 * 60 * 1000;
function warmRoomFunctions(session, hasOwnRoom) {
  if (!session || !session.trusted || state.ghost) return;
  const joined = state.myRooms.length > 0;
  if (!joined && !hasOwnRoom) return;
  const names = ['messengerLoadArchivedMessages'];
  if (joined) names.push('messengerGetRoomState');
  if (hasOwnRoom) names.push('messengerListFans', 'messengerListApplications');
  // 함수마다 10분에 한 번(내 방 정보와 들어간 방 목록이 따로 도착해도 빠지지 않게).
  let stamps = {};
  try { stamps = JSON.parse(sessionStorage.getItem(WARMUP_KEY) || '{}') || {}; } catch (_) { stamps = {}; }
  if (typeof stamps !== 'object') stamps = {};
  const now = Date.now();
  const due = names.filter((name) => now - (Number(stamps[name]) || 0) >= WARMUP_GAP_MS);
  if (!due.length) return;
  for (const name of due) stamps[name] = now;
  try { sessionStorage.setItem(WARMUP_KEY, JSON.stringify(stamps)); } catch (_) {}
  for (const name of due) api().call(name, { warmup: true }).catch(() => {});
}

function syncHeader() {
  const session = state.session || {};
  const profileButton = $('#profile-button');
  const profile = session.profile || {};
  if (session.trusted && profile.nickname) {
    profileButton.textContent = profile.nickname;
    const src = profile.avatarUrl || avatarUrl(profile.soopId);
    if (src) {
      profileButton.textContent = '';
      const img = document.createElement('img'); img.src = src; img.alt = '';
      const span = document.createElement('span'); span.textContent = profile.nickname;
      profileButton.append(img, span);
    }
  } else profileButton.textContent = session.trusted ? '프로필 설정' : '로그인';
  $('#create-room-button').hidden = !session.isVerifiedStreamer && !session.isAdmin;
  $('#admin-tab-button').hidden = !session.isAdmin;
  $('#test-mode-banner').hidden = !session.isTestAccount;
  $('#test-mode-label').textContent = session.isTestAccount
    ? `${session.testAccount?.label || '테스트 계정'} 사용 중 · 테스트방에서만 이용 가능`
    : '';
  const hasRoom = (session.isVerifiedStreamer || session.isAdmin) && !!session.ownRoom;
  $('#create-room-desktop-label').textContent = hasRoom ? '내 채팅방' : '채팅방 만들기';
  $('#create-room-mobile-label').textContent = hasRoom ? '내 채팅방' : '채팅방 만들기';
  $('#create-room-button').setAttribute('aria-label', hasRoom ? '내 채팅방 입장' : '내 채팅방 만들기');
  $('#create-room-button').title = hasRoom ? '내 채팅방으로 입장합니다' : '내 채팅방을 만들고 입장합니다';
  $('#my-rooms-button').hidden = !session.trusted;
  $('#my-rooms-count').textContent = String(state.myRooms.length);
  warmRoomFunctions(session, hasRoom);
  $('#my-rooms-button').classList.toggle('has-new', state.myRooms.some(roomHasNew));
  $('#my-rooms-button').setAttribute('aria-label', `내가 들어간 채팅방 ${state.myRooms.length}개`);
  $('#my-rooms-button').title = `내가 들어간 채팅방 ${state.myRooms.length}개로 바로 이동합니다`;
  syncMobileQuickActionPlacement();
}

async function loadMyRooms(force = false) {
  const uid = state.session && state.session.uid;
  if (!state.session || !state.session.trusted || !uid) return [];
  if (!force && state.myRoomsLoaded && state.myRoomsUid === uid) return state.myRooms;
  if (state.myRoomsPromise && state.myRoomsUid === uid) {
    if (!force) return state.myRoomsPromise;
    await state.myRoomsPromise.catch(() => {});
    if (!state.session || !state.session.trusted || state.session.uid !== uid) return [];
  }
  state.myRoomsUid = uid;
  const request = (async () => {
    const result = await call('messengerListMyRooms');
    if (!state.session || !state.session.trusted || state.session.uid !== uid) return [];
    state.myRooms = (Array.isArray(result.rooms) ? result.rooms : []).filter((room) => room && room.roomId);
    state.myRoomsLoaded = true;
    syncHeader();
    return state.myRooms;
  })();
  state.myRoomsPromise = request;
  try { return await request; }
  finally { if (state.myRoomsPromise === request) state.myRoomsPromise = null; }
}

//  참여방 NEW·방송 중 표시(2026-11-21)
//  - NEW: 서버가 준 lastActivityAt(스트리머의 전체 글·나에게 쓴 답장 시각)이 이 브라우저에서 방을 마지막으로 연 시각보다 늦으면 표시.
//    마지막으로 연 시각은 이 브라우저 localStorage에만 둔다.
//  - 방송 중: 브라우저가 SOOP 공개 방송국 정보를 직접 읽는다(로그인 정보 미전송), 탭당 2분 기억.
const ROOM_SEEN_KEY = 'streamerMessenger.roomSeen.v1';
function roomSeenMap() { try { return JSON.parse(localStorage.getItem(ROOM_SEEN_KEY) || '{}') || {}; } catch (_) { return {}; } }
function markRoomSeen(roomId) {
  if (!roomId) return;
  const map = roomSeenMap(); map[roomId] = Date.now();
  try { localStorage.setItem(ROOM_SEEN_KEY, JSON.stringify(map)); } catch (_) {}
  const room = state.myRooms.find((item) => item.roomId === roomId);
  if (room) syncHeader();
}
function roomHasNew(room) {
  const at = Number(room && room.lastActivityAt) || 0;
  if (!at) return false;
  const seen = Number(roomSeenMap()[room.roomId]) || Number(room.joinedAt) || 0;
  return at > seen;
}
const LIVE_CACHE_KEY = 'streamerMessenger.liveCache.v1';
const LIVE_CACHE_MS = 2 * 60 * 1000;
const liveRequests = new Map();
function fetchStreamerLive(soopId) {
  const id = String(soopId || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{2,30}$/.test(id)) return Promise.resolve(false);
  let cache = {}; try { cache = JSON.parse(sessionStorage.getItem(LIVE_CACHE_KEY) || '{}') || {}; } catch (_) {}
  const hit = cache[id];
  if (hit && Date.now() - hit.at < LIVE_CACHE_MS) return Promise.resolve(!!hit.live);
  if (liveRequests.has(id)) return liveRequests.get(id);
  const request = fetch(`https://chapi.sooplive.com/api/${encodeURIComponent(id)}/station`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000) })
    .then((response) => response.ok ? response.json() : null)
    .then((payload) => {
      const live = !!(payload && payload.broad && payload.broad.broad_no);
      let next = {}; try { next = JSON.parse(sessionStorage.getItem(LIVE_CACHE_KEY) || '{}') || {}; } catch (_) {}
      next[id] = { live, at: Date.now() };
      try { sessionStorage.setItem(LIVE_CACHE_KEY, JSON.stringify(next)); } catch (_) {}
      return live;
    })
    .catch(() => false)
    .finally(() => liveRequests.delete(id));
  liveRequests.set(id, request);
  return request;
}

function renderMyRooms() {
  const host = $('#my-rooms-list');
  host.replaceChildren();
  if (!state.myRooms.length) {
    const empty = document.createElement('div'); empty.className = 'my-rooms-state';
    empty.innerHTML = '<strong>참여 중인 방이 없어요</strong><span>스트리머가 초대를 승인하면 이곳에서 바로 이동할 수 있어요.</span>';
    host.appendChild(empty); return;
  }
  state.myRooms.forEach((room) => {
    const entry = document.createElement('div'); entry.className = 'my-room-entry';
    const button = document.createElement('button'); button.type = 'button'; button.className = 'my-room-item';
    const avatar = document.createElement('span'); avatar.className = 'my-room-avatar';
    renderStreamerAvatar(avatar, room.streamerAvatarUrl || avatarUrl(room.streamerSoopId), room.streamerNickname);
    const details = document.createElement('span'); details.className = 'my-room-details';
    const name = document.createElement('strong'); name.textContent = room.streamerNickname || '스트리머';
    const soopId = document.createElement('small'); soopId.textContent = room.streamerSoopId ? `SOOP ${room.streamerSoopId}` : '스트리머 채팅방';
    details.append(name, soopId);
    const status = document.createElement('span'); status.className = `my-room-status${room.visibility === 'private' ? ' private' : ''}`;
    status.textContent = room.visibility === 'private' ? '🔒 비공개' : '바로 이동';
    const badges = document.createElement('span'); badges.className = 'my-room-badges';
    if (roomHasNew(room)) {
      const fresh = document.createElement('span'); fresh.className = 'my-room-new'; fresh.textContent = 'NEW';
      fresh.title = '마지막으로 들어간 뒤 스트리머의 새 글이 있어요';
      badges.appendChild(fresh);
    }
    const live = document.createElement('span'); live.className = 'my-room-live'; live.textContent = '● 방송 중'; live.hidden = true;
    live.title = '지금 SOOP에서 방송 중이에요';
    badges.appendChild(live);
    fetchStreamerLive(room.streamerSoopId).then((isLive) => { if (live.isConnected) live.hidden = !isLive; });
    details.appendChild(badges);
    button.append(avatar, details, status);
    button.addEventListener('click', () => { closeDialog('my-rooms-dialog'); selectRoom(room); });
    entry.appendChild(button);
    host.appendChild(entry);
  });
}

async function openMyRoomsDialog() {
  const host = $('#my-rooms-list');
  host.innerHTML = '<div class="my-rooms-state">참여 중인 방을 불러오는 중…</div>';
  openDialog('my-rooms-dialog');
  try { await loadMyRooms(true); renderMyRooms(); }
  catch (error) {
    host.replaceChildren();
    const failed = document.createElement('div'); failed.className = 'my-rooms-state';
    const message = document.createElement('span'); message.textContent = '참여 중인 방 목록을 불러오지 못했어요.';
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'button button-quiet'; retry.textContent = '다시 불러오기';
    retry.addEventListener('click', openMyRoomsDialog);
    failed.append(message, retry); host.appendChild(failed);
  }
}

function renderRooms() {
  const list = $('#room-list'); list.replaceChildren();
  const queryText = $('#room-search').value.trim().toLocaleLowerCase();
  const entries = state.rooms.filter((room) => (room.roomType || 'streamer') === 'streamer').filter((room) => {
    const text = `${room.streamerNickname || ''} ${room.streamerSoopId || ''}`.toLocaleLowerCase();
    return !queryText || text.includes(queryText);
  });
  $('#room-empty').hidden = entries.length !== 0;
  if (!entries.length) return;
  for (const room of entries) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'room-card';
    button.title = `${room.streamerNickname || '스트리머'} 채팅방 열기`;
    const top = document.createElement('div'); top.className = 'room-card-top';
    const avatar = document.createElement('div'); avatar.className = 'room-avatar';
    renderStreamerAvatar(avatar, room.streamerAvatarUrl || avatarUrl(room.streamerSoopId), room.streamerNickname);
    const identity = document.createElement('div'); identity.className = 'room-identity';
    const name = document.createElement('strong'); name.textContent = room.streamerNickname || '스트리머';
    const soopId = document.createElement('small'); soopId.textContent = room.streamerSoopId ? `SOOP ${room.streamerSoopId}` : (room.roomType === 'admin' ? '관리자 운영' : '스트리머 인증 완료');
    identity.append(name, soopId);
    top.append(avatar, identity);
    if (room.visibility === 'private') {
      const lock = document.createElement('span'); lock.className = 'room-lock'; lock.textContent = '🔒'; lock.setAttribute('aria-hidden', 'true');
      top.append(lock);
    }
    // 목록 카드(2026-11-22): 같은 설명 대신 입장 방식과 최근 활동을 보여 준다.
    const desc = document.createElement('p'); desc.className = 'room-description';
    const activity = roomActivityLabel(room.lastPostDay);
    desc.textContent = activity || '아직 스트리머 글이 없어요';
    desc.classList.toggle('is-active', !!activity);
    const foot = document.createElement('div'); foot.className = 'room-card-foot';
    const badge = document.createElement('span');
    const join = room.locked ? ['locked', '잠금'] : room.visibility === 'private' ? ['private', '비밀번호 필요'] : room.openJoin ? ['open', '바로 입장'] : ['apply', '신청 필요'];
    badge.className = `room-state-pill room-join-${join[0]}${room.visibility === 'private' ? ' private' : ''}${room.locked ? ' locked' : ''}`; badge.textContent = join[1];
    badge.title = { locked: '스트리머가 방을 잠가 지금은 들어갈 수 없어요', private: '스트리머가 알려 준 비밀번호로 들어가요', open: '승인 없이 바로 들어갈 수 있어요', apply: '스트리머가 신청을 확인한 뒤 들어가요' }[join[0]];
    const count = document.createElement('span'); count.textContent = room.visibility === 'private' ? '참여 인원 비공개' : `${room.memberCount || 0}명 참여`;
    foot.append(badge, count); button.append(top, desc, foot);
    button.addEventListener('click', () => selectRoom(room)); list.appendChild(button);
  }
}

// KST 날짜 문자열 → '오늘 글 있음' 등. 30일 넘으면 표시하지 않는다.
function roomActivityLabel(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day || ''))) return '';
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86400000);
  if (days < 0 || days > 30) return '';
  return days === 0 ? '오늘 스트리머 글 있음' : days === 1 ? '어제 스트리머 글 있음' : `${days}일 전 스트리머 글`;
}

// 최근 글이 있는 방 → 바로 입장 방 → 참여 인원 → 이름 순(2026-11-22).
function sortRooms() {
  const recent = (room) => (roomActivityLabel(room.lastPostDay) ? String(room.lastPostDay) : '');
  state.rooms.sort((a, b) => recent(b).localeCompare(recent(a))
    || Number(!!b.openJoin) - Number(!!a.openJoin)
    || (Number(b.memberCount) || 0) - (Number(a.memberCount) || 0)
    || String(a.streamerNickname).localeCompare(String(b.streamerNickname), 'ko'));
}

function upsertRoom(room) {
  if (!room || !room.roomId) return;
  state.rooms = state.rooms.filter((item) => item.roomId !== room.roomId);
  state.rooms.push(room); sortRooms(); renderRooms();
}

function clearApplicationStatusSubscriptions() {
  state.applicationStatusUnsubscribers.forEach((unsubscribe) => { try { unsubscribe(); } catch (_) {} });
  state.applicationStatusUnsubscribers = [];
}

function notifyApplicationResult(room, status) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const copy = {
    approved: ['대화 신청 승인', `${room.streamerNickname || '스트리머'} 채팅방 신청이 승인되었어요.`],
    rejected: ['대화 신청 거절', `${room.streamerNickname || '스트리머'} 채팅방 신청이 거절되었어요.`],
    expired: ['대화 신청 만료', `${room.streamerNickname || '스트리머'} 채팅방 신청이 만료되었어요.`],
  }[status];
  if (!copy) return;
  const notification = new Notification(copy[0], { body: copy[1], tag: `messenger-application-result-${room.roomId}` });
  notification.onclick = () => { window.focus(); selectRoom(room); notification.close(); };
}

function subscribeApplicationResults() {
  clearApplicationStatusSubscriptions();
  const uid = state.session && state.session.uid;
  if (!uid || !state.rooms.length) return;
  const { db, ref, onValue } = api();
  for (const room of state.rooms) {
    if (!room || !/^[a-z0-9]{2,30}$/.test(room.roomId || '')) continue;
    let initialized = false;
    let previousStatus = '';
    const unsubscribe = onValue(ref(db, `streamerMessenger/rooms/${room.roomId}/applications/${uid}`), (snapshot) => {
      const application = snapshot.val() || null;
      const status = application && application.status || '';
      if (initialized && previousStatus === 'pending' && ['approved', 'rejected', 'expired'].includes(status)) {
        notifyApplicationResult(room, status);
      }
      previousStatus = status;
      initialized = true;
    }, (error) => console.warn('신청 상태를 구독하지 못했습니다.', error));
    state.applicationStatusUnsubscribers.push(unsubscribe);
  }
}

function clearOwnerApplicationSubscription() {
  if (state.ownerApplicationsUnsubscribe) state.ownerApplicationsUnsubscribe();
  state.ownerApplicationsUnsubscribe = null;
  state.ownerApplicationsRoomId = '';
}

function updateAsideAttention() {
  const toggle = $('#toggle-streamer-aside');
  if (!toggle) return;
  const pendingCount = state.applications.length;
  const unseenCount = state.isOwner ? state.unseenApplicationUids.size : 0;
  const quickMenuTrigger = $('#toggle-mobile-quick-menu');
  const isOpen = $('.chat-layout')?.classList.contains('is-aside-open');
  const actionLabel = isOpen ? '대화 관리 닫기' : '대화 관리 열기';
  const count = $('#aside-toggle-count');
  count.textContent = String(pendingCount);
  count.hidden = pendingCount === 0;
  toggle.classList.toggle('has-unseen', unseenCount > 0);
  toggle.setAttribute('aria-label', !isOpen && unseenCount
    ? `${actionLabel} · 새 신청 ${unseenCount}건`
    : actionLabel);
  toggle.title = !isOpen && unseenCount
    ? `새 대화 신청 ${unseenCount}건이 있어요. 눌러 확인하세요.`
    : actionLabel;
  if (quickMenuTrigger) {
    quickMenuTrigger.classList.toggle('has-unseen', unseenCount > 0);
    quickMenuTrigger.setAttribute('aria-label', unseenCount
      ? `빠른 메뉴 열기 · 새 대화 신청 ${unseenCount}건`
      : '빠른 메뉴 열기');
    quickMenuTrigger.title = unseenCount
      ? `새 대화 신청 ${unseenCount}건이 있어요. 눌러 확인하세요.`
      : isActiveMobileChat()
        ? '계정, 방 이동, 앱 설정과 채팅방 기능을 엽니다'
        : '계정, 방 이동, 앱 설정 메뉴를 엽니다';
  }
  const requestTab = $('#streamer-aside .aside-tab[data-list-tab="requests"]');
  if (requestTab) requestTab.classList.toggle('has-unseen', unseenCount > 0);
}

function setAsideDrawerOpen(open, restoreFocus = true) {
  const layout = $('.chat-layout');
  const aside = $('#streamer-aside');
  const backdrop = $('#chat-aside-backdrop');
  const toggle = $('#toggle-streamer-aside');
  if (!layout || !aside || (!state.isOwner && open)) return;
  const mobile = window.matchMedia('(max-width: 680px)').matches;
  const shouldOpen = mobile && !!open;
  if (shouldOpen && document.body.classList.contains('messenger-quick-menu-open')) setMobileQuickMenuOpen(false, false);
  layout.classList.toggle('is-aside-open', shouldOpen);
  if (backdrop) backdrop.hidden = !shouldOpen;
  aside.inert = mobile && !shouldOpen;
  document.body.classList.toggle('messenger-aside-open', shouldOpen);
  if (toggle) toggle.setAttribute('aria-expanded', String(shouldOpen));
  updateAsideAttention();
  if (restoreFocus) {
    if (shouldOpen) $('#close-streamer-aside').focus();
    else if (mobile) {
      const focusTarget = $('#toggle-mobile-quick-menu');
      if (focusTarget && !focusTarget.hidden) focusTarget.focus();
      else toggle?.focus();
    }
  }
}

function markApplicationsSeen() {
  if (!state.room || state.unseenApplicationRoomId !== state.room.roomId) return;
  state.unseenApplicationUids.clear();
  updateAsideAttention();
}

function notifyNewApplications(room, arrivals) {
  if (!arrivals.length || !('Notification' in window) || Notification.permission !== 'granted') return;
  const body = arrivals.length === 1
    ? `${arrivals[0].profile && arrivals[0].profile.nickname || '팬'}님이 대화를 신청했어요.`
    : `${arrivals.length}건의 대화 신청이 도착했어요.`;
  const notification = new Notification('새 대화 신청', { body, tag: `messenger-application-${room.roomId}` });
  notification.onclick = async () => {
    window.focus();
    if (!state.isOwner || !state.room || state.room.roomId !== room.roomId) await openOwnRoom();
    switchAside('requests'); notification.close();
    setAsideDrawerOpen(true);
  };
}

function subscribeOwnerApplications(room) {
  const uid = state.session && state.session.uid;
  if (!uid || !room || !/^[a-z0-9]{2,30}$/.test(room.roomId || '')) return;
  if (state.ownerApplicationsRoomId === room.roomId && state.ownerApplicationsUnsubscribe) return;
  clearOwnerApplicationSubscription();
  if (state.unseenApplicationRoomId !== room.roomId) {
    state.unseenApplicationUids.clear();
    state.unseenApplicationRoomId = room.roomId;
  }
  const { db, ref, onValue } = api();
  let initialized = false;
  let knownUids = new Set();
  state.ownerApplicationsRoomId = room.roomId;
  state.ownerApplicationsUnsubscribe = onValue(ref(db, `streamerMessenger/rooms/${room.roomId}/applications`), (snapshot) => {
    const pending = [];
    snapshot.forEach((child) => {
      const application = child.val() || {};
      if (application.status === 'pending' && Number(application.expiresAt) > Date.now()) {
        pending.push({ ...application, uid: application.uid || child.key });
      }
    });
    pending.sort((a, b) => Number(a.submittedAt) - Number(b.submittedAt));
    const currentUids = new Set(pending.map((application) => application.uid));
    const arrivals = initialized ? pending.filter((application) => !knownUids.has(application.uid)) : [];
    if (arrivals.length) {
      notifyNewApplications(room, arrivals);
      const requestsVisible = state.isOwner && state.room && state.room.roomId === room.roomId
        && state.asideTab === 'requests'
        && (window.matchMedia('(min-width: 681px)').matches || $('.chat-layout')?.classList.contains('is-aside-open'));
      if (!requestsVisible) arrivals.forEach((application) => state.unseenApplicationUids.add(application.uid));
    }
    initialized = true;
    knownUids = currentUids;
    state.knownApplicationUids = currentUids;
    state.unseenApplicationUids.forEach((uid) => { if (!currentUids.has(uid)) state.unseenApplicationUids.delete(uid); });
    state.applications = pending;
    updateAsideAttention();
    if (state.isOwner && state.room && state.room.roomId === room.roomId) renderApplications();
  }, (error) => console.warn('새 대화 신청을 구독하지 못했습니다.', error));
}

async function loadRooms() {
  // A fanpage deep link already contains the streamer SOOP ID, which is also
  // the room ID. Resolve that room immediately while the directory loads.
  const linkedRoomPromise = openLinkedStreamerRoomFast();
  const { db, ref, get } = api();
  try {
    const snapshot = await get(ref(db, 'streamerMessenger/publicRooms'));
    const data = snapshot.val() || {};
    state.rooms = Object.values(data).filter((room) => room && room.roomId); sortRooms();
    renderRooms();
    subscribeApplicationResults();
    await ensureVerifiedStreamerRoom();
    if (state.session && state.session.isAdmin) {
      try {
        await call('messengerAdminBackfillVerifiedRooms');
        const refreshed = await get(ref(db, 'streamerMessenger/publicRooms'));
        state.rooms = Object.values(refreshed.val() || {}).filter((room) => room && room.roomId);
        sortRooms(); renderRooms(); subscribeApplicationResults();
      } catch (error) {
        console.error('기존 인증 스트리머 방을 채우지 못했습니다.', error);
      }
    }
    if (!(await linkedRoomPromise)) await openLinkedStreamerRoom();
  } catch (error) {
    console.error('채팅방 목록을 불러오지 못했습니다.', error);
    $('#room-list').innerHTML = '<div class="loading-card">채팅방 목록을 불러오지 못했어요. 새로고침해 주세요.</div>';
  }
}

async function ensureVerifiedStreamerRoom() {
  const session = state.session;
  if (!session || !session.isVerifiedStreamer || session.ownRoom || !session.uid) return;
  if (state.autoRoomEnsureUid === session.uid && state.autoRoomEnsurePromise) return state.autoRoomEnsurePromise;

  const uid = session.uid;
  state.autoRoomEnsureUid = uid;
  state.autoRoomEnsurePromise = (async () => {
    try {
      const result = await call('messengerEnsureRoom');
      if (!state.session || state.session.uid !== uid) return;
      state.session.ownRoom = result.room;
      subscribeOwnerApplications(result.room);
      syncHeader();
      upsertRoom(result.room);
    } catch (error) {
      console.warn('인증 스트리머 채팅방 자동 확인을 완료하지 못했습니다.', error);
      if (state.autoRoomEnsureUid === uid) state.autoRoomEnsureUid = '';
    } finally {
      if (state.autoRoomEnsureUid === uid) state.autoRoomEnsurePromise = null;
    }
  })();
  return state.autoRoomEnsurePromise;
}

async function openLinkedStreamerRoom() {
  if (state.streamerLinkHandled) return;
  const streamerSoopId = String(new URLSearchParams(window.location.search).get('streamer') || '').trim().toLowerCase();
  if (!/^[a-z0-9]{2,30}$/.test(streamerSoopId)) return;
  state.streamerLinkHandled = true;

  const matchingRooms = state.rooms
    .filter((room) => String(room.streamerSoopId || '').trim().toLowerCase() === streamerSoopId && (room.roomType || 'streamer') === 'streamer')
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  const ownRoom = state.session && state.session.ownRoom;
  const room = matchingRooms[0] || (ownRoom
    && String(ownRoom.streamerSoopId || '').trim().toLowerCase() === streamerSoopId
    && (ownRoom.roomType || 'streamer') === 'streamer' ? ownRoom : null);
  if (!room) {
    $('#room-search').value = streamerSoopId;
    renderRooms();
    showToast('아직 해당 스트리머의 채팅방이 열리지 않았어요.');
    return;
  }

  if (!state.session || !state.session.trusted) {
    state.pendingStreamerRoom = room;
    openDialog('auth-dialog');
    return;
  }
  await selectRoom(room);
}

async function openLinkedStreamerRoomFast() {
  if (state.streamerLinkHandled || !state.session || !state.session.trusted) return false;
  const streamerSoopId = String(new URLSearchParams(window.location.search).get('streamer') || '').trim().toLowerCase();
  if (!/^[a-z0-9]{2,30}$/.test(streamerSoopId)) return false;

  state.streamerLinkHandled = true;
  try {
    const result = await call('messengerGetRoomState', { roomId: streamerSoopId });
    if (!result || !result.room || result.room.roomId !== streamerSoopId) {
      state.streamerLinkHandled = false;
      return false;
    }
    await selectRoom(result.room, result);
    return true;
  } catch (error) {
    // Fall back to the regular directory lookup once it has loaded. This also
    // preserves the existing missing-room and sign-in behavior.
    state.streamerLinkHandled = false;
    return false;
  }
}

// 관리자 고스트 입장: 멤버로 참여하지 않고 대화 없이 기능만 확인한다(서버 감사 기록에 남음).
async function enterGhostRoom(room) {
  if (!state.session || !state.session.isAdmin || !room) return;
  closeDialog('application-dialog');
  setRoomEntryLoading(true, room);
  try {
    const snap = await api().call('messengerAdminGhostRoom', { roomId: room.roomId });
    state.ghostSnapshot = snap;
    await openChat(snap.room || room, false, true);
  } catch (error) {
    state.ghost = false; state.ghostSnapshot = null;
    showError(error);
  } finally { setRoomEntryLoading(false); }
}

async function selectRoom(room, resolvedRoomState = null) {
  if (!state.session || (!state.session.trusted && !state.session.isTestAccount)) { openDialog('auth-dialog'); return; }
  // requestFullscreen must run directly in the room-selection gesture, before the server check awaits.
  const fullscreenAttempt = beginChatFullscreenRequest();
  setRoomEntryLoading(true, room);
  try {
    const result = resolvedRoomState || await call('messengerGetRoomState', { roomId: room.roomId });
    if (result.blocked) {
      await settleChatFullscreenRequest(fullscreenAttempt, false);
      showError({ message: '이 채팅방에서 차단되어 다시 신청할 수 없습니다.' });
      return;
    }
    if (result.isOwner || (result.member && result.member.status === 'active')) {
      const enteredFullscreen = await settleChatFullscreenRequest(fullscreenAttempt, true);
      await openChat(result.room, result.isOwner);
      notifyChatFullscreenFallback(enteredFullscreen);
      return;
    }
    if (result.application && result.application.status === 'pending' && Date.now() < Number(result.application.expiresAt || 0)) {
      await settleChatFullscreenRequest(fullscreenAttempt, false);
      showError({ message: '대화 신청이 검토 중입니다. 스트리머의 처리를 기다려 주세요.' });
      return;
    }
    if (result.application && result.application.status === 'rejected' && Date.now() < Number(result.application.reapplyAt || 0)) {
      await settleChatFullscreenRequest(fullscreenAttempt, false);
      showError({ message: '거절 후 3일이 지나야 다시 신청할 수 있습니다.' });
      return;
    }
    await settleChatFullscreenRequest(fullscreenAttempt, false);
    state.room = room;
    // 스트리머가 이미 방에 들어온 적이 있으면 검수 없이 바로 입장(서버가 다시 판정)
    state.roomAutoJoin = result.autoJoin === true;
    const autoJoin = state.roomAutoJoin;
    $('#application-title').textContent = autoJoin ? `${room.streamerNickname || '스트리머'} 채팅방 들어가기` : `${room.streamerNickname || '스트리머'}에게 대화 신청`;
    $('#application-help').textContent = autoJoin ? '스트리머가 운영 중인 채팅방이라 승인 없이 바로 들어가요.' : '스트리머가 프로필을 확인한 뒤 승인해요.';
    $('#application-intro-wrap').hidden = autoJoin;
    $('#submit-application').textContent = autoJoin ? '바로 들어가기' : '신청 보내기';
    $('#submit-application').title = autoJoin ? '승인 없이 이 채팅방에 바로 참여합니다' : '스트리머에게 대화 신청을 보냅니다';
    $('#application-password-wrap').hidden = room.visibility !== 'private';
    $('#application-password').value = '';
    $('#application-intro').value = '';
    $('#application-error').hidden = true;
    $('#ghost-enter').hidden = !(state.session && state.session.isAdmin && (room.roomType || 'streamer') === 'streamer');
    openDialog('application-dialog');
  } catch (error) {
    await settleChatFullscreenRequest(fullscreenAttempt, false);
    showError(error);
  }
  finally { setRoomEntryLoading(false); }
}

async function openChat(room, isOwner, ghost = false) {
  state.ghost = !!ghost; if (!ghost) state.ghostSnapshot = null;
  state.room = room; state.isOwner = isOwner; state.selectedFanUid = ''; state.currentReply = null;
  if (!ghost) markRoomSeen(room && room.roomId);
  if (state.session?.uid && (state.session.trusted || state.session.isVerifiedStreamer || state.session.isTestAccount)) {
    loadOwnedEmoteIds(state.session.uid).catch((error) => console.warn('보유 스티커를 미리 불러오지 못했습니다.', error));
  }
  state.chatFullscreenRecovery = false;
  clearRoomWatchPartyLocal();
  resetRoomToolVideo();
  state.asideTab = 'fans';
  setAsideDrawerOpen(false, false);
  state.miniGame = null; state.miniGameSelectedLane = -1; state.miniGameSelectedId = ''; state.miniGameMutationPending = false;
  state.miniGameCollapsed = false;
  state.activeRoomTool = ''; state.roomToolTabKeys = ''; state.renderedMiniGameId = '';
  state.roomVideoMode = 'personal'; state.watchPartyInitialLoad = true;
  $('#room-tools-sticky-slot').hidden = true;
  $('#room-tool-market-slide').hidden = true;
  $('#room-tool-mini-game-slide').hidden = true;
  $('#room-tool-video-slide').hidden = true;
  $('#room-market-panel').hidden = true;
  $('#mini-game-active').hidden = true;
  state.pinnedMessageLoadToken += 1; state.pinnedMessagePointer = null; state.pinnedMessageDetails = null; state.pinnedMessageLoading = false; state.pinActionPending = false;
  renderPinnedMessage();
  state.knownApplicationUids = new Set();
  document.body.classList.add('messenger-chat-open');
  $('#page-shell').classList.add('chat-open');
  $('#directory-view').hidden = true; $('#admin-view').hidden = true; $('#chat-view').hidden = false;
  $('#streamer-aside').hidden = !isOwner;
  state.highlightNext = false; syncHighlightToggle();
  $('#toggle-streamer-aside').hidden = !isOwner;
  if (isOwner) switchAside('fans');
  $('#member-action').hidden = true;
  $('#chat-title').textContent = isOwner ? '내 채팅방' : `${room.streamerNickname || '스트리머'} 채팅방`;
  $('#chat-subtitle').textContent = isOwner ? '팬별 메시지를 통합 타임라인으로 확인해요' : (room.roomType === 'admin' ? '나와 관리자만 보이는 대화' : `SOOP ${room.streamerSoopId || ''} · 나와 스트리머만 보이는 대화`);
  document.dispatchEvent(new CustomEvent('messenger:room-opened', { detail: { room, isOwner: !!isOwner } }));
  const fanpageLink = $('#chat-fanpage-link');
  const streamerSoopId = String(room.streamerSoopId || '').trim();
  const isOwnRoom = state.isOwner === true;
  const donationLink = $('#chat-donation-link');
  const supportUrl = soopSupportUrl(streamerSoopId);
  const canDonate = ((room.roomType || 'streamer') === 'streamer' || isOwnRoom) && !!supportUrl;
  donationLink.hidden = !canDonate;
  if (canDonate) {
    const donationLabel = `${room.streamerNickname || '스트리머'}에게 SOOP 후원하기`;
    donationLink.setAttribute('aria-label', donationLabel);
    donationLink.title = donationLabel;
  }
  const hasFanpage = (room.roomType === 'streamer' || isOwnRoom) && /^[a-z0-9]{2,20}$/i.test(streamerSoopId);
  fanpageLink.hidden = !hasFanpage;
  if (hasFanpage) {
    fanpageLink.href = `https://neezu-crypto.github.io/streamer-fanpage/#/p/${encodeURIComponent(streamerSoopId.toLowerCase())}`;
    fanpageLink.setAttribute('aria-label', `${room.streamerNickname || '스트리머'} 팬페이지 열기`);
    fanpageLink.title = `${room.streamerNickname || '스트리머'} 팬페이지 열기`;
  } else {
    fanpageLink.removeAttribute('href');
  }
  applyChatTooltips(room);
  const src = room.streamerAvatarUrl || avatarUrl(room.streamerSoopId);
  renderStreamerAvatar($('#chat-avatar'), src, room.streamerNickname);
  renderRoomState(room);
  clearSubscriptions();
  state.galleryImages.clear(); state.imageUrls.clear();
  state.linkPreviewCache.clear();
  state.privateMessages = []; state.broadcastMessages = []; state.seenMessageIds = new Set();
  state.messages = []; state.olderMessages = []; state.olderPrivateMessages = []; state.olderBroadcastMessages = [];
  state.liveMessages = []; state.hasOlderMessages = false; state.hasOlderPrivateMessages = false; state.hasOlderBroadcastMessages = false;
  state.olderMessagesExhausted = false; state.olderPrivateMessagesExhausted = false; state.olderBroadcastMessagesExhausted = false;
  state.archivedMessageMore = { owner: null, private: null, broadcast: null };
  archivedInitialLoadRoomId = '';
  state.loadingOlderMessages = false; state.optimisticMessages = [];
  state.notificationsPrimed = false; state.timelineLoaded = { owner: false, private: false, broadcast: false };
  state.newMessagePreview = null;
  renderNewMessagePreview();
  if (isOwner) await loadStreamerLists();
  $('#ghost-banner').hidden = !state.ghost;
  if (state.ghost) {
    clearSubscriptions();
    renderTimeline();
    const snap = state.ghostSnapshot || {};
    applyMiniGameState(snap.miniGame || null); renderMiniGame();
    applyWatchPartyState(normalizeWatchParty(snap.watchParty || null));
    subscribeRoomMarket(snap.market || {});
  } else {
    subscribeTimeline();
    subscribeRoomMarket();
  }
  state.activeView = 'chat';
  syncMobileQuickActionPlacement();
  renderChatFullscreenButton();
  // 방 진입 시 목록에서 스크롤한 위치를 물려받지 않도록 맨 위에서 채팅을 연다.
  window.scrollTo(0, 0);
  syncMobileChatViewport();
}

function renderRoomState(room) {
  const pill = $('#room-state-pill'); pill.textContent = room.locked ? '잠금' : (room.visibility === 'private' ? '비공개방' : '공개방');
  pill.className = `room-state-pill${room.visibility === 'private' ? ' private' : ''}${room.locked ? ' locked' : ''}`;
  $('#lock-banner').hidden = !room.locked;
  $('#message-input').disabled = room.locked && !state.isOwner;
  $('#send-message').disabled = room.locked && !state.isOwner;
  $('#open-image-picker').disabled = room.locked && !state.isOwner;
  $('#open-emote-picker').disabled = room.locked && !state.isOwner;
  $('#composer-hint').textContent = room.locked && !state.isOwner ? '채팅방이 잠겨 있어 메시지를 보낼 수 없어요.' : '오래된 대화도 같은 채팅방에서 이어 볼 수 있어요.';
  $('#streamer-compose-options').hidden = !state.isOwner;
  $('#open-scheduled-notice').hidden = !state.isOwner || !!state.ghost;
  if (state.ghost) {
    ['#message-input', '#send-message', '#open-image-picker', '#open-emote-picker'].forEach((sel) => { $(sel).disabled = true; });
    $('#composer-hint').textContent = '👻 고스트 모드에서는 메시지를 보낼 수 없어요.';
  }
}

function renderEmotePicker(stickers) {
  const grid = $('#emote-picker-grid');
  grid.replaceChildren();
  if (!stickers.length) {
    $('#emote-picker-status').textContent = '현재 사용할 수 있는 스티커가 없어요. 무료 주사위 스티커는 로그인하거나 스트리머 인증 후 사용할 수 있어요.';
    return;
  }
  $('#emote-picker-status').textContent = `${stickers.length}개 스티커를 사용할 수 있어요. 선택하면 채팅 메시지로 전송됩니다.`;
  for (const sticker of stickers) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'emote-picker-item';
    tile.title = `${sticker.label} 스티커를 채팅 메시지로 보냅니다`;
    tile.setAttribute('aria-label', `${sticker.label} 스티커를 채팅 메시지로 보내기`);
    const art = document.createElement('span');
    art.className = 'emote-picker-art';
    art.setAttribute('role', 'img');
    art.setAttribute('aria-label', sticker.alt || sticker.label);
    applyStickerArt(art, sticker);
    const label = document.createElement('span');
    label.className = 'emote-picker-label';
    label.textContent = sticker.label;
    tile.append(art, label);
    tile.addEventListener('click', async () => {
      if (tile.disabled) return;
      grid.querySelectorAll('button').forEach((button) => { button.disabled = true; });
      closeDialog('emote-picker-dialog');
      await sendMessage('emote', '', '', null, null, sticker.id);
    });
    grid.appendChild(tile);
  }
}

function preloadStickerArtwork(catalog) {
  const assets = new Set(catalog.map((sticker) => sticker.asset).filter(Boolean));
  for (const asset of assets) {
    const alreadyPreloaded = Array.from(document.head.querySelectorAll('link[rel="preload"][as="image"]'))
      .some((link) => link.href === asset);
    if (alreadyPreloaded) continue;
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = asset;
    link.fetchPriority = 'low';
    document.head.appendChild(link);
  }
}

function resetOwnedEmoteCache() {
  state.ownedEmoteIds = new Set();
  ownedEmoteCacheUid = '';
  ownedEmoteLoadedAt = 0;
  ownedEmoteRequest = null;
}

function loadOwnedEmoteIds(uid) {
  const now = Date.now();
  if (ownedEmoteCacheUid === uid && ownedEmoteLoadedAt && now - ownedEmoteLoadedAt < OWNED_EMOTE_CACHE_TTL_MS) {
    return Promise.resolve(state.ownedEmoteIds);
  }
  if (ownedEmoteRequest?.uid === uid) return ownedEmoteRequest.promise;

  ownedEmoteCacheUid = uid;
  const promise = call('gameSeriesShopGetOwnedEmotes').then((owned) => {
    const ids = new Set((Array.isArray(owned.stickers) ? owned.stickers : []).map((sticker) => String(sticker.id || '')));
    if (state.session?.uid === uid) {
      state.ownedEmoteIds = ids;
      ownedEmoteCacheUid = uid;
      ownedEmoteLoadedAt = Date.now();
    }
    return ids;
  }).catch((error) => {
    if (ownedEmoteCacheUid === uid) ownedEmoteLoadedAt = 0;
    throw error;
  }).finally(() => {
    if (ownedEmoteRequest?.promise === promise) ownedEmoteRequest = null;
  });
  ownedEmoteRequest = { uid, promise };
  return promise;
}

async function openEmotePicker() {
  if (!state.room || !state.session) return;
  if (!state.session.trusted && !state.session.isVerifiedStreamer && !state.session.isTestAccount) {
    openDialog('auth-dialog');
    return;
  }
  const button = $('#open-emote-picker');
  if (button.disabled) return;
  const requestId = ++emotePickerRequestId;
  const uid = state.session.uid;
  const grid = $('#emote-picker-grid');
  grid.replaceChildren();
  $('#emote-picker-status').textContent = '사용 가능한 스티커를 불러오는 중이에요.';
  openDialog('emote-picker-dialog');
  try {
    const catalogPromise = state.emoteCatalog.length ? Promise.resolve(state.emoteCatalog) : loadMessengerStickerCatalog();
    const [catalog, ownedIds] = await Promise.all([catalogPromise, loadOwnedEmoteIds(uid)]);
    if (requestId !== emotePickerRequestId || state.session?.uid !== uid) return;
    state.emoteCatalog = catalog;
    renderEmotePicker(catalog.filter((sticker) => ownedIds.has(sticker.id)));
  } catch (error) {
    if (requestId !== emotePickerRequestId) return;
    $('#emote-picker-status').textContent = error.message || '사용 가능한 스티커를 불러오지 못했어요.';
  }
}

function clearSubscriptions() {
  for (const unsubscribe of state.unsubscribers) { try { unsubscribe(); } catch (_) {} }
  state.unsubscribers = [];
  state.roomMarketQuoteUnsubscribers = new Map();
}

function subscribePinnedMessage() {
  const roomId = state.room && state.room.roomId;
  if (!roomId) return;
  const { db, ref, onValue, get } = api();
  const pinnedRef = ref(db, `streamerMessenger/rooms/${roomId}/meta/pinnedMessage`);
  const unsubscribe = onValue(pinnedRef, (snapshot) => {
    if (!state.room || state.room.roomId !== roomId) return;
    const value = snapshot.val();
    const messageId = value && String(value.messageId || '');
    const pointer = messageId && /^[A-Za-z0-9_-]{20}$/.test(messageId) ? value : null;
    const loadToken = ++state.pinnedMessageLoadToken;
    state.pinnedMessagePointer = pointer;
    state.pinnedMessageDetails = null;
    state.pinnedMessageLoading = !!pointer;
    renderPinnedMessage();
    renderTimeline({ preservePosition: true });
    if (!pointer) return;
    if (pointer.message) {
      const message = pointer.message;
      const validSnapshot = message.id === messageId && message.roomId === roomId
        && Number(message.createdAt) === Number(pointer.messageCreatedAt)
        && ['streamer', 'fan'].includes(message.senderRole) && ['text', 'image'].includes(message.kind)
        && (message.kind !== 'text' || typeof message.text === 'string')
        && (message.kind !== 'image' || typeof message.galleryImageId === 'string');
      state.pinnedMessageDetails = validSnapshot ? message : null;
      state.pinnedMessageLoading = false;
      renderPinnedMessage();
      renderTimeline({ preservePosition: true });
      return;
    }
    get(ref(db, `streamerMessenger/chat/${roomId}/broadcast/${messageId}`)).then((messageSnapshot) => {
      if (!state.room || state.room.roomId !== roomId || state.pinnedMessageLoadToken !== loadToken) return;
      const message = messageSnapshot.val();
      const isRoomWideMessage = message && message.id === messageId && message.roomId === roomId
        && message.senderRole === 'streamer' && !message.recipientUid && ['text', 'image'].includes(message.kind)
        && Number(message.createdAt) === Number(pointer.messageCreatedAt);
      state.pinnedMessageDetails = isRoomWideMessage ? message : null;
      state.pinnedMessageLoading = false;
      renderPinnedMessage();
      renderTimeline({ preservePosition: true });
    }).catch((error) => {
      if (!state.room || state.room.roomId !== roomId || state.pinnedMessageLoadToken !== loadToken) return;
      console.warn('고정 메시지를 불러오지 못했습니다.', error);
      state.pinnedMessageLoading = false;
      renderPinnedMessage();
    });
  }, (error) => {
    if (!state.room || state.room.roomId !== roomId) return;
    console.warn('고정 메시지 상태를 구독하지 못했습니다.', error);
    state.pinnedMessagePointer = null;
    state.pinnedMessageDetails = null;
    state.pinnedMessageLoading = false;
    renderPinnedMessage();
  });
  state.unsubscribers.push(unsubscribe);
}

function normalizeMiniGame(value) {
  if (!value || value.gameType !== 'ladder' || value.status !== 'active'
    || !Number.isFinite(Number(value.expiresAt)) || Number(value.expiresAt) <= Date.now()
    || !Array.isArray(value.players) || !Array.isArray(value.outcomes) || !Array.isArray(value.rungs)) return null;
  return value;
}

function applyMiniGameState(value) {
  const game = normalizeMiniGame(value);
  state.miniGame = game;
  state.miniGameSelectedId = game && game.gameId || '';
  state.miniGameSelectedLane = game && Number.isInteger(game.selectedLane) && game.selectedLane >= 0 && game.selectedLane < game.players.length
    ? game.selectedLane : -1;
  return game;
}

function watchPartyNow() { return Date.now() + Number(state.watchPartyServerOffset || 0); }

function normalizeWatchParty(value) {
  if (!value || !/^[a-f0-9]{24}$/.test(String(value.partyId || '')) || !value.video
    || !['youtube', 'soop-vod'].includes(value.video.provider) || !Number.isFinite(Number(value.startsAt))) return null;
  if (value.video.provider === 'youtube' && !/^[A-Za-z0-9_-]{11}$/.test(String(value.video.videoId || ''))) return null;
  if (value.video.provider === 'soop-vod' && !/^\d{1,20}$/.test(String(value.video.videoId || ''))) return null;
  if (!['pending', 'scheduled', 'active', 'ended', 'cancelled'].includes(value.status)
    || !['pending', 'approved', undefined].includes(value.approvalStatus)) return null;
  return value;
}

function getWatchPartyStatus(party = state.watchParty) {
  if (!party) return 'none';
  if (party.status === 'cancelled' || party.status === 'ended') return party.status;
  if (party.status === 'pending' || party.approvalStatus === 'pending') return 'pending';
  if (Number(party.endsAt) > 0 && watchPartyNow() >= Number(party.endsAt)) return 'ended';
  return watchPartyNow() >= Number(party.startsAt) ? 'active' : 'scheduled';
}

function watchPartyTimeLabel(milliseconds) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function clearWatchPartyTimers() {
  clearInterval(state.watchPartyTimer); clearTimeout(state.watchPartyStartTimer); clearTimeout(state.watchPartyEndTimer);
  state.watchPartyTimer = 0; state.watchPartyStartTimer = 0; state.watchPartyEndTimer = 0;
}

function applyWatchPartyState(value) {
  const previousParty = state.watchParty;
  const party = normalizeWatchParty(value);
  state.watchParty = party;
  clearWatchPartyTimers();
  if (previousParty && party && previousParty.partyId !== party.partyId) {
    $('#room-watch-party-player').replaceChildren();
    state.watchPartyPlayingId = '';
  }
  if (!previousParty || !party || previousParty.partyId !== party.partyId || previousParty.status !== party.status) {
    $('#room-watch-party-error').hidden = true;
  }
  if (!party) {
    state.watchPartyArmedId = ''; state.watchPartyPlayingId = '';
    $('#room-watch-party-player').replaceChildren();
    renderRoomWatchParty();
    return null;
  }

  const status = getWatchPartyStatus(party);
  if (status === 'pending' && watchPartyHostCanManage()
    && (!previousParty || previousParty.partyId !== party.partyId || getWatchPartyStatus(previousParty) !== 'pending')) {
    showToast(`${party.createdByName || '참여자'}님이 같이보기 승인을 요청했어요.`);
  }
  if (status === 'scheduled') {
    state.watchPartyArmedId = party.partyId;
    const wait = Math.max(0, Number(party.startsAt) - watchPartyNow());
    state.watchPartyStartTimer = window.setTimeout(() => {
      if (!state.room || !state.watchParty || state.watchParty.partyId !== party.partyId || getWatchPartyStatus() !== 'active') return;
      startRoomWatchParty(true);
    }, wait);
  }
  if (Number(party.endsAt) > watchPartyNow()) {
    state.watchPartyEndTimer = window.setTimeout(() => completeRoomWatchParty(party.partyId), Math.max(0, Number(party.endsAt) - watchPartyNow()));
  } else if (status === 'ended' && ['scheduled', 'active'].includes(party.status) && Number(party.endsAt) > 0) {
    window.setTimeout(() => completeRoomWatchParty(party.partyId), 0);
  }
  if (status === 'scheduled' || status === 'active') state.watchPartyTimer = window.setInterval(renderRoomWatchParty, 1000);
  if (!$('#room-video-tool-panel').hidden && state.roomVideoMode !== 'party') {
    // Keep the personal player selected while it is playing; the shared player remains available in its own tab.
  } else state.roomVideoMode = 'party';
  renderRoomWatchParty();
  renderRoomToolSwitcher(!previousParty || previousParty.partyId !== party.partyId ? 'video' : '');
  return party;
}

function updateRoomVideoMode() {
  const personal = $('#room-video-tool-panel');
  const partyPanel = $('#room-watch-party-panel');
  const modeSwitcher = $('#room-video-mode-switcher');
  const emptyState = $('#room-video-empty-state');
  const hasPersonal = !!personal && personal.dataset.empty !== 'true';
  const hasParty = !!state.watchParty;
  const videoToolActive = state.activeRoomTool === 'video';
  const quickActions = $('#room-tools-video-quick-actions');
  const quickOriginalLink = $('#room-tools-video-open-link');
  const quickCloseButton = $('#room-tools-video-close');
  if (emptyState) emptyState.hidden = hasPersonal || hasParty || state.activeRoomTool !== 'video';
  const personalInactive = hasParty && state.roomVideoMode !== 'personal';
  const partyInactive = hasPersonal && state.roomVideoMode !== 'party';
  if (personal) {
    personal.hidden = !hasPersonal;
    personal.classList.toggle('is-video-mode-inactive', personalInactive);
    personal.setAttribute('aria-hidden', String(personalInactive));
    personal.toggleAttribute('inert', personalInactive);
  }
  if (partyPanel) {
    partyPanel.hidden = !hasParty;
    partyPanel.classList.toggle('is-video-mode-inactive', partyInactive);
    partyPanel.setAttribute('aria-hidden', String(partyInactive));
    partyPanel.toggleAttribute('inert', partyInactive);
  }
  if (modeSwitcher) modeSwitcher.hidden = !(hasPersonal && hasParty);
  if (modeSwitcher) modeSwitcher.querySelectorAll('[data-room-video-mode]').forEach((tab) => {
    const selected = tab.dataset.roomVideoMode === state.roomVideoMode;
    tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1;
  });
  if (quickActions) quickActions.hidden = !(videoToolActive && (hasPersonal || hasParty));
  if (quickActions) quickActions.querySelectorAll('[data-room-tool-video-mode]').forEach((button) => {
    button.hidden = !(hasPersonal && hasParty);
    button.setAttribute('aria-pressed', String(button.dataset.roomToolVideoMode === state.roomVideoMode));
  });
  const selectedOriginalLink = state.roomVideoMode === 'party' ? $('#room-watch-party-open-link') : $('#room-video-open-link');
  const originalHref = selectedOriginalLink && selectedOriginalLink.getAttribute('href') || '';
  const canOpenOriginal = videoToolActive && (state.roomVideoMode === 'party'
    ? hasParty && !selectedOriginalLink.hidden && originalHref && originalHref !== '#'
    : hasPersonal && originalHref && originalHref !== '#');
  if (quickOriginalLink) {
    quickOriginalLink.href = canOpenOriginal ? originalHref : '#';
    quickOriginalLink.hidden = !canOpenOriginal;
  }
  if (quickCloseButton) quickCloseButton.hidden = !(videoToolActive && hasPersonal && state.roomVideoMode === 'personal');
  const slide = $('#room-tool-video-slide');
  if (slide) slide.hidden = !hasPersonal && !hasParty && state.activeRoomTool !== 'video';
  const personalModeActive = hasPersonal && !personalInactive && videoToolActive;
  const partyModeActive = hasParty && state.roomVideoMode === 'party' && videoToolActive;
  if (slide) slide.classList.toggle('is-watch-party-active', partyModeActive);
  const viewport = $('#room-tools-viewport');
  if (viewport) {
    viewport.classList.toggle('is-watch-party-active', partyModeActive);
    viewport.classList.toggle('is-personal-video-active', personalModeActive);
  }
  syncRoomToolQuickButtonStates();
}

function watchPartyCanManage(party = state.watchParty) {
  return !!party && (watchPartyHostCanManage() || !!(state.session && state.session.uid === party.createdByUid));
}

function watchPartyHostCanManage() {
  return state.isOwner || !!(state.session && state.session.isAdmin && state.room && state.room.roomType === 'admin');
}

function renderRoomWatchParty() {
  const panel = $('#room-watch-party-panel');
  if (!panel) return;
  const party = state.watchParty;
  const status = getWatchPartyStatus(party);
  const statusText = $('#room-watch-party-status');
  const countdown = $('#room-watch-party-countdown');
  const details = $('#room-watch-party-details');
  const join = $('#room-watch-party-join');
  const sync = $('#room-watch-party-sync');
  const finish = $('#room-watch-party-finish');
  const replay = $('#room-watch-party-replay');
  const cancel = $('#room-watch-party-cancel');
  const approve = $('#room-watch-party-approve');
  const open = $('#room-watch-party-open-link');
  const error = $('#room-watch-party-error');
  const player = $('#room-watch-party-player');
  const personal = $('#room-video-tool-panel');
  const create = $('#room-watch-party-create-inline');
  if (!party) {
    panel.dataset.watchPartyStatus = 'empty';
    statusText.textContent = '같이보기 영상이 없습니다.';
    countdown.textContent = '';
    details.textContent = '영상 링크를 등록해 채팅방 참여자와 함께 재생해 보세요.';
    $('#room-watch-party-caption').textContent = '영상을 예약하면 참여자와 함께 볼 수 있어요.';
    [join, sync, finish, replay, approve, cancel, open].forEach((button) => { button.hidden = true; });
    create.hidden = false;
    error.hidden = true;
    player.replaceChildren();
    updateRoomVideoMode();
    return;
  }

  const video = party.video;
  panel.dataset.watchPartyStatus = status;
  const responsible = watchPartyCanManage(party);
  const loaded = state.watchPartyPlayingId === party.partyId;
  const remaining = Number(party.startsAt) - watchPartyNow();
  const title = String(video.title || (video.provider === 'youtube' ? 'YouTube 영상' : 'SOOP 영상'));
  $('#room-watch-party-title').textContent = '영상 같이보기';
  open.href = String(video.url || '#');
  open.hidden = ['pending', 'ended', 'cancelled'].includes(status);
  create.hidden = !['ended', 'cancelled'].includes(status);
  const requestedDelay = Number(party.requestedDelaySeconds);
  details.textContent = status === 'pending'
    ? `${title} · 대기 ${Number.isInteger(requestedDelay) ? requestedDelay : 60}초 · 신청: ${party.createdByName || '참여자'}`
    : `${title} · 예약: ${new Date(Number(party.startsAt)).toLocaleString('ko-KR')} · 등록: ${party.createdByName || '참여자'}`;

  const caption = $('#room-watch-party-caption');
  if (caption) caption.textContent = {
    pending: '스트리머가 승인하면 함께 볼 수 있어요.',
    scheduled: '예약한 시간에 모두 같은 장면부터 재생돼요.',
    active: '모두 같은 장면을 보고 있어요.',
    ended: '같이보기가 끝났어요. 아래에서 다시 볼 수 있어요.',
  }[status] || '같이보기가 취소됐어요.';
  if (status === 'pending') {
    statusText.textContent = '스트리머 승인 대기 중';
    countdown.textContent = '승인되면 설정한 대기 시간이 시작돼요.';
  } else if (status === 'scheduled') {
    statusText.textContent = '같이보기 예약 완료';
    countdown.textContent = `재생까지 ${watchPartyTimeLabel(remaining)}`;
  } else if (status === 'active') {
    statusText.textContent = '영상 같이보기 진행 중';
    countdown.textContent = `재생 위치 ${watchPartyTimeLabel((Number(video.baseSecond || 0) * 1000) + watchPartyNow() - Number(party.startsAt))}`;
  } else if (status === 'ended') {
    statusText.textContent = '영상 같이보기가 끝났어요';
    countdown.textContent = '개인 영상으로 다시 볼 수 있어요.';
  } else {
    statusText.textContent = '영상 같이보기가 취소됐어요';
    countdown.textContent = '';
  }

  const active = status === 'active';
  join.hidden = !active || loaded;
  sync.hidden = !active || !loaded;
  replay.hidden = status !== 'ended';
  finish.hidden = !active || !responsible;
  approve.hidden = status !== 'pending' || !watchPartyHostCanManage();
  cancel.hidden = !['scheduled', 'pending'].includes(status) || !responsible;
  const isRequester = !!(state.session && state.session.uid === party.createdByUid);
  const cancelLabel = status === 'pending'
    ? (watchPartyHostCanManage() && !isRequester ? '같이보기 신청 거절' : '같이보기 신청 취소')
    : status === 'scheduled' ? '같이보기 예약 취소' : '같이보기 취소';
  cancel.setAttribute('aria-label', cancelLabel);
  cancel.title = cancelLabel;
  approve.title = approve.getAttribute('title');
  join.title = join.getAttribute('aria-label');
  sync.title = sync.getAttribute('aria-label');
  finish.title = finish.getAttribute('aria-label');
  replay.title = replay.getAttribute('aria-label');
  [join, sync, finish, approve, cancel].forEach((button) => { button.disabled = state.watchPartyMutationPending; });
  if (['ended', 'cancelled'].includes(status)) {
    player.replaceChildren();
    state.watchPartyPlayingId = '';
  }
  if (personal.dataset.empty !== 'true' && state.roomVideoMode !== 'party') {
    // Private playback keeps its own player and remains selectable while the shared stream continues.
  } else state.roomVideoMode = 'party';
  updateRoomVideoMode();
}

function watchPartyEmbedUrl(party, positionSeconds) {
  const video = party.video;
  const position = Math.max(0, Math.floor(Number(video.baseSecond || 0) + Math.max(0, watchPartyNow() - Number(party.startsAt)) / 1000));
  if (video.provider === 'youtube') {
    const embed = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.videoId)}`);
    embed.searchParams.set('autoplay', '1'); embed.searchParams.set('mute', '1'); embed.searchParams.set('playsinline', '1'); embed.searchParams.set('controls', '1');
    embed.searchParams.set('start', String(Number.isFinite(positionSeconds) ? positionSeconds : position));
    embed.searchParams.set('enablejsapi', '1'); embed.searchParams.set('origin', location.origin);
    return embed.href;
  }
  const embed = new URL(`https://vod.sooplive.com/player/${encodeURIComponent(video.videoId)}/embed`);
  Object.entries(video.embedParams || {}).forEach(([key, value]) => embed.searchParams.set(key, String(value)));
  embed.searchParams.set('autoPlay', 'true'); embed.searchParams.set('mutePlay', 'true'); embed.searchParams.set('showChat', 'false');
  embed.searchParams.set('change_second', String(Number.isFinite(positionSeconds) ? positionSeconds : position));
  return embed.href;
}

function loadRoomWatchPartyPlayer({ auto = false, positionSeconds } = {}) {
  const party = state.watchParty;
  const player = $('#room-watch-party-player');
  if (!party || !player || getWatchPartyStatus(party) !== 'active') return false;
  const iframe = document.createElement('iframe');
  iframe.src = watchPartyEmbedUrl(party, positionSeconds);
  iframe.title = `${party.video.title || '영상'} 같이보기`;
  iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; web-share';
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.dataset.watchPartyId = party.partyId;
  iframe.className = 'room-video-player-media';
  player.replaceChildren(iframe);
  state.watchPartyPlayingId = party.partyId;
  renderRoomWatchParty();
  if (auto) showWatchPartyTool();
  return true;
}

function startRoomWatchParty(auto = false) {
  if (!state.watchParty || getWatchPartyStatus() !== 'active') return;
  state.roomVideoMode = 'party';
  loadRoomWatchPartyPlayer({ auto });
}

function showWatchPartyTool() {
  if (!state.room) return;
  state.activeRoomTool = 'video';
  state.roomVideoMode = 'party';
  setRoomToolsPipCollapsed(false);
  renderRoomToolSwitcher('video');
  if (isActiveMobileChat()) setMobileRoomToolsOpen(true);
}

async function updateRoomWatchParty(action) {
  const party = state.watchParty;
  if (!state.room || !party || state.watchPartyMutationPending) return;
  state.watchPartyMutationPending = true;
  $('#room-watch-party-error').hidden = true;
  try {
    const result = await call('messengerWatchPartyUpdate', { roomId: state.room.roomId, partyId: party.partyId, action });
    if (result && result.watchParty) {
      const updatedParty = normalizeWatchParty(result.watchParty);
      applyWatchPartyState(updatedParty);
      if (result.stale && updatedParty && updatedParty.partyId === party.partyId && ['pending', 'scheduled', 'active'].includes(updatedParty.status)) {
        const error = $('#room-watch-party-error');
        error.hidden = false;
        error.textContent = action === 'approve'
          ? '같이보기 신청 상태가 변경되어 승인을 적용하지 못했습니다. 최신 상태를 확인해 주세요.'
          : '같이보기 상태가 변경되어 요청을 적용하지 못했습니다. 상태를 새로 확인한 뒤 다시 시도해 주세요.';
      }
      if (action === 'approve' && !result.stale) showToast('같이보기 신청을 승인했어요. 설정한 대기 시간 후 재생됩니다.');
    } else {
      throw new Error('서버에서 같이보기 종료 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
  } catch (error) {
    $('#room-watch-party-error').hidden = false;
    $('#room-watch-party-error').textContent = error && error.message || '같이보기 상태를 변경하지 못했습니다.';
  } finally { state.watchPartyMutationPending = false; renderRoomWatchParty(); }
}

async function syncRoomWatchPartyPlayer() {
  if (!state.room || state.watchPartyMutationPending) return;
  state.watchPartyMutationPending = true;
  $('#room-watch-party-error').hidden = true;
  try {
    const result = await call('messengerWatchPartyUpdate', { roomId: state.room.roomId, action: 'sync' });
    const party = applyWatchPartyState(result && result.watchParty);
    if (!party || getWatchPartyStatus(party) !== 'active' || !loadRoomWatchPartyPlayer()) {
      $('#room-watch-party-error').hidden = false;
      $('#room-watch-party-error').textContent = '현재 참여할 수 있는 같이보기 영상이 없습니다.';
      return;
    }
    state.roomVideoMode = 'party'; showWatchPartyTool(); renderRoomWatchParty();
  } catch (error) {
    $('#room-watch-party-error').hidden = false;
    $('#room-watch-party-error').textContent = error && error.message || '현재 영상 위치를 불러오지 못했습니다.';
  } finally {
    state.watchPartyMutationPending = false;
    ['room-watch-party-join', 'room-watch-party-sync', 'room-watch-party-finish', 'room-watch-party-approve', 'room-watch-party-cancel'].forEach((id) => { $(`#${id}`).disabled = false; });
  }
}

async function completeRoomWatchParty(partyId) {
  if (!state.room || !state.watchParty || state.watchParty.partyId !== partyId || getWatchPartyStatus() !== 'ended') return;
  try {
    const result = await call('messengerWatchPartyUpdate', { roomId: state.room.roomId, partyId, action: 'complete' });
    if (result && result.watchParty) applyWatchPartyState(result.watchParty);
  } catch (error) { console.warn('같이보기 종료 상태를 저장하지 못했습니다.', error); renderRoomWatchParty(); }
}

function subscribeWatchParty() {
  const roomId = state.room && state.room.roomId;
  if (!roomId) return;
  const { db, ref, onValue } = api();
  state.watchPartyInitialLoad = true;
  const offsetRef = ref(db, '.info/serverTimeOffset');
  state.unsubscribers.push(onValue(offsetRef, (snapshot) => { state.watchPartyServerOffset = Number(snapshot.val()) || 0; renderRoomWatchParty(); }));
  const partyRef = ref(db, `streamerMessenger/rooms/${roomId}/meta/watchParty`);
  state.unsubscribers.push(onValue(partyRef, (snapshot) => {
    if (!state.room || state.room.roomId !== roomId) return;
    const initialLoad = state.watchPartyInitialLoad;
    state.watchPartyInitialLoad = false;
    const party = normalizeWatchParty(snapshot.val());
    if (initialLoad && party && Number(party.startsAt) <= watchPartyNow()) state.watchPartyArmedId = '';
    applyWatchPartyState(party);
  }, (error) => {
    console.warn('채팅방 같이보기 상태를 구독하지 못했습니다.', error);
    $('#room-watch-party-error').hidden = false;
    $('#room-watch-party-error').textContent = '같이보기 정보를 불러오지 못했습니다.';
  }));
}

function subscribeMiniGame() {
  const roomId = state.room && state.room.roomId;
  if (!roomId) return;
  const { db, ref, onValue } = api();
  const gameRef = ref(db, `streamerMessenger/rooms/${roomId}/meta/miniGame`);
  state.unsubscribers.push(onValue(gameRef, (snapshot) => {
    if (!state.room || state.room.roomId !== roomId) return;
    applyMiniGameState(snapshot.val());
    $('#mini-game-live-error').hidden = true;
    renderMiniGame();
  }, (error) => {
    console.warn('채팅방 미니게임을 구독하지 못했습니다.', error);
    state.miniGame = null;
    renderMiniGame('미니게임 정보를 불러오지 못했습니다.');
  }));
}

function subscribeTimeline() {
  clearSubscriptions();
  const { db, ref, onValue, query, orderByChild, limitToLast } = api();
  const roomId = state.room.roomId;
  subscribePinnedMessage();
  subscribeMiniGame();
  subscribeWatchParty();
  if (!state.isOwner) {
    const uid = state.session.uid;
    let memberStatusInitialized = false;
    const membershipRef = ref(db, `streamerMessenger/rooms/${roomId}/members/${uid}/status`);
    state.unsubscribers.push(onValue(membershipRef, (snapshot) => {
      if (!state.room || state.room.roomId !== roomId || state.isOwner) return;
      const status = snapshot.val();
      if (!memberStatusInitialized) {
        memberStatusInitialized = true;
        if (status === 'active') return;
      } else if (status === 'active') return;
      leaveChat();
      showToast('채팅방 참여가 종료되어 대화를 닫았습니다.');
    }, (error) => {
      console.warn('채팅방 참여 상태를 구독하지 못했습니다.', error);
      if (error && error.code === 'PERMISSION_DENIED' && state.room && state.room.roomId === roomId) {
        leaveChat();
        showToast('채팅방 접근 권한이 종료되어 대화를 닫았습니다.');
      }
    }));
  }
  if (state.isOwner) {
    const q = query(ref(db, `streamerMessenger/chat/${roomId}/streamerTimeline`), orderByChild('createdAt'), limitToLast(MESSAGE_PAGE_SIZE));
    state.unsubscribers.push(onValue(q, (snap) => {
      if (state.archivedMessageMore.owner === false) state.archivedMessageMore.owner = null;
      state.liveMessages = Object.values(snap.val() || {});
      state.hasOlderMessages = (!state.olderMessagesExhausted && (state.liveMessages.length >= MESSAGE_PAGE_SIZE || state.olderMessages.length > 0)) || state.archivedMessageMore.owner !== false;
      state.timelineLoaded.owner = true;
      discardAcknowledgedOptimisticMessages(state.liveMessages);
      state.messages = combineMessages(state.olderMessages, state.liveMessages, state.optimisticMessages);
      trackNotifications(state.liveMessages);
      renderTimeline();
      void maybeLoadInitialArchivedMessages();
    }, showError));
    return;
  }
  const own = ref(db, `streamerMessenger/chat/${roomId}/private/${state.session.uid}`);
  const broadcast = ref(db, `streamerMessenger/chat/${roomId}/broadcast`);
  state.unsubscribers.push(onValue(query(own, orderByChild('createdAt'), limitToLast(MESSAGE_PAGE_SIZE)), (snap) => {
    if (state.archivedMessageMore.private === false) state.archivedMessageMore.private = null;
    state.privateMessages = Object.values(snap.val() || {});
    state.hasOlderPrivateMessages = (!state.olderPrivateMessagesExhausted && (state.privateMessages.length >= MESSAGE_PAGE_SIZE || state.olderPrivateMessages.length > 0)) || state.archivedMessageMore.private !== false;
    state.timelineLoaded.private = true;
    mergeFanMessages();
  }, showError));
  state.unsubscribers.push(onValue(query(broadcast, orderByChild('createdAt'), limitToLast(MESSAGE_PAGE_SIZE)), (snap) => {
    if (state.archivedMessageMore.broadcast === false) state.archivedMessageMore.broadcast = null;
    state.broadcastMessages = Object.values(snap.val() || {});
    state.hasOlderBroadcastMessages = (!state.olderBroadcastMessagesExhausted && (state.broadcastMessages.length >= MESSAGE_PAGE_SIZE || state.olderBroadcastMessages.length > 0)) || state.archivedMessageMore.broadcast !== false;
    state.timelineLoaded.broadcast = true;
    mergeFanMessages();
  }, showError));
}

function mergeFanMessages() {
  const live = combineMessages(state.privateMessages || [], state.broadcastMessages || []);
  discardAcknowledgedOptimisticMessages(live);
  state.hasOlderMessages = state.hasOlderPrivateMessages || state.hasOlderBroadcastMessages;
  state.messages = combineMessages(state.olderPrivateMessages, state.olderBroadcastMessages, live, state.optimisticMessages);
  trackNotifications(live);
  renderTimeline();
  void maybeLoadInitialArchivedMessages();
}

async function maybeLoadInitialArchivedMessages() {
  if (!state.room || state.loadingOlderMessages || archivedInitialLoadRoomId === state.room.roomId) return;
  const roomId = state.room.roomId;
  const owner = state.isOwner;
  if (owner ? !state.timelineLoaded.owner : !(state.timelineLoaded.private && state.timelineLoaded.broadcast)) return;
  const cursors = {};
  const limits = {};
  if (owner) {
    if (state.liveMessages.length < MESSAGE_PAGE_SIZE) {
      const cursor = combineMessages(state.liveMessages)[0] || null;
      cursors.owner = cursor ? { id: cursor.id, createdAt: cursor.createdAt } : null;
      limits.owner = Math.max(1, MESSAGE_PAGE_SIZE - state.liveMessages.length);
    }
  } else {
    for (const [key, live] of [['private', state.privateMessages || []], ['broadcast', state.broadcastMessages || []]]) {
      if (live.length >= MESSAGE_PAGE_SIZE) continue;
      const cursor = combineMessages(live)[0] || null;
      cursors[key] = cursor ? { id: cursor.id, createdAt: cursor.createdAt } : null;
      limits[key] = Math.max(1, MESSAGE_PAGE_SIZE - live.length);
    }
  }
  archivedInitialLoadRoomId = roomId;
  if (!Object.keys(cursors).length) return;
  state.loadingOlderMessages = true;
  renderTimeline({ preservePosition: true });
  try {
    const result = await call('messengerLoadArchivedMessages', { roomId, cursors, limits });
    if (!state.room || state.room.roomId !== roomId || state.isOwner !== owner) return;
    if (owner) {
      const archivePage = result.pages && result.pages.owner || { messages: [], hasMore: false };
      state.olderMessages = combineMessages(state.olderMessages, archivePage.messages || []);
      state.archivedMessageMore.owner = archivePage.hasMore === true;
      state.hasOlderMessages = state.archivedMessageMore.owner;
      state.messages = combineMessages(state.olderMessages, state.liveMessages, state.optimisticMessages);
    } else {
      for (const key of Object.keys(cursors)) {
        const archivePage = result.pages && result.pages[key] || { messages: [], hasMore: false };
        if (key === 'private') state.olderPrivateMessages = combineMessages(state.olderPrivateMessages, archivePage.messages || []);
        else state.olderBroadcastMessages = combineMessages(state.olderBroadcastMessages, archivePage.messages || []);
        state.archivedMessageMore[key] = archivePage.hasMore === true;
        if (key === 'private') state.hasOlderPrivateMessages = state.archivedMessageMore.private;
        else state.hasOlderBroadcastMessages = state.archivedMessageMore.broadcast;
      }
      state.hasOlderMessages = state.hasOlderPrivateMessages || state.hasOlderBroadcastMessages;
      state.messages = combineMessages(state.olderPrivateMessages, state.olderBroadcastMessages, state.privateMessages, state.broadcastMessages, state.optimisticMessages);
    }
  } catch (error) {
    if (state.room && state.room.roomId === roomId) {
      console.warn('초기 보관 대화를 불러오지 못했습니다.', error);
      showToast('이전 대화를 불러오지 못했어요. 위로 올려 다시 시도해 주세요.');
    }
  } finally {
    if (state.room && state.room.roomId === roomId && state.isOwner === owner) {
      state.loadingOlderMessages = false;
      renderTimeline({ preservePosition: true });
    }
  }
}

function miniGameLines(selector) {
  return $(selector).value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
}

function canManageMiniGame() {
  return !!state.room && (state.isOwner || (state.session && state.session.isAdmin && state.room.roomType === 'admin'));
}

function isDesktopRoomToolsPip() {
  return window.matchMedia('(min-width: 900px)').matches;
}

function updateRoomToolsPipTitle() {
  const title = $('#room-tools-pip-title');
  if (!title) return;
  const activeSlide = availableRoomToolSlides().find((slide) => slide.dataset.roomTool === state.activeRoomTool);
  title.textContent = state.roomToolsPipCollapsed
    ? (activeSlide && activeSlide.dataset.roomToolLabel || '채팅 도구')
    : '채팅 도구';
}

function setRoomToolsPipCollapsed(collapsed, { persist = true } = {}) {
  state.roomToolsPipCollapsed = !!collapsed && isDesktopRoomToolsPip();
  const slot = $('#room-tools-sticky-slot');
  const content = $('#room-tools-content');
  const toggle = $('#toggle-room-tools-pip');
  if (!slot || !content || !toggle) return;
  slot.classList.toggle('is-pip-collapsed', state.roomToolsPipCollapsed);
  content.hidden = state.roomToolsPipCollapsed;
  toggle.setAttribute('aria-expanded', String(!state.roomToolsPipCollapsed));
  const label = state.roomToolsPipCollapsed ? '채팅 도구 패널 펼치기' : '채팅 도구 패널 접기';
  toggle.setAttribute('aria-label', label);
  toggle.title = state.roomToolsPipCollapsed
    ? '채팅 도구 패널을 펼칩니다'
    : '채팅 도구 패널을 접습니다';
  toggle.querySelector('[aria-hidden="true"]').textContent = state.roomToolsPipCollapsed ? '⌄' : '⌃';
  updateRoomToolsPipTitle();
  const shouldPersist = persist && isDesktopRoomToolsPip();
  if (!state.roomToolsPipCollapsed && isDesktopRoomToolsPip()) {
    requestAnimationFrame(() => {
      if (slot.style.getPropertyValue('--room-tools-pip-left')) {
        const rect = slot.getBoundingClientRect();
        setRoomToolsPipPosition(rect.left, rect.top);
      }
      if (shouldPersist) persistRoomToolsPipPosition();
    });
  } else if (shouldPersist) {
    persistRoomToolsPipPosition();
  }
}

function setRoomToolsPipPosition(left, top) {
  if (!isDesktopRoomToolsPip()) return;
  const slot = $('#room-tools-sticky-slot');
  if (!slot) return;
  const rect = slot.getBoundingClientRect();
  const min = 8;
  const maxLeft = Math.max(min, window.innerWidth - rect.width - min);
  const maxTop = Math.max(min, window.innerHeight - rect.height - min);
  slot.style.setProperty('--room-tools-pip-right', 'auto');
  slot.style.setProperty('--room-tools-pip-left', `${Math.min(maxLeft, Math.max(min, left))}px`);
  slot.style.setProperty('--room-tools-pip-top', `${Math.min(maxTop, Math.max(min, top))}px`);
}

function setRoomToolsPipWidth(width) {
  if (!isDesktopRoomToolsPip()) return;
  const slot = $('#room-tools-sticky-slot');
  if (!slot || slot.hidden || state.roomToolsPipCollapsed) return;
  const rect = slot.getBoundingClientRect();
  const viewportRect = $('#room-tools-viewport')?.getBoundingClientRect();
  const viewportHeight = viewportRect && viewportRect.height > 0 ? viewportRect.height : rect.width * 9 / 16;
  const fixedHeight = Math.max(0, rect.height - viewportHeight);
  const viewportHeightRatio = viewportRect && viewportRect.width > 0
    ? viewportRect.height / viewportRect.width
    : 9 / 16;
  const availableWidth = Math.max(1, window.innerWidth - 16);
  const availableHeight = Math.max(1, window.innerHeight - Math.max(8, rect.top) - 16);
  const maxWidthByHeight = Math.max(1, (availableHeight - fixedHeight) / Math.max(0.01, viewportHeightRatio));
  const maxWidth = Math.max(1, Math.min(ROOM_TOOLS_PIP_MAX_WIDTH, availableWidth, maxWidthByHeight));
  const minWidth = Math.min(ROOM_TOOLS_PIP_MIN_WIDTH, maxWidth);
  const nextWidth = Math.round(Math.min(maxWidth, Math.max(minWidth, Number(width) || ROOM_TOOLS_PIP_BASE_WIDTH)));
  slot.style.setProperty('--room-tools-pip-right', 'auto');
  slot.style.setProperty('--room-tools-pip-left', `${rect.left}px`);
  slot.style.setProperty('--room-tools-pip-top', `${rect.top}px`);
  slot.style.setProperty('--room-tools-pip-width', `${nextWidth}px`);
  state.roomToolsPipWidth = nextWidth;
  const nextRect = slot.getBoundingClientRect();
  setRoomToolsPipPosition(nextRect.left, nextRect.top);
}

function persistRoomToolsPipPosition() {
  if (!isDesktopRoomToolsPip()) return;
  const slot = $('#room-tools-sticky-slot');
  if (!slot || slot.hidden) return;
  const rect = slot.getBoundingClientRect();
  const preferences = { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), collapsed: state.roomToolsPipCollapsed };
  roomToolsPipPreferences = preferences;
  try { window.localStorage.setItem(ROOM_TOOLS_PIP_STORAGE_KEY, JSON.stringify(preferences)); } catch (_) { /* Storage may be unavailable in private browsing. */ }
}

function restoreRoomToolsPipPosition(force = false) {
  if (!isDesktopRoomToolsPip() || !roomToolsPipPreferences) return;
  const slot = $('#room-tools-sticky-slot');
  if (!slot || slot.hidden) return;
  if (!force && slot.style.getPropertyValue('--room-tools-pip-left')) return;
  const { left, top, width } = roomToolsPipPreferences;
  state.roomToolsPipWidth = width;
  slot.style.setProperty('--room-tools-pip-left', `${left}px`);
  slot.style.setProperty('--room-tools-pip-right', 'auto');
  slot.style.setProperty('--room-tools-pip-top', `${top}px`);
  slot.style.setProperty('--room-tools-pip-width', `${width}px`);
  setRoomToolsPipWidth(width);
  const rect = slot.getBoundingClientRect();
  setRoomToolsPipPosition(rect.left, rect.top);
}

function syncRoomToolsPipPosition() {
  const slot = $('#room-tools-sticky-slot');
  if (!isDesktopRoomToolsPip() || !slot || slot.hidden) return;
  if (roomToolsPipPreferences) {
    restoreRoomToolsPipPosition(true);
    return;
  }
  if (slot.style.getPropertyValue('--room-tools-pip-left')) {
    const rect = slot.getBoundingClientRect();
    setRoomToolsPipPosition(rect.left, rect.top);
  }
}

function focusRoomTool(key) {
  setRoomToolsPipCollapsed(false);
  selectRoomTool(key);
  if (isActiveMobileChat()) {
    setMobileRoomToolsOpen(true);
    syncMobileRoomToolsOverlay();
  } else if (!isDesktopRoomToolsPip()) {
    $('#room-tools-sticky-slot').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function setMiniGameCollapsed(collapsed) {
  state.miniGameCollapsed = !!collapsed;
  const panel = $('#mini-game-active');
  $('#room-tool-mini-game-slide').classList.toggle('is-compact', state.miniGameCollapsed);
  const toggle = $('#toggle-mini-game-card');
  panel.classList.toggle('is-collapsed', state.miniGameCollapsed);
  toggle.setAttribute('aria-expanded', String(!state.miniGameCollapsed));
  const label = state.miniGameCollapsed ? '미니게임 영역 펼치기' : '미니게임 영역 접기';
  toggle.setAttribute('aria-label', label);
  toggle.title = label;
  toggle.querySelector('[aria-hidden="true"]').textContent = state.miniGameCollapsed ? '⌄' : '⌃';
}

function availableRoomToolSlides() {
  return Array.from($('#room-tools-track').querySelectorAll('.room-tool-slide')).filter((slide) => !slide.hidden);
}

function syncRoomToolsViewportHeight() {
  const viewport = $('#room-tools-viewport');
  const activeSlide = availableRoomToolSlides().find((slide) => slide.dataset.roomTool === state.activeRoomTool);
  if (!viewport || !activeSlide) {
    if (viewport) viewport.style.removeProperty('height');
    return;
  }
  if (isDesktopRoomToolsPip()) {
    viewport.style.removeProperty('height');
    return;
  }
  const height = Math.ceil(activeSlide.getBoundingClientRect().height);
  if (height > 0 && viewport.style.height !== `${height}px`) viewport.style.height = `${height}px`;
}

function syncRoomToolQuickButtonStates() {
  const quickHomeButton = $('.room-tools-quick-home');
  if (quickHomeButton) quickHomeButton.setAttribute('aria-pressed', String(!state.activeRoomTool));
  document.querySelectorAll('[data-room-tool-quick-launch]').forEach((button) => {
    const key = button.dataset.roomToolQuickLaunch;
    const selected = key === 'party'
      ? state.activeRoomTool === 'video' && state.roomVideoMode === 'party'
      : key === 'video'
        ? state.activeRoomTool === 'video' && state.roomVideoMode !== 'party'
        : key === state.activeRoomTool;
    button.setAttribute('aria-pressed', String(selected));
  });
}

function renderRoomToolSwitcher(preferredKey = '') {
  const slot = $('#room-tools-sticky-slot');
  const launcher = $('#room-tools-launcher');
  const homeButton = $('#room-tools-home-button');
  const switcher = $('#room-tools-switcher');
  const viewport = $('#room-tools-viewport');
  const track = $('#room-tools-track');
  const slides = availableRoomToolSlides();
  syncRoomToolQuickButtonStates();
  if (!state.room) {
    updateRoomVideoMode();
    slot.hidden = true;
    launcher.hidden = true;
    homeButton.hidden = true;
    switcher.hidden = true;
    viewport.hidden = false;
    switcher.style.removeProperty('grid-template-columns');
    track.style.transform = '';
    viewport.style.removeProperty('height');
    updateRoomToolsPipTitle();
    syncMobileRoomToolsOverlay();
    return;
  }

  slot.hidden = false;
  if (isDesktopRoomToolsPip()) {
    setRoomToolsPipCollapsed(state.roomToolsPipCollapsed, { persist: false });
  }
  const keys = slides.map((slide) => slide.dataset.roomTool);
  if (preferredKey && keys.includes(preferredKey)) state.activeRoomTool = preferredKey;
  const isLauncher = !state.activeRoomTool;
  launcher.hidden = !isLauncher;
  homeButton.hidden = isLauncher;
  switcher.hidden = isLauncher || slides.length < 2;
  viewport.hidden = isLauncher;
  if (isLauncher) {
    updateRoomVideoMode();
    switcher.classList.remove('is-scrollable');
    switcher.style.removeProperty('grid-template-columns');
    track.style.transform = '';
    slides.forEach((slide) => {
      slide.setAttribute('aria-hidden', 'true');
      slide.setAttribute('inert', '');
    });
    updateRoomToolsPipTitle();
    syncMobileRoomToolsOverlay();
    requestAnimationFrame(syncRoomToolsPipPosition);
    return;
  }
  if (!slides.length) {
    state.activeRoomTool = '';
    renderRoomToolSwitcher();
    return;
  }
  const desktopCompactTabs = isDesktopRoomToolsPip() && slides.length <= 3;
  switcher.classList.toggle('is-scrollable', slides.length >= 3 && !desktopCompactTabs);
  switcher.style.gridTemplateColumns = desktopCompactTabs
    ? `repeat(${slides.length}, minmax(0, 1fr))`
    : '';
  const keySignature = keys.join('|');
  if (state.roomToolTabKeys !== keySignature) {
    const tabs = slides.map((slide) => {
      const key = slide.dataset.roomTool;
      const label = slide.dataset.roomToolLabel || key;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'room-tool-tab';
      button.id = `room-tool-tab-${key}`;
      button.dataset.roomToolTab = key;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', slide.id);
      button.setAttribute('aria-label', `${label}로 전환`);
      button.title = `${label}로 전환`;
      if (key === 'mini-game') {
        const indicator = document.createElement('span');
        indicator.className = 'room-tool-live-dot';
        indicator.setAttribute('aria-hidden', 'true');
        button.append(indicator);
      }
      const text = document.createElement('span');
      text.textContent = label;
      button.append(text);
      return button;
    });
    switcher.replaceChildren(...tabs);
    state.roomToolTabKeys = keySignature;
  }

  if (!keys.includes(state.activeRoomTool)) state.activeRoomTool = keys[0];
  updateRoomVideoMode();
  const activeIndex = keys.indexOf(state.activeRoomTool);
  updateRoomToolsPipTitle();
  slides.forEach((slide, index) => {
    const selected = index === activeIndex;
    const key = slide.dataset.roomTool;
    const tab = switcher.querySelector(`[data-room-tool-tab="${key}"]`);
    slide.setAttribute('aria-hidden', String(!selected));
    slide.toggleAttribute('inert', !selected);
    if (tab && slides.length > 1) {
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      slide.setAttribute('aria-labelledby', tab.id);
    } else slide.removeAttribute('aria-labelledby');
  });
  track.style.transform = `translate3d(-${activeIndex * 100}%, 0, 0)`;
  if (typeof ResizeObserver === 'function') {
    if (!roomToolsSlideResizeObserver) roomToolsSlideResizeObserver = new ResizeObserver(syncRoomToolsViewportHeight);
    slides.forEach((slide) => roomToolsSlideResizeObserver.observe(slide));
  }
  requestAnimationFrame(() => {
    syncRoomToolsViewportHeight();
    syncRoomToolsPipPosition();
  });
  if (slides.length >= 3) {
    const activeTab = switcher.querySelector(`[data-room-tool-tab="${state.activeRoomTool}"]`);
    if (activeTab) {
      const tabLeft = activeTab.offsetLeft - switcher.offsetLeft;
      const tabRight = tabLeft + activeTab.offsetWidth;
      if (tabLeft < switcher.scrollLeft) switcher.scrollTo({ left: tabLeft, behavior: 'smooth' });
      else if (tabRight > switcher.scrollLeft + switcher.clientWidth) {
        switcher.scrollTo({ left: tabRight - switcher.clientWidth, behavior: 'smooth' });
      }
    }
  }
  syncMobileRoomToolsOverlay();
}

function selectRoomTool(key) {
  if (!availableRoomToolSlides().some((slide) => slide.dataset.roomTool === key)) return;
  state.activeRoomTool = key;
  if (isActiveMobileChat()) setMobileRoomToolsOpen(true);
  renderRoomToolSwitcher();
}

function returnToRoomToolLauncher() {
  if (!state.room) return;
  state.activeRoomTool = '';
  renderRoomToolSwitcher();
}

function launchRoomTool(key) {
  if (!state.room) return;
  if (key === 'market') {
    selectRoomTool('market');
    return;
  }
  if (key === 'mini-game') {
    if (state.miniGame) selectRoomTool('mini-game');
    else openMiniGameDialog();
    return;
  }
  if (key === 'video') {
    state.activeRoomTool = 'video';
    state.roomVideoMode = state.watchParty && $('#room-video-tool-panel').dataset.empty === 'true' ? 'party' : 'personal';
    updateRoomVideoMode();
    if (isActiveMobileChat()) setMobileRoomToolsOpen(true);
    renderRoomToolSwitcher('video');
    return;
  }
  if (key === 'party') {
    if (!state.watchParty) {
      openRoomWatchPartyDialog();
      return;
    }
    state.activeRoomTool = 'video';
    state.roomVideoMode = 'party';
    updateRoomVideoMode();
    if (isActiveMobileChat()) setMobileRoomToolsOpen(true);
    renderRoomToolSwitcher('video');
  }
}

function switchRoomToolBySwipe(direction) {
  const slides = availableRoomToolSlides();
  if (slides.length < 2) return;
  const currentIndex = slides.findIndex((slide) => slide.dataset.roomTool === state.activeRoomTool);
  if (currentIndex < 0) return;
  const next = slides[currentIndex + direction];
  if (next) selectRoomTool(next.dataset.roomTool);
}

function bindRoomToolControls() {
  const switcher = $('#room-tools-switcher');
  const viewport = $('#room-tools-viewport');
  const slot = $('#room-tools-sticky-slot');
  const dragHandle = $('#room-tools-pip-drag-handle');
  const resizeHandle = $('#room-tools-pip-resize-handle');
  $('#toggle-room-tools-pip').addEventListener('click', () => setRoomToolsPipCollapsed(!state.roomToolsPipCollapsed));
  $('#room-tools-pip-bar').addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const homeButton = target.closest('[data-room-tool-quick-home]');
    if (homeButton) {
      returnToRoomToolLauncher();
      return;
    }
    const videoModeButton = target.closest('[data-room-tool-video-mode]');
    if (videoModeButton) {
      state.roomVideoMode = videoModeButton.dataset.roomToolVideoMode;
      updateRoomVideoMode();
      return;
    }
    if (target.closest('#room-tools-video-close')) {
      closeRoomToolVideo();
      return;
    }
    const toolButton = target.closest('[data-room-tool-quick-launch]');
    if (toolButton) launchRoomTool(toolButton.dataset.roomToolQuickLaunch);
  });
  $('#room-video-close').addEventListener('click', closeRoomToolVideo);

  let dragOrigin = null;
  slot.addEventListener('pointerdown', (event) => {
    if (!isDesktopRoomToolsPip() || event.button !== 0 || slot.hidden) return;
    const target = event.target instanceof Element ? event.target : null;
    const isDragHandle = !!target && !!target.closest('#room-tools-pip-drag-handle');
    const isFrameSurface = target === slot || target === $('#room-tools-pip-bar');
    if (!isDragHandle && !isFrameSurface) return;
    const rect = slot.getBoundingClientRect();
    dragOrigin = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    slot.style.setProperty('--room-tools-pip-right', 'auto');
    slot.style.setProperty('--room-tools-pip-left', `${rect.left}px`);
    slot.style.setProperty('--room-tools-pip-top', `${rect.top}px`);
    slot.classList.add('is-dragging');
    slot.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  slot.addEventListener('pointermove', (event) => {
    if (!dragOrigin || event.pointerId !== dragOrigin.pointerId) return;
    setRoomToolsPipPosition(dragOrigin.left + event.clientX - dragOrigin.x, dragOrigin.top + event.clientY - dragOrigin.y);
  });
  const stopDragging = (event) => {
    if (!dragOrigin || (event && event.pointerId !== dragOrigin.pointerId)) return;
    const pointerId = dragOrigin.pointerId;
    dragOrigin = null;
    slot.classList.remove('is-dragging');
    if (slot.hasPointerCapture(pointerId)) slot.releasePointerCapture(pointerId);
    persistRoomToolsPipPosition();
  };
  slot.addEventListener('pointerup', stopDragging);
  slot.addEventListener('pointercancel', stopDragging);
  slot.addEventListener('lostpointercapture', stopDragging);

  let resizeOrigin = null;
  resizeHandle.addEventListener('pointerdown', (event) => {
    if (!isDesktopRoomToolsPip() || event.button !== 0 || slot.hidden || state.roomToolsPipCollapsed) return;
    const rect = slot.getBoundingClientRect();
    slot.style.setProperty('--room-tools-pip-right', 'auto');
    slot.style.setProperty('--room-tools-pip-left', `${rect.left}px`);
    slot.style.setProperty('--room-tools-pip-top', `${rect.top}px`);
    const viewportRect = viewport.getBoundingClientRect();
    resizeOrigin = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, width: rect.width, aspect: viewportRect.width / Math.max(1, viewportRect.height) };
    slot.classList.add('is-resizing');
    resizeHandle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  resizeHandle.addEventListener('pointermove', (event) => {
    if (!resizeOrigin || event.pointerId !== resizeOrigin.pointerId) return;
    const horizontalDelta = event.clientX - resizeOrigin.x;
    const verticalDelta = (event.clientY - resizeOrigin.y) * resizeOrigin.aspect;
    const widthDelta = Math.abs(horizontalDelta) >= Math.abs(verticalDelta) ? horizontalDelta : verticalDelta;
    setRoomToolsPipWidth(resizeOrigin.width + widthDelta);
  });
  const stopResizing = (event) => {
    if (!resizeOrigin || (event && event.pointerId !== resizeOrigin.pointerId)) return;
    const pointerId = resizeOrigin.pointerId;
    resizeOrigin = null;
    slot.classList.remove('is-resizing');
    if (resizeHandle.hasPointerCapture(pointerId)) resizeHandle.releasePointerCapture(pointerId);
    persistRoomToolsPipPosition();
  };
  resizeHandle.addEventListener('pointerup', stopResizing);
  resizeHandle.addEventListener('pointercancel', stopResizing);
  resizeHandle.addEventListener('lostpointercapture', stopResizing);
  resizeHandle.addEventListener('keydown', (event) => {
    if (!isDesktopRoomToolsPip() || state.roomToolsPipCollapsed) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const amount = event.shiftKey ? 80 : 24;
    setRoomToolsPipWidth(state.roomToolsPipWidth + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? amount : -amount));
    persistRoomToolsPipPosition();
  });

  dragHandle.addEventListener('keydown', (event) => {
    if (!isDesktopRoomToolsPip()) return;
    const distance = event.shiftKey ? 8 : 24;
    const offset = {
      ArrowLeft: [-distance, 0], ArrowRight: [distance, 0],
      ArrowUp: [0, -distance], ArrowDown: [0, distance]
    }[event.key];
    if (!offset) return;
    event.preventDefault();
    const rect = slot.getBoundingClientRect();
    setRoomToolsPipPosition(rect.left + offset[0], rect.top + offset[1]);
    persistRoomToolsPipPosition();
  });
  window.addEventListener('resize', () => {
    if (!isDesktopRoomToolsPip()) {
      slot.style.removeProperty('max-height');
      if (state.roomToolsPipCollapsed) setRoomToolsPipCollapsed(false);
    } else if (!slot.hidden && !state.roomToolsPipCollapsed) {
      if (roomToolsPipPreferences) restoreRoomToolsPipPosition(true);
      else {
        setRoomToolsPipWidth(state.roomToolsPipWidth);
        const rect = slot.getBoundingClientRect();
        setRoomToolsPipPosition(rect.left, rect.top);
      }
    }
  }, { passive: true });

  switcher.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-room-tool-tab]');
    if (tab) selectRoomTool(tab.dataset.roomToolTab);
  });
  $('#room-tools-launcher').addEventListener('click', (event) => {
    const button = event.target.closest('[data-room-tool-launch]');
    if (button) launchRoomTool(button.dataset.roomToolLaunch);
  });
  $('#room-tools-home-button').addEventListener('click', returnToRoomToolLauncher);
  $('#open-room-clips-from-tool').addEventListener('click', openRoomClipsDialog);
  switcher.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = Array.from(switcher.querySelectorAll('[data-room-tool-tab]'));
    const currentIndex = tabs.indexOf(document.activeElement);
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
      : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    const next = tabs[nextIndex];
    if (!next) return;
    event.preventDefault();
    next.focus();
    selectRoomTool(next.dataset.roomToolTab);
  });

  let touchStart = null;
  viewport.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1 || event.target.closest('button,a,input,textarea,select,.room-market-stock-list,.ladder-board-scroll')) {
      touchStart = null;
      return;
    }
    touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });
  viewport.addEventListener('touchend', (event) => {
    if (!touchStart || event.changedTouches.length !== 1) return;
    const deltaX = event.changedTouches[0].clientX - touchStart.x;
    const deltaY = event.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;
    switchRoomToolBySwipe(deltaX < 0 ? 1 : -1);
  }, { passive: true });
  viewport.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });
}

function renderMiniGame(errorMessage = '') {
  const game = state.miniGame;
  const setup = $('#mini-game-setup');
  const waiting = $('#mini-game-waiting');
  const active = $('#mini-game-active');
  const gameSlide = $('#room-tool-mini-game-slide');
  const start = $('#mini-game-start');
  const clear = $('#mini-game-clear');
  const error = $('#mini-game-error');
  const liveError = $('#mini-game-live-error');
  error.textContent = errorMessage;
  error.hidden = !errorMessage;
  const canManage = canManageMiniGame();
  setup.hidden = !!game || !canManage;
  waiting.hidden = !!game || canManage;
  active.hidden = !game;
  gameSlide.hidden = !game;
  const gameId = game && game.gameId || '';
  const gameStarted = !!gameId && gameId !== state.renderedMiniGameId;
  const gameFinished = !gameId && !!state.renderedMiniGameId && state.activeRoomTool === 'mini-game';
  if (gameStarted) {
    const preserveSavedDesktopFold = isDesktopRoomToolsPip() && roomToolsPipPreferences && roomToolsPipPreferences.collapsed;
    if (!preserveSavedDesktopFold) setRoomToolsPipCollapsed(false);
  }
  state.renderedMiniGameId = gameId;
  setMiniGameCollapsed(state.miniGameCollapsed);
  start.disabled = state.miniGameMutationPending;
  clear.hidden = !game || !canManage;
  clear.disabled = state.miniGameMutationPending;
  clear.textContent = game && game.finishClaim ? '결과 공유 다시 시도' : '종료하고 결과 공유';
  clear.title = game && game.finishClaim
    ? '결과 공유가 완료되지 않았어요. 같은 결과 공유를 다시 시도합니다.'
    : '사다리를 종료하고 전체 결과를 채팅방에 공유합니다';
  if (!game) {
    const board = $('#ladder-board');
    board.replaceChildren();
    delete board.dataset.renderKey;
    $('#mini-game-result').textContent = '스트리머가 참가자를 선택하면 경로와 결과가 표시됩니다.';
    liveError.hidden = true;
    if (gameFinished) state.activeRoomTool = '';
    renderRoomToolSwitcher();
    return;
  }

  const players = game.players.slice(0, 8);
  const outcomes = game.outcomes.slice(0, 8);
  const rungs = Array.from({ length: Math.min(game.rungs.length, 10) }, (_, index) => (
    Array.isArray(game.rungs[index]) ? game.rungs[index] : []
  ));
  if (players.length < 2 || players.length > 8 || outcomes.length !== players.length) {
    liveError.textContent = '사다리 데이터 형식이 올바르지 않습니다.';
    liveError.hidden = false;
    return;
  }
  const board = $('#ladder-board');
  const boardRenderKey = JSON.stringify([
    game.gameId, players, outcomes, rungs, state.miniGameSelectedLane,
    game.selectedAt || 0, game.selectedBy || '', canManage
  ]);
  if (board.dataset.renderKey === boardRenderKey) {
    board.querySelectorAll('.ladder-choice').forEach((choice) => {
      choice.disabled = state.miniGameMutationPending || !!game.finishClaim;
    });
    renderRoomToolSwitcher(gameStarted ? 'mini-game' : '');
    return;
  }
  board.replaceChildren();
  board.style.removeProperty('width');
  const laneCount = players.length;
  const top = document.createElement('div');
  top.className = 'ladder-choices';
  top.style.gridTemplateColumns = `repeat(${laneCount}, minmax(0, 1fr))`;
  players.forEach((name, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `ladder-choice${state.miniGameSelectedLane === index ? ' selected' : ''}`;
    button.textContent = name;
    button.title = canManage
      ? `${name} 참가자의 경로를 모든 참여자 화면에 표시합니다`
      : `스트리머가 선택하면 ${name} 참가자의 경로가 모든 참여자에게 표시됩니다`;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(state.miniGameSelectedLane === index));
    button.disabled = state.miniGameMutationPending || !!game.finishClaim;
    button.addEventListener('click', () => {
      if (!canManageMiniGame()) {
        showToast('스트리머가 참가자를 선택하면 모두에게 같은 경로가 표시돼요.');
        return;
      }
      updateMiniGame('select', index);
    });
    top.appendChild(button);
  });
  board.appendChild(top);

  const svgWidth = Math.max(320, players.length * 76 + 32);
  const svgHeight = 230;
  const left = 20;
  const right = svgWidth - 20;
  const topY = 16;
  const bottomY = 210;
  const rowCount = Math.max(1, rungs.length);
  const xForLane = (lane) => left + ((right - left) * lane) / (laneCount - 1);
  const yForRow = (row) => topY + ((bottomY - topY) * (row + 1)) / (rowCount + 1);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('ladder-svg');
  svg.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '참가자별 사다리 경로');
  const addLine = (x1, y1, x2, y2, className) => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', String(x1)); line.setAttribute('y1', String(y1));
    line.setAttribute('x2', String(x2)); line.setAttribute('y2', String(y2));
    line.setAttribute('class', className);
    svg.appendChild(line);
  };
  for (let lane = 0; lane < laneCount; lane += 1) addLine(xForLane(lane), topY, xForLane(lane), bottomY, 'ladder-rail');
  rungs.forEach((row, rowIndex) => row.forEach((edge) => {
    if (!Number.isInteger(edge) || edge < 0 || edge >= laneCount - 1) return;
    addLine(xForLane(edge), yForRow(rowIndex), xForLane(edge + 1), yForRow(rowIndex), 'ladder-rung');
  }));
  let destination = -1;
  if (state.miniGameSelectedLane >= 0 && state.miniGameSelectedLane < laneCount) {
    let lane = state.miniGameSelectedLane;
    const points = [[xForLane(lane), topY]];
    rungs.forEach((row, rowIndex) => {
      const edge = row.find((candidate) => candidate === lane || candidate + 1 === lane);
      points.push([xForLane(lane), yForRow(rowIndex)]);
      if (Number.isInteger(edge)) {
        lane = edge === lane ? lane + 1 : lane - 1;
        points.push([xForLane(lane), yForRow(rowIndex)]);
      }
    });
    destination = lane;
    points.push([xForLane(lane), bottomY]);
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    path.setAttribute('points', points.map((point) => point.join(',')).join(' '));
    const animationKey = `${game.gameId}:${state.miniGameSelectedLane}:${game.selectedAt || 0}:${game.selectedBy || ''}`;
    const alreadyAnimated = lastMiniGamePathAnimationKey === animationKey;
    path.setAttribute('class', `ladder-selected-path${alreadyAnimated ? ' is-already-drawn' : ''}`);
    if (!alreadyAnimated) lastMiniGamePathAnimationKey = animationKey;
    svg.appendChild(path);
    const pathLength = points.slice(1).reduce((length, point, index) => {
      const previous = points[index];
      return length + Math.hypot(point[0] - previous[0], point[1] - previous[1]);
    }, 0);
    path.style.setProperty('--ladder-path-length', String(pathLength));
  }
  board.appendChild(svg);

  const bottom = document.createElement('div');
  bottom.className = 'ladder-outcomes';
  bottom.style.gridTemplateColumns = `repeat(${laneCount}, minmax(0, 1fr))`;
  outcomes.forEach((outcome, index) => {
    const label = document.createElement('span');
    label.className = `ladder-outcome${destination === index ? ' selected' : ''}`;
    label.textContent = outcome;
    label.title = `사다리 ${index + 1}번 결과: ${outcome}`;
    bottom.appendChild(label);
  });
  board.appendChild(bottom);
  board.dataset.renderKey = boardRenderKey;
  $('#mini-game-result').textContent = destination >= 0
    ? `${players[state.miniGameSelectedLane]} → ${outcomes[destination]}`
    : '참가자를 선택하면 결과가 표시됩니다.';
  renderRoomToolSwitcher(gameStarted ? 'mini-game' : '');
}

function openMiniGameDialog() {
  if (!state.room) return;
  if (state.miniGame) {
    focusRoomTool('mini-game');
    return;
  }
  if (!canManageMiniGame()) {
    showToast('스트리머가 사다리 게임을 시작하면 채팅창에 표시돼요.');
    return;
  }
  setMiniGameCollapsed(false);
  $('#mini-game-error').hidden = true;
  renderMiniGame();
  openDialog('mini-game-dialog');
}

async function updateMiniGame(action, participantIndex = -1) {
  if (!state.room || !canManageMiniGame() || state.miniGameMutationPending) return;
  const button = action === 'start' ? $('#mini-game-start') : $('#mini-game-clear');
  const payload = { roomId: state.room.roomId, action };
  if (action === 'start') {
    const players = miniGameLines('#mini-game-players');
    const outcomes = miniGameLines('#mini-game-outcomes');
    if (players.length < 2 || players.length > 8 || outcomes.length !== players.length) {
      renderMiniGame('참가자와 결과를 각각 2~8개, 같은 개수로 입력해 주세요.');
      return;
    }
    if (players.some((value) => value.length > 24) || outcomes.some((value) => value.length > 24)) {
      renderMiniGame('각 이름은 24자 이하로 입력해 주세요.');
      return;
    }
    if (new Set(players.map((value) => value.toLocaleLowerCase('ko-KR'))).size !== players.length) {
      renderMiniGame('참가자 이름은 서로 다르게 입력해 주세요.');
      return;
    }
    payload.gameType = 'ladder'; payload.players = players; payload.outcomes = outcomes;
  } else if (action === 'select') {
    if (!state.miniGame || !Number.isInteger(participantIndex) || participantIndex < 0 || participantIndex >= state.miniGame.players.length) return;
    if (participantIndex === state.miniGameSelectedLane) return;
    payload.gameId = state.miniGame.gameId;
    payload.participantIndex = participantIndex;
  } else if (action === 'finish') {
    if (!state.miniGame) return;
    const confirmedRoomId = state.room.roomId;
    const confirmedGameId = state.miniGame.gameId;
    if (!(await api().confirmDialog('사다리를 종료하고 전체 결과를 채팅방 참여자에게 공유할까요?'))) return;
    if (!state.room || state.room.roomId !== confirmedRoomId || !state.miniGame || state.miniGame.gameId !== confirmedGameId || !canManageMiniGame()) return;
  } else return;

  state.miniGameMutationPending = true;
  if (button) button.disabled = true;
  $('#mini-game-error').hidden = true;
  $('#mini-game-live-error').hidden = true;
  renderMiniGame();
  try {
    const result = await call('messengerMiniGameUpdate', payload);
    if (result && Object.prototype.hasOwnProperty.call(result, 'miniGame')) {
      applyMiniGameState(result.miniGame);
      renderMiniGame();
    }
    if (result && result.stale) {
      const staleMessage = action === 'select'
        ? state.miniGame ? '사다리 상태가 바뀌어 경로를 표시하지 못했어요. 최신 상태에서 다시 선택해 주세요.' : '사다리 게임이 종료되어 참가자를 선택할 수 없어요.'
        : state.miniGame ? '사다리 종료를 확정하지 못했어요. 최신 상태를 확인한 뒤 다시 시도해 주세요.' : '이전 사다리 게임은 이미 종료되어 화면을 정리했어요.';
      showToast(staleMessage);
      return;
    }
    if (action === 'start') {
      focusRoomTool('mini-game');
      closeDialog('mini-game-dialog');
      showToast('사다리 게임을 채팅창에 시작했어요.');
    } else if (action === 'finish') showToast('사다리 결과를 채팅방에 공유했어요.');
  } catch (error) {
    let staleGame = false;
    if ((action === 'start' || payload.gameId) && state.room && state.room.roomId === payload.roomId) {
      try {
        const serverState = await call('messengerMiniGameUpdate', { roomId: payload.roomId, action: 'sync' });
        if (!state.room || state.room.roomId !== payload.roomId) return;
        const latest = applyMiniGameState(serverState && serverState.miniGame);
        if (action === 'start' && latest) {
          renderMiniGame();
          focusRoomTool('mini-game');
          closeDialog('mini-game-dialog');
          showToast('이미 진행 중인 사다리 게임을 화면에 표시했어요.');
          return;
        }
        staleGame = !latest || latest.gameId !== payload.gameId;
        if (action !== 'start' && staleGame) {
          $('#mini-game-live-error').hidden = true;
          renderMiniGame();
          showToast(latest ? '사다리 상태가 바뀌어 최신 게임으로 화면을 갱신했어요.' : '이전 사다리 게임은 이미 종료되어 화면을 정리했어요.');
        }
      } catch (refreshError) {
        console.warn('사다리 상태를 다시 확인하지 못했습니다.', refreshError);
      }
    }
    if (staleGame) return;
    const errorTarget = action === 'start' ? $('#mini-game-error') : $('#mini-game-live-error');
    errorTarget.textContent = error.message || '미니게임 요청을 처리하지 못했습니다.';
    errorTarget.hidden = false;
  } finally {
    state.miniGameMutationPending = false;
    renderMiniGame();
  }
}

function setRoomMarketCollapsed(collapsed) {
  const panel = $('#room-market-panel');
  $('#room-tool-market-slide').classList.toggle('is-compact', collapsed);
  const content = $('#room-market-content');
  const toggle = $('#toggle-room-market');
  const label = collapsed ? '주식시장 펼치기' : '주식시장 접기';
  content.hidden = collapsed;
  panel.classList.toggle('is-collapsed', collapsed);
  toggle.setAttribute('aria-expanded', String(!collapsed));
  toggle.setAttribute('aria-label', label);
  toggle.title = label;
  toggle.querySelector('[aria-hidden="true"]').textContent = collapsed ? '⌄' : '⌃';
}

function normalizeRoomMarketStockName(value) {
  return String(value || '').normalize('NFC').trim().toLocaleLowerCase('ko-KR');
}

function isRoomStreamerMarketStockName(stockName, streamerName = state.room?.streamerNickname) {
  const stock = normalizeRoomMarketStockName(stockName);
  const streamer = normalizeRoomMarketStockName(streamerName);
  if (!stock || !streamer) return false;
  if (stock === streamer) return true;
  const crewPrefixedName = stock.match(/^\[crew\]\s*(.+)$/);
  return !!crewPrefixedName && normalizeRoomMarketStockName(crewPrefixedName[1]) === streamer;
}

function selectRoomStreamerMarketEntries(entries, getName) {
  const matches = entries.filter((entry) => isRoomStreamerMarketStockName(getName(entry)));
  const exact = matches.filter((entry) => normalizeRoomMarketStockName(getName(entry)) === normalizeRoomMarketStockName(state.room?.streamerNickname));
  return exact.length ? exact : matches;
}

function getRoomStreamerMarketStockEntries() {
  return selectRoomStreamerMarketEntries(
    Object.entries(state.roomMarketStocks || {}),
    ([stockId, saved]) => state.roomMarketQuotes[stockId]?.name || saved?.name || stockId,
  ).filter(([stockId]) => !state.roomMarketInvalidStockIds.has(stockId));
}

function subscribeRoomMarket(ghostStocks = null) {
  const panel = $('#room-market-panel');
  const marketSlide = $('#room-tool-market-slide');
  const roomId = state.room && state.room.roomId;
  setRoomMarketCollapsed(false);
  panel.hidden = !roomId;
  marketSlide.hidden = panel.hidden;
  renderRoomToolSwitcher();
  if (panel.hidden) return;
  state.roomMarketStocks = {};
  state.roomMarketQuotes = {};
  state.roomMarketPriceHistory = {};
  state.roomMarketInvalidStockIds = new Set();
  state.roomMarketSparklineSeeded = new Set();
  state.roomMarketStockCatalog = [];
  state.roomMarketSelectedStockId = '';
  $('#room-market-trade-view').hidden = true;
  $('#room-market-stock-list').innerHTML = '<p class="room-market-empty">공유 종목을 불러오는 중…</p>';
  const { db, ref, onValue } = api();
  // 고스트 모드는 DB를 구독하지 않고 서버가 넘긴 한 번의 상태로 그린다.
  const listen = ghostStocks ? (_ref, cb) => { cb({ val: () => ghostStocks }); return () => {}; } : onValue;
  state.unsubscribers.push(listen(ghostStocks ? null : ref(db, `streamerMessenger/roomMarkets/${roomId}/stocks`), (snapshot) => {
    if (!state.room || state.room.roomId !== roomId) return;
    state.roomMarketStocks = snapshot.val() || {};
    state.roomMarketInvalidStockIds = new Set();
    syncRoomMarketQuoteListeners();
    const entries = getRoomStreamerMarketStockEntries();
    if (!entries.some(([stockId]) => stockId === state.roomMarketSelectedStockId)) {
      state.roomMarketSelectedStockId = '';
      $('#room-market-trade-view').hidden = true;
    }
    if (!state.roomMarketSelectedStockId && entries.length) openRoomMarketTrade(entries[0][0]);
    else renderRoomMarketStocks();
    if ($('#room-market-add-dialog').open) renderRoomMarketSearchResults();
  }, (error) => {
    console.warn('채팅방 공유 종목을 구독하지 못했습니다.', error);
    $('#room-market-stock-list').innerHTML = '<p class="room-market-empty">공유 종목을 불러오지 못했습니다.</p>';
  }));
}

function syncRoomMarketQuoteListeners() {
  const { marketDb, ref, onValue } = api();
  const roomId = state.room && state.room.roomId;
  const stockIds = new Set(getRoomStreamerMarketStockEntries().map(([stockId]) => stockId));
  for (const [stockId, unsubscribe] of state.roomMarketQuoteUnsubscribers) {
    if (stockIds.has(stockId)) continue;
    unsubscribe();
    state.roomMarketQuoteUnsubscribers.delete(stockId);
    delete state.roomMarketQuotes[stockId];
    delete state.roomMarketPriceHistory[stockId];
    state.roomMarketSparklineSeeded.delete(stockId);
  }
  for (const stockId of stockIds) {
    if (state.roomMarketQuoteUnsubscribers.has(stockId)) continue;
    const unsubscribe = onValue(ref(marketDb, `stocksPublic/${stockId}`), (snapshot) => {
      if (!state.room || state.room.roomId !== roomId) return;
      state.roomMarketQuotes[stockId] = snapshot.val() || null;
      if (state.roomMarketQuotes[stockId] && !isRoomStreamerMarketStockName(state.roomMarketQuotes[stockId].name)) {
        state.roomMarketInvalidStockIds.add(stockId);
        if (state.roomMarketSelectedStockId === stockId) {
          state.roomMarketSelectedStockId = '';
          $('#room-market-trade-view').hidden = true;
        }
        syncRoomMarketQuoteListeners();
      }
      recordRoomMarketPriceTick(stockId, state.roomMarketQuotes[stockId]?.price);
      renderRoomMarketStocks();
      if (state.roomMarketSelectedStockId === stockId && !$('#room-market-trade-view').hidden) {
        renderRoomMarketQuote(stockId);
        renderRoomMarketChart(stockId);
      }
      if (!state.roomMarketSelectedStockId && getRoomStreamerMarketStockEntries().length) {
        openRoomMarketTrade(getRoomStreamerMarketStockEntries()[0][0]);
      }
    }, (error) => console.warn('채팅방 종목 현재가를 구독하지 못했습니다.', error));
    state.roomMarketQuoteUnsubscribers.set(stockId, unsubscribe);
    state.unsubscribers.push(unsubscribe);
    seedRoomMarketSparkline(stockId);
  }
}

const ROOM_MARKET_PRICE_HISTORY_MAX = 20;

// 데이터 절감(2026-12-20): 주식시장 공개 종목·미니차트는 정적 파일(1분마다 갱신)에서 읽는다.
// 같은 30초 안의 요청은 CDN 사본을 함께 쓰고, 이 탭에서는 1분 동안 다시 받지 않는다.
const STOCK_STATIC_URL = 'https://storage.googleapis.com/soop-stock-market-fanpage-public/stock-market/v1/stocks.json';
let stockStaticCache = { at: 0, promise: null };
// 종목 하나의 미니차트(수백 바이트). 파일이 없으면(404) 미니차트가 없는 종목이라 빈 배열, 받지 못하면 undefined.
function loadStockSparkFile(stockId) {
  const url = `https://storage.googleapis.com/soop-stock-market-fanpage-public/stock-market/v1/spark/${encodeURIComponent(stockId)}.json?m=${Math.floor(Date.now() / 30000)}`;
  return fetch(url)
    .then((response) => (response.status === 404 ? { sp: [] } : response.ok ? response.json() : null))
    .then((data) => (data && Array.isArray(data.sp) ? data.sp : undefined))
    .catch(() => undefined);
}
function loadStockStatic() {
  const now = Date.now();
  if (stockStaticCache.promise && now - stockStaticCache.at < 60000) return stockStaticCache.promise;
  const promise = fetch(`${STOCK_STATIC_URL}?m=${Math.floor(now / 30000)}`)
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (data && data.stocks) || null)
    .catch(() => null);
  stockStaticCache = { at: now, promise };
  return promise;
}

function recordRoomMarketPriceTick(stockId, rawPrice) {
  const price = Number(rawPrice);
  if (!Number.isFinite(price) || price <= 0) return;
  const history = state.roomMarketPriceHistory[stockId] || (state.roomMarketPriceHistory[stockId] = []);
  if (history[history.length - 1] !== price) {
    history.push(price);
    if (history.length > ROOM_MARKET_PRICE_HISTORY_MAX) history.shift();
  }
}

async function seedRoomMarketSparkline(stockId) {
  if (state.roomMarketSparklineSeeded.has(stockId)) return;
  state.roomMarketSparklineSeeded.add(stockId);
  const roomId = state.room?.roomId;
  const { marketDb, ref, get } = api();
  try {
    const staticSparkline = await loadStockSparkFile(stockId);
    const savedRaw = staticSparkline !== undefined
      ? staticSparkline
      : (await get(ref(marketDb, `sparklines/${stockId}`))).val(); // 정적 파일을 못 받았을 때만 RTDB
    if (!state.room || state.room.roomId !== roomId || !getRoomStreamerMarketStockEntries().some(([id]) => id === stockId)) return;
    const savedHistory = (Array.isArray(savedRaw) ? savedRaw : [])
      .map(Number).filter((price) => Number.isFinite(price) && price > 0)
      .slice(-ROOM_MARKET_PRICE_HISTORY_MAX);
    const liveHistory = state.roomMarketPriceHistory[stockId] || [];
    if (!savedHistory.length || liveHistory.length >= 2) return;
    const history = savedHistory.slice();
    const latestLivePrice = Number(state.roomMarketQuotes[stockId]?.price || liveHistory[liveHistory.length - 1]);
    if (Number.isFinite(latestLivePrice) && latestLivePrice > 0 && history[history.length - 1] !== latestLivePrice) {
      history.push(latestLivePrice);
    }
    state.roomMarketPriceHistory[stockId] = history.slice(-ROOM_MARKET_PRICE_HISTORY_MAX);
    renderRoomMarketStocks();
    if (state.roomMarketSelectedStockId === stockId && !$('#room-market-trade-view').hidden) renderRoomMarketChart(stockId);
  } catch (error) {
    console.warn('채팅방 종목 가격 이력을 불러오지 못했습니다.', error);
  }
}

function getRoomMarketChangePercent(stockId) {
  const history = state.roomMarketPriceHistory[stockId] || [];
  if (history.length < 2 || !history[0]) return '0.00';
  return (((history[history.length - 1] - history[0]) / history[0]) * 100).toFixed(2);
}

function getRoomMarketPricePoints(stockId) {
  const history = state.roomMarketPriceHistory[stockId] || [];
  const quotePrice = Number(state.roomMarketQuotes[stockId]?.price);
  return history.length >= 2
    ? history.slice(-ROOM_MARKET_PRICE_HISTORY_MAX)
    : (Number.isFinite(quotePrice) && quotePrice > 0 ? [quotePrice, quotePrice] : []);
}

function createRoomMarketSparkline(stockId, isUp) {
  const points = getRoomMarketPricePoints(stockId);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `room-market-sparkline${isUp ? ' up' : ' down'}`);
  svg.setAttribute('viewBox', '0 0 80 28');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${isUp ? '상승' : '하락'} 가격 흐름`);
  if (points.length < 2) return svg;
  const min = Math.min(...points);
  const range = Math.max(...points) - min || 1;
  const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  polyline.setAttribute('points', points.map((price, index) => `${(index / (points.length - 1)) * 80},${26 - ((price - min) / range) * 24}`).join(' '));
  svg.appendChild(polyline);
  return svg;
}

function renderRoomMarketStocks() {
  const host = $('#room-market-stock-list');
  host.replaceChildren();
  const entries = getRoomStreamerMarketStockEntries();
  const addButton = $('#add-room-stock');
  addButton.disabled = entries.length > 0;
  addButton.textContent = entries.length > 0 ? '종목 연결 완료' : '＋ 스트리머 종목 연결';
  addButton.title = entries.length > 0 ? '이 채팅방 스트리머 종목이 연결되어 있습니다' : '이 채팅방 스트리머의 종목만 연결합니다';
  if (!entries.length) {
    const empty = document.createElement('div'); empty.className = 'room-market-empty room-market-empty-stock';
    const icon = document.createElement('span'); icon.className = 'room-market-empty-icon'; icon.textContent = '↗'; icon.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span'); copy.className = 'room-market-empty-copy';
    const title = document.createElement('strong'); title.textContent = '스트리머 종목을 연결해 주세요';
    const description = document.createElement('small'); description.textContent = `${state.room?.streamerNickname || '이 채팅방 스트리머'} 이름과 같은 종목만 연결할 수 있어요.`;
    copy.append(title, description); empty.append(icon, copy); host.appendChild(empty); return;
  }
  entries.sort((a, b) => String(a[1]?.name || '').localeCompare(String(b[1]?.name || ''), 'ko'));
  for (const [stockId, saved] of entries) {
    const quote = state.roomMarketQuotes[stockId] || {};
    const name = quote.name || saved.name || stockId;
    const wrap = document.createElement('div'); wrap.className = `room-market-stock-wrap${state.isOwner ? ' is-removable' : ''}`;
    const open = document.createElement('button'); open.type = 'button'; open.className = `room-market-stock-card${state.roomMarketSelectedStockId === stockId ? ' is-selected' : ''}`; open.title = `${name} 종목의 차트와 거래 정보를 표시합니다`; open.setAttribute('aria-label', open.title); open.setAttribute('aria-pressed', String(state.roomMarketSelectedStockId === stockId));
    const title = document.createElement('strong'); title.textContent = name;
    const price = document.createElement('small'); price.textContent = Number.isFinite(Number(quote.price)) ? `${Number(quote.price).toLocaleString('ko-KR')}원` : '현재가 불러오는 중';
    const changeValue = Number(getRoomMarketChangePercent(stockId));
    const isUp = changeValue >= 0;
    const change = document.createElement('span'); change.className = `room-market-stock-change ${isUp ? 'up' : 'down'}`;
    change.textContent = `${isUp ? '+' : ''}${changeValue.toFixed(2)}%`;
    const metrics = document.createElement('div'); metrics.className = 'room-market-stock-metrics'; metrics.append(price, change);
    open.append(title, metrics, createRoomMarketSparkline(stockId, isUp)); open.addEventListener('click', () => openRoomMarketTrade(stockId));
    wrap.appendChild(open);
    if (state.isOwner) {
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'room-market-remove'; remove.textContent = '×'; remove.title = `${name} 스트리머 종목 연결 해제`; remove.setAttribute('aria-label', `${name} 스트리머 종목 연결 해제`);
      remove.addEventListener('click', async () => {
        remove.disabled = true;
        try { await call('messengerRoomMarketUpdate', { roomId: state.room.roomId, stockId, action: 'remove' }); }
        catch (error) { showError(error, '공유 종목을 제거하지 못했습니다.'); remove.disabled = false; }
      });
      wrap.appendChild(remove);
    }
    host.appendChild(wrap);
  }
}

async function openRoomMarketAddDialog() {
  if (!state.room) return;
  const roomId = state.room.roomId;
  $('#room-market-search').value = '';
  $('#room-market-add-status').hidden = true;
  $('#room-market-search-results').innerHTML = '<p class="room-market-empty">스트리머 종목을 찾는 중…</p>';
  openDialog('room-market-add-dialog');
  if (!state.roomMarketStockCatalog.length) {
    try {
      const staticStocks = await loadStockStatic();
      if (!state.room || state.room.roomId !== roomId) return;
      if (staticStocks) {
        // 정적 파일 한 번으로 이름 찾기와 현재가를 함께 얻는다(streamerNames 전체·종목별 RTDB 읽기 없음).
        const matches = selectRoomStreamerMarketEntries(
          Object.entries(staticStocks).map(([id, stock]) => ({ ...(stock || {}), id, name: String(stock?.name || '') })),
          (entry) => entry.name,
        );
        state.roomMarketStockCatalog = matches
          .map(({ sp, ...stock }) => stock)
          .filter((stock) => stock.name && Number.isFinite(Number(stock.price)) && isRoomStreamerMarketStockName(stock.name));
      } else {
        const { marketDb, ref, get } = api();
        const snapshot = await get(ref(sharedDb, 'streamerNames'));
        if (!state.room || state.room.roomId !== roomId) return;
        const matches = selectRoomStreamerMarketEntries(
          Object.entries(snapshot.val() || {}).map(([id, name]) => ({ id, name: String(name || '') })),
          (entry) => entry.name,
        );
        const stockSnapshots = await Promise.all(matches.map((entry) => get(ref(marketDb, `stocksPublic/${entry.id}`))));
        if (!state.room || state.room.roomId !== roomId) return;
        state.roomMarketStockCatalog = stockSnapshots.map((stockSnapshot, index) => ({ ...(stockSnapshot.val() || {}), id: matches[index].id }))
          .filter((stock) => stock.name && Number.isFinite(Number(stock.price)) && isRoomStreamerMarketStockName(stock.name));
      }
    } catch (error) {
      $('#room-market-search-results').innerHTML = '<p class="room-market-empty">종목 목록을 불러오지 못했습니다.</p>';
      return;
    }
  }
  renderRoomMarketSearchResults();
}

function renderRoomMarketSearchResults() {
  const host = $('#room-market-search-results'); host.replaceChildren();
  const queryText = $('#room-market-search').value.trim().toLocaleLowerCase();
  const existing = new Set(Object.keys(state.roomMarketStocks || {}));
  const entries = selectRoomStreamerMarketEntries(state.roomMarketStockCatalog, (stock) => stock.name)
    .filter((stock) => !queryText || `${stock.name} ${stock.id}`.toLocaleLowerCase().includes(queryText))
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko')).slice(0, 30);
  if (!entries.length) {
    const empty = document.createElement('p'); empty.className = 'room-market-empty';
    empty.textContent = queryText ? '검색 결과가 없습니다.' : `${state.room?.streamerNickname || '이 채팅방 스트리머'}와 이름이 일치하는 종목을 찾지 못했습니다.`;
    host.appendChild(empty); return;
  }
  for (const stock of entries) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'room-market-search-item';
    button.title = `${stock.name} 종목만 이 채팅방에 연결합니다`;
    const identity = document.createElement('span'); const name = document.createElement('strong'); name.textContent = stock.name;
    const id = document.createElement('small'); id.textContent = stock.id; identity.append(name, id);
    const action = document.createElement('span'); action.className = 'price'; action.textContent = existing.has(stock.id) ? '연결됨' : `${Number(stock.price).toLocaleString('ko-KR')}원 · 연결`;
    button.append(identity, action); button.disabled = existing.has(stock.id) || getRoomStreamerMarketStockEntries().length > 0;
    button.addEventListener('click', async () => {
      button.disabled = true; action.textContent = '공유 중…';
      try {
        await call('messengerRoomMarketUpdate', { roomId: state.room.roomId, stockId: stock.id, action: 'add' });
        action.textContent = '연결 완료';
        closeDialog('room-market-add-dialog');
        showToast(`${stock.name} 종목을 채팅방 주식시장에 연결했어요.`);
      } catch (error) {
        action.textContent = error.message || '공유 실패'; button.disabled = false;
        $('#room-market-add-status').hidden = false; $('#room-market-add-status').textContent = error.message || '종목을 공유하지 못했습니다.';
      }
    });
    host.appendChild(button);
  }
}

async function openRoomMarketTrade(stockId) {
  if (!state.room || !getRoomStreamerMarketStockEntries().some(([id]) => id === stockId)) return;
  state.roomMarketSelectedStockId = stockId;
  $('#room-market-trade-view').hidden = false;
  $('#room-market-qty').value = '1';
  $('#room-market-trade-status').hidden = true;
  $('#room-market-trade-title').textContent = state.roomMarketQuotes[stockId]?.name || state.roomMarketStocks[stockId].name || stockId;
  renderRoomMarketQuote(stockId);
  renderRoomMarketChart(stockId);
  $('#room-market-personal-cash').textContent = '불러오는 중…'; $('#room-market-personal-qty').textContent = '불러오는 중…';
  renderRoomMarketStocks();
  await Promise.all([seedRoomMarketSparkline(stockId), loadRoomMarketPersonalPosition(stockId)]);
}

async function loadRoomMarketPersonalPosition(stockId) {
  const uid = state.session && state.session.uid;
  if (!uid) return;
  try {
    const { sharedDb, marketDb, marketAccountPath, ref, get } = api();
    const [cashSnap, positionSnap] = await Promise.all([
      get(ref(sharedDb, `users/${uid}/cash`)),
      get(ref(marketDb, `${marketAccountPath(uid)}/stocks/${stockId}`)),
    ]);
    if (state.roomMarketSelectedStockId !== stockId || $('#room-market-trade-view').hidden) return;
    $('#room-market-personal-cash').textContent = `${Number(cashSnap.val() || 0).toLocaleString('ko-KR')}원`;
    $('#room-market-personal-qty').textContent = `${Number(positionSnap.val()?.qty || 0).toLocaleString('ko-KR')}주`;
  } catch (_) {
    $('#room-market-personal-cash').textContent = '확인 불가'; $('#room-market-personal-qty').textContent = '확인 불가';
  }
}

function renderRoomMarketQuote(stockId) {
  const stock = state.roomMarketQuotes[stockId];
  if (!stock) {
    $('#room-market-live-price').textContent = '—';
    $('#room-market-live-change').textContent = '현재가 정보 없음';
    $('#room-market-live-change').classList.remove('up', 'down');
    return;
  }
  $('#room-market-trade-title').textContent = stock.name || state.roomMarketStocks[stockId]?.name || stockId;
  $('#room-market-live-price').textContent = Number(stock.price || 0).toLocaleString('ko-KR') + '원';
  const changeValue = Number(getRoomMarketChangePercent(stockId));
  const change = $('#room-market-live-change');
  change.textContent = `${changeValue >= 0 ? '+' : ''}${changeValue.toFixed(2)}%`;
  change.classList.toggle('up', changeValue >= 0);
  change.classList.toggle('down', changeValue < 0);
}

function renderRoomMarketChart(stockId) {
  const host = $('#room-market-chart');
  if (state.roomMarketSelectedStockId !== stockId || !host) return;
  const values = getRoomMarketPricePoints(stockId);
  if (!values.length) { host.textContent = '아직 표시할 주가 기록이 없습니다.'; return; }
  const points = values.slice(-ROOM_MARKET_PRICE_HISTORY_MAX); const width = 600; const height = 150; const padding = 14;
  const min = Math.min(...points); const max = Math.max(...points); const span = Math.max(max - min, Math.abs(max) * 0.002, 1);
  const coords = points.map((value, index) => `${padding + index * (width - padding * 2) / Math.max(points.length - 1, 1)},${height - padding - (value - min) / span * (height - padding * 2)}`);
  const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', `0 0 ${width} ${height}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', `최근 가격 흐름, 최대 ${ROOM_MARKET_PRICE_HISTORY_MAX}개 누적`);
  for (let i = 1; i <= 3; i += 1) { const line = document.createElementNS(ns, 'line'); const y = padding + i * (height - padding * 2) / 4; line.setAttribute('x1', String(padding)); line.setAttribute('x2', String(width - padding)); line.setAttribute('y1', String(y)); line.setAttribute('y2', String(y)); line.setAttribute('stroke', '#e8edf7'); line.setAttribute('stroke-width', '1'); svg.appendChild(line); }
  const path = document.createElementNS(ns, 'polyline'); path.setAttribute('points', coords.join(' ')); path.setAttribute('fill', 'none'); path.setAttribute('stroke', points[points.length - 1] >= points[0] ? '#5878ed' : '#d86c76'); path.setAttribute('stroke-width', '3'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round'); svg.appendChild(path);
  host.replaceChildren(svg);
}

async function executeRoomMarketTrade(type) {
  if (!state.room || !state.roomMarketSelectedStockId || $('#room-market-trade-view').hidden || state.roomMarketTrading) return;
  const qty = Number($('#room-market-qty').value);
  if (!Number.isInteger(qty) || qty < 1 || qty > 10) { $('#room-market-trade-status').hidden = false; $('#room-market-trade-status').textContent = '수량은 1주부터 10주까지 입력해 주세요.'; return; }
  state.roomMarketTrading = true;
  const buttons = [$('#room-market-buy'), $('#room-market-sell')]; buttons.forEach((button) => { button.disabled = true; });
  $('#room-market-trade-status').hidden = false; $('#room-market-trade-status').textContent = '거래를 처리하고 있습니다…';
  const stockId = state.roomMarketSelectedStockId; const roomId = state.room.roomId;
  try {
    const result = await call('trade', { stockId, type, qty, messengerRoomId: roomId });
    call('triggerBotReaction', { stockId, type }).catch(() => {});
    $('#room-market-trade-status').textContent = `${type === 'buy' ? '매수' : '매도'} 체결 · ${qty}주 · 체결가 ${Number(result.price || 0).toLocaleString('ko-KR')}원`;
    $('#room-market-personal-cash').textContent = `${Number(result.cash || 0).toLocaleString('ko-KR')}원`;
    $('#room-market-personal-qty').textContent = `${Number(result.position?.qty || 0).toLocaleString('ko-KR')}주`;
    state.roomMarketLastTradeAt = Date.now();
    setTimeout(() => { state.roomMarketTrading = false; buttons.forEach((button) => { button.disabled = false; }); }, 1100);
  } catch (error) {
    $('#room-market-trade-status').textContent = error.message || '거래를 처리하지 못했습니다.';
    state.roomMarketTrading = false; buttons.forEach((button) => { button.disabled = false; });
  }
}

function combineMessages(...groups) {
  const byId = new Map();
  for (const group of groups) for (const message of group || []) if (message && message.id) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0) || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
}

function discardAcknowledgedOptimisticMessages(liveMessages) {
  const liveIds = new Set((liveMessages || []).map((message) => message.id));
  state.optimisticMessages = state.optimisticMessages.filter((message) => !liveIds.has(message.id));
}

async function loadOlderMessages() {
  if (!state.room || state.loadingOlderMessages || !state.hasOlderMessages) return;
  const roomId = state.room.roomId;
  const owner = state.isOwner;
  const uid = state.session.uid;
  if (owner ? !state.timelineLoaded.owner : !(state.timelineLoaded.private && state.timelineLoaded.broadcast)) return;
  const { db, ref, get, query, orderByChild, endBefore, limitToLast } = api();
  const pageLimit = MESSAGE_PAGE_SIZE + 1;
  state.loadingOlderMessages = true;
  renderTimeline({ preservePosition: true });
  try {
    if (owner) {
      let rtdbHasMore = false;
      let rtdbPageCount = 0;
      if (!state.olderMessagesExhausted) {
        const cursor = combineMessages(state.olderMessages, state.liveMessages)[0] || null;
        if (cursor) {
          const path = `streamerMessenger/chat/${roomId}/streamerTimeline`;
          const snapshot = await get(query(ref(db, path), orderByChild('createdAt'), endBefore(cursor.createdAt, cursor.id), limitToLast(pageLimit)));
          if (!state.room || state.room.roomId !== roomId || state.isOwner !== owner) return;
          const page = combineMessages(Object.values(snapshot.val() || {}));
          rtdbHasMore = page.length > MESSAGE_PAGE_SIZE;
          const rtdbPage = page.slice(-MESSAGE_PAGE_SIZE);
          rtdbPageCount = rtdbPage.length;
          state.olderMessages = combineMessages(state.olderMessages, rtdbPage);
        }
        state.olderMessagesExhausted = !rtdbHasMore;
      }
      const archiveLimit = MESSAGE_PAGE_SIZE - rtdbPageCount;
      if (!rtdbHasMore && archiveLimit > 0 && state.archivedMessageMore.owner !== false) {
        const cursor = combineMessages(state.olderMessages, state.liveMessages)[0] || null;
        const result = await call('messengerLoadArchivedMessages', {
          roomId,
          cursors: { owner: cursor ? { id: cursor.id, createdAt: cursor.createdAt } : null },
          limits: { owner: archiveLimit },
        });
        if (!state.room || state.room.roomId !== roomId || state.isOwner !== owner) return;
        const archivePage = result.pages && result.pages.owner || { messages: [], hasMore: false };
        state.olderMessages = combineMessages(state.olderMessages, archivePage.messages || []);
        state.archivedMessageMore.owner = archivePage.hasMore === true;
      }
      state.hasOlderMessages = rtdbHasMore || state.archivedMessageMore.owner !== false;
      state.messages = combineMessages(state.olderMessages, state.liveMessages, state.optimisticMessages);
    } else {
      const streams = [
        { path: `streamerMessenger/chat/${roomId}/private/${uid}`, olderKey: 'olderPrivateMessages', live: state.privateMessages || [], exhaustedKey: 'olderPrivateMessagesExhausted', key: 'private' },
        { path: `streamerMessenger/chat/${roomId}/broadcast`, olderKey: 'olderBroadcastMessages', live: state.broadcastMessages || [], exhaustedKey: 'olderBroadcastMessagesExhausted', key: 'broadcast' },
      ];
      const pages = await Promise.all(streams.map(async (stream) => {
        const older = state[stream.olderKey] || [];
        if (state[stream.exhaustedKey]) return { key: stream.key, page: [], rtdbHasMore: false };
        const cursor = combineMessages(older, stream.live)[0] || null;
        if (!cursor) return { key: stream.key, page: [], rtdbHasMore: false };
        const snapshot = await get(query(ref(db, stream.path), orderByChild('createdAt'), endBefore(cursor.createdAt, cursor.id), limitToLast(pageLimit)));
        const values = combineMessages(Object.values(snapshot.val() || {}));
        return { key: stream.key, page: values.slice(-MESSAGE_PAGE_SIZE), rtdbHasMore: values.length > MESSAGE_PAGE_SIZE };
      }));
      if (!state.room || state.room.roomId !== roomId || state.isOwner !== owner || state.session.uid !== uid) return;
      const archiveCursors = {};
      const archiveLimits = {};
      const rtdbHasMoreByStream = {};
      for (const result of pages) {
        const stream = streams.find((item) => item.key === result.key);
        state[stream.olderKey] = combineMessages(state[stream.olderKey], result.page);
        state[stream.exhaustedKey] = !result.rtdbHasMore;
        rtdbHasMoreByStream[result.key] = result.rtdbHasMore;
        const archiveLimit = MESSAGE_PAGE_SIZE - result.page.length;
        if (!result.rtdbHasMore && archiveLimit > 0 && state.archivedMessageMore[result.key] !== false) {
          const cursor = combineMessages(state[stream.olderKey], stream.live)[0] || null;
          archiveCursors[result.key] = cursor ? { id: cursor.id, createdAt: cursor.createdAt } : null;
          archiveLimits[result.key] = archiveLimit;
        }
      }
      if (Object.keys(archiveCursors).length) {
        const result = await call('messengerLoadArchivedMessages', { roomId, cursors: archiveCursors, limits: archiveLimits });
        if (!state.room || state.room.roomId !== roomId || state.isOwner !== owner || state.session.uid !== uid) return;
        for (const key of Object.keys(archiveCursors)) {
          const stream = streams.find((item) => item.key === key);
          const archivePage = result.pages && result.pages[key] || { messages: [], hasMore: false };
          state[stream.olderKey] = combineMessages(state[stream.olderKey], archivePage.messages || []);
          state.archivedMessageMore[key] = archivePage.hasMore === true;
        }
      }
      state.hasOlderPrivateMessages = rtdbHasMoreByStream.private === true || state.archivedMessageMore.private !== false;
      state.hasOlderBroadcastMessages = rtdbHasMoreByStream.broadcast === true || state.archivedMessageMore.broadcast !== false;
      state.hasOlderMessages = state.hasOlderPrivateMessages || state.hasOlderBroadcastMessages;
      state.messages = combineMessages(state.olderPrivateMessages, state.olderBroadcastMessages, state.privateMessages, state.broadcastMessages, state.optimisticMessages);
    }
  } catch (error) {
    if (state.room && state.room.roomId === roomId) {
      console.error('이전 대화를 불러오지 못했습니다.', error);
      showToast('이전 대화를 불러오지 못했어요. 다시 시도해 주세요.');
    }
  } finally {
    if (state.room && state.room.roomId === roomId && state.isOwner === owner) {
      state.loadingOlderMessages = false;
      renderTimeline({ preservePosition: true });
    }
  }
}

function trackNotifications(messages) {
  const fullyLoaded = state.isOwner ? state.timelineLoaded.owner : state.timelineLoaded.private && state.timelineLoaded.broadcast;
  if (!state.notificationsPrimed && fullyLoaded) {
    messages.forEach((m) => state.seenMessageIds.add(m.id));
    state.notificationsPrimed = true;
    return;
  }
  if (!state.notificationsPrimed) return;
  const unseenMessages = [];
  for (const message of messages) {
    if (!state.seenMessageIds.has(message.id)) {
      showNewMessageNotification(message);
      if (message.senderUid !== state.session.uid
        && (!state.isOwner || !state.selectedFanUid || !message.recipientUid || message.recipientUid === state.selectedFanUid || message.senderUid === state.selectedFanUid)) {
        unseenMessages.push(message);
      }
    }
    state.seenMessageIds.add(message.id);
  }
  const timeline = $('#timeline');
  if (unseenMessages.length && timeline && timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight >= 56) {
    unseenMessages.sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
    const newestMessage = unseenMessages[unseenMessages.length - 1];
    state.newMessagePreview = {
      count: (state.newMessagePreview?.count || 0) + unseenMessages.length,
      message: newestMessage,
    };
    renderNewMessagePreview();
  }
}

function renderNewMessagePreview() {
  const button = $('#new-message-preview');
  if (!button) return;
  const preview = state.newMessagePreview;
  button.hidden = !preview;
  if (!preview) return;
  const count = Math.max(1, Number(preview.count) || 1);
  const message = preview.message || {};
  const sender = message.senderName || (message.senderRole === 'streamer' ? '스트리머' : '새 메시지');
  let text = message.kind === 'image' ? '사진을 보냈어요'
    : message.kind === 'emote' ? `${state.emoteCatalog.find((sticker) => sticker.id === message.stickerId)?.label || '감정표현'} 스티커를 보냈어요`
      : message.kind === 'streamer-broadcast' ? `${message.broadcastStatus === 'live' ? '방송을 시작했어요' : '방송을 종료했어요'}${message.title ? ` · ${message.title}` : ''}`
      : String(message.text || '').replace(/\s+/g, ' ').trim();
  if (!text) text = message.kind === 'roomself' ? '비공개 이미지를 보냈어요' : '새 메시지가 도착했어요';
  if (text.length > 90) text = `${text.slice(0, 89)}…`;
  $('#new-message-preview-count').textContent = count > 1 ? `새 메시지 ${count}개` : '새 메시지';
  $('#new-message-preview-sender').textContent = sender;
  $('#new-message-preview-text').textContent = text;
  button.setAttribute('aria-label', `${count > 1 ? `새 메시지 ${count}개. ` : '새 메시지. '}${sender}: ${text}. 누르면 최신 대화로 이동합니다.`);
  scheduleMobileChatViewportSync();
}

function clearNewMessagePreview() {
  if (!state.newMessagePreview) return;
  state.newMessagePreview = null;
  renderNewMessagePreview();
}

async function getImageUrl(imageId, original = false) {
  if (state.imageUrls.has(imageId)) {
    const image = await state.imageUrls.get(imageId);
    return original ? image.originalUrl : image.previewUrl;
  }
  const promise = call('messengerGetGalleryImage', { roomId: state.room.roomId, imageId }).then((image) => ({
    previewUrl: image.thumbUrl || image.imageUrl || '', originalUrl: image.imageUrl || image.thumbUrl || '',
  })).catch(() => ({ previewUrl: '', originalUrl: '' }));
  state.imageUrls.set(imageId, promise);
  const image = await promise;
  return original ? image.originalUrl : image.previewUrl;
}

function openImageViewer(src, alt, loadOriginal = null) {
  if (!src) return;
  const dialog = $('#image-viewer-dialog');
  const image = $('#image-viewer-image');
  if (!dialog || !image) return;
  const token = ++imageViewerToken;
  image.src = src;
  image.alt = alt || '채팅 이미지 크게 보기';
  openDialog('image-viewer-dialog');
  if (loadOriginal) Promise.resolve().then(loadOriginal).then((originalUrl) => {
    if (originalUrl && dialog.open && token === imageViewerToken) image.src = originalUrl;
  }).catch(() => {});
}

function createZoomableMessageImage(alt, loadOriginal = null) {
  const button = document.createElement('button');
  button.className = 'message-image-open'; button.type = 'button'; button.title = '이미지를 클릭해 크게 보기';
  button.setAttribute('aria-label', `${alt} 크게 보기`);
  const image = document.createElement('img'); image.className = 'message-image'; image.alt = alt; image.loading = 'lazy'; image.src = '';
  button.addEventListener('click', () => openImageViewer(image.currentSrc || image.src, alt, loadOriginal ? () => loadOriginal() : null));
  button.appendChild(image);
  return { button, image };
}

async function getRoomselfImageUrl(message) {
  const imageId = message.roomselfImageId;
  if (state.roomselfUrls.has(imageId)) return state.roomselfUrls.get(imageId);
  const promise = call('messengerGetRoomselfImage', { roomId: state.room.roomId, imageId }).then((result) => {
    return roomselfDataUrl(result);
  }).catch(() => '');
  state.roomselfUrls.set(imageId, promise);
  return promise;
}

function roomselfDataUrl(result) {
  const binary = atob(result.data); const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: result.contentType }));
}

function renderPinnedMessage() {
  const host = $('#pinned-message-panel');
  const pointer = state.pinnedMessagePointer;
  if (!state.room || !pointer) { host.hidden = true; host.replaceChildren(); return; }
  host.hidden = false;
  host.replaceChildren();
  const actionable = state.isOwner;
  const card = document.createElement(actionable ? 'button' : 'article');
  card.className = `pinned-message-card${actionable ? ' actionable' : ''}`;
  if (actionable) {
    card.type = 'button';
    card.setAttribute('aria-label', state.pinActionPending ? '고정 메시지 처리 중' : '고정된 메시지를 눌러 채팅방 상단에서 내리기');
    card.title = state.pinActionPending ? '고정 메시지를 처리하고 있어요.' : '고정된 메시지를 눌러 채팅방 상단에서 내려요.';
    card.disabled = state.pinActionPending;
    card.addEventListener('click', () => setPinnedMessage(''));
  } else card.setAttribute('role', 'note');

  const badge = document.createElement('span'); badge.className = 'pinned-message-badge'; badge.textContent = '📢 공지';
  syncNoticeRead(pointer.messageId);
  const copy = document.createElement('span'); copy.className = 'pinned-message-copy';
  const sender = document.createElement('strong'); sender.className = 'pinned-message-sender';
  const details = state.pinnedMessageDetails;
  sender.textContent = details && details.senderName || (details && details.senderRole === 'fan' ? '팬' : '스트리머');
  const preview = document.createElement('span'); preview.className = 'pinned-message-preview';
  if (state.pinnedMessageLoading) preview.textContent = '고정 메시지를 불러오는 중…';
  else if (!details) preview.textContent = '고정 메시지를 불러올 수 없습니다.';
  else if (details.kind === 'image') preview.textContent = '갤러리 이미지';
  else preview.textContent = details.text || '메시지 내용이 없습니다.';
  copy.append(sender, preview);
  card.append(badge, copy);
  if (state.isOwner && state.noticeReadState && state.noticeReadState.noticeId === pointer.messageId) {
    const reads = document.createElement('span'); reads.className = 'pinned-message-reads';
    reads.textContent = `읽은 팬 ${state.noticeReadState.readCount}명`;
    reads.title = '이 공지를 본 팬 수예요(누가 읽었는지는 남기지 않아요)';
    card.appendChild(reads);
  }
  if (details && details.kind === 'image' && details.galleryImageId) {
    const image = document.createElement('img'); image.className = 'pinned-message-image'; image.alt = '고정된 갤러리 이미지'; image.loading = 'lazy';
    getImageUrl(details.galleryImageId).then((url) => { if (url && card.isConnected && state.pinnedMessagePointer?.messageId === pointer.messageId) image.src = url; });
    card.appendChild(image);
  }
  host.appendChild(card);
}

// 공지 읽음: 팬은 공지 하나당 한 번만 서버에 알리고(서버가 중복을 다시 거름), 스트리머는 읽은 수만 받아 온다.
function syncNoticeRead(noticeId) {
  const room = state.room;
  if (!room || !noticeId || state.ghost) return;
  const key = `${room.roomId}:${noticeId}`;
  state.noticeReadSent = state.noticeReadSent || new Set();
  if (state.noticeReadSent.has(key)) return;
  state.noticeReadSent.add(key);
  call('messengerMarkNoticeRead', { roomId: room.roomId }).then((result) => {
    if (!state.room || state.room.roomId !== room.roomId) return;
    state.noticeReadState = { noticeId: String(result && result.noticeId || ''), readCount: Number(result && result.readCount) || 0 };
    if (state.isOwner) renderPinnedMessage();
  }).catch((error) => { state.noticeReadSent.delete(key); console.warn('공지 읽음 처리를 하지 못했습니다.', error); });
}

async function setPinnedMessage(messageId) {
  if (!state.room || !state.isOwner || state.pinActionPending) return;
  const room = state.room;
  state.pinActionPending = true;
  renderPinnedMessage();
  renderTimeline({ preservePosition: true });
  try {
    await call('messengerSetPinnedMessage', { roomId: room.roomId, messageId });
    if (state.room && state.room.roomId === room.roomId) showToast(messageId ? '메시지를 채팅방 상단에 고정했어요.' : '고정 메시지를 내렸어요.');
  } catch (error) {
    if (state.room && state.room.roomId === room.roomId) showError(error);
  } finally {
    if (state.room && state.room.roomId === room.roomId) {
      state.pinActionPending = false;
      renderPinnedMessage();
      renderTimeline({ preservePosition: true });
    }
  }
}

function renderTimeline(options = {}) {
  renderTimelineInner(options);
  if (state.isOwner && !state.ghost && state.fans && state.fans.length) {
    const signature = (state.messages || []).filter((m) => m.highlighted || (m.senderRole === 'streamer' && m.recipientUid)).map((m) => m.id).join(',');
    if (signature !== state.highlightFanSignature) { state.highlightFanSignature = signature; renderFans(); }
  }
}

function renderTimelineInner({ preservePosition = false } = {}) {
  const host = $('#timeline');
  if (linkPreviewObserver) linkPreviewObserver.disconnect();
  const oldHeight = host.scrollHeight;
  const oldTop = host.scrollTop;
  const wasAtBottom = oldHeight - oldTop - host.clientHeight < 56;
  host.replaceChildren();
  if (state.ghost) {
    const empty = document.createElement('div');
    empty.className = 'timeline-empty';
    empty.textContent = '👻 고스트 모드: 대화는 불러오지 않아요. 채팅방 기능만 확인할 수 있어요.';
    host.appendChild(empty);
    return;
  }
  const historyReady = state.isOwner ? state.timelineLoaded && state.timelineLoaded.owner : state.timelineLoaded && state.timelineLoaded.private && state.timelineLoaded.broadcast;
  // 대화가 있을 때만 시작 표시(2026-11-22): '오래된 대화가 없습니다'가 대화 없음으로 읽히던 문제.
  if (historyReady && (state.loadingOlderMessages || state.hasOlderMessages || (state.messages || []).length)) {
    const status = document.createElement('div');
    status.className = 'timeline-history-status';
    status.textContent = state.loadingOlderMessages ? '이전 대화를 불러오는 중…' : state.hasOlderMessages ? '위로 스크롤해 이전 대화를 불러오세요' : '여기가 대화의 시작이에요';
    host.appendChild(status);
  }
  let messages = state.messages || [];
  if (state.isOwner && state.selectedFanUid) messages = messages.filter((m) => !m.recipientUid || m.recipientUid === state.selectedFanUid || m.senderUid === state.selectedFanUid);
  messages = [...messages].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  if (!messages.length) { const empty = document.createElement('div'); empty.className = 'timeline-empty'; empty.textContent = '대화가 시작되면 여기에 표시됩니다.'; host.appendChild(empty); }
  else for (const message of messages) host.appendChild(renderMessage(message));
  if (preservePosition) host.scrollTop = oldTop + (host.scrollHeight - oldHeight);
  else if (wasAtBottom) host.scrollTop = host.scrollHeight;
}

function localDateTimeValue(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function openReportDialog() {
  if (!state.room || !state.session || !state.session.trusted) return;
  if (state.isOwner && (!state.selectedFanUid || !state.fans.some((fan) => fan.uid === state.selectedFanUid && fan.status === 'active'))) {
    showError({ message: '신고할 팬 대화를 먼저 선택해 주세요.' }); return;
  }
  const now = new Date();
  const startInput = $('#report-start'); const endInput = $('#report-end');
  startInput.min = localDateTimeValue(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000));
  startInput.max = localDateTimeValue(now); endInput.min = startInput.min; endInput.max = startInput.max;
  endInput.value = localDateTimeValue(now);
  startInput.value = localDateTimeValue(new Date(now.getTime() - 60 * 60 * 1000));
  $('#report-reason-category').value = ''; $('#report-reason').value = ''; $('#report-submit-error').hidden = true;
  openDialog('report-submit-dialog');
}

async function submitReport() {
  const error = $('#report-submit-error'); error.hidden = true;
  const startAt = new Date($('#report-start').value).getTime();
  const endAt = new Date($('#report-end').value).getTime();
  const now = Date.now(); const reasonCategory = $('#report-reason-category').value; const reason = $('#report-reason').value.trim();
  if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || startAt >= endAt) { error.textContent = '시작·종료 시간을 확인해 주세요.'; error.hidden = false; return; }
  if (startAt < now - 7 * 24 * 60 * 60 * 1000 || endAt > now) { error.textContent = '최근 7일 안의 시간 범위를 선택해 주세요.'; error.hidden = false; return; }
  if (endAt - startAt > 24 * 60 * 60 * 1000) { error.textContent = '신고 범위는 최대 24시간까지 선택할 수 있습니다.'; error.hidden = false; return; }
  if (!reasonCategory) { error.textContent = '신고 사유를 선택해 주세요.'; error.hidden = false; return; }
  const submit = $('#submit-report'); submit.disabled = true;
  try {
    const reportData = { roomId: state.room.roomId, startAt, endAt, reasonCategory, reason };
    if (state.isOwner) reportData.targetUid = state.selectedFanUid;
    await call('messengerSubmitReport', reportData);
    closeDialog('report-submit-dialog'); showError({ message: '관리자에게 신고를 접수했습니다.' });
  } catch (cause) { error.textContent = cause.message || '신고를 접수하지 못했습니다.'; error.hidden = false; }
  finally { submit.disabled = false; }
}

function openExportDialog() {
  if (!state.room || !state.session || !state.session.trusted) return;
  if (state.isOwner && state.selectedFanUid && !state.fans.some((fan) => fan.uid === state.selectedFanUid && fan.status === 'active')) {
    showError({ message: '현재 대화를 저장할 수 없습니다.' }); return;
  }
  const now = new Date();
  $('#export-end').value = localDateTimeValue(now);
  $('#export-start').value = localDateTimeValue(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  $('#export-error').hidden = true;
  openDialog('export-dialog');
}

async function getExportMessages() {
  const errorEl = $('#export-error');
  errorEl.hidden = true;
  const start = new Date($('#export-start').value).getTime();
  const end = new Date($('#export-end').value).getTime();
  const now = Date.now();
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) throw new Error('시작 시간과 종료 시간을 확인해 주세요.');
  if (start < sevenDaysAgo || end > now) throw new Error('최근 7일 안의 시간 범위만 저장할 수 있습니다.');
  const { db, ref, get, query, orderByChild, startAt, endAt, limitToFirst } = api();
  const roomId = state.room.roomId;
  const readRange = async (path) => {
    const rangeQuery = query(ref(db, path), orderByChild('createdAt'), startAt(start), endAt(end), limitToFirst(501));
    const snapshot = await get(rangeQuery);
    const values = snapshot.val() || {};
    return Object.entries(values).map(([key, message]) => ({ ...message, id: message.id || key }));
  };
  let messages;
  if (state.isOwner) {
    messages = await readRange(`streamerMessenger/chat/${roomId}/streamerTimeline`);
    if (state.selectedFanUid) messages = messages.filter((message) => !message.recipientUid || message.recipientUid === state.selectedFanUid || message.senderUid === state.selectedFanUid);
  } else {
    messages = (await Promise.all([
      readRange(`streamerMessenger/chat/${roomId}/private/${state.session.uid}`),
      readRange(`streamerMessenger/chat/${roomId}/broadcast`),
    ])).flat().filter((message, index, all) => all.findIndex((item) => item.id === message.id) === index);
  }
  if (messages.length > 500) throw new Error('한 번에 최대 500개 메시지만 저장할 수 있습니다. 범위를 좁혀 다시 저장해 주세요.');
  messages.sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
  const imageMessages = messages.filter((message) => message.kind === 'image');
  const accessibleImages = new Set();
  const imageIds = [...new Set(imageMessages.map((message) => message.galleryImageId).filter(Boolean))];
  for (let i = 0; i < imageIds.length; i += 8) {
    const checks = await Promise.all(imageIds.slice(i, i + 8).map(async (imageId) => {
      try { await call('messengerGetGalleryImage', { roomId, imageId }); return imageId; }
      catch (_) { return ''; }
    }));
    checks.filter(Boolean).forEach((imageId) => accessibleImages.add(imageId));
  }
  const visible = messages.filter((message) => message.kind !== 'image' || accessibleImages.has(message.galleryImageId));
  return { messages: visible, unavailableImages: imageMessages.length - visible.filter((message) => message.kind === 'image').length };
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportFilename(extension) {
  const label = state.isOwner && state.selectedFanUid
    ? (state.fans.find((fan) => fan.uid === state.selectedFanUid)?.profile?.nickname || '팬 대화')
    : (state.room.streamerNickname || '메신저');
  const safe = label.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 40) || '메신저';
  return `${safe}-대화-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

function messageExportText(messages, unavailableImages) {
  const start = new Date($('#export-start').value).toLocaleString('ko-KR');
  const end = new Date($('#export-end').value).toLocaleString('ko-KR');
  const lines = [`${state.room.streamerNickname || '스트리머'} 메신저 대화`, `${start} – ${end}`, ...(unavailableImages ? [`접근할 수 없는 갤러리 이미지 ${unavailableImages}개 제외`] : []), ''];
  for (const message of messages) {
    const time = new Date(Number(message.createdAt || 0)).toLocaleString('ko-KR');
    const body = message.kind === 'image' ? '[갤러리 이미지 첨부]' : message.kind === 'roomself' ? '[비공개 방셀 이미지]' : message.kind === 'emote' ? `[${state.emoteCatalog.find((sticker) => sticker.id === message.stickerId)?.label || '감정표현'} 스티커]` : (message.text || '');
    lines.push(`[${time}] ${message.senderName || (message.senderRole === 'streamer' ? '스트리머' : '팬')}: ${body}`);
  }
  return lines.join('\n');
}

function wrapCanvasText(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of String(text || '').split('\n')) {
    let line = '';
    for (const char of paragraph) {
      if (line && ctx.measureText(line + char).width > maxWidth) { lines.push(line); line = char; }
      else line += char;
    }
    lines.push(line);
  }
  return lines.length ? lines : [''];
}

function conversationCanvas(messages, unavailableImages = 0) {
  const width = 1200; const margin = 64; const contentWidth = width - margin * 2;
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = '24px "Noto Sans KR", sans-serif';
  const layouts = messages.map((message) => {
    const body = message.kind === 'image' ? '[갤러리 이미지 첨부]' : message.kind === 'roomself' ? '[비공개 방셀 이미지]' : message.kind === 'emote' ? `[${state.emoteCatalog.find((sticker) => sticker.id === message.stickerId)?.label || '감정표현'} 스티커]` : (message.text || '');
    const lines = wrapCanvasText(ctx, body, contentWidth - 48);
    return { message, lines, height: 76 + lines.length * 36 };
  });
  const height = 250 + layouts.reduce((sum, item) => sum + item.height + 16, 0);
  if (height > 24000) throw new Error('대화 이미지가 너무 길어요. 더 짧은 시간 범위를 선택해 주세요.');
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const draw = canvas.getContext('2d');
  draw.fillStyle = '#f5f8ff'; draw.fillRect(0, 0, width, height);
  draw.fillStyle = '#263451'; draw.font = 'bold 34px "Noto Sans KR", sans-serif';
  draw.fillText(`${state.room.streamerNickname || '스트리머'} 메신저 대화`, margin, 72);
  draw.fillStyle = '#77849b'; draw.font = '18px "Noto Sans KR", sans-serif';
  draw.fillText(`${new Date($('#export-start').value).toLocaleString('ko-KR')} – ${new Date($('#export-end').value).toLocaleString('ko-KR')}`, margin, 108);
  if (unavailableImages) draw.fillText(`접근할 수 없는 갤러리 이미지 ${unavailableImages}개 제외`, margin, 137);
  let y = unavailableImages ? 177 : 148;
  for (const item of layouts) {
    const message = item.message;
    draw.fillStyle = '#8793a8'; draw.font = '16px "Noto Sans KR", sans-serif';
    draw.fillText(`${message.senderName || (message.senderRole === 'streamer' ? '스트리머' : '팬')} · ${new Date(Number(message.createdAt || 0)).toLocaleString('ko-KR')}`, margin, y + 22);
    draw.fillStyle = message.senderRole === 'streamer' ? '#e6f5ef' : '#ffffff';
    draw.beginPath(); draw.roundRect(margin, y + 34, contentWidth, item.height - 38, 18); draw.fill();
    draw.fillStyle = '#263451'; draw.font = '24px "Noto Sans KR", sans-serif';
    item.lines.forEach((line, index) => draw.fillText(line, margin + 24, y + 78 + index * 36));
    y += item.height + 16;
  }
  return canvas;
}

async function exportConversation(format) {
  const buttons = [$('#export-text'), $('#export-image')];
  buttons.forEach((button) => { button.disabled = true; });
  $('#export-error').hidden = true;
  try {
    const { messages, unavailableImages } = await getExportMessages();
    if (format === 'image') {
      if (messages.length > 100) throw new Error('대화 이미지는 최대 100개 메시지까지 저장할 수 있습니다. 범위를 좁혀 주세요.');
      const canvas = conversationCanvas(messages, unavailableImages);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('대화 이미지를 만들지 못했습니다.');
      downloadBlob(blob, exportFilename('png'));
    } else {
      const blob = new Blob(['\ufeff', messageExportText(messages, unavailableImages)], { type: 'text/plain;charset=utf-8' });
      downloadBlob(blob, exportFilename('txt'));
    }
    closeDialog('export-dialog');
  } catch (error) {
    const errorEl = $('#export-error'); errorEl.textContent = error.message || '대화를 저장하지 못했습니다.'; errorEl.hidden = false;
  } finally { buttons.forEach((button) => { button.disabled = false; }); }
}

function roomClipDurationLabel(durationMs) {
  const totalSeconds = Math.max(0, Math.round(Number(durationMs || 0) / 1000));
  const hours = Math.floor(totalSeconds / 3600); const minutes = Math.floor(totalSeconds % 3600 / 60); const seconds = String(totalSeconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

function roomClipCanonicalUrl(clipId) {
  return `https://vod.sooplive.com/player/${encodeURIComponent(clipId)}`;
}

function renderRoomClipItems(items, append = false) {
  const results = $('#room-clips-results');
  if (!append) results.replaceChildren();
  const fragment = document.createDocumentFragment();
  for (const clip of items) {
    const card = document.createElement('article'); card.className = 'room-clip-result';
    const thumb = document.createElement('div'); thumb.className = 'room-clip-thumb';
    if (clip.thumbnailUrl) {
      const image = document.createElement('img'); image.src = clip.thumbnailUrl; image.alt = ''; image.loading = 'lazy';
      image.addEventListener('error', () => image.remove(), { once: true }); thumb.appendChild(image);
    }
    if (!clip.favorite) { const duration = document.createElement('span'); duration.className = 'room-clip-duration'; duration.textContent = roomClipDurationLabel(clip.durationMs); thumb.appendChild(duration); }
    const copy = document.createElement('div'); copy.className = 'room-clip-copy';
    const title = document.createElement('strong'); title.textContent = clip.title; title.title = clip.title;
    const details = document.createElement('small'); details.textContent = [clip.uploader, clip.unavailable ? '서비스 종료' : clip.createdAt].filter(Boolean).join(' · ');
    copy.append(title, details);
    const actions = document.createElement('div'); actions.className = 'room-clip-actions';
    const play = document.createElement('button'); play.type = 'button'; play.className = 'button button-quiet'; play.textContent = '도구에서 재생';
    play.title = `채팅 도구에서 ${clip.title} 재생`; play.setAttribute('aria-label', play.title);
    if (clip.linkOnly) { play.textContent = '새 탭에서 보기'; play.title = `${clip.title} 페이지를 새 탭에서 엽니다`; play.setAttribute('aria-label', play.title); play.disabled = clip.unavailable; }
    play.addEventListener('click', () => {
      if (clip.linkOnly) { window.open(clip.url, '_blank', 'noopener,noreferrer'); return; }
      closeDialog('room-clips-dialog');
      const toolVideo = clip.favorite && clip.platform === 'youtube'
        ? { kind: 'youtube', videoId: clip.videoId, href: clip.url }
        : { kind: 'soop-vod-clip', clipId: clip.favorite ? clip.videoId : clip.id, href: clip.url || roomClipCanonicalUrl(clip.id), clipTitle: clip.title };
      if (!openRoomToolVideo(toolVideo)) {
        showError({ message: `채팅 도구에서 ${ROOM_VOD_OBJ[roomClipType]} 재생할 수 없습니다.` });
      }
    });
    const party = document.createElement('button'); party.type = 'button'; party.className = 'button button-quiet'; party.textContent = '같이보기 예약';
    if (clip.linkOnly) party.hidden = true;
    party.title = `${clip.title} 영상을 채팅방 참여자와 같이보기로 예약합니다.`;
    party.addEventListener('click', () => {
      closeDialog('room-clips-dialog');
      openRoomWatchPartyDialog({ url: clip.url || roomClipCanonicalUrl(clip.id) });
    });
    const vodType = roomClipType; const typeLabel = ROOM_VOD_TYPE_LABEL[vodType];
    const share = document.createElement('button'); share.type = 'button'; share.className = 'button button-primary'; share.textContent = '채팅에 공유';
    share.disabled = !!(state.room && state.room.locked && !state.isOwner);
    share.title = share.disabled ? '채팅방이 잠겨 있어 스트리머만 공유할 수 있습니다.'
      : `${clip.title} ${typeLabel} 링크를 채팅에 공유합니다.`;
    share.setAttribute('aria-label', share.title);
    share.addEventListener('click', async () => {
      const lockedOut = !!(state.room && state.room.locked && !state.isOwner);
      const url = clip.favorite ? clip.url : roomClipCanonicalUrl(clip.id);
      const text = `▶ ${clip.title}\n${url}`;
      share.disabled = true;
      const sent = await sendMessage('text', '', '', text);
      if (sent) closeDialog('room-clips-dialog');
      else share.disabled = lockedOut;
    });
    actions.append(play, party, share); card.append(thumb, copy, actions); fragment.appendChild(card);
  }
  results.appendChild(fragment);
}

// SOOP 방송국 VOD 목록은 모두에게 같은 공개 정보라 브라우저가 SOOP에 직접 요청한다(서버 호출·DB 읽기 0).
// SOOP이 이 사이트의 직접 요청을 허용하지 않거나 실패하면 기존 서버 함수로 다시 시도한다. SOOP 쿠키는 보내지 않는다.
const ROOM_VOD_CACHE_TTL_MS = 2 * 60 * 1000;
const ROOM_VOD_CACHE_LIMIT = 40;
const roomVodCache = new Map();

function roomVodSafeThumb(value) {
  try {
    const raw = String(value || '');
    const parsed = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
    if (parsed.protocol === 'https:' && (parsed.hostname === 'sooplive.com' || parsed.hostname.endsWith('.sooplive.com'))) return parsed.href;
  } catch (_) { /* 잘못된 썸네일은 생략 */ }
  return '';
}

async function fetchRoomVodsDirect(soopId, vodType, query, page) {
  const endpoint = new URL(vodType === 'review'
    ? `https://chapi.sooplive.com/api/${encodeURIComponent(soopId)}/vods/review`
    : `https://chapi.sooplive.com/api/${encodeURIComponent(soopId)}/vods/clip/all`);
  endpoint.searchParams.set('orderby', 'reg_date');
  endpoint.searchParams.set('page', String(page));
  endpoint.searchParams.set('field', 'title,contents,user_nick,user_id');
  endpoint.searchParams.set('per_page', '20');
  if (query) endpoint.searchParams.set('keyword', query);
  const response = await fetch(endpoint, { credentials: 'omit', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`SOOP ${response.status}`);
  const payload = await response.json();
  const records = Array.isArray(payload && payload.data) ? payload.data : null;
  if (!records) throw new Error('SOOP 응답 형식이 다릅니다.');
  const clips = records.map((record) => {
    const id = String(record && record.title_no || '');
    if (!/^\d{1,20}$/.test(id)) return null;
    return {
      id,
      title: String(record.title_name || (vodType === 'review' ? '제목 없는 다시보기' : '제목 없는 클립')).replace(/\s+/g, ' ').trim().slice(0, 180),
      uploader: String(record.user_nick || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      createdAt: String(record.reg_date || '').slice(0, 32),
      durationMs: Math.max(0, Number(record.ucc && record.ucc.total_file_duration) || 0),
      thumbnailUrl: roomVodSafeThumb(record.ucc && record.ucc.thumb),
      url: roomClipCanonicalUrl(id),
    };
  }).filter(Boolean);
  const meta = payload.meta || {};
  return { clips, page: Number(meta.current_page) || page, total: Math.max(0, Number(meta.total) || 0), hasMore: Number(meta.current_page || page) < Number(meta.last_page || page) };
}

// 팬페이지 즐겨찾기(모든 팬페이지 공통, 관리자가 관리하는 영상 모음). 첫 쪽은 공개 파일(CDN)을 먼저 읽고,
// 없거나 1시간이 지났을 때만 팬페이지 서버 함수를 부른다(그때 서버가 공개 파일을 다시 채운다). 다음 쪽·검색만 서버를 부른다.
const FANPAGE_LIBRARY_FILE_BASE = 'https://storage.googleapis.com/soop-stock-market-fanpage-public/fanpage/v1/_library/';
const FANPAGE_LIBRARY_FILE_MAX_AGE_MS = 60 * 60 * 1000;
let roomFavoriteCategoryId = '';
let roomFavoriteCursor = null;

async function loadFanpageLibraryFile(categoryId) {
  const name = `list-${categoryId || 'all'}`;
  if (!/^list-[A-Za-z0-9_-]{1,80}$/.test(name)) return null;
  try {
    const response = await fetch(`${FANPAGE_LIBRARY_FILE_BASE}${encodeURIComponent(name)}.json`, { credentials: 'omit', signal: AbortSignal.timeout(3000) });
    if (!response.ok) return null;
    const body = await response.json();
    if (!body || body.v !== 1 || !(Date.now() - Number(body.builtAt || 0) < FANPAGE_LIBRARY_FILE_MAX_AGE_MS)) return null;
    return body.library && Array.isArray(body.library.items) ? body.library : null;
  } catch (_) { return null; }
}

function roomFavoriteItem(item) {
  if (!item || typeof item !== 'object') return null;
  const platform = String(item.platform || '');
  const videoId = String(item.videoId || '');
  const isLinkOnly = item.sourceType === 'cinety' || platform === 'flashgame';
  let url = '';
  try { const parsed = new URL(String(item.url || '')); if (parsed.protocol === 'https:') url = parsed.href; } catch (_) { /* 링크 없음 */ }
  if (platform === 'youtube' && /^[A-Za-z0-9_-]{6,20}$/.test(videoId)) url = `https://www.youtube.com/watch?v=${videoId}`;
  else if (platform === 'soop' && /^\d{1,20}$/.test(videoId)) url = roomClipCanonicalUrl(videoId);
  if (!url) return null;
  let thumbnailUrl = '';
  try {
    const parsed = new URL(String(item.thumbnailUrl || ''));
    if (parsed.protocol === 'https:') thumbnailUrl = parsed.href;
  } catch (_) { /* 썸네일 없음 */ }
  if (!thumbnailUrl && platform === 'youtube' && videoId) thumbnailUrl = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
  const published = Date.parse(item.publishedAt || '');
  return {
    id: String(item.id || url), favorite: true, platform, videoId, url, thumbnailUrl,
    linkOnly: isLinkOnly, unavailable: item.isUnavailable === true,
    title: String(item.title || '제목 없음').replace(/\s+/g, ' ').trim().slice(0, 180),
    uploader: isLinkOnly ? (platform === 'flashgame' ? '플래시게임' : (item.categoryName || 'SOOP 시네티'))
      : item.sourceType === 'channel' ? `${item.channelTitle || 'YouTube 채널'} · YouTube` : (platform === 'youtube' ? 'YouTube' : 'SOOP'),
    createdAt: Number.isFinite(published) ? new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' }).format(published) : '',
    durationMs: 0,
  };
}

function renderRoomFavoriteCategories(categories) {
  const select = $('#room-favorites-category');
  const list = Array.isArray(categories) ? categories : [];
  const current = roomFavoriteCategoryId;
  select.replaceChildren(new Option('전체', ''));
  for (const category of list) {
    const id = String(category && category.id || ''); if (!id) continue;
    select.appendChild(new Option(String(category.name || category.title || '카테고리').slice(0, 40), id));
  }
  select.value = list.some((category) => String(category && category.id) === current) ? current : '';
}

async function loadRoomFavorites(query, page) {
  const categoryId = roomFavoriteCategoryId;
  const searchMode = Array.from(query.normalize('NFC')).length >= 2;
  const key = `favorites\n${categoryId}\n${searchMode ? query : ''}\n${page}`;
  const cached = roomVodCache.get(key);
  if (cached && cached.expiresAt > Date.now()) { roomFavoriteCursor = cached.value.cursor; return cached.value; }
  let library = null;
  if (!searchMode && page === 1) library = await loadFanpageLibraryFile(categoryId);
  if (!library) {
    library = await call('streamerFanPageVideoLibrary', {
      action: searchMode ? 'search' : 'list', ...(searchMode ? { query } : {}),
      categoryId, cursor: page === 1 ? null : roomFavoriteCursor, limit: 24,
    });
  }
  const value = {
    clips: (Array.isArray(library.items) ? library.items : []).map(roomFavoriteItem).filter(Boolean),
    categories: Array.isArray(library.categories) ? library.categories : [],
    page, total: 0, hasMore: library.hasMore === true, cursor: library.nextCursor || null,
  };
  roomFavoriteCursor = value.cursor;
  roomVodCache.set(key, { value, expiresAt: Date.now() + ROOM_VOD_CACHE_TTL_MS });
  return value;
}

async function loadRoomVods(room, vodType, query, page) {
  if (vodType === 'favorites') return loadRoomFavorites(query, page);
  const soopId = String(room.streamerSoopId || '').trim().toLowerCase();
  const key = `${room.roomId}\n${vodType}\n${query}\n${page}`;
  const cached = roomVodCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  let value = null;
  if (/^[a-z0-9]{2,30}$/.test(soopId)) {
    try { value = await fetchRoomVodsDirect(soopId, vodType, query, page); } catch (_) { value = null; }
  }
  if (!value) value = await call('messengerSearchStreamerClips', { roomId: room.roomId, query, page, type: vodType });
  roomVodCache.set(key, { value, expiresAt: Date.now() + ROOM_VOD_CACHE_TTL_MS });
  for (const [cacheKey, entry] of roomVodCache) if (entry.expiresAt <= Date.now()) roomVodCache.delete(cacheKey);
  while (roomVodCache.size > ROOM_VOD_CACHE_LIMIT) roomVodCache.delete(roomVodCache.keys().next().value);
  return value;
}

async function searchRoomClips({ append = false } = {}) {
  if (!state.room || roomClipLoading) return;
  const query = append ? roomClipQuery : $('#room-clips-search').value.trim();
  const page = append ? roomClipPage + 1 : 1;
  const token = ++roomClipRequestToken;
  roomClipLoading = true;
  const status = $('#room-clips-status'); const more = $('#room-clips-load-more');
  if (!append) {
    roomClipQuery = query; roomClipPage = 0; roomClipHasMore = false; roomClipItems = [];
    renderRoomClipItems([]); more.hidden = true; status.textContent = query ? `${ROOM_VOD_OBJ[roomClipType]} 검색하고 있어요…` : `최신 ${ROOM_VOD_OBJ[roomClipType]} 불러오는 중…`;
  } else { more.disabled = true; more.textContent = '불러오는 중…'; }
  try {
    const vodType = roomClipType;
    const result = await loadRoomVods(state.room, vodType, query, page);
    if (vodType !== roomClipType) return;
    if (token !== roomClipRequestToken || !$('#room-clips-dialog').open) return;
    const clips = Array.isArray(result.clips) ? result.clips : [];
    roomClipItems = append ? roomClipItems.concat(clips) : clips;
    roomClipPage = Number(result.page) || page; roomClipHasMore = !!result.hasMore;
    if (vodType === 'favorites' && !append && Array.isArray(result.categories) && result.categories.length) renderRoomFavoriteCategories(result.categories);
    renderRoomClipItems(clips, append);
    status.textContent = roomClipItems.length
      ? (vodType === 'favorites'
        ? `${query && Array.from(query).length >= 2 ? '검색 결과' : '팬페이지 즐겨찾기'} ${roomClipItems.length}개 표시 중`
        : query ? `검색 결과 ${Number(result.total) || roomClipItems.length}개 · ${roomClipItems.length}개 표시 중` : `최신 ${ROOM_VOD_TYPE_LABEL[vodType]} ${Number(result.total) || roomClipItems.length}개 · ${roomClipItems.length}개 표시 중`)
      : (query ? `검색된 ${ROOM_VOD_SUBJ[vodType]} 없습니다.` : `등록된 ${ROOM_VOD_SUBJ[vodType]} 없습니다.`);
    more.hidden = !roomClipHasMore;
  } catch (error) {
    if (token !== roomClipRequestToken || !$('#room-clips-dialog').open) return;
    status.textContent = error && error.message || `${ROOM_VOD_OBJ[roomClipType]} 불러오지 못했습니다. 다시 시도해 주세요.`;
    more.hidden = !append || !roomClipHasMore;
  } finally {
    if (token === roomClipRequestToken) {
      roomClipLoading = false; more.disabled = false; more.textContent = `${ROOM_VOD_TYPE_LABEL[roomClipType]} 더 보기`;
    }
  }
}

function setRoomVodType(type) {
  roomClipType = type === 'clip' || type === 'favorites' ? type : 'review';
  $('#room-favorites-category-wrap').hidden = roomClipType !== 'favorites';
  const label = ROOM_VOD_TYPE_LABEL[roomClipType];
  document.querySelectorAll('#room-clips-dialog .room-clips-tab').forEach((tab) => {
    const active = tab.dataset.vodType === roomClipType;
    tab.classList.toggle('is-active', active); tab.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  const search = $('#room-clips-search');
  const searchLabel = roomClipType === 'favorites' ? '즐겨찾기 영상 검색 (두 글자 이상)' : `${label} 제목 검색`;
  search.placeholder = searchLabel; search.setAttribute('aria-label', searchLabel);
  search.title = roomClipType === 'favorites' ? '팬페이지 즐겨찾기 전체에서 두 글자 이상으로 검색합니다' : `스트리머 ${label} 제목으로 검색합니다`;
  const more = $('#room-clips-load-more'); more.textContent = `${label} 더 보기`; more.title = `다음 ${label} 목록을 불러옵니다`;
}

function openRoomClipsDialog(type = 'review') {
  if (!state.room) return;
  clearTimeout(roomClipSearchTimer); roomClipRequestToken += 1; roomClipLoading = false;
  setRoomVodType(typeof type === 'string' ? type : 'review');
  $('#room-clips-search').value = ''; $('#room-clips-results').replaceChildren();
  $('#room-clips-status').textContent = `최신 ${ROOM_VOD_OBJ[roomClipType]} 불러오는 중…`; $('#room-clips-load-more').hidden = true;
  openDialog('room-clips-dialog'); searchRoomClips();
}

function openRoomWatchPartyDialog(prefill = {}) {
  if (!state.room) return;
  $('#room-watch-party-form-error').hidden = true;
  $('#room-watch-party-url').value = String(prefill.url || '');
  $('#room-watch-party-delay').value = '60';
  $('#room-watch-party-submit').disabled = false;
  $('#room-watch-party-submit').textContent = watchPartyHostCanManage() ? '채팅 도구에 예약' : '스트리머에게 승인 요청';
  openDialog('room-watch-party-dialog');
  if (!prefill.url) $('#room-watch-party-url').focus();
}

async function submitRoomWatchParty(event) {
  event.preventDefault();
  if (!state.room || state.watchPartyMutationPending) return;
  const url = $('#room-watch-party-url').value.trim();
  const delaySeconds = Number($('#room-watch-party-delay').value);
  const error = $('#room-watch-party-form-error');
  error.hidden = true;
  if (!url || !Number.isInteger(delaySeconds) || delaySeconds < 0 || delaySeconds > 7200 || delaySeconds % 10 !== 0) {
    error.hidden = false; error.textContent = '영상 링크와 시작 대기 시간(10초 단위)을 확인해 주세요.'; return;
  }
  const submit = $('#room-watch-party-submit');
  state.watchPartyMutationPending = true; submit.disabled = true; submit.textContent = watchPartyHostCanManage() ? '예약 중…' : '요청 중…';
  try {
    const result = await call('messengerWatchPartyUpdate', { roomId: state.room.roomId, action: 'create', url, startDelaySeconds: delaySeconds });
    closeDialog('room-watch-party-dialog');
    if (result && result.watchParty) {
      state.watchPartyArmedId = '';
      applyWatchPartyState(result.watchParty);
      state.roomVideoMode = 'party';
      state.activeRoomTool = 'video';
      setRoomToolsPipCollapsed(false);
      renderRoomToolSwitcher('video');
      if (isActiveMobileChat()) setMobileRoomToolsOpen(true);
      if (getWatchPartyStatus(result.watchParty) === 'active') startRoomWatchParty(true);
      showToast(watchPartyHostCanManage() ? '같이보기 영상을 채팅 도구에 예약했어요.' : '스트리머에게 같이보기 승인 요청을 보냈어요.');
    }
  } catch (caught) {
    error.hidden = false; error.textContent = caught && caught.message || '같이보기를 예약하지 못했습니다.';
  } finally {
    state.watchPartyMutationPending = false; submit.disabled = false; submit.textContent = watchPartyHostCanManage() ? '채팅 도구에 예약' : '스트리머에게 승인 요청';
    renderRoomWatchParty();
  }
}

function bindRoomWatchPartyControls() {
  $('#open-room-watch-party').addEventListener('click', () => openRoomWatchPartyDialog());
  $('#room-watch-party-create-inline').addEventListener('click', () => openRoomWatchPartyDialog());
  $('#close-room-watch-party').addEventListener('click', () => closeDialog('room-watch-party-dialog'));
  $('#room-watch-party-dialog').addEventListener('click', (event) => { if (event.target === $('#room-watch-party-dialog')) closeDialog('room-watch-party-dialog'); });
  $('#room-watch-party-form').addEventListener('submit', submitRoomWatchParty);
  $('#room-watch-party-join').addEventListener('click', syncRoomWatchPartyPlayer);
  $('#room-watch-party-sync').addEventListener('click', syncRoomWatchPartyPlayer);
  $('#room-watch-party-approve').addEventListener('click', () => updateRoomWatchParty('approve'));
  $('#room-watch-party-replay').addEventListener('click', () => {
    const party = state.watchParty;
    if (!party) return;
    const target = party.video.provider === 'youtube'
      ? { kind: 'youtube', videoId: party.video.videoId, baseSecond: Number(party.video.baseSecond || 0) }
      : { kind: 'soop-vod-clip', clipId: party.video.videoId, baseSecond: Number(party.video.baseSecond || 0), clipTitle: party.video.title };
    if (!openRoomToolVideo({ ...target, href: party.video.url })) showError({ message: '개인 영상으로 재생할 수 없습니다.' });
  });
  $('#room-watch-party-cancel').addEventListener('click', async () => {
    const pending = getWatchPartyStatus() === 'pending';
    const isOwnerDeclining = pending && watchPartyHostCanManage() && !(state.session && state.session.uid === state.watchParty.createdByUid);
    const prompt = pending
      ? (isOwnerDeclining ? '이 같이보기 신청을 거절할까요?' : '같이보기 승인 신청을 취소할까요?')
      : '시작 전인 같이보기를 취소할까요? 채팅방 참여자의 예약 영상이 모두 종료됩니다.';
    if (!await api().confirmDialog(prompt)) return;
    await updateRoomWatchParty('cancel');
  });
  $('#room-watch-party-finish').addEventListener('click', async () => {
    if (!await api().confirmDialog('진행 중인 같이보기를 마칠까요? 모든 참여자의 공유 영상이 종료됩니다.')) return;
    await updateRoomWatchParty('finish');
  });
  $('#room-video-mode-switcher').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-room-video-mode]');
    if (!tab) return;
    state.roomVideoMode = tab.dataset.roomVideoMode;
    updateRoomVideoMode();
  });
  $('#room-video-mode-switcher').addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const nextMode = state.roomVideoMode === 'personal' ? 'party' : 'personal';
    if (!state.watchParty || $('#room-video-tool-panel').dataset.empty === 'true') return;
    event.preventDefault(); state.roomVideoMode = nextMode; updateRoomVideoMode();
    $(`[data-room-video-mode="${nextMode}"]`).focus();
  });
}

function setAttachmentToolsOpen(open) {
  const panel = $('#attachment-tools-panel');
  const trigger = $('#toggle-attachment-tools');
  panel.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
}

function bindRoomClipControls() {
  $('#open-room-clips').addEventListener('click', openRoomClipsDialog);
  $('#close-room-clips').addEventListener('click', () => closeDialog('room-clips-dialog'));
  $('#room-clips-dialog').addEventListener('click', (event) => { if (event.target === $('#room-clips-dialog')) closeDialog('room-clips-dialog'); });
  $('#room-clips-dialog').addEventListener('close', () => { roomClipRequestToken += 1; roomClipLoading = false; clearTimeout(roomClipSearchTimer); });
  $('#room-clips-search').addEventListener('input', () => {
    clearTimeout(roomClipSearchTimer); roomClipRequestToken += 1; roomClipLoading = false;
    roomClipSearchTimer = setTimeout(() => searchRoomClips(), 400);
  });
  $('#room-clips-load-more').addEventListener('click', () => searchRoomClips({ append: true }));
  $('#room-favorites-category').addEventListener('change', (event) => {
    roomFavoriteCategoryId = String(event.target.value || ''); roomFavoriteCursor = null;
    clearTimeout(roomClipSearchTimer); roomClipRequestToken += 1; roomClipLoading = false;
    $('#room-clips-search').value = ''; searchRoomClips();
  });
  document.querySelectorAll('#room-clips-dialog .room-clips-tab').forEach((tab) => tab.addEventListener('click', () => {
    if (tab.dataset.vodType === roomClipType) return;
    clearTimeout(roomClipSearchTimer); roomClipRequestToken += 1; roomClipLoading = false;
    setRoomVodType(tab.dataset.vodType);
    searchRoomClips();
  }));
}

function youtubeVideoId(href) {
  try {
    const url = new URL(href); const host = url.hostname.toLowerCase().replace(/^www\./, '');
    let id = '';
    if (host === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] || '';
    else if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
      if (url.pathname === '/watch') id = url.searchParams.get('v') || '';
      else id = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] || '';
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
  } catch (_) { return ''; }
}

function soopLiveTarget(href) {
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'play.sooplive.com') return null;
    const match = url.pathname.match(/^\/([a-z0-9]{2,30})(?:\/(\d{1,20})(?:\/embed)?|\/embed)?\/?$/i);
    return match ? { soopId: match[1].toLowerCase(), broadcastNo: match[2] || '' } : null;
  } catch (_) { return null; }
}

function soopVodClipTarget(href) {
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'vod.sooplive.com') return null;
    const match = url.pathname.match(/^\/player\/(\d{1,20})(?:\/embed)?\/?$/);
    const rawStart = url.searchParams.get('change_second');
    const baseSecond = rawStart == null || rawStart === '' ? 0 : (/^\d{1,7}$/.test(rawStart) ? Number(rawStart) : null);
    return match && baseSecond != null && baseSecond <= 86400 ? { clipId: match[1], baseSecond } : null;
  } catch (_) { return null; }
}

function isDirectVideoUrl(href) {
  try { return new URL(href).protocol === 'https:' && /\.(?:mp4|m4v|webm|ogv|mov)$/i.test(new URL(href).pathname); }
  catch (_) { return false; }
}

function resetRoomToolVideo() {
  const player = $('#room-video-player');
  const panel = $('#room-video-tool-panel');
  const slide = $('#room-tool-video-slide');
  if (player) player.replaceChildren();
  if (panel) panel.hidden = true;
  if (panel) panel.dataset.empty = 'true';
  if (state.roomVideoSourceCard) state.roomVideoSourceCard.classList.remove('is-playing-in-tool');
  state.roomVideoSourceCard = null;
  if (state.watchParty) state.roomVideoMode = 'party';
  else if (slide) slide.hidden = true;
  updateRoomVideoMode();
}

function clearRoomWatchPartyLocal() {
  clearWatchPartyTimers();
  state.watchParty = null; state.watchPartyArmedId = ''; state.watchPartyPlayingId = '';
  state.watchPartyMutationPending = false; state.watchPartyInitialLoad = true; state.roomVideoMode = 'personal';
  const player = $('#room-watch-party-player');
  if (player) player.replaceChildren();
  renderRoomWatchParty();
}

function openRoomToolVideo({ kind, videoId = '', soopId = '', broadcastNo = '', clipId = '', clipTitle = '', baseSecond = 0, href = '', sourceCard = null }) {
  const canPlayInMobileRoomTools = isActiveMobileChat() && ['youtube', 'soop-live', 'soop-vod-clip', 'direct'].includes(kind);
  const canPlayClipInRoomTools = kind === 'soop-vod-clip' && state.activeView === 'chat' && !!state.room;
  if ((!isDesktopRoomToolsPip() && !canPlayInMobileRoomTools && !canPlayClipInRoomTools) || !state.room) return false;
  const player = $('#room-video-player');
  const panel = $('#room-video-tool-panel');
  const slide = $('#room-tool-video-slide');
  const link = $('#room-video-open-link');
  const title = $('#room-video-tool-title');
  const caption = $('#room-video-tool-caption');
  if (!player || !panel || !slide || !link || !title || !caption) return false;

  if (state.roomVideoSourceCard) state.roomVideoSourceCard.classList.remove('is-playing-in-tool');
  let media;
  if (kind === 'youtube' && videoId) {
    media = document.createElement('iframe');
    const youtubeEmbed = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`);
    youtubeEmbed.searchParams.set('autoplay', '1'); youtubeEmbed.searchParams.set('playsinline', '1'); youtubeEmbed.searchParams.set('rel', '0');
    if (Number(baseSecond) > 0) youtubeEmbed.searchParams.set('start', String(Math.floor(Number(baseSecond))));
    media.src = youtubeEmbed.href;
    media.title = 'YouTube 영상';
    media.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    media.allowFullscreen = true;
    media.referrerPolicy = 'strict-origin-when-cross-origin';
    title.textContent = 'YouTube 영상';
    caption.textContent = '선택한 YouTube 영상을 채팅 도구에서 재생합니다.';
    link.href = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  } else if (kind === 'soop-live' && /^[a-z0-9]{2,30}$/.test(soopId)) {
    media = document.createElement('iframe');
    const broadcastPath = broadcastNo && /^\d{1,20}$/.test(broadcastNo) ? `/${encodeURIComponent(broadcastNo)}` : '';
    media.src = `https://play.sooplive.com/${encodeURIComponent(soopId)}${broadcastPath}/embed`;
    media.title = `${soopId} SOOP 라이브 방송`;
    media.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; web-share';
    media.allowFullscreen = true;
    media.referrerPolicy = 'strict-origin-when-cross-origin';
    title.textContent = 'SOOP 라이브 방송';
    caption.textContent = `SOOP ${soopId} 라이브를 채팅 도구에서 재생합니다.`;
    link.href = href || `https://play.sooplive.com/${encodeURIComponent(soopId)}/`;
  } else if (kind === 'soop-vod-clip' && /^\d{1,20}$/.test(clipId)) {
    media = document.createElement('iframe');
    const clipEmbed = new URL(`https://vod.sooplive.com/player/${encodeURIComponent(clipId)}/embed`);
    clipEmbed.searchParams.set('autoPlay', 'true'); clipEmbed.searchParams.set('showChat', 'false'); clipEmbed.searchParams.set('mutePlay', 'true');
    if (Number(baseSecond) > 0) clipEmbed.searchParams.set('change_second', String(Math.floor(Number(baseSecond))));
    media.src = clipEmbed.href;
    media.title = `${clipTitle || 'SOOP 클립'} 재생`;
    media.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; web-share';
    media.allowFullscreen = true;
    media.referrerPolicy = 'strict-origin-when-cross-origin';
    title.textContent = clipTitle || 'SOOP 클립';
    caption.textContent = '선택한 SOOP 클립을 채팅 도구에서 재생합니다.';
    link.href = href || roomClipCanonicalUrl(clipId);
  } else if (kind === 'direct' && isDirectVideoUrl(href)) {
    media = document.createElement('video');
    media.src = href;
    media.controls = true;
    media.autoplay = true;
    media.playsInline = true;
    media.preload = 'auto';
    media.title = '채팅 영상';
    media.dataset.roomToolPlayer = 'true';
    title.textContent = '채팅 영상';
    caption.textContent = '선택한 영상을 채팅 도구에서 재생합니다.';
    link.href = href;
  } else return false;

  media.className = 'room-video-player-media';
  player.replaceChildren(media);
  panel.dataset.empty = 'false';
  panel.hidden = false;
  slide.hidden = false;
  state.roomVideoMode = 'personal';
  if (sourceCard) {
    sourceCard.classList.add('is-playing-in-tool');
    state.roomVideoSourceCard = sourceCard;
  }
  setRoomToolsPipCollapsed(false);
  if (isActiveMobileChat()) setMobileRoomToolsOpen(true);
  renderRoomToolSwitcher('video');
  updateRoomVideoMode();
  if (media instanceof HTMLVideoElement) media.play().catch(() => {});
  requestAnimationFrame(() => {
    const slot = $('#room-tools-sticky-slot');
    if (slot && slot.style.getPropertyValue('--room-tools-pip-left')) {
      const rect = slot.getBoundingClientRect();
      setRoomToolsPipPosition(rect.left, rect.top);
    }
  });
  return true;
}

function closeRoomToolVideo() {
  const wasActive = state.activeRoomTool === 'video';
  resetRoomToolVideo();
  if (state.watchParty) {
    state.roomVideoMode = 'party';
    updateRoomVideoMode();
    if (wasActive) renderRoomToolSwitcher('video');
  } else if (state.room) {
    if (wasActive) state.activeRoomTool = '';
    renderRoomToolSwitcher();
  }
}

function youtubePreview(videoId) {
  const card = document.createElement('div'); card.className = 'message-video-preview youtube-video-preview';
  const image = document.createElement('img'); image.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`; image.alt = 'YouTube 동영상 미리보기'; image.loading = 'lazy';
  const play = document.createElement('button'); play.className = 'video-play-button'; play.type = 'button'; play.textContent = '▶'; play.title = '채팅방에서 YouTube 영상 재생'; play.setAttribute('aria-label', '채팅방에서 YouTube 영상 재생');
  play.addEventListener('click', () => {
    if (openRoomToolVideo({ kind: 'youtube', videoId, sourceCard: card })) return;
    const frame = document.createElement('iframe'); frame.src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`; frame.title = 'YouTube 영상'; frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'; frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    card.replaceChildren(frame);
  });
  card.append(image, play); return card;
}

function soopLivePreview({ soopId, broadcastNo }, href) {
  const card = document.createElement('div'); card.className = 'message-video-preview soop-live-preview';
  const fallback = document.createElement('div'); fallback.className = 'soop-live-preview-fallback'; fallback.textContent = `SOOP LIVE · ${soopId}`;
  const badge = document.createElement('span'); badge.className = 'soop-live-preview-badge'; badge.textContent = 'SOOP LIVE';
  const play = document.createElement('button'); play.className = 'video-play-button soop-live-play-button'; play.type = 'button'; play.textContent = '▶'; play.title = '채팅 도구에서 SOOP 라이브 재생'; play.setAttribute('aria-label', '채팅 도구에서 SOOP 라이브 재생');
  play.addEventListener('click', () => {
    if (openRoomToolVideo({ kind: 'soop-live', soopId, broadcastNo, href, sourceCard: card })) return;
    const broadcastPath = broadcastNo ? `/${encodeURIComponent(broadcastNo)}` : '';
    const frame = document.createElement('iframe'); frame.src = `https://play.sooplive.com/${encodeURIComponent(soopId)}${broadcastPath}/embed`; frame.title = `${soopId} SOOP 라이브 방송`; frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; web-share'; frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    card.replaceChildren(frame);
  });
  card.append(fallback, badge, play);
  if (state.room) loadSoopLiveThumbnail(card, href, state.room.roomId);
  return card;
}

function soopVodClipPreview({ clipId }, href) {
  const card = document.createElement('div'); card.className = 'message-video-preview soop-clip-preview';
  const fallback = document.createElement('div'); fallback.className = 'soop-clip-preview-fallback'; fallback.textContent = 'SOOP CLIP';
  const badge = document.createElement('span'); badge.className = 'soop-live-preview-badge'; badge.textContent = 'SOOP CLIP';
  const play = document.createElement('button'); play.className = 'video-play-button soop-live-play-button'; play.type = 'button'; play.textContent = '▶'; play.title = '채팅 도구에서 SOOP 클립 재생'; play.setAttribute('aria-label', '채팅 도구에서 SOOP 클립 재생');
  play.addEventListener('click', () => {
    const target = soopVodClipTarget(href);
    if (openRoomToolVideo({ kind: 'soop-vod-clip', clipId, baseSecond: target && target.baseSecond || 0, href, sourceCard: card })) return;
    const frame = document.createElement('iframe'); frame.src = `https://vod.sooplive.com/player/${encodeURIComponent(clipId)}/embed?autoPlay=true&showChat=true&mutePlay=true`; frame.title = 'SOOP 클립'; frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; web-share'; frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    card.replaceChildren(frame);
  });
  card.append(fallback, badge, play);
  if (state.room) loadSoopClipThumbnail(card, href, state.room.roomId);
  return card;
}

function loadSoopClipThumbnail(card, href, roomId) {
  const key = previewCacheKey(roomId, href);
  let pending = state.linkPreviewCache.get(key);
  if (!pending) {
    pending = call('messengerGetLinkPreview', { roomId, url: href });
    state.linkPreviewCache.set(key, pending);
    pending.catch(() => { if (state.linkPreviewCache.get(key) === pending) state.linkPreviewCache.delete(key); });
    while (state.linkPreviewCache.size > 40) state.linkPreviewCache.delete(state.linkPreviewCache.keys().next().value);
  }
  pending.then((preview) => {
    if (!card.isConnected || !preview.image || !preview.image.contentType || !preview.image.data) return;
    const image = document.createElement('img'); image.src = `data:${preview.image.contentType};base64,${preview.image.data}`; image.alt = 'SOOP 클립 미리보기'; image.loading = 'lazy';
    card.querySelector('.soop-clip-preview-fallback')?.remove(); card.insertBefore(image, card.firstChild);
  }).catch(() => {});
}

function loadSoopLiveThumbnail(card, href, roomId) {
  const key = previewCacheKey(roomId, href);
  let pending = state.linkPreviewCache.get(key);
  if (!pending) {
    pending = call('messengerGetLinkPreview', { roomId, url: href });
    state.linkPreviewCache.set(key, pending);
    pending.catch(() => { if (state.linkPreviewCache.get(key) === pending) state.linkPreviewCache.delete(key); });
    while (state.linkPreviewCache.size > 40) state.linkPreviewCache.delete(state.linkPreviewCache.keys().next().value);
  }
  pending.then((preview) => {
    if (!card.isConnected || !preview.image || !preview.image.contentType || !preview.image.data) return;
    const image = document.createElement('img'); image.src = `data:${preview.image.contentType};base64,${preview.image.data}`; image.alt = `${soopLiveTarget(href)?.soopId || 'SOOP'} 라이브 미리보기`; image.loading = 'lazy';
    card.querySelector('.soop-live-preview-fallback')?.remove();
    card.insertBefore(image, card.firstChild);
  }).catch(() => {});
}

function directVideoPreview(href) {
  const card = document.createElement('div'); card.className = 'message-video-preview direct-video-preview';
  const video = document.createElement('video'); video.src = href; video.controls = true; video.playsInline = true; video.preload = 'none'; video.title = '채팅방에서 영상 재생';
  video.addEventListener('play', () => {
    if (video.dataset.roomToolPlayer === 'true') return;
    if (openRoomToolVideo({ kind: 'direct', href, sourceCard: card })) video.pause();
  });
  const play = document.createElement('button'); play.className = 'video-play-button direct-video-play-button'; play.type = 'button'; play.textContent = '▶'; play.title = '채팅 도구에서 영상 재생'; play.setAttribute('aria-label', '채팅 도구에서 영상 재생');
  play.addEventListener('click', () => {
    if (openRoomToolVideo({ kind: 'direct', href, sourceCard: card })) return;
    video.play().catch(() => {});
  });
  card.append(video, play); return card;
}

function previewCacheKey(roomId, href) { return `${roomId}\n${href}`; }

function loadLinkPreview(card, href, roomId) {
  const key = previewCacheKey(roomId, href);
  let pending = state.linkPreviewCache.get(key);
  if (!pending) {
    pending = call('messengerGetLinkPreview', { roomId, url: href });
    state.linkPreviewCache.set(key, pending);
    pending.catch(() => { if (state.linkPreviewCache.get(key) === pending) state.linkPreviewCache.delete(key); });
    while (state.linkPreviewCache.size > 40) state.linkPreviewCache.delete(state.linkPreviewCache.keys().next().value);
  }
  pending.then((preview) => {
    if (!card.isConnected) return;
    card.replaceChildren();
    if (preview.image && preview.image.contentType && preview.image.data) {
      const image = document.createElement('img'); image.className = 'message-link-preview-image'; image.src = `data:${preview.image.contentType};base64,${preview.image.data}`; image.alt = ''; image.loading = 'lazy'; card.appendChild(image);
    }
    const text = document.createElement('span'); text.className = 'message-link-preview-copy';
    const title = document.createElement('strong'); title.textContent = preview.title || new URL(href).hostname; text.appendChild(title);
    if (preview.description) { const description = document.createElement('small'); description.textContent = preview.description; text.appendChild(description); }
    const domain = document.createElement('small'); domain.className = 'message-link-preview-domain';
    try { domain.textContent = new URL(preview.url || href).hostname; } catch (_) { domain.textContent = ''; }
    text.appendChild(domain); card.appendChild(text);
  }).catch(() => { if (card.isConnected) card.remove(); });
}

let linkPreviewObserver = null;
function observeLinkPreview(card, href, roomId) {
  if ('IntersectionObserver' in window) {
    if (!linkPreviewObserver) linkPreviewObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) {
        const target = entry.target; linkPreviewObserver.unobserve(target);
        loadLinkPreview(target, target.dataset.previewUrl, target.dataset.previewRoom);
      }
    }, { root: $('#timeline'), rootMargin: '220px 0px' });
    card.dataset.previewUrl = href; card.dataset.previewRoom = roomId; linkPreviewObserver.observe(card);
  } else loadLinkPreview(card, href, roomId);
}

function renderTextWithLinks(message, bubble) {
  const value = String(message.text || '');
  const matcher = /https?:\/\/[^\s<>"']+/gi;
  let cursor = 0; let match; let mediaPreviewAdded = false; let genericPreviewAdded = false; const previewUrls = [];
  while ((match = matcher.exec(value))) {
    const raw = match[0]; let href = raw;
    let trailing = '';
    while (/[.,!?;:，。！？；：]$/.test(href)) { trailing = href.slice(-1) + trailing; href = href.slice(0, -1); }
    let parsed;
    try { parsed = new URL(href); } catch (_) { parsed = null; }
    if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) continue;
    bubble.appendChild(document.createTextNode(value.slice(cursor, match.index)));
    const link = document.createElement('a'); link.className = 'message-inline-link'; link.href = parsed.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = href; link.title = '링크를 새 탭에서 열기'; link.setAttribute('aria-label', `링크 열기: ${parsed.hostname}`); bubble.appendChild(link);
    if (trailing) bubble.appendChild(document.createTextNode(trailing));
    const liveTarget = soopLiveTarget(parsed.href);
    const clipTarget = soopVodClipTarget(parsed.href);
    const videoId = youtubeVideoId(parsed.href);
    if (!mediaPreviewAdded && clipTarget) { bubble.appendChild(soopVodClipPreview(clipTarget, parsed.href)); mediaPreviewAdded = true; }
    else if (!mediaPreviewAdded && liveTarget) { bubble.appendChild(soopLivePreview(liveTarget, parsed.href)); mediaPreviewAdded = true; }
    else if (!mediaPreviewAdded && videoId) { bubble.appendChild(youtubePreview(videoId)); mediaPreviewAdded = true; }
    else if (!mediaPreviewAdded && isDirectVideoUrl(parsed.href)) { bubble.appendChild(directVideoPreview(parsed.href)); mediaPreviewAdded = true; }
    else if (!genericPreviewAdded && parsed.protocol === 'https:' && !clipTarget && !liveTarget && !videoId && !isDirectVideoUrl(parsed.href)) { previewUrls.push(parsed.href); genericPreviewAdded = true; }
    cursor = match.index + raw.length;
  }
  bubble.appendChild(document.createTextNode(value.slice(cursor)));
  if (previewUrls.length && state.room) {
    const card = document.createElement('a'); card.className = 'message-link-preview'; card.href = previewUrls[0]; card.target = '_blank'; card.rel = 'noopener noreferrer'; card.title = '링크 미리보기 열기'; card.setAttribute('aria-label', '링크 미리보기를 새 탭에서 열기');
    const loading = document.createElement('span'); loading.className = 'message-link-preview-loading'; loading.textContent = '링크 미리보기를 불러오는 중…'; card.appendChild(loading);
    bubble.appendChild(card); observeLinkPreview(card, previewUrls[0], state.room.roomId);
  }
}

function broadcastHistoryTime(value) {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
  return new Date(timestamp).toLocaleString('ko-KR', {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function formatBroadcastHistoryElapsed(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return [hours, minutes, remainder].map((part) => String(part).padStart(2, '0')).join(':');
}

function renderStreamerBroadcastMessage(message, bubble) {
  bubble.classList.add('broadcast-history-bubble');
  const status = message.broadcastStatus === 'live' ? 'live' : 'ended';
  const card = document.createElement('section');
  card.className = `broadcast-history-card is-${status}`;

  const heading = document.createElement('div');
  heading.className = 'broadcast-history-heading';
  const badge = document.createElement('span');
  badge.className = `broadcast-history-badge is-${status}`;
  badge.textContent = status === 'live' ? 'LIVE' : '방송 기록';
  const stateLabel = document.createElement('strong');
  stateLabel.textContent = status === 'live' ? '방송 중' : '방송 종료';
  heading.append(badge, stateLabel);

  const title = document.createElement('strong');
  title.className = 'broadcast-history-title';
  title.textContent = message.title || '제목 없는 방송';
  title.title = message.title || '제목 없는 방송';
  const time = document.createElement('small');
  time.className = 'broadcast-history-time';
  const start = broadcastHistoryTime(message.startedAt || message.createdAt);
  const end = broadcastHistoryTime(message.endedAt);
  time.textContent = status === 'live'
    ? `${start} 시작`
    : [start && `${start} 시작`, end && `${end} 종료`].filter(Boolean).join(' · ');
  card.append(heading, title, time);

  if (status === 'ended') {
    if (message.vodStatus === 'ready' && message.vod && /^\d{1,20}$/.test(String(message.vod.id || ''))) {
      const vod = message.vod;
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'broadcast-history-vod';
      play.title = `채팅 도구에서 다시보기 재생: ${vod.title || message.title || 'SOOP 다시보기'}`;
      play.setAttribute('aria-label', play.title);
      if (vod.thumbnailUrl) {
        const thumb = document.createElement('img');
        thumb.src = vod.thumbnailUrl;
        thumb.alt = '';
        thumb.loading = 'lazy';
        thumb.addEventListener('error', () => thumb.remove(), { once: true });
        play.appendChild(thumb);
      }
      const copy = document.createElement('span');
      copy.className = 'broadcast-history-vod-copy';
      const vodTitle = document.createElement('strong');
      vodTitle.textContent = vod.title || '방송 다시보기';
      const action = document.createElement('small');
      action.textContent = '▶ 채팅 도구에서 다시보기';
      copy.append(vodTitle, action);
      play.appendChild(copy);
      play.addEventListener('click', () => {
        const opened = openRoomToolVideo({
          kind: 'soop-vod-clip',
          clipId: String(vod.id),
          clipTitle: vod.title || message.title || 'SOOP 다시보기',
          href: vod.url || `https://vod.sooplive.com/player/${encodeURIComponent(vod.id)}`,
        });
        if (!opened) showError({ message: '채팅 도구에서 다시보기를 재생할 수 없습니다.' });
      });
      card.appendChild(play);

      const viewerAnalysis = message.viewerAnalysis || {};
      if (viewerAnalysis.status === 'ready' && viewerAnalysis.highest && viewerAnalysis.lowest) {
        const analysis = document.createElement('div');
        analysis.className = 'broadcast-history-viewer-analysis';
        const note = document.createElement('small');
        note.className = 'broadcast-history-viewer-note';
        note.textContent = '시청자 분석 · 방송 시작과 종료 각 5분 제외';
        analysis.appendChild(note);

        const points = [
          { key: 'highest', label: '최고', point: viewerAnalysis.highest },
          { key: 'lowest', label: '최저', point: viewerAnalysis.lowest },
        ];
        points.forEach(({ key, label, point }) => {
          const second = Math.max(0, Math.floor(Number(point.second) || 0));
          const viewers = Math.max(0, Math.floor(Number(point.viewers) || 0));
          const button = document.createElement('button');
          button.type = 'button';
          button.className = `broadcast-history-viewer-point is-${key}`;
          button.title = `채팅 도구에서 ${label} 시청자 시점 ${formatBroadcastHistoryElapsed(second)}부터 다시보기`;
          button.setAttribute('aria-label', `${label} 시청자 ${viewers.toLocaleString('ko-KR')}명, ${formatBroadcastHistoryElapsed(second)}부터 채팅 도구에서 재생`);
          const name = document.createElement('strong');
          name.textContent = `${label} ${viewers.toLocaleString('ko-KR')}명`;
          const elapsed = document.createElement('span');
          elapsed.textContent = formatBroadcastHistoryElapsed(second);
          button.append(name, elapsed);
          button.addEventListener('click', () => {
            let href = vod.url || `https://vod.sooplive.com/player/${encodeURIComponent(vod.id)}`;
            try {
              const target = new URL(href);
              target.searchParams.set('change_second', String(second));
              href = target.href;
            } catch (_) { /* 내부 플레이어는 clipId와 baseSecond로 재생합니다. */ }
            const opened = openRoomToolVideo({
              kind: 'soop-vod-clip',
              clipId: String(vod.id),
              baseSecond: second,
              clipTitle: vod.title || message.title || 'SOOP 다시보기',
              href,
            });
            if (!opened) showError({ message: '채팅 도구에서 다시보기를 재생할 수 없습니다.' });
          });
          analysis.appendChild(button);
        });
        card.appendChild(analysis);
      } else if (viewerAnalysis.status === 'pending') {
        const analysisStatus = document.createElement('p');
        analysisStatus.className = 'broadcast-history-vod-status is-analysis-pending';
        analysisStatus.textContent = '시청자 그래프를 분석하고 있어요.';
        card.appendChild(analysisStatus);
      } else if (viewerAnalysis.status === 'unavailable') {
        const analysisStatus = document.createElement('p');
        analysisStatus.className = 'broadcast-history-vod-status is-muted';
        analysisStatus.textContent = '이 다시보기는 시청자 그래프를 확인할 수 없어요.';
        card.appendChild(analysisStatus);
      }
    } else {
      const vodStatus = document.createElement('p');
      vodStatus.className = `broadcast-history-vod-status${message.vodStatus === 'not_found' ? ' is-muted' : ''}`;
      vodStatus.textContent = message.vodStatus === 'not_found'
        ? '방송국에서 다시보기를 찾지 못했어요.'
        : '방송국 다시보기를 확인하고 있어요.';
      card.appendChild(vodStatus);
    }
  }

  bubble.appendChild(card);
}

function renderMessage(message) {
  const isMine = message.senderUid === state.session.uid;
  const isStreamerMessage = message.senderRole === 'streamer';
  const row = document.createElement('article'); row.className = `message-row ${isStreamerMessage ? 'streamer' : 'fan-message'}${isMine ? ' own' : ''}${message.highlighted && !isStreamerMessage ? ' highlighted' : ''}`;
  const senderProfile = isStreamerMessage
    ? { soopId: state.room.streamerSoopId }
    : (isMine ? (state.session.profile || {}) : (state.fans.find((fan) => fan.uid === message.senderUid) || {}).profile || {});
  const profileLink = stationUrl(senderProfile.soopId);
  const avatar = document.createElement(profileLink ? 'a' : 'div'); avatar.className = 'message-avatar';
  if (profileLink) { avatar.href = profileLink; avatar.target = '_blank'; avatar.rel = 'noopener noreferrer'; avatar.setAttribute('aria-label', `${message.senderName || '사용자'} SOOP 방송국을 새 탭에서 열기`); avatar.title = 'SOOP 방송국 열기'; }
  if (message.senderAvatarUrl) { const img = document.createElement('img'); img.src = message.senderAvatarUrl; img.alt = ''; avatar.appendChild(img); }
  else avatar.textContent = (message.senderName || '✦').slice(0, 1);
  const stack = document.createElement('div'); stack.className = 'message-stack';
  if (!isMine) { const name = document.createElement('p'); name.className = 'message-name'; name.textContent = message.senderName || (isStreamerMessage ? '스트리머' : '팬'); stack.appendChild(name); }
  const bubble = document.createElement('div'); bubble.className = 'message-bubble';
  if (message.highlighted && !isStreamerMessage) {
    const mark = document.createElement('span'); mark.className = 'message-highlight-mark'; mark.textContent = '⭐ 강조';
    mark.title = isMine ? '강조해서 보낸 메시지예요(스트리머 화면에서 눈에 띄게 보여요)' : '팬이 강조해서 보낸 메시지예요';
    stack.appendChild(mark);
  }
  if (message.kind === 'image') {
    const alt = '스트리머 갤러리 이미지';
    const { button, image: img } = createZoomableMessageImage(alt, () => getImageUrl(message.galleryImageId, true));
    getImageUrl(message.galleryImageId).then((url) => { if (url) img.src = url; else { const unavailable = document.createElement('span'); unavailable.textContent = '갤러리 이미지에 접근할 수 없어요.'; bubble.replaceChildren(unavailable); } });
    bubble.appendChild(button);
  } else if (message.kind === 'roomself') {
    if (message.pending) bubble.textContent = '비공개 이미지 전송 중…';
    else {
      const alt = '비공개 방셀 이미지';
      const { button, image: img } = createZoomableMessageImage(alt);
      getRoomselfImageUrl(message).then((url) => { if (url) img.src = url; else { const unavailable = document.createElement('span'); unavailable.textContent = '비공개 이미지를 불러오지 못했어요.'; bubble.replaceChildren(unavailable); } });
      bubble.appendChild(button);
    }
  } else if (message.kind === 'emote') {
    const sticker = state.emoteCatalog.find((item) => item.id === message.stickerId);
    bubble.classList.add('emote-message-bubble');
    if (sticker) {
      const art = document.createElement('span');
      art.className = 'message-emote-art';
      art.setAttribute('role', 'img');
      art.setAttribute('aria-label', sticker.alt || sticker.label);
      art.title = sticker.label;
      applyStickerArt(art, sticker);
      bubble.appendChild(art);
    } else {
      bubble.classList.add('emote-message-unavailable');
      bubble.textContent = '감정표현 스티커';
    }
  } else if (message.kind === 'streamer-broadcast') {
    renderStreamerBroadcastMessage(message, bubble);
  } else renderTextWithLinks(message, bubble);
  stack.appendChild(bubble);
  const meta = document.createElement('div'); meta.className = 'message-meta';
  const time = document.createElement('span'); time.textContent = new Date(message.createdAt || Date.now()).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }); meta.appendChild(time);
  if (state.isOwner && message.senderRole === 'streamer' && message.recipientUid) {
    const recipient = state.fans.find((fan) => fan.uid === message.recipientUid);
    const recipientName = message.recipientName || recipient && recipient.profile && recipient.profile.nickname || (message.recipientUid === state.session.uid && state.session.profile && state.session.profile.nickname) || '팬';
    const label = document.createElement('span'); label.className = 'message-kind'; label.textContent = `${recipientName}에게 보냄`; meta.appendChild(label);
  }
  if (state.isOwner && message.senderRole === 'fan') {
    const reply = document.createElement('button'); reply.className = 'reply-action'; reply.type = 'button'; reply.textContent = '답변';
    reply.title = `${message.senderName || '팬'}에게 비공개 답변 보내기`;
    reply.addEventListener('click', () => setReply(message)); meta.appendChild(reply);
  }
  const canPinMessage = state.isOwner && ['streamer', 'fan'].includes(message.senderRole)
    && (message.senderRole === 'fan' || !message.recipientUid)
    && ['text', 'image'].includes(message.kind) && !message.pending && !!message.id;
  if (canPinMessage) {
    const pinned = state.pinnedMessagePointer && state.pinnedMessagePointer.messageId === message.id;
    const pin = document.createElement('button'); pin.className = `pin-message-action${pinned ? ' is-pinned' : ''}`; pin.type = 'button';
    pin.textContent = pinned ? '고정됨' : message.senderRole === 'fan' ? '모두에게 고정' : '고정';
    pin.title = pinned
      ? '상단에 고정된 메시지입니다. 위의 고정 메시지를 눌러 해제하세요.'
      : message.senderRole === 'fan'
        ? '고정하면 이 팬 메시지가 채팅방 참여자 모두에게 공개됩니다.'
        : '이 공개 메시지를 채팅방 상단에 고정해 모두에게 보여줘요.';
    pin.setAttribute('aria-label', pin.title);
    pin.disabled = !!state.pinActionPending || !!pinned;
    pin.addEventListener('click', () => setPinnedMessage(message.id));
    meta.appendChild(pin);
  }
  if (message.pending) { const pending = document.createElement('span'); pending.className = 'message-delivery-status'; pending.textContent = '전송 중'; meta.appendChild(pending); }
  stack.appendChild(meta);
  row.append(avatar, stack);
  return row;
}

async function loadStreamerLists() {
  const roomId = state.room.roomId;
  try {
    const [fansResult, requestsResult] = await Promise.all([
      call('messengerListFans', { roomId }), call('messengerListApplications', { roomId }),
    ]);
    if (!state.room || state.room.roomId !== roomId || !state.isOwner) return;
    state.fans = fansResult.fans || []; state.blockedFans = state.fans.filter((fan) => fan.status === 'blocked'); state.applications = requestsResult.applications || [];
    const currentApplicationUids = new Set(state.applications.map((application) => application.uid));
    state.knownApplicationUids = currentApplicationUids;
    renderFans(); renderBlockedFans(); renderApplications(); updateRecipientSelect();
  } catch (error) { showError(error); }
}

// 팬이 없을 때 다음 행동 안내(2026-11-22): 링크 공유 → 신청 승인 → 첫 공지.
function renderFansEmptyGuide(host) {
  host.className = 'fan-list fan-empty-guide';
  const title = document.createElement('strong'); title.textContent = '아직 승인된 팬이 없어요';
  const steps = document.createElement('ol');
  for (const text of ['방 링크를 방송·SNS에 공유해요', '신청 탭에서 팬을 승인해요', '모두에게 첫 공지를 남겨요']) {
    const li = document.createElement('li'); li.textContent = text; steps.appendChild(li);
  }
  const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'button button-primary';
  copy.textContent = '방 링크 복사'; copy.title = '팬이 바로 이 채팅방을 찾아오는 링크를 복사합니다';
  copy.addEventListener('click', async () => {
    const soopId = String(state.room && state.room.streamerSoopId || '').toLowerCase();
    const url = `${location.origin}${location.pathname}?streamer=${encodeURIComponent(soopId)}`;
    try { await navigator.clipboard.writeText(url); showToast('방 링크를 복사했어요.'); }
    catch (_) { window.prompt('아래 링크를 복사해 주세요.', url); }
  });
  const notice = document.createElement('button'); notice.type = 'button'; notice.className = 'button button-quiet';
  notice.textContent = '첫 공지 쓰기'; notice.title = '메시지 입력창으로 이동해 모두에게 보낼 글을 씁니다';
  notice.addEventListener('click', () => {
    const audience = document.getElementById('message-audience');
    if (audience && audience.querySelector('option[value="broadcast"]')) { audience.value = 'broadcast'; audience.dispatchEvent(new Event('change')); }
    const input = document.querySelector('.chat-composer textarea'); if (input) input.focus();
  });
  const actions = document.createElement('div'); actions.className = 'fan-empty-actions'; actions.append(copy, notice);
  host.append(title, steps, actions);
}

function renderFans() {
  const host = $('#fan-list'); host.replaceChildren();
  const activeFans = state.fans.filter((fan) => fan.status === 'active');
  if (!activeFans.length) { renderFansEmptyGuide(host); return; }
  host.className = 'fan-list';
  const all = document.createElement('button'); all.className = `fan-item${state.selectedFanUid ? '' : ' active'}`; all.type = 'button'; all.textContent = '모든 팬 대화';
  all.title = '모든 팬과의 대화를 함께 표시하기';
  all.addEventListener('click', () => { state.selectedFanUid = ''; renderFans(); renderTimeline(); }); host.appendChild(all);
  const keyword = state.fanSearchQuery.trim().toLocaleLowerCase();
  const visibleFans = keyword ? activeFans.filter((fan) => {
    const profile = fan.profile || {};
    return [profile.nickname, profile.soopId].some((value) => String(value || '').toLocaleLowerCase().includes(keyword));
  }) : activeFans;
  if (keyword && !visibleFans.length) {
    const empty = document.createElement('div'); empty.className = 'fan-search-empty'; empty.textContent = '검색 결과가 없습니다.'; host.appendChild(empty); return;
  }
  // 강조 메시지를 보낸 뒤 아직 스트리머가 그 팬에게 답하지 않았으면 맨 위에 ⭐로 보여 준다(불러온 대화 기준).
  const pendingHighlight = new Map();
  for (const message of state.messages || []) {
    if (message.senderRole === 'fan' && message.highlighted) pendingHighlight.set(message.senderUid, Math.max(pendingHighlight.get(message.senderUid) || 0, Number(message.createdAt) || 0));
  }
  for (const message of state.messages || []) {
    if (message.senderRole === 'streamer' && message.recipientUid && (pendingHighlight.get(message.recipientUid) || 0) <= Number(message.createdAt)) pendingHighlight.delete(message.recipientUid);
  }
  const orderedFans = [...visibleFans].sort((a, b) => (pendingHighlight.get(b.uid) || 0) - (pendingHighlight.get(a.uid) || 0));
  for (const fan of orderedFans) {
    const row = document.createElement('div'); row.className = 'fan-contact-row';
    const button = document.createElement('button'); button.type = 'button'; button.className = `fan-item${state.selectedFanUid === fan.uid ? ' active' : ''}`;
    const avatar = document.createElement('span'); avatar.className = 'mini-avatar';
    const profile = fan.profile || {};
    button.title = `${profile.nickname || '팬'} 대화 선택하기`;
    if (profile.avatarUrl) { const img = document.createElement('img'); img.src = profile.avatarUrl; img.alt = ''; avatar.appendChild(img); } else avatar.textContent = (profile.nickname || '✦').slice(0, 1);
    const meta = document.createElement('span'); meta.className = 'fan-meta'; const name = document.createElement('strong'); name.textContent = profile.nickname || '팬'; const id = document.createElement('small'); id.textContent = profile.soopId ? `SOOP ${profile.soopId}` : '팬'; meta.append(name, id); button.append(avatar, meta);
    if (pendingHighlight.has(fan.uid)) { const star = document.createElement('span'); star.className = 'fan-highlight-star'; star.textContent = '⭐'; star.title = '강조 메시지를 보냈어요 · 답장하면 사라져요'; button.appendChild(star); button.classList.add('has-highlight'); }
    button.addEventListener('click', () => { state.selectedFanUid = fan.uid; $('#member-action').hidden = false; $('#member-action').textContent = '차단'; $('#member-action').title = `${profile.nickname || '선택한 팬'} 차단`; renderFans(); renderTimeline(); });
    const roomself = document.createElement('button'); roomself.type = 'button'; roomself.className = 'fan-roomself-button'; roomself.textContent = '방셀 보내기'; roomself.setAttribute('aria-label', `${profile.nickname || '팬'}에게 방셀 보내기`); roomself.title = `${profile.nickname || '선택한 팬'}에게만 비공개 이미지 보내기`;
    roomself.addEventListener('click', (event) => {
      event.stopPropagation();
      openRoomselfDialog(fan);
    });
    row.append(button, roomself); host.appendChild(row);
  }
}

function openRoomselfDialog(fan) {
  if (!state.isOwner || !state.room || !fan || fan.status !== 'active') return;
  state.roomselfTargetUid = fan.uid;
  $('#roomself-recipient-copy').textContent = `${fan.profile && fan.profile.nickname || '선택한 팬'}님에게만 전달돼요. 갤러리에는 공개되지 않습니다.`;
  $('#roomself-file').value = ''; $('#roomself-preview').hidden = true; $('#roomself-preview').removeAttribute('src');
  $('#roomself-drop-empty').hidden = false; $('#roomself-file-meta').hidden = true; $('#roomself-drop').classList.remove('has-file');
  $('#roomself-send').disabled = true; $('#roomself-send').textContent = '이미지를 선택해 주세요';
  $('#roomself-status').hidden = true; openDialog('roomself-dialog');
}

async function uploadAndSendRoomself() {
  const file = $('#roomself-file').files && $('#roomself-file').files[0];
  const recipientUid = state.roomselfTargetUid;
  if (!file || !recipientUid || !state.room || file.size > 15 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) return;
  const button = $('#roomself-send'); const status = $('#roomself-status');
  button.disabled = true; button.textContent = '업로드 중…'; status.hidden = false; status.textContent = '비공개 버킷에 업로드하고 있습니다.';
  try {
    const prepared = await call('messengerRequestRoomselfUpload', { roomId: state.room.roomId, recipientUid, contentType: file.type, size: file.size });
    const response = await fetch(prepared.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    if (!response.ok) throw new Error('비공개 이미지 업로드에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    await call('messengerFinalizeRoomselfUpload', { imageId: prepared.imageId });
    closeDialog('roomself-dialog');
    await sendMessage('roomself', prepared.imageId, recipientUid);
  } catch (error) {
    button.disabled = false; button.textContent = '다시 시도';
    status.textContent = error.message || '이미지를 보내지 못했습니다.';
  }
}

function renderBlockedFans() {
  const host = $('#blocked-list'); host.replaceChildren();
  if (!state.blockedFans.length) { host.textContent = '차단된 팬이 없습니다.'; host.className = 'fan-list muted'; return; }
  host.className = 'fan-list';
  for (const fan of state.blockedFans) {
    const row = document.createElement('div'); row.className = 'fan-item';
    const meta = document.createElement('span'); meta.className = 'fan-meta'; const name = document.createElement('strong'); name.textContent = fan.profile.nickname || '팬'; const id = document.createElement('small'); id.textContent = fan.profile.soopId ? `SOOP ${fan.profile.soopId}` : '차단됨'; meta.append(name, id);
    const unblock = document.createElement('button'); unblock.type = 'button'; unblock.className = 'text-button'; unblock.textContent = '해제'; unblock.title = `${fan.profile.nickname || '팬'} 차단 해제`; unblock.addEventListener('click', async () => { try { await call('messengerSetMemberStatus', { roomId: state.room.roomId, uid: fan.uid, status: 'active' }); await loadStreamerLists(); } catch (error) { showError(error); } });
    row.append(meta, unblock); host.appendChild(row);
  }
}

function renderApplications() {
  const host = $('#request-list'); host.replaceChildren();
  $('#request-count').textContent = String(state.applications.length);
  updateAsideAttention();
  if (!state.applications.length) { host.textContent = '대기 중인 신청이 없습니다.'; return; }
  for (const application of state.applications) {
    const row = document.createElement('div'); row.className = 'request-item';
    const avatar = document.createElement('span'); avatar.className = 'mini-avatar';
    if (application.profile && application.profile.avatarUrl) { const img = document.createElement('img'); img.src = application.profile.avatarUrl; img.alt = ''; avatar.appendChild(img); } else avatar.textContent = (application.profile && application.profile.nickname || '✦').slice(0, 1);
    const meta = document.createElement('span'); meta.className = 'fan-meta'; const name = document.createElement('strong'); name.textContent = application.profile && application.profile.nickname || '팬'; const id = document.createElement('small'); id.textContent = application.profile && application.profile.soopId ? `SOOP ${application.profile.soopId}` : 'SOOP 아이디 없음'; const intro = document.createElement('small'); intro.className = 'request-intro'; intro.textContent = application.intro || '소개 없음'; meta.append(name, id, intro);
    const actions = document.createElement('span'); actions.className = 'request-actions';
    for (const [decision, label] of [['approved', '승인'], ['rejected', '거절']]) { const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.title = `${application.profile && application.profile.nickname || '팬'} 채팅 신청 ${label}`; if (decision === 'rejected') button.className = 'reject'; button.addEventListener('click', async () => { try { await call('messengerReviewApplication', { roomId: state.room.roomId, uid: application.uid, decision }); await loadStreamerLists(); } catch (error) { showError(error); } }); actions.appendChild(button); }
    row.append(avatar, meta, actions); host.appendChild(row);
  }
  updateAsideAttention();
}

function updateRecipientSelect() {
  const select = $('#direct-recipient'); select.replaceChildren();
  const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = '팬 선택'; select.appendChild(placeholder);
  for (const fan of state.fans.filter((x) => x.status === 'active')) { const option = document.createElement('option'); option.value = fan.uid; option.textContent = `${fan.profile.nickname || '팬'} · ${fan.profile.soopId || ''}`; select.appendChild(option); }
}

function setReply(message) {
  state.currentReply = message; $('#message-audience').value = 'direct'; $('#direct-recipient').hidden = false; $('#direct-recipient').value = message.senderUid;
  $('#replying-label').textContent = `${message.senderName || '팬'}에게 답변 중`;
  $('#replying-to').hidden = false; $('#message-input').focus();
}

// 내 메시지 강조하기(2026-11-21): 팬이 켜면 다음 글 1개를 스트리머 화면에서 눈에 띄게 보낸다(1캐시, 하루 3번).
function syncHighlightToggle() {
  const button = $('#highlight-toggle');
  if (!button) return;
  const usable = !!(state.room && !state.isOwner && !state.ghost && state.session && state.session.trusted);
  button.hidden = !usable;
  $('#highlight-tool-option').hidden = !usable;
  if (!usable) state.highlightNext = false;
  $('#highlight-chip').hidden = !state.highlightNext;
  $('#highlight-tool-option').classList.toggle('active', !!state.highlightNext);
  $('#highlight-tool-copy').textContent = state.highlightNext ? '켜짐 · 다시 누르면 꺼져요'
    : `다음 메시지 1개 · 1캐시 · ${Number.isFinite(state.highlightsLeft) ? `오늘 ${state.highlightsLeft}번 남음` : '하루 3번'}`;
  button.classList.toggle('active', !!state.highlightNext);
  button.setAttribute('aria-pressed', state.highlightNext ? 'true' : 'false');
  const left = Number.isFinite(state.highlightsLeft) ? ` · 오늘 ${state.highlightsLeft}번 남음` : ' · 하루 3번';
  button.title = state.highlightNext
    ? `다음 메시지를 강조해서 보내요(1캐시)${left} · 다시 누르면 꺼져요`
    : `다음 메시지를 스트리머 화면에서 눈에 띄게 보여 줘요 · 출시 기념 1캐시${left} · 답장을 약속하지는 않아요`;
}

async function sendMessage(kind = 'text', imageId = '', targetUid = '', messageText = null, audienceOverride = null, stickerId = '') {
  if (state.ghost) { showError({ message: '고스트 모드에서는 메시지를 보낼 수 없어요.' }); return; }
  if (!state.room || !state.session) return false;
  const preserveDraft = messageText !== null;
  const text = String(preserveDraft ? messageText : $('#message-input').value).trim();
  if (kind === 'text' && !text) return false;
  const audience = state.isOwner ? (audienceOverride || $('#message-audience').value) : 'direct';
  const recipientUid = state.isOwner ? (targetUid || (audience === 'direct' ? $('#direct-recipient').value : '')) : '';
  if (state.isOwner && audience === 'direct' && !recipientUid) { showError({ message: '다이렉트 메시지를 받을 팬을 선택해 주세요.' }); return false; }
  const room = state.room;
  const uid = state.session.uid;
  const isOwner = state.isOwner;
  const reply = state.currentReply;
  const recipientFan = recipientUid ? state.fans.find((fan) => fan.uid === recipientUid) : null;
  const messageId = api().push(api().ref(api().db, `streamerMessenger/chat/${room.roomId}/streamerTimeline`)).key;
  const highlight = !isOwner && kind === 'text' && !preserveDraft && !!state.highlightNext;
  const senderProfile = isOwner
    ? { nickname: room.streamerNickname || '스트리머', avatarUrl: room.streamerAvatarUrl || '' }
    : (state.session.profile || {});
  const message = {
    id: messageId, roomId: room.roomId, senderUid: uid,
    senderRole: isOwner ? 'streamer' : 'fan', senderName: senderProfile.nickname || (isOwner ? '스트리머' : '팬'),
    senderAvatarUrl: senderProfile.avatarUrl || '', createdAt: Date.now(), recipientUid: recipientUid || null,
    ...(recipientUid && recipientFan && recipientFan.profile && recipientFan.profile.nickname ? { recipientName: recipientFan.profile.nickname } : {}),
    kind, ...(kind === 'image' ? { galleryImageId: imageId } : kind === 'roomself' ? { roomselfImageId: imageId } : kind === 'emote' ? { stickerId } : { text }),
    scope: isOwner ? (recipientUid ? (reply && reply.id ? 'reply' : 'direct') : 'broadcast') : 'fan', pending: true,
    ...(highlight ? { highlighted: true } : {}),
    ...(reply && reply.id ? { replyToId: reply.id, replyToUid: reply.senderUid } : {}),
  };
  state.optimisticMessages.push(message);
  state.messages = combineMessages(state.olderMessages, state.olderPrivateMessages, state.olderBroadcastMessages, state.liveMessages, state.privateMessages, state.broadcastMessages, state.optimisticMessages);
  renderTimeline();
  if (kind === 'text' && !preserveDraft) $('#message-input').value = '';
  state.currentReply = null; $('#replying-to').hidden = true;
  try {
    if (highlight) { state.highlightNext = false; syncHighlightToggle(); }
    const sendResult = await call('messengerSendMessage', { roomId: room.roomId, clientMessageId: messageId, highlight, kind, text: kind === 'text' ? text : '', stickerId: kind === 'emote' ? stickerId : '', galleryImageId: kind === 'image' ? imageId : '', roomselfImageId: kind === 'roomself' ? imageId : '', recipientUid, replyToId: reply && reply.id, replyToUid: reply && reply.senderUid});
    if (state.room && state.room.roomId === room.roomId) {
      const optimistic = state.optimisticMessages.find((item) => item.id === messageId);
      if (optimistic) { optimistic.pending = false; renderTimeline(); }
    }
    if (highlight && sendResult) {
      state.highlightsLeft = Number(sendResult.highlightsLeft);
      syncHighlightToggle();
      showToast(`⭐ 강조해서 보냈어요 · 남은 캐시 ${Number(sendResult.remainingCash) || 0} · 오늘 강조 ${state.highlightsLeft}번 남음`);
    }
    return true;
  } catch (error) {
    if (state.room && state.room.roomId === room.roomId) {
      state.optimisticMessages = state.optimisticMessages.filter((item) => item.id !== messageId);
      state.messages = state.messages.filter((item) => item.id !== messageId);
      if (kind === 'text' && !preserveDraft && !$('#message-input').value) $('#message-input').value = text;
      if (highlight) { state.highlightNext = true; syncHighlightToggle(); }
      renderTimeline();
    }
    showError(error);
    return false;
  }
}

async function openImagePicker(targetUid = '') {
  if (!state.room) return;
  const targetFan = targetUid ? state.fans.find((fan) => fan.uid === targetUid && fan.status === 'active') : null;
  if (targetUid && (!state.isOwner || !targetFan)) { showError({ message: '참여 중인 팬에게만 방셀을 보낼 수 있어요.' }); return; }
  state.galleryTargetUid = targetFan ? targetFan.uid : '';
  $('#gallery-picker-copy').textContent = targetFan
    ? `${targetFan.profile && targetFan.profile.nickname || '선택한 팬'}님에게만 보낼 이미지예요. 이미지를 누르면 1:1 대화로 전송돼요.`
    : '이미지를 누르면 채팅으로 전송돼요. 새 사진은 아래에서 업로드할 수 있어요.';
  $('#gallery-image-list').innerHTML = '<div class="gallery-loading" role="status"><span class="loading-spinner" aria-hidden="true"></span><span>갤러리 사진을 불러오는 중…</span></div>'; $('#gallery-locked').hidden = true;
  $('#gallery-inline-upload-panel').hidden = true; $('#gallery-open-row').hidden = false;
  $('#gallery-inline-file').value = ''; $('#gallery-inline-filename').textContent = '선택한 파일 없음'; $('#gallery-inline-status').hidden = true; $('#gallery-inline-status').textContent = '';
  $('#gallery-inline-progress-row').hidden = true; $('#gallery-inline-progress').value = 0; $('#gallery-inline-progress-label').textContent = '0%';
  state.galleryStreamerId = '';
  openDialog('image-picker-dialog');
  await loadGalleryImages();
}

async function loadGalleryImages() {
  const room = state.room;
  if (!room) return;
  try {
    const result = await call('messengerGetGalleryImages', { roomId: room.roomId });
    if (!state.room || state.room.roomId !== room.roomId) return;
    if (result.linked === false) { $('#gallery-image-list').innerHTML = '<p class="muted">이 채팅방의 SOOP 아이디와 연결된 갤러리 스트리머를 찾지 못했어요. 프로필의 SOOP 아이디가 갤러리 스트리머 정보와 일치하는지 확인해 주세요.</p>'; return; }
    state.galleryStreamerId = result.streamerId || '';
    if (result.locked) { $('#gallery-locked').hidden = false; $('#gallery-image-list').innerHTML = '<p class="muted">해금 후 이미지를 선택할 수 있어요.</p>'; return; }
    const grid = $('#gallery-image-list'); grid.replaceChildren();
    const images = result.images || [];
    $('#gallery-inline-upload-panel').hidden = false;
    $('#gallery-open-row').hidden = false;
    for (const item of images) {
      state.galleryImages.set(item.imageId, item);
      const button = document.createElement('button'); button.className = 'gallery-image-button'; button.type = 'button'; button.title = new Date(item.createdAt).toLocaleDateString('ko-KR');
      const img = document.createElement('img'); img.src = item.thumbUrl || item.imageUrl; img.alt = '갤러리 이미지'; img.loading = 'lazy'; button.appendChild(img);
      button.addEventListener('click', async () => { const targetUid = state.galleryTargetUid; closeDialog('image-picker-dialog'); await sendMessage('image', item.imageId, targetUid); });
      grid.appendChild(button);
    }
    if (!images.length) grid.innerHTML = '<p class="muted">이 스트리머 갤러리에 등록된 사진이 아직 없습니다.</p>';
  } catch (error) {
    if (state.room && state.room.roomId === room.roomId && $('#image-picker-dialog').open) {
      $('#gallery-image-list').innerHTML = '<p class="muted">갤러리 사진을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>';
    }
    showError(error);
  }
}

function makeGalleryThumbnail(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      const width = image.naturalWidth; const height = image.naturalHeight;
      const scale = Math.min(1, 480 / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => blob ? resolve({ blob, width, height }) : reject(new Error('사진 미리보기를 만들지 못했습니다.')), 'image/jpeg', 0.82);
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진 파일을 읽을 수 없습니다.')); };
    image.src = url;
  });
}

function uploadGalleryBlobWithProgress(url, blob, contentType, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    request.timeout = 120000;
    request.setRequestHeader('Content-Type', contentType);
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.min(1, event.loaded / event.total));
    });
    request.addEventListener('load', () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new Error(`사진을 스토리지에 올리지 못했습니다. (HTTP ${request.status})`));
    });
    request.addEventListener('error', () => reject(new Error('스토리지 연결이 끊겨 사진을 올리지 못했습니다. 다시 시도해 주세요.')));
    request.addEventListener('abort', () => reject(new Error('사진 업로드가 취소되었습니다.')));
    request.addEventListener('timeout', () => reject(new Error('사진 업로드 응답이 지연되고 있습니다. 다시 시도해 주세요.')));
    request.send(blob);
  });
}

async function uploadGalleryImageFromPicker() {
  const fileInput = $('#gallery-inline-file');
  const file = fileInput.files && fileInput.files[0];
  const status = $('#gallery-inline-status');
  const button = $('#gallery-inline-upload');
  const progressRow = $('#gallery-inline-progress-row');
  const progress = $('#gallery-inline-progress');
  const progressLabel = $('#gallery-inline-progress-label');
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
  if (!state.room || !file) { status.textContent = '먼저 업로드할 사진을 선택해 주세요.'; status.hidden = false; return; }
  if (!allowedTypes.has(file.type)) { status.textContent = 'JPG, PNG, WebP, GIF 사진만 업로드할 수 있어요.'; status.hidden = false; return; }
  if (file.size > 15 * 1024 * 1024) { status.textContent = '사진 용량은 15MB 이하여야 해요.'; status.hidden = false; return; }
  const room = state.room;
  const streamerId = state.galleryStreamerId;
  if (!streamerId) { status.textContent = '이 채팅방의 스트리머 갤러리를 확인하지 못했습니다. 다시 열어 주세요.'; status.hidden = false; return; }
  const targetUid = state.galleryTargetUid;
  const setProgress = (value) => {
    const percent = Math.max(0, Math.min(100, Math.round(value)));
    progress.value = percent;
    progressLabel.textContent = `${percent}%`;
  };
  button.disabled = true; fileInput.disabled = true; $('#gallery-inline-category').disabled = true; button.textContent = '업로드 중…'; status.hidden = false; progressRow.hidden = false; setProgress(2); status.textContent = '사진 미리보기를 준비하고 있어요.';
  try {
    const thumb = await makeGalleryThumbnail(file);
    setProgress(5); status.textContent = '안전한 업로드 주소를 준비하고 있어요.';
    const prepared = await call('requestImageUpload', { contentType: file.type, fileSize: file.size, thumbFileSize: thumb.blob.size });
    setProgress(8); status.textContent = '원본 사진을 업로드하고 있어요.';
    await uploadGalleryBlobWithProgress(prepared.uploadUrl, file, file.type, (ratio) => setProgress(8 + ratio * 54));
    setProgress(64); status.textContent = '사진 미리보기를 업로드하고 있어요.';
    await uploadGalleryBlobWithProgress(prepared.thumbUploadUrl, thumb.blob, 'image/jpeg', (ratio) => setProgress(64 + ratio * 20));
    setProgress(85); status.textContent = '갤러리에 사진을 등록하고 있어요.';
    const streamerNameSnapshot = await api().get(api().ref(api().sharedDb, `streamerNames/${streamerId}`)).catch(() => null);
    const streamerName = streamerNameSnapshot && streamerNameSnapshot.val() || room.streamerNickname || '스트리머';
    await registerGalleryImageWithRetry({
      imageId: prepared.imageId, key: prepared.key, thumbKey: prepared.thumbKey,
      streamerId, streamerName,
      category: $('#gallery-inline-category').value, width: thumb.width, height: thumb.height,
    }, (attempt) => { status.textContent = `갤러리 등록 재시도 중… (${attempt}/3)`; setProgress(87); });
    fileInput.value = '';
    setProgress(94); status.textContent = '갤러리 등록 완료. 채팅방으로 보내고 있어요.';
    if (!state.room || state.room.roomId !== room.roomId) {
      status.textContent = '갤러리 등록은 완료했지만 현재 채팅방이 바뀌어 전송하지 않았어요. 갤러리에서 사진을 눌러 보내 주세요.';
      setProgress(100);
      if ($('#image-picker-dialog').open) await loadGalleryImages();
      return;
    }
    const delivered = await sendMessage('image', prepared.imageId, targetUid);
    if (!delivered) {
      status.textContent = '갤러리 등록은 완료했지만 채팅 전송에 실패했어요. 갤러리에서 사진을 눌러 다시 보내 주세요.';
      setProgress(100);
      if ($('#image-picker-dialog').open && state.room && state.room.roomId === room.roomId) await loadGalleryImages();
      return;
    }
    setProgress(100); status.textContent = '갤러리에 등록하고 채팅방에 보냈어요.';
    closeDialog('image-picker-dialog');
    showToast('사진을 갤러리에 등록하고 채팅방에 보냈어요.');
  } catch (error) {
    status.textContent = error.message || '사진 업로드에 실패했습니다.';
  } finally {
    button.disabled = false; fileInput.disabled = false; $('#gallery-inline-category').disabled = false; button.textContent = '갤러리에 등록하고 채팅으로 보내기';
  }
}

async function submitApplication() {
  if (!state.room) return;
  const errorEl = $('#application-error'); errorEl.hidden = true;
  try {
    const result = await call('messengerApplyToRoom', { roomId: state.room.roomId, password: $('#application-password').value, intro: state.roomAutoJoin ? '' : $('#application-intro').value });
    closeDialog('application-dialog');
    if (result && result.status === 'approved') {
      // 바로 입장: 참여방 목록에 넣고 채팅방을 연다.
      const room = state.room;
      upsertRoom(room);
      await selectRoom(room);
      return;
    }
    showError({ message: '대화 신청을 보냈습니다. 스트리머가 확인하면 알려드릴게요.' });
  } catch (error) { errorEl.textContent = error.message || '신청을 보내지 못했습니다.'; errorEl.hidden = false; }
}

async function openOwnRoom() {
  // This is also reached after automatic session restoration; in that case the browser may reject
  // fullscreen and the in-chat control provides a user-gesture fallback.
  const fullscreenAttempt = beginChatFullscreenRequest();
  // 속도(2026-11-22): 이미 아는 내 방이면 방 준비 호출을 기다리지 않고 바로 연다(호출은 뒤에서 처리).
  const knownRoom = state.session && state.session.ownRoom;
  if (knownRoom && knownRoom.roomId) {
    setRoomEntryLoading(true, knownRoom);
    try {
      const background = call('messengerEnsureRoom').then((result) => {
        if (!state.session || !result || !result.room) return;
        state.session.ownRoom = result.room; syncHeader(); upsertRoom(result.room);
        if (state.room && state.room.roomId === result.room.roomId) state.room = { ...state.room, ...result.room };
      }).catch((error) => console.warn('채팅방 상태를 새로 확인하지 못했습니다.', error));
      subscribeOwnerApplications(knownRoom);
      const enteredFullscreen = await settleChatFullscreenRequest(fullscreenAttempt, true);
      await openChat(knownRoom, true);
      notifyChatFullscreenFallback(enteredFullscreen);
      void background;
    } catch (error) {
      await settleChatFullscreenRequest(fullscreenAttempt, false);
      showError(error);
    } finally { setRoomEntryLoading(false); }
    return;
  }
  setRoomEntryLoading(true);
  try {
    const result = await call('messengerEnsureRoom');
    state.session.ownRoom = result.room;
    subscribeOwnerApplications(result.room);
    syncHeader();
    upsertRoom(result.room);
    const room = result.room;
    const enteredFullscreen = await settleChatFullscreenRequest(fullscreenAttempt, true);
    await openChat(room, true);
    notifyChatFullscreenFallback(enteredFullscreen);
    if (result.created) { prepareRoomSettings(); openDialog('room-settings-dialog'); }
  } catch (error) {
    await settleChatFullscreenRequest(fullscreenAttempt, false);
    showError(error);
  }
  finally { setRoomEntryLoading(false); }
}

async function saveRoomSettings() {
  const visibility = $('#room-visibility').value;
  const saveButton = $('#save-room-settings');
  if (saveButton.dataset.saving === 'true') return;
  if (saveButton.dataset.saved === 'true') {
    closeDialog('room-settings-dialog'); saveButton.dataset.saved = 'false'; return;
  }
  saveButton.dataset.saving = 'true'; saveButton.disabled = true; saveButton.textContent = '저장 중…';
  try {
    const repeatTextDelaySeconds = Number($('#room-repeat-text-delay').value);
    const repeatLinkDelaySeconds = Number($('#room-repeat-link-delay').value);
    if (![repeatTextDelaySeconds, repeatLinkDelaySeconds].every((value) => Number.isInteger(value) && value >= 0 && value <= 3600)) {
      throw new Error('반복 차단 시간은 0~3600초 사이의 정수로 입력해 주세요.');
    }
    const settings = { roomId: state.room.roomId, visibility, regeneratePassword: state.regenerateRoomPassword, locked: $('#room-locked').checked, repeatTextDelaySeconds, repeatLinkDelaySeconds, memberPolicy: $('#room-member-policy').value };
    if (state.room.roomType !== 'test') settings.broadcastHistoryEnabled = $('#room-broadcast-history-enabled').checked;
    const result = await call('messengerUpdateRoom', settings);
    state.room = result.room; state.regenerateRoomPassword = false; renderRoomState(state.room); upsertRoom(result.room);
    if (result.generatedPassword) {
      $('#generated-room-password').value = result.generatedPassword;
      $('#generated-password-wrap').hidden = false;
      $('#room-password-copy-status').textContent = '비밀번호를 복사해 팬에게 전달하세요. 이 창을 닫으면 다시 확인할 수 없습니다.';
      $('#room-password-copy-status').hidden = false;
      $('#room-visibility').disabled = true; $('#room-locked').disabled = true; $('#room-broadcast-history-enabled').disabled = true; $('#room-repeat-text-delay').disabled = true; $('#room-repeat-link-delay').disabled = true; $('#room-member-policy').disabled = true; $('#regenerate-room-password').disabled = true;
      saveButton.textContent = '완료'; saveButton.dataset.saved = 'true';
      updateRoomPasswordControls();
    } else {
      saveButton.textContent = '설정 저장'; saveButton.dataset.saved = 'false';
      closeDialog('room-settings-dialog');
    }
  } catch (error) {
    saveButton.textContent = '설정 저장'; saveButton.dataset.saved = 'false';
    showError(error);
  } finally {
    saveButton.dataset.saving = 'false'; saveButton.disabled = false;
  }
}

function updateRoomPasswordControls() {
  const isPrivate = $('#room-visibility').value === 'private';
  const needsNewPassword = isPrivate && (state.room.visibility !== 'private' || state.regenerateRoomPassword);
  $('#room-password-wrap').hidden = !isPrivate;
  $('#regenerate-room-password').hidden = !isPrivate || state.room.visibility !== 'private';
  $('#regenerate-room-password').textContent = state.regenerateRoomPassword ? '발급 예약 취소' : '새 비밀번호 발급';
  $('#room-password-help').textContent = needsNewPassword
    ? '저장하면 전달하기 쉬운 새 비밀번호를 자동 발급합니다.'
    : '현재 비밀번호는 다시 확인할 수 없습니다. 새로 발급하면 기존 비밀번호는 사용할 수 없게 됩니다.';
  $('#room-member-policy-wrap').hidden = !needsNewPassword;
  if (!isPrivate) state.regenerateRoomPassword = false;
}

function prepareRoomSettings() {
  $('#room-visibility').value = state.room.visibility || 'public';
  $('#room-locked').checked = state.room.locked === true;
  $('#room-broadcast-history-row').hidden = state.room.roomType === 'test';
  $('#room-broadcast-history-enabled').checked = state.room.broadcastHistoryEnabled !== false;
  $('#room-repeat-text-delay').value = String(Number(state.room.repeatTextDelaySeconds) || 0);
  $('#room-repeat-link-delay').value = String(Number(state.room.repeatLinkDelaySeconds) || 0);
  $('#room-member-policy').value = 'keep';
  $('#room-visibility').disabled = false; $('#room-locked').disabled = false; $('#room-broadcast-history-enabled').disabled = false; $('#room-repeat-text-delay').disabled = false; $('#room-repeat-link-delay').disabled = false; $('#room-member-policy').disabled = false; $('#regenerate-room-password').disabled = false;
  state.regenerateRoomPassword = false;
  $('#generated-room-password').value = '';
  $('#generated-password-wrap').hidden = true;
  $('#room-password-copy-status').hidden = true;
  $('#save-room-settings').textContent = '설정 저장';
  $('#save-room-settings').dataset.saved = 'false';
  updateRoomPasswordControls();
}

async function copyRoomPassword() {
  const input = $('#generated-room-password');
  input.focus(); input.select(); input.setSelectionRange(0, input.value.length);
  try {
    await navigator.clipboard.writeText(input.value);
    $('#room-password-copy-status').textContent = '비밀번호를 복사했습니다. 팬에게 붙여넣어 전달하세요.';
  } catch (_) {
    const copied = document.execCommand('copy');
    $('#room-password-copy-status').textContent = copied ? '비밀번호를 복사했습니다. 팬에게 붙여넣어 전달하세요.' : '비밀번호를 선택했습니다. 복사해 팬에게 전달하세요.';
  }
}

async function discardRoom() {
  const ok = await api().confirmDialog('채팅방, 참여자, 대기 신청과 대화 보관 파일을 폐기합니다. 신고 보존 중인 자료는 보관 기간까지 유지됩니다. 방을 폐기할까요?');
  if (!ok) return;
  try {
    await call('messengerDiscardRoom', { roomId: state.room.roomId });
    const result = await call('messengerEnsureRoom');
    state.session.ownRoom = result.room; subscribeOwnerApplications(result.room); syncHeader(); upsertRoom(result.room);
    closeDialog('room-settings-dialog'); leaveChat();
    showError({ message: '새 채팅방을 만들었습니다. 공개/비공개 설정을 확인해 주세요.' });
  }
  catch (error) { showError(error); }
}

function leaveChat() {
  document.dispatchEvent(new CustomEvent('messenger:room-closed'));
  state.ghost = false; state.ghostSnapshot = null;
  $('#ghost-banner').hidden = true;
  setMobileQuickMenuOpen(false, false);
  setAsideDrawerOpen(false, false);
  closeDialog('room-clips-dialog');
  closeDialog('room-watch-party-dialog');
  closeDialog('room-market-add-dialog');
  clearSubscriptions();
  clearRoomWatchPartyLocal();
  resetRoomToolVideo();
  state.room = null; state.activeView = 'directory'; state.selectedFanUid = '';
  state.roomMarketSelectedStockId = '';
  exitChatFullscreen();
  state.miniGame = null; state.miniGameSelectedLane = -1; state.miniGameSelectedId = '';
  state.activeRoomTool = ''; state.roomToolTabKeys = ''; state.renderedMiniGameId = '';
  $('#room-tools-sticky-slot').hidden = true;
  $('#room-tool-market-slide').hidden = true;
  $('#room-tool-mini-game-slide').hidden = true;
  $('#room-tool-video-slide').hidden = true;
  $('#room-market-panel').hidden = true;
  $('#mini-game-active').hidden = true;
  closeDialog('mini-game-dialog');
  state.messages = []; state.liveMessages = []; state.olderMessages = [];
  state.privateMessages = []; state.broadcastMessages = [];
  state.olderPrivateMessages = []; state.olderBroadcastMessages = [];
  state.archivedMessageMore = { owner: null, private: null, broadcast: null };
  archivedInitialLoadRoomId = '';
  clearNewMessagePreview();
  state.optimisticMessages = []; state.galleryImages.clear(); state.imageUrls.clear();
  $('#page-shell').classList.remove('chat-open');
  document.body.classList.remove('messenger-chat-open');
  $('#chat-view').hidden = true; $('#directory-view').hidden = false;
  $('#toggle-streamer-aside').hidden = true;
  syncMobileQuickActionPlacement();
  syncMobileChatViewport();
}

function switchAside(tab) {
  state.asideTab = tab;
  document.querySelectorAll('.aside-tab').forEach((button) => button.classList.toggle('active', button.dataset.listTab === tab));
  $('#fan-search-wrap').hidden = tab !== 'fans';
  $('#fan-list').hidden = tab !== 'fans'; $('#request-list').hidden = tab !== 'requests';
  $('#blocked-list').hidden = tab !== 'blocked';
  if (tab === 'requests') markApplicationsSeen();
}

async function showAdmin() {
  if (!state.session || !state.session.isAdmin) return;
  leaveChat(); $('#directory-view').hidden = true; $('#admin-view').hidden = false;
  adminState.reportStatus = $('#admin-report-status').value || 'pending';
  adminState.reports = []; adminState.reportCursor = null; adminState.reportHasMore = false;
  adminState.bans = []; adminState.banCursor = null; adminState.banHasMore = false; adminState.bansLoaded = false;
  $('#admin-report-list').textContent = '신고 목록을 불러옵니다.';
  $('#admin-audit-list').textContent = '관리 기록을 불러옵니다.';
  $('#admin-ban-status').textContent = 'UID를 확인하면 메신저 및 전체 서비스 정지 상태가 표시됩니다.';
  $('#admin-ban-actions').hidden = true;
  $('#admin-ban-uid').value = ''; $('#admin-ban-reason').value = '';
  $('#admin-ban-list').textContent = '계정 탭을 열면 목록을 불러옵니다.';
  switchAdminTab('reports');
  await loadAdminReportPage(true);
}

async function loadAdminReportPage(reset = false) {
  if (adminState.reportsLoading) return;
  if (reset) {
    adminState.reportStatus = $('#admin-report-status').value || 'pending';
    adminState.reports = []; adminState.reportCursor = null; adminState.reportHasMore = false;
    $('#admin-report-list').textContent = '신고 목록을 불러옵니다.';
  }
  adminState.reportsLoading = true;
  $('#admin-report-refresh').disabled = true; $('#admin-report-load-more').disabled = true;
  try {
    const result = await call('messengerAdminGetDashboard', {
      reportStatus: adminState.reportStatus,
      reportCursor: reset ? null : adminState.reportCursor,
    });
    $('#admin-pending-count').textContent = String(result.summary && result.summary.pendingReports || 0);
    $('#admin-ban-count').textContent = String(result.summary && result.summary.activeBans || 0);
    renderAdminAudit(result.auditLog || []);
    adminState.reports.push(...(Array.isArray(result.reports) ? result.reports : []));
    adminState.reportCursor = result.reportPage && result.reportPage.nextCursor || null;
    adminState.reportHasMore = !!(result.reportPage && result.reportPage.hasMore);
    renderAdminReports(adminState.reports);
    $('#admin-report-load-more').hidden = !adminState.reportHasMore;
  } catch (error) {
    if (reset) $('#admin-report-list').textContent = error.message || '신고 목록을 불러오지 못했습니다.';
    else showError(error);
  } finally {
    adminState.reportsLoading = false;
    $('#admin-report-refresh').disabled = false; $('#admin-report-load-more').disabled = false;
  }
}

function renderAdminReports(reports) {
  const host = $('#admin-report-list'); host.replaceChildren();
  if (!reports.length) { host.textContent = adminState.reportStatus === 'pending' ? '대기 중인 신고가 없습니다.' : '이 상태의 신고가 없습니다.'; return; }
  const reasonLabels = { harassment: '욕설·괴롭힘', spam: '도배·스팸·광고', privacy: '개인정보 노출', sexual: '성적 콘텐츠', impersonation: '사칭·기만', other: '기타' };
  for (const report of reports) {
    const card = document.createElement('article'); card.className = 'admin-report-card';
    const copy = document.createElement('div');
    const status = report.status || 'pending';
    const statusLabel = ({ pending: '대기', reviewed: '확인 완료', dismissed: '기각' })[status] || status;
    const title = document.createElement('strong'); title.textContent = `신고 ${statusLabel} · ${new Date(report.createdAt || 0).toLocaleString('ko-KR')}`;
    const reason = document.createElement('p'); reason.textContent = `${reasonLabels[report.reasonCategory] || report.reason || '사유 없음'}${report.reasonDetail ? ` · ${report.reasonDetail}` : ''}`;
    const details = document.createElement('p'); details.textContent = `신고 ID ${report.id} · 신고자 ${report.reporterUid || '확인 불가'} · 대상 ${report.targetUid || '확인 불가'} · 방 ${report.roomId || '확인 불가'}`;
    const range = document.createElement('p'); range.textContent = `대화 범위 ${new Date(report.rangeStart || 0).toLocaleString('ko-KR')} – ${new Date(report.rangeEnd || 0).toLocaleString('ko-KR')}`;
    copy.append(title, reason, details, range);
    if (report.reviewNote) { const note = document.createElement('p'); note.className = 'admin-report-note'; note.textContent = `최근 처리 의견: ${report.reviewNote}`; copy.appendChild(note); }
    const actions = document.createElement('div'); actions.className = 'report-actions';
    const detailButton = document.createElement('button'); detailButton.type = 'button'; detailButton.textContent = '증거·처리 보기'; detailButton.addEventListener('click', async () => { try { await showReportEvidence(report.id); } catch (error) { showError(error); } }); actions.appendChild(detailButton);
    if (status === 'pending' && report.targetUid) {
      const restrictButton = document.createElement('button'); restrictButton.type = 'button'; restrictButton.textContent = '계정 제한 확인'; restrictButton.addEventListener('click', () => { $('#admin-ban-uid').value = report.targetUid; switchAdminTab('accounts'); checkMessengerBan(); }); actions.appendChild(restrictButton);
    }
    card.append(copy, actions); host.appendChild(card);
  }
}

function renderAdminAudit(entries) {
  const host = $('#admin-audit-list'); host.replaceChildren();
  if (!entries.length) { host.textContent = '관리 기록이 없습니다.'; return; }
  const labels = { 'report.submit': '신고 접수', 'report.view': '신고 증거 열람', 'report.private-image.view': '비공개 이미지 증거 열람', 'report.reviewed': '신고 확인 완료', 'report.dismissed': '신고 기각', 'report.reopened': '신고 재검토 대기', 'account.status.view': '계정 제한 상태 조회', 'account.ban': '메신저 이용 정지', 'account.unban': '메신저 이용 정지 해제' };
  for (const entry of entries) {
    const row = document.createElement('article'); row.className = 'admin-audit-card';
    const title = document.createElement('strong'); title.textContent = labels[entry.action] || entry.action || '관리 조치';
    const meta = document.createElement('p'); meta.textContent = `${new Date(entry.at || 0).toLocaleString('ko-KR')} · 작업자 UID ${entry.actorUid || '확인 불가'}`;
    const detail = document.createElement('small'); detail.textContent = entry.detail || '';
    row.append(title, meta, detail); host.appendChild(row);
  }
}

function formatVisitorHour(hour) {
  const date = new Date(`${hour}:00:00Z`);
  if (!Number.isFinite(date.getTime())) return '--';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', hourCycle: 'h23' }).format(date);
}

function formatVisitorDay(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day.slice(5, 7)}/${day.slice(8, 10)}` : '--/--';
}

const ADMIN_USAGE_CACHE_KEY = 'streamerMessenger.adminUsage.v2';
const ADMIN_USAGE_CACHE_TTL = 15 * 60 * 1000;

function formatUsageBytes(value) {
  if (value === null || value === undefined || value === '') return '자료 없음';
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return '자료 없음';
  if (bytes < 1000) return `${Math.round(bytes)} B`;
  const units = ['kB', 'MB', 'GB', 'TB'];
  let amount = bytes / 1000;
  let unit = 0;
  while (amount >= 1000 && unit < units.length - 1) { amount /= 1000; unit += 1; }
  return `${new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 }).format(amount)} ${units[unit]}`;
}

function formatUsageCost(value) {
  if (value === null || value === undefined || value === '') return '자료 부족';
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0
    ? `$${new Intl.NumberFormat('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 8 }).format(amount)}`
    : '자료 부족';
}

function sumUsageMetric(rows, key) {
  const values = rows.map((row) => row && row[key] !== null && row[key] !== undefined ? Number(row[key]) : NaN).filter(Number.isFinite);
  return { total: values.reduce((sum, value) => sum + value, 0), observedDays: values.length };
}

function formatUsageQuantity(value, suffix) {
  return Number.isFinite(Number(value))
    ? `${new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 }).format(Number(value))} ${suffix}`
    : '자료 없음';
}

function renderAdminUsageAnalytics(report) {
  const daysInput = $('#admin-usage-days');
  const rawDays = Number(daysInput.value);
  const days = Math.min(30, Math.max(1, Number.isInteger(rawDays) ? rawDays : 7));
  daysInput.value = String(days);
  const daily = Array.isArray(report && report.daily) ? report.daily : [];
  const selected = daily.slice(-days);
  const expectedDays = Math.min(days, daily.length);
  const functionEgress = sumUsageMetric(selected, 'functionSentBytes');
  const functionRequests = sumUsageMetric(selected, 'functionRequests');
  const functionCpu = sumUsageMetric(selected, 'functionCpuVcpuSeconds');
  const functionMemory = sumUsageMetric(selected, 'functionMemoryGibibyteSeconds');
  const messengerRtdbEgress = sumUsageMetric(selected, 'messengerRtdbSentBytes');
  const metricLabel = (metric) => `${metric.observedDays}/${expectedDays}일 측정`;
  $('#admin-usage-functions-egress').textContent = functionEgress.observedDays ? formatUsageBytes(functionEgress.total) : '자료 없음';
  $('#admin-usage-functions-requests').textContent = functionRequests.observedDays ? new Intl.NumberFormat('ko-KR').format(functionRequests.total) : '자료 없음';
  $('#admin-usage-functions-cpu').textContent = functionCpu.observedDays ? formatUsageQuantity(functionCpu.total, '초') : '자료 없음';
  $('#admin-usage-functions-memory').textContent = functionMemory.observedDays ? formatUsageQuantity(functionMemory.total, 'GiB·초') : '자료 없음';
  $('#admin-usage-rtdb-egress').textContent = messengerRtdbEgress.observedDays ? formatUsageBytes(messengerRtdbEgress.total) : '자료 없음';
  $('#admin-usage-functions-egress').nextElementSibling.textContent = `messenger 함수 이름 기준 · ${metricLabel(functionEgress)}`;
  $('#admin-usage-functions-requests').nextElementSibling.textContent = `messenger 함수 이름 기준 · ${metricLabel(functionRequests)}`;
  $('#admin-usage-rtdb-egress').nextElementSibling.textContent = `전용 DB Monitoring · ${metricLabel(messengerRtdbEgress)}`;

  const variableValues = selected.map((row) => row && row.estimate && row.estimate.trackedVariableUsd !== null && row.estimate.trackedVariableUsd !== undefined ? Number(row.estimate.trackedVariableUsd) : NaN).filter(Number.isFinite);
  const variableTotal = variableValues.reduce((sum, value) => sum + value, 0);
  $('#admin-usage-variable-cost').textContent = variableValues.length ? formatUsageCost(variableTotal) : '자료 부족';
  $('#admin-usage-variable-cost-note').textContent = `${variableValues.length}/${expectedDays}일 계산 가능 · Functions 요청·CPU·메모리 + 전용 RTDB 송신량 공개 단가`;
  const current = report && report.current || {};
  const storageEstimate = current.storageMonthlyEstimate || {};
  $('#admin-usage-storage-cost').textContent = storageEstimate.trackedUsdPerMonth !== null && storageEstimate.trackedUsdPerMonth !== undefined && Number.isFinite(Number(storageEstimate.trackedUsdPerMonth)) ? `${formatUsageCost(storageEstimate.trackedUsdPerMonth)}/월` : '자료 부족';
  const r2StorageCost = storageEstimate.r2UsdPerMonth;
  const rtdbStorageCost = storageEstimate.rtdbUsdPerMonth;
  $('#admin-usage-storage-cost-note').textContent = r2StorageCost !== null && r2StorageCost !== undefined && rtdbStorageCost !== null && rtdbStorageCost !== undefined
    ? `R2 ${formatUsageCost(r2StorageCost)} + RTDB ${formatUsageCost(rtdbStorageCost)} 공개 단가`
    : 'R2 또는 RTDB 저장량 측정 자료 부족';
  const r2 = current.r2 || {};
  $('#admin-usage-r2-storage').textContent = r2.bytes !== undefined ? formatUsageBytes(r2.bytes) : '자료 없음';
  $('#admin-usage-r2-storage-time').textContent = r2.measuredAt
    ? `${new Date(r2.measuredAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} 측정${r2.complete === false ? ' · 페이지 상한으로 하한값' : ''}`
    : 'R2 저장량을 아직 측정하지 않았습니다.';
  const messengerRtdbStorage = current.messengerRtdbStorage || {};
  $('#admin-usage-rtdb-storage').textContent = messengerRtdbStorage.bytes !== undefined ? formatUsageBytes(messengerRtdbStorage.bytes) : '자료 없음';
  $('#admin-usage-rtdb-storage-time').textContent = messengerRtdbStorage.sampledDay
    ? `${messengerRtdbStorage.sampledDay} 표본 · 최대 하루 반영 지연 가능`
    : 'RTDB 저장량 표본이 아직 없습니다.';
  $('#admin-usage-price-date').textContent = report && report.priceEffectiveDate || '—';
  const sourceStatus = report && report.sources || {};
  const unavailable = Object.entries(sourceStatus).filter(([, value]) => !value || value.available !== true).map(([key]) => key);
  const generatedAt = report && report.generatedAt ? new Date(report.generatedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '확인 불가';
  const historyText = report && report.historyFrom && report.historyThrough ? ` · 일별 ${report.historyFrom}~${report.historyThrough}` : '';
  $('#admin-usage-updated').textContent = `정적 집계 생성 ${generatedAt}${historyText}${unavailable.length ? ` · 측정 대기/실패 ${unavailable.length}개 항목` : ''}`;

  const body = $('#admin-usage-table-body');
  body.replaceChildren();
  const visibleRows = selected.slice().reverse();
  if (!visibleRows.length) {
    const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 5; td.textContent = '선택한 기간의 집계 자료가 없습니다.'; tr.appendChild(td); body.appendChild(tr);
    return;
  }
  for (const row of visibleRows) {
    const tr = document.createElement('tr');
    const values = [
      formatVisitorDay(row.day),
      row.functionRequests !== null && row.functionRequests !== undefined && Number.isFinite(Number(row.functionRequests)) ? new Intl.NumberFormat('ko-KR').format(Number(row.functionRequests)) : '자료 없음',
      formatUsageBytes(row.functionSentBytes),
      formatUsageBytes(row.messengerRtdbSentBytes),
      formatUsageCost(row.estimate && row.estimate.trackedVariableUsd),
    ];
    for (const value of values) { const td = document.createElement('td'); td.textContent = value; tr.appendChild(td); }
    tr.firstElementChild.title = row.day || '';
    body.appendChild(tr);
  }
}

function readAdminUsageCache(uid) {
  try {
    const cache = JSON.parse(sessionStorage.getItem(ADMIN_USAGE_CACHE_KEY) || 'null');
    if (!cache || cache.uid !== uid || !cache.report || Date.now() - Number(cache.cachedAt) > ADMIN_USAGE_CACHE_TTL) return null;
    return cache;
  } catch (_) { return null; }
}

async function loadAdminUsageAnalytics(force = false) {
  if (!state.session?.isAdmin || adminState.usageLoading) return;
  const uid = state.session.uid;
  const cached = !force && readAdminUsageCache(uid);
  if (cached) {
    adminState.usageReport = cached.report;
    adminState.usageCachedAt = Number(cached.cachedAt) || 0;
    renderAdminUsageAnalytics(cached.report);
    $('#admin-usage-updated').textContent += ' · 이 탭에서 15분간 캐시';
    return;
  }
  adminState.usageLoading = true;
  $('#admin-usage-refresh').disabled = true;
  $('#admin-usage-updated').textContent = '비공개 정적 집계를 불러옵니다.';
  try {
    const report = await call('messengerAdminGetUsageAnalytics', {});
    if (!state.session?.isAdmin || state.session.uid !== uid) return;
    adminState.usageReport = report || null;
    adminState.usageCachedAt = Date.now();
    if (report) {
      try { sessionStorage.setItem(ADMIN_USAGE_CACHE_KEY, JSON.stringify({ uid, cachedAt: adminState.usageCachedAt, report })); } catch (_) { /* cache is optional */ }
      renderAdminUsageAnalytics(report);
    } else {
      $('#admin-usage-updated').textContent = '사용량 집계가 아직 준비되지 않았습니다.';
    }
  } catch (error) {
    $('#admin-usage-updated').textContent = error.message || '사용량 집계를 불러오지 못했습니다.';
    $('#admin-usage-table-body').replaceChildren();
    const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 5; td.textContent = '관리자 집계를 불러오지 못했습니다.'; tr.appendChild(td); $('#admin-usage-table-body').appendChild(tr);
  } finally {
    adminState.usageLoading = false;
    $('#admin-usage-refresh').disabled = false;
  }
}

function renderVisitorChart(chart, items, period) {
  chart.replaceChildren();
  if (!items.length) {
    chart.textContent = '접속 기록이 없습니다.';
    return;
  }
  chart.style.gridTemplateColumns = `repeat(${items.length}, minmax(0, 1fr))`;
  chart.style.minWidth = period === 'day' ? `max(100%, ${items.length * 24}px)` : '650px';
  const maxPeak = Math.max(1, ...items.map((item) => Number(item.peak) || 0));
  items.forEach((item) => {
    const peak = Math.max(0, Number(item.peak) || 0);
    const labelText = period === 'day' ? formatVisitorDay(item.day) : `${formatVisitorHour(item.hour)}시`;
    const column = document.createElement('div');
    column.className = 'admin-visitor-hour';
    column.title = period === 'day' ? `${item.day} · 최고 ${peak}명` : `${labelText} 시간대 · 최고 ${peak}명`;
    const value = document.createElement('small');
    value.className = 'admin-visitor-hour-value';
    value.textContent = peak ? String(peak) : '·';
    const rail = document.createElement('div');
    rail.className = 'admin-visitor-hour-rail';
    const bar = document.createElement('span');
    bar.className = 'admin-visitor-hour-bar';
    bar.style.height = `${peak ? Math.max(5, (peak / maxPeak) * 100) : 2}%`;
    rail.appendChild(bar);
    const label = document.createElement('small');
    label.className = 'admin-visitor-hour-label';
    label.textContent = labelText;
    column.append(value, rail, label);
    chart.appendChild(column);
  });
}

function renderAdminVisitorAnalytics(data) {
  const hourly = Array.isArray(data.hourly) ? data.hourly : [];
  const daily = Array.isArray(data.daily) ? data.daily : [];
  const peakHour = data.peakHour && Number(data.peakHour.peak) > 0 ? data.peakHour : null;
  $('#admin-visitor-recent-count').textContent = Number(data.recentCount) || 0;
  $('#admin-visitor-peak-count').textContent = peakHour ? Number(peakHour.peak) : 0;
  $('#admin-visitor-peak-time').textContent = peakHour ? `${formatVisitorHour(peakHour.hour)}시 시간대` : '아직 수집된 최고값이 없습니다.';
  $('#admin-visitor-updated').textContent = `조회 ${new Date(data.sampledAt || Date.now()).toLocaleString('ko-KR')}`;
  $('#admin-visitor-days').value = String(Math.min(30, Math.max(1, Number(data.days) || 7)));
  renderVisitorChart($('#admin-visitor-daily-chart'), daily, 'day');
  renderVisitorChart($('#admin-visitor-chart'), hourly, 'hour');
}

async function loadAdminVisitorAnalytics() {
  if (!state.session?.isAdmin || adminState.visitorsLoading) return;
  adminState.visitorsLoading = true;
  const daysInput = $('#admin-visitor-days');
  const requestedDays = Number(daysInput.value);
  const days = Math.min(30, Math.max(1, Number.isInteger(requestedDays) ? requestedDays : 7));
  daysInput.value = String(days);
  $('#admin-visitor-refresh').disabled = true;
  $('#admin-visitor-updated').textContent = '접속 통계를 불러옵니다.';
  try {
    const result = await call('messengerAdminGetVisitorAnalytics', { days });
    renderAdminVisitorAnalytics(result || {});
  } catch (error) {
    $('#admin-visitor-updated').textContent = error.message || '접속 통계를 불러오지 못했습니다.';
    $('#admin-visitor-daily-chart').textContent = '접속 통계를 불러오지 못했습니다.';
    $('#admin-visitor-chart').textContent = '접속 통계를 불러오지 못했습니다.';
  } finally {
    adminState.visitorsLoading = false;
    $('#admin-visitor-refresh').disabled = false;
  }
}

function switchAdminTab(tab) {
  document.querySelectorAll('[data-admin-tab]').forEach((button) => button.classList.toggle('active', button.dataset.adminTab === tab));
  ['reports', 'accounts', 'visitors', 'usage', 'audit', 'test'].forEach((name) => { $(`#admin-pane-${name}`).hidden = name !== tab; });
  if (tab === 'accounts' && !adminState.bansLoaded && !adminState.bansLoading) loadAdminBanPage(true);
  if (tab === 'visitors') loadAdminVisitorAnalytics();
  if (tab === 'usage') loadAdminUsageAnalytics();
  if (tab === 'test' && !adminState.testAccountsLoading) loadAdminTestAccounts();
}

async function loadAdminTestAccounts() {
  if (!state.session?.isAdmin || adminState.testAccountsLoading) return;
  adminState.testAccountsLoading = true;
  $('#admin-test-refresh').disabled = true;
  $('#admin-test-room-status').textContent = '테스트방과 계정 목록을 불러옵니다.';
  try {
    const result = await call('messengerAdminListTestAccounts');
    adminState.testAccounts = Array.isArray(result.accounts) ? result.accounts : [];
    adminState.testRoom = result.room || null;
    adminState.testAccountsLoaded = true;
    renderAdminTestAccounts();
  } catch (error) {
    $('#admin-test-room-status').textContent = error.message || '테스트 환경을 불러오지 못했습니다.';
  } finally {
    adminState.testAccountsLoading = false;
    $('#admin-test-refresh').disabled = false;
  }
}

function renderAdminTestAccounts() {
  const host = $('#admin-test-account-list');
  const roomStatus = $('#admin-test-room-status');
  const roomExists = !!adminState.testRoom;
  const hostAccount = adminState.testAccounts.find((account) => account.active && account.role === 'host');
  $('#admin-test-create-host').hidden = !!hostAccount;
  $('#admin-test-create-participant').disabled = !roomExists || !hostAccount;
  $('#admin-test-open-room').disabled = !roomExists;
  roomStatus.textContent = roomExists
    ? `테스트방 준비 완료 · ${adminState.testRoom.memberCount || 0}명 참여 · 관리자와 등록 계정만 입장 가능`
    : '테스트방이 아직 없습니다. 진행자 계정을 만들면 비공개 테스트방이 함께 생성됩니다.';
  host.replaceChildren();
  if (!adminState.testAccounts.length) {
    const empty = document.createElement('p'); empty.className = 'muted'; empty.textContent = '등록된 테스트 계정이 없습니다.'; host.appendChild(empty); return;
  }
  adminState.testAccounts.forEach((account) => {
    const row = document.createElement('article'); row.className = 'admin-test-account-row';
    const details = document.createElement('div'); details.className = 'admin-test-account-details';
    const title = document.createElement('strong'); title.textContent = `${account.label} · ${account.role === 'host' ? '진행자' : '참여자'}`;
    const uid = document.createElement('small'); uid.textContent = `UID ${account.uid}`;
    const status = document.createElement('small'); status.textContent = account.active ? '활성' : '비활성';
    details.append(title, uid, status);
    row.append(details);
    if (account.active) {
      const use = document.createElement('button'); use.type = 'button'; use.className = 'button button-quiet'; use.textContent = '이 계정으로 테스트';
      use.title = `${account.label} 계정으로 전환해 테스트방에 입장합니다. 관리자 로그인은 별도 세션에 유지됩니다.`;
      use.setAttribute('aria-label', `${account.label} 계정으로 테스트방 입장`);
      use.addEventListener('click', async () => {
        use.disabled = true;
        try { await api().enterTestAccount(account.uid); }
        catch (error) { showError(error); use.disabled = false; }
      });
      row.appendChild(use);
    }
    host.appendChild(row);
  });
}

async function createAdminTestAccount(role) {
  if (!state.session?.isAdmin) return;
  const hostButton = $('#admin-test-create-host'); const participantButton = $('#admin-test-create-participant');
  hostButton.disabled = true; participantButton.disabled = true;
  try {
    const result = await call('messengerAdminCreateTestAccount', { role });
    showToast(`${result.label} 계정을 만들고 테스트방에 등록했어요.`);
    adminState.testAccountsLoaded = false;
    await loadAdminTestAccounts();
  } catch (error) { showError(error); }
  finally { hostButton.disabled = false; participantButton.disabled = false; }
}

async function openAdminTestRoom() {
  if (!state.session?.isAdmin) return;
  try {
    const result = await call('messengerAdminJoinTestRoom');
    await selectRoom(result.room);
  } catch (error) { showError(error); }
}

async function loadAdminBanPage(reset = false) {
  if (adminState.bansLoading) return;
  if (reset) {
    adminState.bans = []; adminState.banCursor = null; adminState.banHasMore = false;
    $('#admin-ban-list').textContent = '정지 계정 목록을 불러옵니다.';
  }
  adminState.bansLoading = true;
  $('#admin-ban-refresh').disabled = true; $('#admin-ban-load-more').disabled = true;
  try {
    const result = await call('messengerAdminGetDashboard', { includeBans: true, includeReports: false, banCursor: reset ? null : adminState.banCursor });
    adminState.bans.push(...(Array.isArray(result.bans) ? result.bans : []));
    adminState.banCursor = result.banPage && result.banPage.nextCursor || null;
    adminState.banHasMore = !!(result.banPage && result.banPage.hasMore);
    adminState.bansLoaded = true;
    $('#admin-ban-count').textContent = String(result.summary && result.summary.activeBans || 0);
    renderAdminBans();
    $('#admin-ban-load-more').hidden = !adminState.banHasMore;
  } catch (error) { $('#admin-ban-list').textContent = error.message || '정지 계정 목록을 불러오지 못했습니다.'; }
  finally { adminState.bansLoading = false; $('#admin-ban-refresh').disabled = false; $('#admin-ban-load-more').disabled = false; }
}

function renderAdminBans() {
  const host = $('#admin-ban-list'); host.replaceChildren();
  const query = $('#admin-ban-search').value.trim().toLowerCase();
  const filtered = adminState.bans.filter((ban) => !query || String(ban.uid || '').toLowerCase().includes(query));
  if (!filtered.length) { host.textContent = query ? '불러온 페이지에 일치하는 UID가 없습니다. 다음 페이지도 확인해 주세요.' : '메신저 전용 정지 계정이 없습니다.'; return; }
  for (const ban of filtered) {
    const row = document.createElement('article'); row.className = 'admin-ban-row';
    const copy = document.createElement('div');
    const uid = document.createElement('strong'); uid.textContent = ban.uid;
    const detail = document.createElement('p'); detail.textContent = `${ban.reason || '사유 없음'} · ${new Date(ban.at || 0).toLocaleString('ko-KR')}`;
    copy.append(uid, detail);
    const button = document.createElement('button'); button.type = 'button'; button.className = 'button button-quiet'; button.textContent = '상태 확인'; button.addEventListener('click', () => { $('#admin-ban-uid').value = ban.uid; checkMessengerBan(); });
    row.append(copy, button); host.appendChild(row);
  }
}

async function checkMessengerBan() {
  const uid = $('#admin-ban-uid').value.trim();
  const status = $('#admin-ban-status'); const actions = $('#admin-ban-actions');
  status.textContent = '상태를 확인하고 있습니다.'; actions.hidden = true;
  try {
    const result = await call('messengerAdminGetBanStatus', { uid });
    const ban = result.ban;
    const lines = [];
    if (result.globalBan) lines.push(`전체 서비스 정지 중 · ${result.globalBan.reason || '사유 없음'} · ${new Date(result.globalBan.at || 0).toLocaleString('ko-KR')} (해제는 통합관리센터에서 처리)`);
    else lines.push('전체 서비스 정지 상태가 아닙니다.');
    if (ban) lines.push(`메신저 전용 정지 중 · ${ban.reason || '사유 없음'} · ${new Date(ban.at || 0).toLocaleString('ko-KR')}`);
    else lines.push('메신저 전용 정지 상태가 아닙니다.');
    if (result.isAdmin) lines.push('관리자 계정은 메신저 이용 정지 대상이 아닙니다.');
    status.textContent = lines.join(' ');
    $('#admin-ban-submit').hidden = !!ban || !!result.isAdmin; $('#admin-unban-submit').hidden = !ban;
    $('#admin-ban-reason').value = '';
    actions.hidden = !!result.isAdmin;
  } catch (error) { status.textContent = error.message || '계정 상태를 확인하지 못했습니다.'; }
}

async function setMessengerBan(banned) {
  const uid = $('#admin-ban-uid').value.trim();
  const reason = $('#admin-ban-reason').value.trim();
  if (banned && !reason) { showError({ message: '정지 사유를 입력해 주세요.' }); return; }
  if (!(await api().confirmDialog(banned ? '이 계정의 메신저 이용을 정지할까요? 다른 서비스에는 적용되지 않습니다.' : '이 계정의 메신저 이용 정지를 해제할까요?'))) return;
  const button = banned ? $('#admin-ban-submit') : $('#admin-unban-submit'); button.disabled = true;
  try {
    await call('messengerAdminSetBan', { uid, banned, reason });
    await showAdmin();
    $('#admin-ban-uid').value = uid;
    await checkMessengerBan();
    switchAdminTab('accounts');
    showToast(banned ? '메신저 이용을 정지했습니다.' : '메신저 이용 정지를 해제했습니다.');
  } catch (error) { showError(error); }
  finally { button.disabled = false; }
}

async function showReportEvidence(reportId) {
  const result = await call('messengerAdminGetReportDetail', { reportId });
  adminState.currentReport = result.report;
  const report = result.report || {};
  const status = report.status || 'pending';
  const statusLabel = ({ pending: '대기', reviewed: '확인 완료', dismissed: '기각' })[status] || status;
  const reasonLabels = { harassment: '욕설·괴롭힘', spam: '도배·스팸·광고', privacy: '개인정보 노출', sexual: '성적 콘텐츠', impersonation: '사칭·기만', other: '기타' };
  const meta = $('#report-detail-meta'); meta.replaceChildren();
  const summary = [
    `상태: ${statusLabel}`,
    `신고 ID: ${report.id || reportId}`,
    `신고자 UID: ${report.reporterUid || '확인 불가'}`,
    `대상 UID: ${report.targetUid || '확인 불가'}`,
    `방 ID: ${report.roomId || '확인 불가'}`,
    `접수 시각: ${new Date(report.createdAt || 0).toLocaleString('ko-KR')}`,
    `신고 사유: ${reasonLabels[report.reasonCategory] || report.reason || '사유 없음'}${report.reasonDetail ? ` · ${report.reasonDetail}` : ''}`,
    `대화 범위: ${new Date(report.rangeStart || 0).toLocaleString('ko-KR')} – ${new Date(report.rangeEnd || 0).toLocaleString('ko-KR')}`,
  ];
  if (report.reviewedAt) summary.push(`최근 처리: ${new Date(report.reviewedAt).toLocaleString('ko-KR')} · 작업자 UID ${report.reviewedBy || '확인 불가'}${report.reviewNote ? ` · ${report.reviewNote}` : ''}`);
  summary.forEach((text) => { const line = document.createElement('p'); line.textContent = text; meta.appendChild(line); });
  $('#report-review-note').value = '';
  $('#report-mark-reviewed').hidden = status !== 'pending';
  $('#report-mark-dismissed').hidden = status !== 'pending';
  $('#report-reopen').hidden = status === 'pending';
  const host = $('#report-evidence-list'); host.replaceChildren();
  for (const message of result.evidence || []) {
    const row = document.createElement('article'); row.className = 'report-evidence-item';
    const label = document.createElement('small'); label.textContent = `${message.senderName || '사용자'} · ${new Date(message.createdAt || 0).toLocaleString('ko-KR')}`;
    const body = document.createElement('p'); body.textContent = message.kind === 'image' ? `갤러리 이미지 첨부 (${message.galleryImageId})` : message.kind === 'roomself' ? '비공개 방셀 이미지' : message.kind === 'emote' ? `${state.emoteCatalog.find((sticker) => sticker.id === message.stickerId)?.label || '감정표현'} 스티커` : (message.text || '');
    row.append(label, body);
    if (message.kind === 'image') {
      if (message.reportImageUrl) { const image = document.createElement('img'); image.src = message.reportImageUrl; image.alt = '신고 증거 이미지'; image.loading = 'lazy'; image.className = 'report-evidence-image'; row.appendChild(image); }
      else { const unavailable = document.createElement('small'); unavailable.textContent = '원본 이미지가 삭제되어 표시할 수 없습니다.'; row.appendChild(unavailable); }
    } else if (message.kind === 'roomself' && message.roomselfImageId) {
      try {
        const imageData = await call('messengerAdminGetReportRoomselfImage', { reportId, imageId: message.roomselfImageId });
        const image = document.createElement('img'); image.src = roomselfDataUrl(imageData); image.alt = '신고된 비공개 방셀 증거'; image.className = 'report-evidence-image'; row.appendChild(image);
      } catch (_) { const unavailable = document.createElement('small'); unavailable.textContent = '비공개 이미지 보존 기간이 끝났거나 불러올 수 없습니다.'; row.appendChild(unavailable); }
    }
    host.appendChild(row);
  }
  if (!host.children.length) host.textContent = '보관된 대화 증거가 없습니다.';
  openDialog('report-detail-dialog');
}

async function updateAdminReportStatus(status) {
  const report = adminState.currentReport;
  if (!report || !report.id) return;
  const note = $('#report-review-note').value.trim();
  if (!note) { showError({ message: '처리 의견을 입력해 주세요.' }); return; }
  const action = ({ reviewed: '확인 완료', dismissed: '기각', pending: '대기 상태로 되돌리기' })[status] || '처리';
  if (!(await api().confirmDialog(`신고를 ${action}로 처리할까요?\n처리 의견: ${note}`))) return;
  const buttons = ['#report-mark-reviewed', '#report-mark-dismissed', '#report-reopen'].map((selector) => $(selector));
  buttons.forEach((button) => { button.disabled = true; });
  try {
    await call('messengerAdminUpdateReport', { reportId: report.id, status, reviewNote: note });
    closeDialog('report-detail-dialog');
    adminState.currentReport = null;
    if (status === 'pending') $('#admin-report-status').value = 'pending';
    showToast(status === 'pending' ? '신고를 대기 상태로 되돌렸습니다.' : `신고를 ${action} 처리했습니다.`);
    await loadAdminReportPage(true);
  } catch (error) { showError(error); }
  finally { buttons.forEach((button) => { button.disabled = false; }); }
}

function openProfile() {
  if (!state.session || !state.session.trusted) { openDialog('auth-dialog'); return; }
  const profile = state.session.profile || {};
  $('#profile-soop-nickname').value = profile.nickname || (state.session.streamer && state.session.streamer.nickname) || '';
  $('#profile-soop-id').value = profile.soopId || (state.session.streamer && state.session.streamer.soopId) || '';
  updateProfilePreview();
  openDialog('profile-dialog');
}

function updateProfilePreview() {
  const image = $('#profile-avatar-preview');
  const fallback = $('#avatar-fallback');
  const src = avatarUrl($('#profile-soop-id').value);
  image.hidden = true;
  fallback.hidden = false;
  image.onload = () => { image.hidden = false; fallback.hidden = true; };
  image.onerror = () => { image.hidden = true; fallback.hidden = false; };
  if (src) {
    image.src = src;
    if (image.complete && image.naturalWidth > 0) { image.hidden = false; fallback.hidden = true; }
  } else image.removeAttribute('src');
}

async function saveProfile() {
  const saveButton = $('#save-profile');
  if (saveButton.dataset.saving === 'true') return;
  const nickname = $('#profile-soop-nickname').value.trim(); const soopId = $('#profile-soop-id').value.trim().toLowerCase();
  if (!nickname || !soopId) { showError({ message: 'SOOP 닉네임과 아이디를 입력해 주세요.' }); return; }
  if (nickname.length > 12 || /[<>\x00-\x1f\x7f]/.test(nickname) || !/^[a-z0-9]{2,20}$/.test(soopId)) { showError({ message: '닉네임은 12자 이하, SOOP 아이디는 영문 소문자와 숫자 2~20자로 입력해 주세요.' }); return; }
  const originalText = saveButton.textContent;
  saveButton.dataset.saving = 'true'; saveButton.disabled = true; saveButton.textContent = '저장 중…';
  try {
    await call('updateGalleryProfile', { nickname, soopId });
    await api().refreshSession(api().auth.currentUser);
    closeDialog('profile-dialog');
    showToast('프로필 저장 완료');
  } catch (error) { showError(error); }
  finally { saveButton.dataset.saving = 'false'; saveButton.disabled = false; saveButton.textContent = originalText; }
}

async function enableNotifications() {
  if (!('Notification' in window)) { showError({ message: '이 브라우저는 알림을 지원하지 않습니다.' }); return; }
  const permission = await Notification.requestPermission();
  if (permission === 'granted') showError({ message: '브라우저 알림을 사용할 수 있습니다.' });
}

function showNewMessageNotification(message) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
  if (message.senderUid === state.session.uid) return;
  const n = new Notification('새 메신저 메시지', { body: '새 메시지가 도착했어요.', icon: message.senderAvatarUrl || undefined, tag: `messenger-${message.id}` });
  n.onclick = () => { window.focus(); n.close(); };
}


function bindEvents() {
  bindRoomToolControls();
  bindRoomWatchPartyControls();
  window.addEventListener('resize', () => {
    scheduleMobileChatViewportSync();
    syncMobileQuickActionPlacement();
    renderChatFullscreenButton();
  }, { passive: true });
  window.addEventListener('orientationchange', () => {
    mobileChatRestingViewportHeight = 0;
    scheduleMobileChatViewportSync();
  }, { passive: true });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) {
      const exitedOwnedFullscreen = state.chatFullscreenOwned;
      state.chatFullscreenOwned = false;
      if (exitedOwnedFullscreen && state.activeView === 'chat' && state.room) state.chatFullscreenRecovery = true;
    } else {
      state.chatFullscreenRecovery = false;
    }
    if (!document.body.classList.contains('messenger-keyboard-open')) mobileChatRestingViewportHeight = 0;
    renderChatFullscreenButton();
    scheduleMobileChatViewportSync();
  });
  window.visualViewport?.addEventListener('resize', scheduleMobileChatViewportSync, { passive: true });
  window.visualViewport?.addEventListener('scroll', scheduleMobileChatViewportSync, { passive: true });
  document.addEventListener('focusin', (event) => {
    if (event.target?.id === 'message-input' && isActiveMobileChat()) {
      const timeline = $('#timeline');
      mobileChatFollowLatestOnKeyboard = !!timeline
        && timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight <= 64;
    }
    scheduleMobileChatViewportSync();
  });
  document.addEventListener('focusout', scheduleMobileChatViewportSync);
  syncMobileQuickActionPlacement();
  syncMobileChatViewport();
  renderChatFullscreenButton();
  $('#toggle-mobile-quick-menu').addEventListener('click', () => {
    setMobileQuickMenuOpen(!document.body.classList.contains('messenger-quick-menu-open'));
  });
  $('#close-mobile-quick-menu').addEventListener('click', () => setMobileQuickMenuOpen(false));
  $('#mobile-quick-menu-backdrop').addEventListener('click', () => setMobileQuickMenuOpen(false));
  $('#mobile-quick-menu').addEventListener('click', (event) => {
    const action = event.target.closest('button, a');
    if (action && action.id !== 'close-mobile-quick-menu') setMobileQuickMenuOpen(false, false);
  });
  $('#toggle-mobile-room-tools').addEventListener('click', () => {
    setMobileRoomToolsOpen(!state.mobileRoomToolsOpen);
  });
  $('#toggle-chat-fullscreen').addEventListener('click', enterChatFullscreenFromButton);
  $('#open-emote-picker').addEventListener('click', openEmotePicker);
  $('#close-emote-picker').addEventListener('click', () => closeDialog('emote-picker-dialog'));
  $('#emote-picker-dialog').addEventListener('click', (event) => { if (event.target === $('#emote-picker-dialog')) closeDialog('emote-picker-dialog'); });
  $('#toggle-streamer-aside').addEventListener('click', () => {
    if (Date.now() < asideSwipeSuppressClickUntil) return;
    const isOpen = $('.chat-layout').classList.contains('is-aside-open');
    if (!isOpen && state.unseenApplicationUids.size) switchAside('requests');
    setAsideDrawerOpen(!isOpen);
  });
  $('#close-streamer-aside').addEventListener('click', () => setAsideDrawerOpen(false));
  $('#chat-aside-backdrop').addEventListener('click', () => setAsideDrawerOpen(false));
  document.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]')) return;
    if (state.activeView === 'chat' && state.room && !event.repeat && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
      const textEntry = path.some((node) => node instanceof Element
        && (node.matches('input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"]), [data-lexical-editor="true"]') || node.isContentEditable));
      const shortcut = String(event.key || '').toLowerCase();
      if (!textEntry && (event.code === 'KeyE' || shortcut === 'e' || shortcut === 'ㄷ')) {
        event.preventDefault();
        event.stopPropagation();
        openEmotePicker();
        return;
      }
    }
    if (event.key === 'Escape' && !$('#attachment-tools-panel').hidden) {
      event.preventDefault(); setAttachmentToolsOpen(false); $('#toggle-attachment-tools').focus(); return;
    }
    const quickMenuOpen = document.body.classList.contains('messenger-quick-menu-open');
    if (quickMenuOpen && event.key === 'Escape') {
      event.preventDefault(); setMobileQuickMenuOpen(false); return;
    }
    if (quickMenuOpen && event.key === 'Tab') {
      const focusable = Array.from($('#mobile-quick-menu').querySelectorAll('button:not([disabled]):not([hidden]),a[href]:not([hidden]),select:not([disabled]):not([hidden]),input:not([disabled]):not([hidden])'));
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      return;
    }
    if (event.key === 'Escape' && $('.chat-layout')?.classList.contains('is-aside-open')) {
      event.preventDefault(); setAsideDrawerOpen(false);
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!state.isOwner || !window.matchMedia('(max-width: 680px)').matches || event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const openHandle = target.closest('#toggle-streamer-aside');
    const aside = target.closest('#streamer-aside');
    if (openHandle) asideSwipeStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, action: 'open' };
    else if (aside && $('.chat-layout')?.classList.contains('is-aside-open') && !target.closest('button, input, select, textarea, a')) {
      asideSwipeStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, action: 'close' };
    } else asideSwipeStart = null;
  }, { passive: true });
  document.addEventListener('pointerup', (event) => {
    if (!asideSwipeStart || asideSwipeStart.pointerId !== event.pointerId) return;
    const swipe = asideSwipeStart; asideSwipeStart = null;
    const deltaX = event.clientX - swipe.x;
    const deltaY = event.clientY - swipe.y;
    const crossedThreshold = Math.abs(deltaX) >= 54 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25;
    if (!crossedThreshold || (swipe.action === 'open' && deltaX < 0) || (swipe.action === 'close' && deltaX > 0)) return;
    event.preventDefault();
    asideSwipeSuppressClickUntil = Date.now() + 450;
    setAsideDrawerOpen(swipe.action === 'open');
  }, { passive: false });
  document.addEventListener('pointercancel', () => { asideSwipeStart = null; }, { passive: true });
  window.addEventListener('resize', () => setAsideDrawerOpen(false, false), { passive: true });
  $('#fan-search').addEventListener('input', () => {
    state.fanSearchQuery = $('#fan-search').value;
    $('#clear-fan-search').hidden = !state.fanSearchQuery;
    renderFans();
  });
  $('#clear-fan-search').addEventListener('click', () => {
    $('#fan-search').value = '';
    state.fanSearchQuery = '';
    $('#clear-fan-search').hidden = true;
    renderFans();
    $('#fan-search').focus();
  });
  $('#new-message-preview').addEventListener('click', () => {
    const timeline = $('#timeline');
    clearNewMessagePreview();
    if (timeline) timeline.scrollTo({ top: timeline.scrollHeight, behavior: 'smooth' });
  });
  $('#timeline').addEventListener('scroll', () => {
    const timeline = $('#timeline');
    if (state.newMessagePreview && timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight < 56) clearNewMessagePreview();
    if (isActiveMobileChat() && !document.body.classList.contains('messenger-keyboard-open')) {
      mobileChatFollowLatestOnKeyboard = timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight <= 64;
    }
    if (timeline.scrollTop <= 36 && state.hasOlderMessages) loadOlderMessages();
  }, { passive: true });
  $('#profile-button').addEventListener('click', openProfile);
  $('#create-room-button').addEventListener('click', openOwnRoom);
  $('#admin-tab-button').addEventListener('click', showAdmin);
  document.querySelectorAll('[data-admin-tab]').forEach((button) => button.addEventListener('click', () => switchAdminTab(button.dataset.adminTab)));
  $('#admin-test-refresh').addEventListener('click', loadAdminTestAccounts);
  $('#admin-test-create-host').addEventListener('click', () => createAdminTestAccount('host'));
  $('#admin-test-create-participant').addEventListener('click', () => createAdminTestAccount('participant'));
  $('#admin-test-open-room').addEventListener('click', openAdminTestRoom);
  $('#exit-test-mode').addEventListener('click', async () => {
    try { await api().exitTestAccount(); }
    catch (error) { showError(error); }
  });
  $('#admin-check-ban').addEventListener('click', checkMessengerBan);
  $('#admin-ban-submit').addEventListener('click', () => setMessengerBan(true));
  $('#admin-unban-submit').addEventListener('click', () => setMessengerBan(false));
  $('#admin-report-status').addEventListener('change', () => loadAdminReportPage(true));
  $('#admin-report-refresh').addEventListener('click', () => loadAdminReportPage(true));
  $('#admin-report-load-more').addEventListener('click', () => loadAdminReportPage(false));
  $('#admin-visitor-refresh').addEventListener('click', loadAdminVisitorAnalytics);
  $('#admin-usage-refresh').addEventListener('click', () => loadAdminUsageAnalytics(true));
  $('#admin-usage-days').addEventListener('change', () => { if (adminState.usageReport) renderAdminUsageAnalytics(adminState.usageReport); });
  $('#admin-ban-refresh').addEventListener('click', () => loadAdminBanPage(true));
  $('#admin-ban-load-more').addEventListener('click', () => loadAdminBanPage(false));
  $('#admin-ban-search').addEventListener('input', renderAdminBans);
  $('#admin-visitor-days').addEventListener('change', loadAdminVisitorAnalytics);
  $('#report-mark-reviewed').addEventListener('click', () => updateAdminReportStatus('reviewed'));
  $('#report-mark-dismissed').addEventListener('click', () => updateAdminReportStatus('dismissed'));
  $('#report-reopen').addEventListener('click', () => updateAdminReportStatus('pending'));
  $('#close-admin').addEventListener('click', () => { $('#admin-view').hidden = true; $('#directory-view').hidden = false; });
  $('#room-search').addEventListener('input', renderRooms);
  $('#my-rooms-button').addEventListener('click', openMyRoomsDialog);
  $('#close-my-rooms').addEventListener('click', () => closeDialog('my-rooms-dialog'));
  $('#open-mini-game').addEventListener('click', openMiniGameDialog);
  $('#close-mini-game').addEventListener('click', () => closeDialog('mini-game-dialog'));
  $('#mini-game-start').addEventListener('click', () => updateMiniGame('start'));
  $('#mini-game-clear').addEventListener('click', () => updateMiniGame('finish'));
  $('#toggle-mini-game-card').addEventListener('click', () => setMiniGameCollapsed(!state.miniGameCollapsed));
  $('#toggle-room-market').addEventListener('click', () => setRoomMarketCollapsed(!$('#room-market-content').hidden));
  $('#add-room-stock').addEventListener('click', openRoomMarketAddDialog);
  $('#close-room-market-add').addEventListener('click', () => closeDialog('room-market-add-dialog'));
  $('#room-market-search').addEventListener('input', renderRoomMarketSearchResults);
  $('#room-market-buy').addEventListener('click', () => executeRoomMarketTrade('buy'));
  $('#room-market-sell').addEventListener('click', () => executeRoomMarketTrade('sell'));
  $('#back-to-directory').addEventListener('click', leaveChat);
  $('#chat-donation-link').addEventListener('click', openDonationDialog);
  $('#close-donation-dialog').addEventListener('click', () => closeDialog('donation-dialog'));
  $('#donation-notice-button').addEventListener('click', sendDonationNotice);
  $('#export-chat-button').addEventListener('click', openExportDialog);
  $('#export-text').addEventListener('click', () => exportConversation('text'));
  $('#export-image').addEventListener('click', () => exportConversation('image'));
  $('#submit-application').addEventListener('click', submitApplication);
  $('#ghost-enter').addEventListener('click', () => enterGhostRoom(state.room));
  $('#toggle-attachment-tools').addEventListener('click', () => setAttachmentToolsOpen($('#attachment-tools-panel').hidden));
  $('#attachment-tools-panel').addEventListener('click', (event) => {
    if (event.target.closest('.attachment-tool-option')) setAttachmentToolsOpen(false);
  });
  document.addEventListener('pointerdown', (event) => {
    if ($('#attachment-tools-panel').hidden) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target && !target.closest('#attachment-tools')) setAttachmentToolsOpen(false);
  });
  $('#open-image-picker').addEventListener('click', () => openImagePicker());
  bindRoomClipControls();
  $('#close-image-picker').addEventListener('click', () => closeDialog('image-picker-dialog'));
  $('#image-viewer-close').addEventListener('click', () => closeDialog('image-viewer-dialog'));
  $('#image-viewer-dialog').addEventListener('click', (event) => { if (event.target === $('#image-viewer-dialog')) closeDialog('image-viewer-dialog'); });
  $('#image-viewer-dialog').addEventListener('close', () => { imageViewerToken += 1; $('#image-viewer-image').removeAttribute('src'); });
  $('#close-roomself').addEventListener('click', () => closeDialog('roomself-dialog'));
  // 방셀 전송 시 안내(2026-12-07): 보내기 창 위에 작은 안내 창을 겹쳐 띄운다. 닫으면 보내기 창은 그대로.
  $('#roomself-notice-open').addEventListener('click', () => openDialog('roomself-notice-dialog'));
  ['#close-roomself-notice', '#roomself-notice-ok'].forEach((sel) => $(sel).addEventListener('click', () => closeDialog('roomself-notice-dialog')));
  $('#roomself-file').addEventListener('change', () => {
    const file = $('#roomself-file').files && $('#roomself-file').files[0]; const preview = $('#roomself-preview'); const button = $('#roomself-send'); const status = $('#roomself-status');
    const showEmpty = () => { preview.hidden = true; $('#roomself-drop-empty').hidden = false; $('#roomself-file-meta').hidden = true; $('#roomself-drop').classList.remove('has-file'); };
    if (!file) { showEmpty(); button.disabled = true; return; }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 15 * 1024 * 1024) {
      showEmpty(); status.hidden = false; status.textContent = 'JPG, PNG, WebP, GIF 형식의 15MB 이하 이미지를 선택해 주세요.'; button.disabled = true; return;
    }
    if (preview.src.startsWith('blob:')) URL.revokeObjectURL(preview.src);
    status.hidden = true; preview.src = URL.createObjectURL(file); preview.hidden = false; button.disabled = false; button.textContent = '선택한 팬에게 비공개 전송';
    $('#roomself-drop-empty').hidden = true; $('#roomself-drop').classList.add('has-file');
    $('#roomself-file-name').textContent = `${file.name} · ${file.size >= 1048576 ? (file.size / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(file.size / 1024)) + 'KB'}`; $('#roomself-file-meta').hidden = false;
  });
  // 사진 끌어다 놓기·다른 사진 고르기(2026-12-07)
  $('#roomself-file-change').addEventListener('click', () => $('#roomself-file').click());
  ['dragenter', 'dragover'].forEach((type) => $('#roomself-drop').addEventListener(type, (event) => { event.preventDefault(); $('#roomself-drop').classList.add('dragging'); }));
  ['dragleave', 'drop'].forEach((type) => $('#roomself-drop').addEventListener(type, () => $('#roomself-drop').classList.remove('dragging')));
  $('#roomself-drop').addEventListener('drop', (event) => {
    event.preventDefault(); const files = event.dataTransfer && event.dataTransfer.files; if (!files || !files.length) return;
    const input = $('#roomself-file'); input.files = files; input.dispatchEvent(new Event('change'));
  });
  $('#roomself-send').addEventListener('click', uploadAndSendRoomself);
  $('#gallery-inline-upload').addEventListener('click', uploadGalleryImageFromPicker);
  $('#gallery-inline-file').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    $('#gallery-inline-filename').textContent = file ? file.name : '선택한 파일 없음';
    $('#gallery-inline-status').hidden = true;
    $('#gallery-inline-progress-row').hidden = true; $('#gallery-inline-progress').value = 0; $('#gallery-inline-progress-label').textContent = '0%';
  });
  $('#send-message').addEventListener('click', () => sendMessage('text'));
  $('#highlight-tool-option').addEventListener('click', () => { state.highlightNext = !state.highlightNext; syncHighlightToggle(); setAttachmentToolsOpen(false); if (state.highlightNext) $('#message-input').focus(); });
  $('#highlight-chip-off').addEventListener('click', () => { state.highlightNext = false; syncHighlightToggle(); });
  $('#highlight-toggle').addEventListener('click', () => { state.highlightNext = !state.highlightNext; syncHighlightToggle(); if (state.highlightNext) $('#message-input').focus(); });
  $('#message-input').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault(); sendMessage('text');
  });
  $('#cancel-reply').addEventListener('click', () => { state.currentReply = null; $('#replying-to').hidden = true; });
  $('#room-settings-button').addEventListener('click', () => { prepareRoomSettings(); openDialog('room-settings-dialog'); });
  const fanStatsUi = setupFanStats({ call, getRoom: () => state.room, showToast });
  // 예약 공지 접근 경로(2026-11-22): 입력창 ＋ 도구 → 지금 쓰던 글을 예약 공지 칸에 옮겨 연다.
  $('#open-scheduled-notice').addEventListener('click', () => {
    setAttachmentToolsOpen(false);
    fanStatsUi?.open({ section: 'schedule', text: $('#message-input').value });
  });
  $('#room-menu-button').addEventListener('click', openReportDialog);
  $('#submit-report').addEventListener('click', submitReport);
  $('#member-action').addEventListener('click', async () => { if (!state.isOwner || !state.selectedFanUid) return; const ok = await api().confirmDialog('이 팬을 차단할까요? 기존 대화는 팬에게 즉시 숨겨지고, 차단 해제 후 다시 신청할 수 있습니다.'); if (!ok || !state.room || !state.selectedFanUid) return; try { await call('messengerSetMemberStatus', { roomId: state.room.roomId, uid: state.selectedFanUid, status: 'blocked' }); state.selectedFanUid = ''; $('#member-action').hidden = true; await loadStreamerLists(); renderTimeline(); } catch (error) { showError(error); } });
  $('#save-room-settings').addEventListener('click', saveRoomSettings);
  $('#discard-room').addEventListener('click', discardRoom);
  $('#room-visibility').addEventListener('change', updateRoomPasswordControls);
  $('#regenerate-room-password').addEventListener('click', () => { state.regenerateRoomPassword = !state.regenerateRoomPassword; updateRoomPasswordControls(); });
  $('#copy-room-password').addEventListener('click', copyRoomPassword);
  $('#message-audience').addEventListener('change', () => { $('#direct-recipient').hidden = $('#message-audience').value !== 'direct'; });
  document.querySelectorAll('.aside-tab').forEach((button) => button.addEventListener('click', () => switchAside(button.dataset.listTab)));
  $('#notification-button').addEventListener('click', enableNotifications);
  $('#save-profile').addEventListener('click', saveProfile);
  $('#profile-soop-id').addEventListener('input', updateProfilePreview);
  $('#generic-close').addEventListener('click', () => closeDialog('generic-dialog'));
  $('#generic-cancel').addEventListener('click', () => closeDialog('generic-dialog'));
  $('#notice-close').addEventListener('click', () => closeDialog('notice-dialog'));
  $('#notice-confirm').addEventListener('click', () => closeDialog('notice-dialog'));
  $('#report-detail-close').addEventListener('click', () => closeDialog('report-detail-dialog'));
}

function handleSession(event) {
  const previousSession = state.session;
  const previousUid = state.session && state.session.uid;
  state.session = event.detail.session || null;
  const nextUid = state.session && state.session.uid;
  if (previousUid && previousUid !== nextUid && state.room) leaveChat();
  if (previousUid !== nextUid) {
    resetOwnedEmoteCache();
    setAsideDrawerOpen(false, false);
    state.myRooms = []; state.myRoomsUid = ''; state.myRoomsLoaded = false; state.myRoomsPromise = null;
    state.applications = []; state.knownApplicationUids = new Set();
    state.unseenApplicationUids.clear(); state.unseenApplicationRoomId = '';
    updateAsideAttention();
  }
  if (!state.session || !state.session.trusted) {
    state.myRooms = []; state.myRoomsUid = ''; state.myRoomsLoaded = false; state.myRoomsPromise = null;
  }
  if (previousUid !== nextUid) {
    subscribeApplicationResults(); clearOwnerApplicationSubscription();
    state.autoRoomEnsureUid = ''; state.autoRoomEnsurePromise = null;
  }
  if (state.session && state.session.ownRoom) subscribeOwnerApplications(state.session.ownRoom);
  syncHeader();
  if (state.session && state.session.trusted && nextUid && (!state.myRoomsLoaded || state.myRoomsUid !== nextUid)) {
    loadMyRooms().catch((error) => console.warn('참여 중인 채팅방 목록을 불러오지 못했습니다.', error));
  }
  if (state.session && state.session.trusted && state.pendingStreamerRoom) {
    const pendingRoom = state.pendingStreamerRoom;
    state.pendingStreamerRoom = null;
    selectRoom(pendingRoom);
  }
  if (state.session?.isTestAccount && state.session.testRoom && previousUid !== nextUid) {
    selectRoom(state.session.testRoom);
  }
  if (previousSession && !previousSession.isVerifiedStreamer && state.session?.isVerifiedStreamer) {
    const status = $('#verification-status');
    if (status) { status.hidden = false; status.textContent = '✅ 관리자가 승인했어요. 인증 권한이 새로고침 없이 적용됐습니다.'; }
    showToast('스트리머 인증이 승인됐어요.');
  }
  if (state.session && state.session.isVerifiedStreamer && !state.session.ownRoom) {
    ensureVerifiedStreamerRoom();
  }
  if (state.session && state.session.trusted) {
    $('#profile-button').title = '공개 프로필 설정';
    if (state.isOwner && state.room && state.session.ownRoom && state.session.ownRoom.roomId === state.room.roomId) {
      state.room = state.session.ownRoom;
      renderStreamerAvatar($('#chat-avatar'), state.room.streamerAvatarUrl || avatarUrl(state.room.streamerSoopId), state.room.streamerNickname);
      renderRoomState(state.room);
    }
  }
}

let lastFocusSessionRefresh = 0;
let focusSessionRefreshPromise = null;
async function refreshSessionOnReturn() {
  if (document.visibilityState !== 'visible' || !api().auth.currentUser || Date.now() - lastFocusSessionRefresh < 5000) return;
  if (focusSessionRefreshPromise) return focusSessionRefreshPromise;
  lastFocusSessionRefresh = Date.now();
  focusSessionRefreshPromise = api().refreshSession(api().auth.currentUser)
    .catch((error) => console.warn('복귀 시 프로필을 새로고침하지 못했습니다.', error))
    .finally(() => { focusSessionRefreshPromise = null; });
  return focusSessionRefreshPromise;
}

document.addEventListener('messenger-session', handleSession);
window.addEventListener('focus', refreshSessionOnReturn);
document.addEventListener('visibilitychange', refreshSessionOnReturn);
bindEvents();
api().waitForSession().then(() => { state.session = api().state.session; syncHeader(); loadRooms(); });
