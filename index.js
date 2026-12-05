// 视频壁纸 —— EchoMusic 全局动态主题插件
// 协议：EchoMusicPlugins/docs/themes.md + docs/files-and-downloads.md
// 目标版本：EchoMusic >= 2.3.2-beta.10（使用 requestFiles / openMedia）
//
// 设计要点：
//   · 默认不带内置视频。用户第一次使用在设置面板里选本地视频即可，
//     这样插件包很小，也不会把别人的壁纸素材打包分发。
//   · 如果放了 assets/video-wallpaper/background.mp4，则会作为默认背景。
//   · 遮罩浓度 / 背景模糊可实时调节，解决视频太花导致文字看不清的问题。

const THEME_ID = 'video-wallpaper';
const ASSET_DIR = 'video-wallpaper';
const DEFAULT_VIDEO_FILE = 'background.mp4';
const DEFAULT_POSTER_FILE = 'poster.png';

const DEFAULTS = {
  videoRef: null,
  videoName: '',
  overlay: 42,
  blur: 0,
};

const FILL = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  pointerEvents: 'none',
};

// ---------------------------------------------------------------- 设置面板

function createSettingsComponent(ctx, hasBundled) {
  const { defineComponent, h, ref } = ctx.vue;

  return defineComponent({
    name: 'VideoWallpaperSettings',
    setup() {
      const theme = ctx.theme.useTheme();

      const values = () => ({ ...DEFAULTS, ...(theme.settings.value || {}) });
      const busy = ref(false);
      const error = ref('');

      const update = patch => theme.updateSettings(patch);

      const pickVideo = async () => {
        busy.value = true;
        error.value = '';
        try {
          const selection = await ctx.fs.requestFiles({
            purpose: '作为视频壁纸的背景',
            persist: true,
            multiple: false,
            filters: [{ name: '视频', extensions: ['mp4', 'webm', 'mov', 'm4v'] }],
          });
          if (!selection.ok) {
            error.value = selection.error && selection.error.message ? selection.error.message : '选择失败';
            return;
          }
          if (selection.canceled) return;
          const file = selection.files[0];
          if (!file) return;
          update({ videoRef: file, videoName: file.name || '已选择的视频' });
        } catch (e) {
          error.value = e && e.message ? e.message : '选择失败';
        } finally {
          busy.value = false;
        }
      };

      const useBuiltin = () => {
        error.value = '';
        update({ videoRef: null, videoName: '' });
      };

      const row = (label, control, hint) =>
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } }, [
          h(
            'div',
            {
              style: {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                gap: '10px',
                fontSize: '12px',
                opacity: 0.72,
              },
            },
            [h('span', null, label), hint ? h('span', null, hint) : null],
          ),
          control,
        ]);

      const slider = key =>
        h('input', {
          type: 'range',
          min: 0,
          max: key === 'overlay' ? 90 : 40,
          step: 1,
          value: values()[key],
          onInput: e => update({ [key]: Number(e.target.value) }),
          style: { width: '100%', accentColor: 'var(--accent-color, #8b7cf6)', cursor: 'pointer' },
        });

      const button = (text, onClick, primary) =>
        h(
          'button',
          {
            type: 'button',
            disabled: busy.value,
            onClick,
            style: {
              padding: '7px 12px',
              borderRadius: '8px',
              border: primary ? 'none' : '1px solid currentColor',
              background: primary ? 'var(--accent-color, #8b7cf6)' : 'transparent',
              color: primary ? '#fff' : 'inherit',
              fontSize: '12px',
              cursor: busy.value ? 'default' : 'pointer',
              opacity: busy.value ? 0.6 : 1,
            },
          },
          text,
        );

      return () => {
        const v = values();
        const picked = !!v.videoRef;
        const sourceLabel = picked ? v.videoName || '已选择的视频' : hasBundled ? '内置' : '未选择';

        return h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              padding: '4px 2px',
              fontSize: '13px',
              color: 'inherit',
            },
          },
          [
            row(
              '背景视频',
              h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, [
                button(busy.value ? '选择中…' : '更换视频…', pickVideo, true),
                picked && hasBundled ? button('恢复内置', useBuiltin, false) : null,
              ]),
              sourceLabel,
            ),
            !picked && !hasBundled
              ? h(
                  'div',
                  { style: { fontSize: '12px', opacity: 0.72, lineHeight: 1.5 } },
                  '还没有背景视频。点「更换视频…」选一个本地 mp4 / webm 即可生效。',
                )
              : null,
            error.value ? h('div', { style: { fontSize: '12px', color: '#ff8080' } }, error.value) : null,
            row('遮罩浓度', slider('overlay'), v.overlay + '%'),
            row('背景模糊', slider('blur'), v.blur + 'px'),
            h(
              'div',
              { style: { fontSize: '11px', opacity: 0.55, lineHeight: 1.5 } },
              '看不清文字时，先把「遮罩浓度」拉到 50–65%；想要画面更柔再调模糊。',
            ),
          ],
        );
      };
    },
  });
}

