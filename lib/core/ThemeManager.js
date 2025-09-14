class ThemeManager {
  constructor(themeConfig = {}) {
    this.theme = this.initializeTheme(themeConfig);
  }

  initializeTheme(config) {
    return {
      borders: {
        focused: config.borders?.focused || '#ff0080',
        unfocused: config.borders?.unfocused || '#666677',
        ...config.borders
      },
      backgrounds: {
        default: config.backgrounds?.default || '#0a0a0f',
        focused: config.backgrounds?.focused || '#1a1a2e',
        ...config.backgrounds
      },
      text: {
        default: config.text?.default || '#ffffff',
        dim: config.text?.dim || '#999aaa',
        highlight: config.text?.highlight || '#00ffff',
        error: config.text?.error || '#ff4455',
        success: config.text?.success || '#00ff88',
        warning: config.text?.warning || '#ff77bb',
        info: config.text?.info || '#4499ff',
        ...config.text
      },
      palette: {
        background: config.palette?.background || '#1a1a2e',
        border: config.palette?.border || '#ff0080',
        text: config.palette?.text || '#ffffff',
        selected: config.palette?.selected || '#00ffff',
        match: config.palette?.match || '#ff77bb',
        ...config.palette
      },
      scrollbar: {
        track: config.scrollbar?.track || '#666677',
        thumb: config.scrollbar?.thumb || '#ff77bb',
        thumbActive: config.scrollbar?.thumbActive || '#00ffff',
        ...config.scrollbar
      }
    };
  }

  getWindowStyle(windowConfig, isFocused = false) {
    const baseStyle = {
      fg: windowConfig.style?.fg || this.theme.text.default,
      bg: windowConfig.style?.bg || (isFocused ? this.theme.backgrounds.focused : this.theme.backgrounds.default),
      bold: windowConfig.style?.bold || false,
      border: {
        fg: isFocused ? this.theme.borders.focused : this.theme.borders.unfocused
      }
    };

    // Merge with any custom style from the window config
    if (windowConfig.style) {
      Object.assign(baseStyle, windowConfig.style);
      if (!windowConfig.style.border) {
        baseStyle.border = {
          fg: isFocused ? this.theme.borders.focused : this.theme.borders.unfocused
        };
      }
    }

    return baseStyle;
  }

  getScrollbarStyle() {
    return {
      ch: ' ',
      track: {
        bg: this.theme.scrollbar.track
      },
      style: {
        inverse: true
      }
    };
  }

  getPaletteStyle() {
    return {
      bg: this.theme.palette.background,
      border: {
        fg: this.theme.palette.border
      }
    };
  }

  getPaletteItemStyle() {
    return {
      selected: {
        fg: 'black',
        bg: this.theme.palette.selected
      },
      item: {
        fg: this.theme.palette.text
      }
    };
  }

  getPaletteInputStyle() {
    return {
      fg: this.theme.palette.text,
      bg: this.theme.palette.background
    };
  }

  applyFocus(widget) {
    if (widget && widget.style) {
      widget.style.border = {
        fg: this.theme.borders.focused
      };
    }
  }

  removeFocus(widget) {
    if (widget && widget.style) {
      widget.style.border = {
        fg: this.theme.borders.unfocused
      };
    }
  }

  formatError(text) {
    return `{${this.theme.text.error}-fg}${text}{/}`;
  }

  formatSuccess(text) {
    return `{${this.theme.text.success}-fg}${text}{/}`;
  }

  formatWarning(text) {
    return `{${this.theme.text.warning}-fg}${text}{/}`;
  }

  formatInfo(text) {
    return `{${this.theme.text.info}-fg}${text}{/}`;
  }

  formatHighlight(text) {
    return `{${this.theme.text.highlight}-fg}${text}{/}`;
  }

  // Resolve a semantic or named color to a blessed tag value
  resolveColor(name) {
    if (!name) return null;
    if (typeof name === 'string' && name.startsWith('#')) return name;
    const t = this.theme;
    const map = {
      default: t.text.default,
      dim: t.text.dim,
      dimText: t.text.dim,
      highlight: t.text.highlight,
      error: t.text.error,
      success: t.text.success,
      warning: t.text.warning,
      info: t.text.info,
      borderFocused: t.borders.focused,
      borderUnfocused: t.borders.unfocused,
      background: t.backgrounds.default,
      focusedBackground: t.backgrounds.focused,
      // Common named colors passthrough
      black: 'black', red: 'red', green: 'green', yellow: 'yellow', blue: 'blue', magenta: 'magenta', cyan: 'cyan', white: 'white', gray: 'gray', grey: 'grey'
    };
    return map[name] || name;
  }

  // Build a blessed color tag for foreground
  colorTag(name) {
    const val = this.resolveColor(name);
    if (!val) return '';
    return `{${val}-fg}`;
  }

  // Wrap text with a color using blessed tags
  wrapColor(text, name) {
    const open = this.colorTag(name);
    const close = '{/}';
    return `${open}${text}${close}`;
  }
}

module.exports = ThemeManager;
