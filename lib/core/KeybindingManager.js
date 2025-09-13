class KeybindingManager {
  constructor(screen, config = {}) {
    this.screen = screen;
    this.keybindings = config;
    this.handlers = {};
    this.windowHandlers = {};
  }

  registerGlobalKeys(handlers) {
    // Navigation keys
    if (this.keybindings.nextWindow) {
      this.screen.key(this.keybindings.nextWindow, () => {
        if (handlers.nextWindow) handlers.nextWindow();
      });
    }

    if (this.keybindings.prevWindow) {
      this.screen.key(this.keybindings.prevWindow, () => {
        if (handlers.prevWindow) handlers.prevWindow();
      });
    }

    // Command palette
    if (this.keybindings.showPalette) {
      this.screen.key(this.keybindings.showPalette, () => {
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
        this.screen.key(cmd.key, () => {
          handler(cmd);
        });
      }
    });
  }

  registerWindowKeys(windowId, widget, commands, handlers) {
    if (!commands || !widget) return;

    const windowHandlers = [];

    commands.forEach(cmd => {
      if (cmd.key) {
        const handler = () => {
          if (handlers.executeCommand) {
            handlers.executeCommand(cmd);
          }
        };
        
        widget.key(cmd.key, handler);
        windowHandlers.push({ key: cmd.key, handler });
      }
    });

    // Store for cleanup if needed
    this.windowHandlers[windowId] = windowHandlers;
  }

  registerScrollKeys(widget) {
    if (!widget) return;

    // Scrolling keybindings
    if (this.keybindings.scrollUp) {
      widget.key(this.keybindings.scrollUp, () => {
        if (widget.scroll) widget.scroll(-1);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollDown) {
      widget.key(this.keybindings.scrollDown, () => {
        if (widget.scroll) widget.scroll(1);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollPageUp) {
      widget.key(this.keybindings.scrollPageUp, () => {
        if (widget.scroll) widget.scroll(-widget.height);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollPageDown) {
      widget.key(this.keybindings.scrollPageDown, () => {
        if (widget.scroll) widget.scroll(widget.height);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollTop) {
      widget.key(this.keybindings.scrollTop, () => {
        if (widget.scrollTo) widget.scrollTo(0);
        this.screen.render();
      });
    }

    if (this.keybindings.scrollBottom) {
      widget.key(this.keybindings.scrollBottom, () => {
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

module.exports = KeybindingManager;