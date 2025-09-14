class KeybindingManager {
  constructor(screen, config = {}) {
    this.screen = screen;
    this.keybindings = config;
    this.handlers = {};
    this.windowHandlers = {};
    this.sequenceTimeoutMs = 500;
  }

  registerGlobalKeys(handlers) {
    // Navigation keys
    if (this.keybindings.nextWindow) {
      const keys = this.normalizeKeys(this.keybindings.nextWindow);
      this.registerSingleOrSequence(this.screen, keys, () => {
        if (handlers.nextWindow) handlers.nextWindow();
      });
    }

    // Commented out - handled directly in Application.js due to blessed key naming issues
    // if (this.keybindings.prevWindow) {
    //   // Convert shift+tab to blessed's S-tab format
    //   const keys = this.keybindings.prevWindow.map(k => 
    //     k.toLowerCase() === 'shift+tab' ? 'S-tab' : k
    //   );
    //   this.screen.key(keys, () => {
    //     if (handlers.prevWindow) handlers.prevWindow();
    //   });
    // }

    // Command palette
    if (this.keybindings.showPalette) {
      const keys = this.normalizeKeys(this.keybindings.showPalette);
      this.registerSingleOrSequence(this.screen, keys, () => {
        if (handlers.showPalette) handlers.showPalette();
      });
    }

    // Application controls - already handled in Application.js with Ctrl+Q

    // Store handlers for later use
    this.handlers = handlers;
  }

  registerGlobalCommands(commands, handler) {
    if (!commands || !Array.isArray(commands)) return;

    commands.forEach(cmd => {
      if (cmd.key && cmd.key !== '?') {
        const keys = this.normalizeKeys(cmd.key);
        this.registerSingleOrSequence(this.screen, keys, () => handler(cmd));
      }
    });
  }

  registerWindowKeys(windowId, widget, commands, handlers) {
    if (!commands || !widget) return;

    const windowHandlers = [];

    commands.forEach(cmd => {
      if (cmd.key) {
        const h = () => {
          if (handlers.executeCommand) {
            handlers.executeCommand(cmd);
          }
        };
        const keys = this.normalizeKeys(cmd.key);
        this.registerSingleOrSequence(widget, keys, h);
        windowHandlers.push({ key: keys, handler: h });
      }
    });

    // Store for cleanup if needed
    this.windowHandlers[windowId] = windowHandlers;
  }

  registerScrollKeys(widget) {
    if (!widget) return;

    // Scrolling keybindings
    if (this.keybindings.scrollUp) {
      const keys = this.normalizeKeys(this.keybindings.scrollUp);
      this.registerSingleOrSequence(widget, keys, () => {
        if (widget.scroll) widget.scroll(-1);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollDown) {
      const keys = this.normalizeKeys(this.keybindings.scrollDown);
      this.registerSingleOrSequence(widget, keys, () => {
        if (widget.scroll) widget.scroll(1);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollPageUp) {
      const keys = this.normalizeKeys(this.keybindings.scrollPageUp);
      this.registerSingleOrSequence(widget, keys, () => {
        if (widget.scroll) widget.scroll(-widget.height);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollPageDown) {
      const keys = this.normalizeKeys(this.keybindings.scrollPageDown);
      this.registerSingleOrSequence(widget, keys, () => {
        if (widget.scroll) widget.scroll(widget.height);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollTop) {
      const keys = this.normalizeKeys(this.keybindings.scrollTop);
      this.registerSingleOrSequence(widget, keys, () => {
        if (widget.scrollTo) widget.scrollTo(0);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollBottom) {
      const keys = this.normalizeKeys(this.keybindings.scrollBottom);
      this.registerSingleOrSequence(widget, keys, () => {
        if (widget.scrollTo) widget.scrollTo(widget.getScrollHeight());
        this.screen.render();
      });
    }
  }

  unregisterWindowKeys(windowId) {
    delete this.windowHandlers[windowId];
  }

  parseKeySequence(keyString) {
    // Parse key strings like "ctrl+c", "shift+tab", etc.
    const modifiers = [];
    const parts = keyString.toLowerCase().split(/[+-]/);
    
    const key = parts[parts.length - 1];
    const mods = parts.slice(0, -1);
    
    return { key, modifiers: mods };
  }

  isKeyMatch(input, binding) {
    // Check if input matches any of the binding patterns
    if (Array.isArray(binding)) {
      return binding.some(b => this.isKeyMatch(input, b));
    }
    
    // Simple string match for now
    return input === binding;
  }
}

// New helpers for key normalization and sequence handling
KeybindingManager.prototype.normalizeKeys = function(keys) {
  if (Array.isArray(keys)) return keys.map(k => this.normalizeKey(k));
  return this.normalizeKey(keys);
};

KeybindingManager.prototype.normalizeKey = function(key) {
  if (!key) return key;
  if (Array.isArray(key)) return key.map(k => this.normalizeKey(k));
  let k = String(key);
  // If sequence (contains space), leave tokens normalization per token
  if (k.includes(' ')) {
    return k.split(/\s+/).map(t => this.normalizeKey(t)).join(' ');
  }
  // Common modifiers
  k = k.replace(/^ctrl\+/i, 'C-');
  k = k.replace(/^control\+/i, 'C-');
  k = k.replace(/^cmd\+/i, 'M-');
  // Shift+Tab variants
  if (/^shift\+tab$/i.test(k) || /^S-?tab$/i.test(k)) return 'S-tab';
  // Single uppercase letter => Shift+letter
  if (/^[A-Z]$/.test(k)) return 'S-' + k.toLowerCase();
  // Lowercase or punctuation as is
  return k.toLowerCase();
};

KeybindingManager.prototype.registerSingleOrSequence = function(target, keys, handler) {
  // keys can be string or array; each item may be a single key or a two-token sequence "g g"
  const list = Array.isArray(keys) ? keys : [keys];
  list.forEach(k => {
    if (typeof k !== 'string') return;
    if (k.includes(' ')) {
      const parts = k.split(/\s+/);
      if (parts.length === 2) {
        this.registerTwoKeySequence(target, parts[0], parts[1], handler);
      } else {
        // Fallback: ignore longer sequences for now
      }
    } else {
      target.key(k, handler);
    }
  });
};

KeybindingManager.prototype.registerTwoKeySequence = function(target, first, second, handler) {
  let lastTime = 0;
  let waitingFirst = false;

  target.on('keypress', (ch, key) => {
    const name = (key && (key.full || key.name)) ? (key.full || key.name) : ch;
    const now = Date.now();

    // Normalize the incoming event name to match our keys
    const eventKey = this.normalizeKey(name);

    if (!waitingFirst) {
      if (eventKey === this.normalizeKey(first)) {
        waitingFirst = true;
        lastTime = now;
      }
      return;
    }

    // If we're waiting for the second key
    if (now - lastTime <= this.sequenceTimeoutMs) {
      if (eventKey === this.normalizeKey(second)) {
        waitingFirst = false;
        handler();
      }
    } else {
      // Timeout expired; reset and re-check if this key is the first
      waitingFirst = (eventKey === this.normalizeKey(first));
      lastTime = waitingFirst ? now : 0;
    }
  });
};

module.exports = KeybindingManager;
