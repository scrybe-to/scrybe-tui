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
    
    // Initialize managers that need screen
    this.keybindingManager = null;
    this.commandPalette = null;
    
    this.setupProcessHandlers();
  }

  init() {
    this.createScreen();
    this.createWindows();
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
    
    windowConfigs.forEach(config => {
      const position = this.layoutEngine.getAreaPosition(
        config.area,
        this.screen.width,
        this.screen.height
      );
      
      if (!position) return;
      
      const widget = this.createWidget(config, position);
      if (widget) {
        this.windows[config.name] = {
          widget,
          config,
          type: config.type
        };
        this.windowOrder.push(config.name);
        this.screen.append(widget.getWidget());
        
        // Start process AFTER widget is appended to screen
        if (config.type === 'terminal' && config.command) {
          this.startProcess(config.name, config.command, config.args || []);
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
      nextWindow: () => this.focusNextWindow(),
      prevWindow: () => this.focusPreviousWindow(),
      showPalette: () => this.toggleCommandPalette(),
      quit: () => this.quit()
    });

    // Global commands
    this.keybindingManager.registerGlobalCommands(
      this.configManager.getGlobalCommands(),
      (cmd) => this.executeGlobalCommand(cmd)
    );
  }

  setupProcessHandlers() {
    this.processManager.on('stdout', (windowName, data) => {
      const window = this.windows[windowName];
      if (window && window.widget && window.widget.log) {
        window.widget.log(data);
        this.screen.render();
      } else {
        // Debug: log if window or widget is missing
        if (!window) {
          console.error(`Window not found: ${windowName}`);
        } else if (!window.widget) {
          console.error(`Widget not found for window: ${windowName}`);
        } else if (!window.widget.log) {
          console.error(`Widget.log not found for window: ${windowName}`);
        }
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

  startProcess(windowName, command, args = []) {
    this.processManager.start(windowName, command, args);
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
        this.processManager.restart(
          windowName,
          window.config.command,
          window.config.args || []
        );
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
        this.processManager.restart(windowName, cmd.command, cmd.args || []);
      }
    }
  }

  executeGlobalCommand(cmd) {
    switch (cmd.action) {
      case 'refreshAll':
        this.refreshAllWindows();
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
        this.processManager.restart(name, window.config.command, window.config.args || []);
      }
    });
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

  toggleCommandPalette() {
    const commands = this.collectAllCommands();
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
    const positions = this.layoutEngine.recalculate(
      this.screen.width,
      this.screen.height
    );
    
    Object.keys(this.windows).forEach(windowName => {
      const window = this.windows[windowName];
      const position = positions[window.config.area];
      if (position && window.widget) {
        window.widget.updatePosition(position);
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