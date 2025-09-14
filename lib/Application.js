const blessed = require('neo-blessed');
const ConfigManager = require('./core/ConfigManager');
const ThemeManager = require('./core/ThemeManager');
const GridLayoutEngine = require('./core/GridLayoutEngine');
const ProcessManager = require('./core/ProcessManager');
const KeybindingManager = require('./core/KeybindingManager');
const CommandPalette = require('./ui/CommandPalette');

const TerminalWidget = require('./widgets/TerminalWidget');
const StaticWidget = require('./widgets/StaticWidget');
const StatusBarWidget = require('./widgets/StatusBarWidget');
const UrlListWidget = require('./widgets/UrlListWidget');

class Application {
  constructor(configPath) {
    // Core managers
    this.configManager = new ConfigManager(configPath);
    this.themeManager = new ThemeManager(this.configManager.getTheme());
    this.layoutEngine = new GridLayoutEngine(this.configManager.getLayout());
    this.processManager = new ProcessManager();
    
    // UI components
    this.screen = null;
    this.windows = {};
    this.windowOrder = [];
    this.currentWindowIndex = 0;
    this.commandHintBar = null;
    
    // Initialize managers that need screen
    this.keybindingManager = null;
    this.commandPalette = null;
    
    this.setupProcessHandlers();
  }

  init() {
    this.createScreen();
    this.createWindows();
    this.createCommandHintBar();
    this.setupKeybindings();
    this.focusWindow(0);
    
    // Force multiple renders to ensure display
    this.screen.render();
    setTimeout(() => this.screen.render(), 100);
    setTimeout(() => this.screen.render(), 500);
  }

  createScreen() {
    
    this.screen = blessed.screen({
      smartCSR: true,
      title: 'TUI Builder',
      fullUnicode: true,
      dockBorders: false,
      ignoreDockContrast: true,
      forceUnicode: true
    });

    // Add Ctrl+Q to quit
    this.screen.key(['C-q'], () => {
      this.quit();
    });

    this.screen.on('resize', () => this.handleResize());
    
    // Initialize components that need screen
    this.keybindingManager = new KeybindingManager(
      this.screen, 
      this.configManager.getKeybindings()
    );
    
    this.commandPalette = new CommandPalette(
      this.screen,
      this.themeManager,
      this.configManager.getCommandPaletteConfig()
    );
  }

  createWindows() {
    const windowConfigs = this.configManager.getWindows();
    
    windowConfigs.forEach((config, index) => {
      // Reserve 1 line at bottom for command hint bar
      const position = this.layoutEngine.getAreaPosition(
        config.area,
        this.screen.width,
        this.screen.height - 1
      );
      
      if (!position) return;
      
      // Add window number to config for display
      const windowNumber = index + 1;
      const enhancedConfig = {
        ...config,
        windowNumber
      };
      
      const widget = this.createWidget(enhancedConfig, position);
      if (widget) {
        this.windows[config.name] = {
          widget,
          config: enhancedConfig,
          type: config.type
        };
        this.windowOrder.push(config.name);
        this.screen.append(widget.getWidget());
        
        // Start process AFTER widget is appended to screen
        if (config.type === 'terminal' && config.command) {
          const opts = {};
          if (enhancedConfig.tty) {
            opts.pty = true;
            if (widget.getTerminalSize) {
              const { cols, rows } = widget.getTerminalSize();
              opts.cols = cols;
              opts.rows = rows;
            }
          }
          this.startProcess(config.name, config.command, config.args || [], opts);
        }
        
        // Setup window-specific commands and scrolling
        if (config.type === 'terminal') {
          // Add Ctrl+C to kill process in this window
          widget.getWidget().key(['C-c'], () => {
            if (this.windowOrder[this.currentWindowIndex] === config.name) {
              this.killProcessInWindow(config.name);
            }
          });
          
          if (config.commands) {
            this.setupWindowCommands(config.name, widget, config.commands);
          }
        }
        
        if (config.scrollable) {
          this.keybindingManager.registerScrollKeys(widget.getWidget());
        }
      }
    });
  }