// ---------------------------------------------------------------- 背景装饰

function createVideoBackground(ctx, defaultUrl, posterUrl) {
  const { defineComponent, h, ref, watch, onMounted, onBeforeUnmount } = ctx.vue;

  return defineComponent({
    name: 'VideoWallpaperBackground',
    setup() {
      const video = ref(null);
      const ready = ref(false);
      const failed = ref(false);
      const theme = ctx.theme.useTheme();

      let lease = null;
      let disposed = false;
      let pending = false;
      let retryTimer = null;
      let failures = 0;
      let loadToken = 0;

      const settings = () => ({ ...DEFAULTS, ...(theme.settings.value || {}) });

      const releaseLease = () => {
        if (lease) {
          try {
            lease.release();
          } catch (e) {}
          lease = null;
        }
      };

      const clearRetry = () => {
        if (retryTimer !== null) clearTimeout(retryTimer);
        retryTimer = null;
      };

      const retry = () => {
        if (disposed || !theme.motionEnabled.value || retryTimer !== null || failures >= 3) return;
        failures += 1;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          const el = video.value;
          if (!el || disposed || !theme.motionEnabled.value) return;
          if (el.error) el.load();
          sync();
        }, 300 * failures);
      };

      const sync = () => {
        const el = video.value;
        if (!el || disposed) return;
        if (!theme.motionEnabled.value) {
          clearRetry();
          el.pause();
          return;
        }
        if (pending || (!el.paused && !el.error)) return;
        if (!el.getAttribute('src')) return;

        el.muted = el.defaultMuted = true;
        el.defaultPlaybackRate = el.playbackRate = 1;
        pending = true;

        el.play()
          .then(() => {
            if (disposed) return;
            if (!theme.motionEnabled.value) {
              el.pause();
              return;
            }
            failures = 0;
            failed.value = false;
            ready.value = true;
            clearRetry();
          })
          .catch(err => {
            if (disposed || !theme.motionEnabled.value) return;
            if (err && err.name !== 'AbortError') {
              failed.value = true;
              ready.value = false;
            }
            retry();
          })
          .finally(() => {
            pending = false;
          });
      };

      // 切换视频源：优先用户选择的文件，失效时回落到内置视频
      const loadSource = async () => {
        const token = ++loadToken;
        const cfg = settings();

        let nextSrc = defaultUrl;
        let nextLease = null;

        if (cfg.videoRef) {
          try {
            const openMedia = ctx.fs && ctx.fs.openMedia;
            if (typeof openMedia === 'function') {
              // 加超时兜底：openMedia 挂住时不能让整条链路停在这里
              nextLease = await Promise.race([
                openMedia(cfg.videoRef),
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error('openMedia timeout')), 5000),
                ),
              ]);
              if (nextLease && nextLease.url) nextSrc = nextLease.url;
            }
          } catch (e) {
            if (nextLease) {
              try {
                nextLease.release();
              } catch (err) {}
            }
            nextLease = null;
            nextSrc = defaultUrl;
          }
        }

        if (disposed || token !== loadToken) {
          if (nextLease) {
            try {
              nextLease.release();
            } catch (e) {}
          }
          return;
        }

        releaseLease();
        lease = nextLease;
        ready.value = false;
        failed.value = false;
        failures = 0;
        clearRetry();

        const el = video.value;
        if (el) {
          // src 完全手动管理，vnode 里不绑定 src。
          // 否则「先 removeAttribute 再赋同一个字符串」会让 Vue 认为没变化、
          // 不重新写回属性，视频就永远没有 src（只剩封面图）。
          el.pause();
          el.removeAttribute('src');
          el.load();
          if (nextSrc) {
            el.src = nextSrc;
            el.load();
            sync();
          }
        }
      };

      onMounted(loadSource);
      watch(() => (theme.settings.value || {}).videoRef, loadSource);
      watch(theme.motionEnabled, () => {
        failures = 0;
        sync();
      });
      onBeforeUnmount(() => {
        disposed = true;
        clearRetry();
        const el = video.value;
        if (el) {
          el.pause();
          el.removeAttribute('src');
          el.load();
        }
        releaseLease();
      });

      return () => {
        const cfg = settings();
        const blur = Number(cfg.blur) || 0;
        const overlay = Math.min(90, Math.max(0, Number(cfg.overlay) || 0)) / 100;

        return h('div', { 'aria-hidden': 'true', style: { ...FILL, overflow: 'hidden' } }, [
          posterUrl && !ready.value
            ? h('img', { src: posterUrl, alt: '', draggable: false, style: FILL })
            : null,
          h('video', {
            ref: video,
            muted: true,
            loop: true,
            playsinline: true,
            autoplay: true,
            preload: 'auto',
            onLoadeddata: () => {
              ready.value = true;
              sync();
            },
            onCanplay: sync,
            onPlaying: () => {
              failures = 0;
              failed.value = false;
              ready.value = true;
              clearRetry();
            },
            onPause: retry,
            onError: () => {
              failed.value = true;
              ready.value = false;
              retry();
            },
            style: {
              ...FILL,
              opacity: ready.value && !failed.value ? 1 : 0,
              transform: blur > 0 ? `scale(${1 + blur / 160})` : undefined,
              filter: blur > 0 ? `blur(${blur}px)` : undefined,
            },
          }),
          // 遮罩：决定文字对比度，压在视频之上、UI 之下
          h('div', {
            style: {
              position: 'absolute',
              inset: 0,
              background: `rgba(0, 0, 0, ${overlay})`,
              pointerEvents: 'none',
            },
          }),
        ]);
      };
    },
  });
}