  createWidget(config, position) {
    // Add window number to label if it exists
    if (config.windowNumber && config.border && config.border.label) {
      config.border.label = `[${config.windowNumber}] ${config.border.label}`;
    } else if (config.windowNumber && config.name) {
      // Create a label with the number if none exists
      if (!config.border) {
        config.border = {};
      }
      if (!config.border.label) {
        config.border.label = `[${config.windowNumber}] ${config.name}`;
      }
    }
    
    switch (config.type) {
      case 'terminal':
        const terminal = new TerminalWidget(config, position, this.themeManager);
        terminal.create();
        return terminal;
        
      case 'static':
        const staticWidget = new StaticWidget(config, position, this.themeManager);
        staticWidget.create();
        return staticWidget;
        
      case 'statusbar':
        const statusBar = new StatusBarWidget(config, position, this.themeManager);
        statusBar.create();
        return statusBar;
        
      case 'urllist':
        const urlList = new UrlListWidget(config, position, this.themeManager);
        urlList.create();
        return urlList;
        
      default:
        return null;
    }
  }

  setupWindowCommands(windowName, widget, commands) {
    this.keybindingManager.registerWindowKeys(
      windowName,
      widget.getWidget(),
      commands,
      {
        executeCommand: (cmd) => this.executeWindowCommand(windowName, cmd)
      }
    );
  }

  setupKeybindings() {
    // Global navigation and controls
    this.keybindingManager.registerGlobalKeys({
      nextWindow: () => {
        if (this.commandPalette && this.commandPalette.isVisible()) return;
        this.focusNextWindow();
      },
      prevWindow: () => {
        if (this.commandPalette && this.commandPalette.isVisible()) return;
        this.focusPreviousWindow();
      },
      showPalette: () => {
        // Toggle the command palette on repeated keypress (e.g., '?')
        this.toggleCommandPalette();
      },
      quit: () => {
        if (this.commandPalette && this.commandPalette.isVisible()) return;
        this.quit();
      }
    });

    // Register number keys (1-9) for direct window focus
    for (let i = 1; i <= 9; i++) {
      this.screen.key([String(i)], () => {
        const index = i - 1;
        if (index < this.windowOrder.length) {
          this.focusWindow(index);
        }
      });
    }
    
    // Add explicit Shift+Tab binding - try multiple blessed notations
    // Different terminals may send different sequences
    const shiftTabKeys = ['shift-tab', 'S-tab', 'S-Tab', 'btab'];
    this.screen.key(shiftTabKeys, () => {
      this.focusPreviousWindow();
    });
    
    // '?' is provided via keybindings.showPalette; avoid double-binding here

    // Global commands
    this.keybindingManager.registerGlobalCommands(
      this.configManager.getGlobalCommands(),
      (cmd) => {
        if (this.commandPalette && this.commandPalette.isVisible()) return;
        this.executeGlobalCommand(cmd);
      }
    );
  }

  setupProcessHandlers() {
    this.processManager.on('stdout', (windowName, data) => {
      const window = this.windows[windowName];
      if (window && window.widget && window.widget.log) {
        window.widget.log(data);
        this.screen.render();
      }
    });

    this.processManager.on('stderr', (windowName, data) => {
      const window = this.windows[windowName];
      if (window && window.widget.logError) {
        window.widget.logError(data);
        this.screen.render();
      }
    });

    this.processManager.on('close', (windowName, code) => {
      const window = this.windows[windowName];
      if (window && window.widget.logWarning) {
        window.widget.logWarning(`Process exited with code ${code}`);
        this.screen.render();
      }
    });

    this.processManager.on('error', (windowName, err) => {
      const window = this.windows[windowName];
      if (window && window.widget.logError) {
        window.widget.logError(`Error: ${err.message}`);
        this.screen.render();
      }
    });
  }

  startProcess(windowName, command, args = [], options = {}) {
    this.processManager.start(windowName, command, args, options);
  }

  killProcessInWindow(windowName) {
    const window = this.windows[windowName];
    if (window && this.processManager.isRunning(windowName)) {
      this.processManager.kill(windowName);
      window.widget.log('\n{yellow-fg}[Process terminated with Ctrl+C]{/yellow-fg}');
      window.widget.log('{dim-fg}Press "r" to restart or enter a command...{/dim-fg}\n');
      this.screen.render();
    }
  }

  executeWindowCommand(windowName, cmd) {
    if (cmd.action === 'killProcess') {
      this.processManager.kill(windowName);
    } else if (cmd.action === 'restartProcess') {
      const window = this.windows[windowName];
      if (window && window.config.command) {
        window.widget.clear();
        const opts = {};
        if (window.config.tty) {
          opts.pty = true;
          if (window.widget.getTerminalSize) {
            const { cols, rows } = window.widget.getTerminalSize();
            opts.cols = cols;
            opts.rows = rows;
          }
        }
        this.processManager.restart(windowName, window.config.command, window.config.args || [], opts);
      }
    } else if (cmd.action === 'clear') {
      const window = this.windows[windowName];
      if (window && window.widget) {
        window.widget.clear();
        this.screen.render();
      }
    } else if (cmd.command) {
      const window = this.windows[windowName];
      if (window && window.widget) {
        window.widget.clear();
        const opts = {};
        if (window.config.tty) {
          opts.pty = true;
          if (window.widget.getTerminalSize) {
            const { cols, rows } = window.widget.getTerminalSize();
            opts.cols = cols;
            opts.rows = rows;
          }
        }
        this.processManager.restart(windowName, cmd.command, cmd.args || [], opts);
      }
    }
  }