// ---------------------------------------------------------------- 入口

export async function activate(ctx) {
  const dir = `${ctx.descriptor.directory}/assets/${ASSET_DIR}`;

  // 内置视频是可选的：没有也能注册主题，用户自己选本地视频
  let defaultUrl = null;
  try {
    const videoRes = await ctx.fs.getFileUrl(`${dir}/${DEFAULT_VIDEO_FILE}`);
    if (videoRes && videoRes.ok && videoRes.url) defaultUrl = videoRes.url;
  } catch (e) {}

  let posterUrl = null;
  try {
    const posterRes = await ctx.fs.getFileUrl(`${dir}/${DEFAULT_POSTER_FILE}`);
    if (posterRes && posterRes.ok && posterRes.url) posterUrl = posterRes.url;
  } catch (e) {}

  const variant = {
    accent: '#8b7cf6',
    tokens: {
      shell: '#0f0e13',
      main: '#0f0e13',
      text: '#f4f2f8',
      secondary: '#b7b2c4',
      card: '#1c1a24',
      elevated: '#1c1a24',
      border: '#332f3f',
    },
    background: { color: '#0f0e13' },
  };

  ctx.theme.register({
    id: THEME_ID,
    title: '自定义视频',
    type: 'dynamic',
    defaultMode: 'dark',
    description: '用你自己的视频作为全局动态背景，可调遮罩与模糊。',
    ...(posterUrl ? { preview: posterUrl } : {}),
    variants: { light: variant, dark: variant },
    // 外观不随设置变化，这里原样返回；宿主在配置变更时会重新解析
    resolve: () => variant,
    settings: {
      defaults: { ...DEFAULTS },
      validate: values =>
        values.overlay >= 0 && values.overlay <= 90 && values.blur >= 0 && values.blur <= 40,
      component: createSettingsComponent(ctx, !!defaultUrl),
    },
    decorations: {
      background: createVideoBackground(ctx, defaultUrl, posterUrl),
    },
  });
}