  executeGlobalCommand(cmd) {
    switch (cmd.action) {
      case 'refreshAll':
        this.refreshAllWindows();
        break;
      case 'refreshCurrent':
        this.refreshCurrentWindow();
        break;
      case 'clear':
        this.clearCurrentWindow();
        break;
      case 'quit':
        this.quit();
        break;
      case 'showPalette':
        this.toggleCommandPalette();
        break;
    }
  }

  refreshAllWindows() {
    Object.keys(this.windows).forEach(name => {
      const window = this.windows[name];
      if (window.config.type === 'terminal' && window.config.command) {
        window.widget.clear();
        const opts = {};
        if (window.config.tty) {
          opts.pty = true;
          if (window.widget.getTerminalSize) {
            const { cols, rows } = window.widget.getTerminalSize();
            opts.cols = cols;
            opts.rows = rows;
          }
        }
        this.processManager.restart(name, window.config.command, window.config.args || [], opts);
      }
    });
  }

  refreshCurrentWindow() {
    const currentWindowName = this.windowOrder[this.currentWindowIndex];
    const currentWindow = this.windows[currentWindowName];
    if (currentWindow && currentWindow.config.type === 'terminal' && currentWindow.config.command) {
      currentWindow.widget.clear();
      const opts = {};
      if (currentWindow.config.tty) {
        opts.pty = true;
        if (currentWindow.widget.getTerminalSize) {
          const { cols, rows } = currentWindow.widget.getTerminalSize();
          opts.cols = cols;
          opts.rows = rows;
        }
      }
      this.processManager.restart(currentWindowName, currentWindow.config.command, currentWindow.config.args || [], opts);
    }
  }

  clearCurrentWindow() {
    const currentWindow = this.windows[this.windowOrder[this.currentWindowIndex]];
    if (currentWindow && currentWindow.widget) {
      currentWindow.widget.clear();
      this.screen.render();
    }
  }

  focusWindow(index) {
    // Unfocus previous window
    const prevWindow = this.windows[this.windowOrder[this.currentWindowIndex]];
    if (prevWindow) {
      prevWindow.widget.unfocus();
    }

    // Focus new window
    this.currentWindowIndex = index;
    const currentWindow = this.windows[this.windowOrder[this.currentWindowIndex]];
    if (currentWindow) {
      currentWindow.widget.focus();
      
      // Update status bars if any
      this.updateStatusBars();
      // Update command hint bar
      this.updateCommandHintBar();
    }

    this.screen.render();
  }

  focusNextWindow() {
    const nextIndex = (this.currentWindowIndex + 1) % this.windowOrder.length;
    this.focusWindow(nextIndex);
  }

  focusPreviousWindow() {
    const prevIndex = (this.currentWindowIndex - 1 + this.windowOrder.length) % this.windowOrder.length;
    this.focusWindow(prevIndex);
  }

  updateStatusBars() {
    const activeWindowName = this.windowOrder[this.currentWindowIndex];
    
    Object.values(this.windows).forEach(window => {
      if (window.type === 'statusbar' && window.widget.setActiveWindow) {
        window.widget.setActiveWindow(activeWindowName);
      }
    });
  }

  createCommandHintBar() {
    // Create a box at the bottom for command hints
    this.commandHintBar = blessed.box({
      parent: this.screen,
      bottom: 0,
      left: 0,
      width: '100%',
      height: 1,
      tags: true,
      style: {
        fg: '#ffffff',
        bg: '#1a1a2e'
      }
    });
    
    this.updateCommandHintBar();
  }

  updateCommandHintBar() {
    if (!this.commandHintBar) return;
    
    const hints = [];
    const currentWindow = this.windows[this.windowOrder[this.currentWindowIndex]];
    
    // Add global command hints
    const globalCommands = this.configManager.getGlobalCommands();
    globalCommands.forEach(cmd => {
      if (cmd.key && cmd.key !== '?') {
        hints.push(`{cyan-fg}[${cmd.key}]{/} ${cmd.label}`);
      }
    });
    
    // Add current window's command hints
    if (currentWindow && currentWindow.config.commands) {
      hints.push('{#666-fg}|{/}');  // Separator
      currentWindow.config.commands.forEach(cmd => {
        if (cmd.key) {
          hints.push(`{yellow-fg}[${cmd.key}]{/} ${cmd.label}`);
        }
      });
    }
    
    // Add navigation hints
    hints.push('{#666-fg}|{/}');
    hints.push(`{green-fg}[Tab]{/} Next`);
    hints.push(`{green-fg}[S-Tab]{/} Prev`);
    hints.push(`{green-fg}[1-9]{/} Jump`);
    hints.push(`{magenta-fg}[?]{/} Help`);
    hints.push(`{red-fg}[C-q]{/} Quit`);
    
    this.commandHintBar.setContent(' ' + hints.join('  '));
    this.screen.render();
  }

  toggleCommandPalette() {
    const commands = this.collectRelevantCommands();
    this.commandPalette.toggle(commands, (cmd) => {
      this.executeSelectedCommand(cmd);
    });
  }

  collectAllCommands() {
    const commands = [];

    // Add global commands
    const globalCommands = this.configManager.getGlobalCommands();
    globalCommands.forEach(cmd => {
      commands.push({
        ...cmd,
        scope: 'global',
        window: null
      });
    });

    // Add window-specific commands
    Object.keys(this.windows).forEach(windowName => {
      const window = this.windows[windowName];
      if (window.config.commands) {
        window.config.commands.forEach(cmd => {
          commands.push({
            ...cmd,
            scope: 'window',
            window: windowName
          });
        });
      }
    });

    return commands;
  }

  collectRelevantCommands() {
    const commands = [];
    const currentWindowName = this.windowOrder[this.currentWindowIndex];
    const currentWindow = this.windows[currentWindowName];
    
    // Add global commands with group header
    commands.push({
      type: 'header',
      label: 'Global Commands',
      scope: 'header'
    });
    
    const globalCommands = this.configManager.getGlobalCommands();
    globalCommands.forEach(cmd => {
      commands.push({
        ...cmd,
        scope: 'global',
        window: null
      });
    });
    
    // Add current window's commands with header
    if (currentWindow && currentWindow.config.commands && currentWindow.config.commands.length > 0) {
      commands.push({
        type: 'header',
        label: `${currentWindowName} Commands`,
        scope: 'header'
      });
      
      currentWindow.config.commands.forEach(cmd => {
        commands.push({
          ...cmd,
          scope: 'window',
          window: currentWindowName
        });
      });
    }
    
    // Add navigation commands
    commands.push({
      type: 'header',
      label: 'Navigation',
      scope: 'header'
    });
    
    commands.push({
      key: 'Tab',
      label: 'Next Window',
      description: 'Focus next window',
      scope: 'navigation'
    });
    
    commands.push({
      key: 'Shift+Tab',
      label: 'Previous Window',
      description: 'Focus previous window',
      scope: 'navigation'
    });
    
    commands.push({
      key: '1-9',
      label: 'Jump to Window',
      description: 'Jump directly to window by number',
      scope: 'navigation'
    });
    
    return commands;
  }

  executeSelectedCommand(cmd) {
    if (cmd.scope === 'global') {
      this.executeGlobalCommand(cmd);
    } else if (cmd.window) {
      // Focus the window first
      const windowIndex = this.windowOrder.indexOf(cmd.window);
      if (windowIndex >= 0) {
        this.focusWindow(windowIndex);
      }
      // Execute the command
      this.executeWindowCommand(cmd.window, cmd);
    }
  }

  handleResize() {
    // Reserve 1 line for command hint bar, same as in createWindows
    const positions = this.layoutEngine.recalculate(
      this.screen.width,
      this.screen.height - 1
    );
    
    Object.keys(this.windows).forEach(windowName => {
      const wnd = this.windows[windowName];
      const position = positions[wnd.config.area];
      if (position && wnd.widget) {
        wnd.widget.updatePosition(position);
        if (wnd.config.type === 'terminal' && wnd.config.tty && wnd.widget.getTerminalSize) {
          const { cols, rows } = wnd.widget.getTerminalSize();
          this.processManager.resize(windowName, cols, rows);
        }
      }
    });
    
    this.screen.render();
  }

  quit() {
    this.processManager.cleanup();
    process.exit(0);
  }

  run() {
    this.init();
  }
}

module.exports = Application;
