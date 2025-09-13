const blessed = require('neo-blessed');
const yaml = require('js-yaml');
const fs = require('fs');
const { spawn } = require('child_process');
const path = require('path');

class TUIBuilder {
  constructor(configPath) {
    this.configPath = configPath;
    this.config = this.loadConfig();
    this.screen = null;
    this.windows = {};
    this.processes = {};
    this.currentWindowIndex = 0;
    this.windowOrder = [];
    this.commandPalette = null;
    this.paletteVisible = false;
  }

  loadConfig() {
    try {
      const configContent = fs.readFileSync(this.configPath, 'utf8');
      return yaml.load(configContent);
    } catch (error) {
      console.error('Error loading config:', error);
      process.exit(1);
    }
  }

  init() {
    this.createScreen();
    this.parseLayout();
    this.createWindows();
    this.setupGlobalKeybindings();
    this.focusWindow(0);
    this.screen.render();
  }

  createScreen() {
    this.screen = blessed.screen({
      smartCSR: true,
      title: 'TUI Builder',
      fullUnicode: true,
      dockBorders: true,
      ignoreDockContrast: true
    });

    this.screen.key(['C-c', 'C-q'], () => {
      this.cleanup();
      process.exit(0);
    });

    // Handle terminal resize
    this.screen.on('resize', () => {
      this.handleResize();
    });
  }

  parseLayout() {
    const { template, rows, columns, gap = 0 } = this.config.layout;
    
    // Parse the template into a 2D array
    const lines = template.trim().split('\n').map(line => line.trim().split(/\s+/));
    
    // Find unique areas
    const areas = new Set();
    lines.forEach(line => line.forEach(area => areas.add(area)));
    
    // Calculate positions for each area
    this.gridLayout = {};
    
    areas.forEach(area => {
      let minRow = lines.length, maxRow = -1;
      let minCol = lines[0].length, maxCol = -1;
      
      lines.forEach((line, row) => {
        line.forEach((cell, col) => {
          if (cell === area) {
            minRow = Math.min(minRow, row);
            maxRow = Math.max(maxRow, row);
            minCol = Math.min(minCol, col);
            maxCol = Math.max(maxCol, col);
          }
        });
      });
      
      this.gridLayout[area] = {
        row: minRow,
        col: minCol,
        rowSpan: maxRow - minRow + 1,
        colSpan: maxCol - minCol + 1
      };
    });
    
    // Store grid dimensions
    this.gridRows = this.parseUnits(rows);
    this.gridCols = this.parseUnits(columns);
    this.gridGap = gap;
  }

  parseUnits(units) {
    return units.map(unit => {
      if (typeof unit === 'number') return { value: unit, type: 'fixed' };
      const str = String(unit);
      if (str.endsWith('fr')) {
        return { value: parseFloat(str), type: 'fr' };
      } else if (str.endsWith('%')) {
        return { value: parseFloat(str), type: 'percent' };
      } else {
        return { value: parseInt(str), type: 'fixed' };
      }
    });
  }

  calculateDimensions(units, totalSize, gap) {
    const gaps = (units.length - 1) * gap;
    let availableSize = totalSize - gaps;
    const dimensions = [];
    
    // First pass: calculate fixed and percentage sizes
    let frTotal = 0;
    let usedSize = 0;
    
    units.forEach((unit, i) => {
      if (unit.type === 'fixed') {
        dimensions[i] = unit.value;
        usedSize += unit.value;
      } else if (unit.type === 'percent') {
        const size = Math.floor(totalSize * unit.value / 100);
        dimensions[i] = size;
        usedSize += size;
      } else if (unit.type === 'fr') {
        frTotal += unit.value;
        dimensions[i] = 0; // Will be calculated
      }
    });
    
    // Second pass: distribute remaining space to fr units
    const remainingSize = availableSize - usedSize;
    const frSize = frTotal > 0 ? remainingSize / frTotal : 0;
    
    units.forEach((unit, i) => {
      if (unit.type === 'fr') {
        dimensions[i] = Math.floor(frSize * unit.value);
      }
    });
    
    return dimensions;
  }

  getAreaPosition(area) {
    const layout = this.gridLayout[area];
    if (!layout) return null;
    
    const screenHeight = this.screen.height;
    const screenWidth = this.screen.width;
    
    const rowHeights = this.calculateDimensions(this.gridRows, screenHeight, this.gridGap);
    const colWidths = this.calculateDimensions(this.gridCols, screenWidth, this.gridGap);
    
    // Calculate cumulative positions
    const rowPositions = [0];
    const colPositions = [0];
    
    for (let i = 0; i < rowHeights.length; i++) {
      rowPositions[i + 1] = rowPositions[i] + rowHeights[i] + (i < rowHeights.length - 1 ? this.gridGap : 0);
    }
    
    for (let i = 0; i < colWidths.length; i++) {
      colPositions[i + 1] = colPositions[i] + colWidths[i] + (i < colWidths.length - 1 ? this.gridGap : 0);
    }
    
    // Calculate area dimensions
    const top = rowPositions[layout.row];
    const left = colPositions[layout.col];
    let height = 0;
    let width = 0;
    
    for (let i = 0; i < layout.rowSpan; i++) {
      height += rowHeights[layout.row + i];
      if (i > 0) height += this.gridGap;
    }
    
    for (let i = 0; i < layout.colSpan; i++) {
      width += colWidths[layout.col + i];
      if (i > 0) width += this.gridGap;
    }
    
    return { top, left, height, width };
  }

  createWindows() {
    this.config.windows.forEach(windowConfig => {
      const position = this.getAreaPosition(windowConfig.area);
      if (!position) return;
      
      let widget;
      
      if (windowConfig.type === 'terminal') {
        widget = this.createTerminalWidget(windowConfig, position);
      } else if (windowConfig.type === 'static') {
        widget = this.createStaticWidget(windowConfig, position);
      } else if (windowConfig.type === 'statusbar') {
        widget = this.createStatusBarWidget(windowConfig, position);
      }
      
      if (widget) {
        this.windows[windowConfig.name] = {
          widget,
          config: windowConfig,
          process: null
        };
        this.windowOrder.push(windowConfig.name);
        this.screen.append(widget);
        
        // Setup window-specific commands
        if (windowConfig.commands) {
          this.setupWindowCommands(widget, windowConfig);
        }
      }
    });
  }

  createTerminalWidget(config, position) {
    const widget = blessed.log({
      top: position.top,
      left: position.left,
      width: position.width,
      height: position.height,
      label: config.border?.label || config.name,
      border: config.border || { type: 'line' },
      scrollable: config.scrollable !== false,
      alwaysScroll: config.autoScroll || false,
      mouse: true,
      keys: true,
      vi: true,
      scrollbar: config.scrollable !== false ? {
        ch: ' ',
        track: {
          bg: this.config.theme?.scrollbar?.track || 'cyan'
        },
        style: {
          inverse: true
        }
      } : false,
      style: {
        fg: config.style?.fg || this.config.theme?.text?.default || 'white',
        bg: config.style?.bg || this.config.theme?.backgrounds?.default || 'black',
        border: {
          fg: this.config.theme?.borders?.unfocused || '#666666'
        }
      }
    });

    // Start the process
    if (config.command) {
      this.startProcess(config.name, config.command, config.args || []);
    }

    return widget;
  }

  createStaticWidget(config, position) {
    return blessed.box({
      top: position.top,
      left: position.left,
      width: position.width,
      height: position.height,
      content: config.content,
      label: config.border?.label,
      border: config.border || { type: 'line' },
      align: config.align || 'center',
      valign: config.valign || 'middle',
      style: {
        fg: config.style?.fg || this.config.theme?.text?.default || 'white',
        bg: config.style?.bg || this.config.theme?.backgrounds?.default || 'black',
        bold: config.style?.bold,
        border: {
          fg: this.config.theme?.borders?.unfocused || '#666666'
        }
      }
    });
  }

  createStatusBarWidget(config, position) {
    const widget = blessed.box({
      top: position.top,
      left: position.left,
      width: position.width,
      height: position.height,
      content: config.content,
      border: config.border || { type: 'line' },
      style: {
        fg: config.style?.fg || this.config.theme?.text?.default || 'white',
        bg: config.style?.bg || this.config.theme?.backgrounds?.default || 'black',
        border: {
          fg: this.config.theme?.borders?.unfocused || '#666666'
        }
      }
    });

    // Update dynamic content
    if (config.dynamicContent) {
      setInterval(() => {
        this.updateStatusBar(widget, config);
      }, 1000);
    }

    return widget;
  }

  updateStatusBar(widget, config) {
    let content = config.content || '';
    
    if (config.dynamicContent) {
      config.dynamicContent.forEach(item => {
        if (item.type === 'time') {
          const now = new Date();
          const time = now.toLocaleTimeString('en-US', { 
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
          });
          
          if (item.position === 'right') {
            const padding = widget.width - content.length - time.length - 4;
            content = content + ' '.repeat(Math.max(0, padding)) + time;
          }
        } else if (item.type === 'activeWindow' && item.position === 'left') {
          const activeWindow = this.windowOrder[this.currentWindowIndex];
          content = `[${activeWindow}] ` + content;
        }
      });
    }
    
    widget.setContent(content);
    this.screen.render();
  }

  startProcess(windowName, command, args) {
    const window = this.windows[windowName];
    if (!window) return;

    // Kill existing process if any
    if (this.processes[windowName]) {
      this.processes[windowName].kill();
    }

    const proc = spawn(command, args, {
      shell: true,
      env: { ...process.env, FORCE_COLOR: '1' }
    });

    this.processes[windowName] = proc;

    proc.stdout.on('data', (data) => {
      window.widget.log(data.toString());
    });

    proc.stderr.on('data', (data) => {
      window.widget.log(`{red-fg}${data.toString()}{/red-fg}`);
    });

    proc.on('close', (code) => {
      window.widget.log(`{yellow-fg}Process exited with code ${code}{/yellow-fg}`);
      delete this.processes[windowName];
    });

    proc.on('error', (err) => {
      window.widget.log(`{red-fg}Error: ${err.message}{/red-fg}`);
    });
  }

  setupWindowCommands(widget, config) {
    if (!config.commands) return;

    config.commands.forEach(cmd => {
      widget.key(cmd.key, () => {
        if (cmd.action === 'killProcess') {
          this.killProcess(config.name);
        } else if (cmd.action === 'restartProcess') {
          this.restartProcess(config.name);
        } else if (cmd.command) {
          this.executeCommand(config.name, cmd.command, cmd.args);
        }
      });
    });
  }

  killProcess(windowName) {
    if (this.processes[windowName]) {
      this.processes[windowName].kill();
      delete this.processes[windowName];
    }
  }

  restartProcess(windowName) {
    const window = this.windows[windowName];
    if (!window) return;
    
    this.killProcess(windowName);
    
    if (window.config.command) {
      setTimeout(() => {
        window.widget.setContent('');
        this.startProcess(windowName, window.config.command, window.config.args || []);
      }, 100);
    }
  }

  executeCommand(windowName, command, args = []) {
    const window = this.windows[windowName];
    if (!window) return;

    // Clear the window first
    window.widget.setContent('');
    
    // Kill existing process and start new one
    this.killProcess(windowName);
    this.startProcess(windowName, command, args);
  }

  setupGlobalKeybindings() {
    // Tab navigation
    this.screen.key(['tab'], () => {
      this.focusNextWindow();
    });

    this.screen.key(['S-tab'], () => {
      this.focusPreviousWindow();
    });

    // Command palette
    this.screen.key(['S-?', 'C-p'], () => {
      this.toggleCommandPalette();
    });

    // Global commands
    if (this.config.globalCommands) {
      this.config.globalCommands.forEach(cmd => {
        if (cmd.key && cmd.key !== '?') {
          this.screen.key(cmd.key, () => {
            this.executeGlobalCommand(cmd);
          });
        }
      });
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
        this.cleanup();
        process.exit(0);
        break;
    }
  }

  refreshAllWindows() {
    Object.keys(this.windows).forEach(name => {
      const window = this.windows[name];
      if (window.config.type === 'terminal') {
        this.restartProcess(name);
      }
    });
  }

  clearCurrentWindow() {
    const currentWindow = this.windows[this.windowOrder[this.currentWindowIndex]];
    if (currentWindow && currentWindow.widget.setContent) {
      currentWindow.widget.setContent('');
      this.screen.render();
    }
  }

  focusWindow(index) {
    // Unfocus previous window
    const prevWindow = this.windows[this.windowOrder[this.currentWindowIndex]];
    if (prevWindow) {
      prevWindow.widget.style.border = {
        fg: this.config.theme?.borders?.unfocused || '#666666'
      };
    }

    // Focus new window
    this.currentWindowIndex = index;
    const currentWindow = this.windows[this.windowOrder[this.currentWindowIndex]];
    if (currentWindow) {
      currentWindow.widget.focus();
      currentWindow.widget.style.border = {
        fg: this.config.theme?.borders?.focused || 'yellow'
      };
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

  toggleCommandPalette() {
    if (this.paletteVisible) {
      this.hideCommandPalette();
    } else {
      this.showCommandPalette();
    }
  }

  showCommandPalette() {
    if (this.commandPalette) {
      this.commandPalette.destroy();
    }

    const paletteConfig = this.config.commandPalette || {};
    const width = paletteConfig.width || 60;
    const maxHeight = paletteConfig.maxHeight || 20;

    // Create the palette container
    this.commandPalette = blessed.form({
      parent: this.screen,
      top: 'center',
      left: 'center',
      width: width,
      height: maxHeight + 4,
      label: ' Command Palette ',
      border: { type: 'line' },
      style: {
        bg: this.config.theme?.palette?.background || '#1a1a1a',
        border: {
          fg: this.config.theme?.palette?.border || 'blue'
        }
      },
      keys: true
    });

    // Create search input
    const searchInput = blessed.textbox({
      parent: this.commandPalette,
      top: 0,
      left: 1,
      right: 1,
      height: 1,
      inputOnFocus: true,
      style: {
        fg: this.config.theme?.palette?.text || 'white',
        bg: this.config.theme?.palette?.background || '#1a1a1a'
      }
    });

    // Create command list
    const commandList = blessed.list({
      parent: this.commandPalette,
      top: 2,
      left: 1,
      right: 1,
      bottom: 1,
      keys: true,
      vi: true,
      mouse: true,
      style: {
        selected: {
          fg: 'black',
          bg: this.config.theme?.palette?.selected || 'cyan'
        },
        item: {
          fg: this.config.theme?.palette?.text || 'white'
        }
      }
    });

    // Collect all commands
    const allCommands = this.collectAllCommands();
    this.updateCommandList(commandList, allCommands, '');

    // Handle search input
    searchInput.on('keypress', (ch, key) => {
      if (key.name === 'escape') {
        this.hideCommandPalette();
        return;
      }
      
      if (key.name === 'return') {
        const selected = commandList.selected;
        if (selected >= 0 && selected < this.filteredCommands.length) {
          this.executeSelectedCommand(this.filteredCommands[selected]);
          this.hideCommandPalette();
        }
        return;
      }

      if (key.name === 'down') {
        commandList.down();
        this.screen.render();
        return;
      }

      if (key.name === 'up') {
        commandList.up();
        this.screen.render();
        return;
      }

      // Update search after a short delay
      setTimeout(() => {
        const query = searchInput.getValue();
        this.updateCommandList(commandList, allCommands, query);
      }, 50);
    });

    // Handle list selection
    commandList.on('select', (item, index) => {
      if (this.filteredCommands && this.filteredCommands[index]) {
        this.executeSelectedCommand(this.filteredCommands[index]);
        this.hideCommandPalette();
      }
    });

    // Handle escape on list
    commandList.key('escape', () => {
      this.hideCommandPalette();
    });

    searchInput.focus();
    this.paletteVisible = true;
    this.screen.render();
  }

  hideCommandPalette() {
    if (this.commandPalette) {
      this.commandPalette.destroy();
      this.commandPalette = null;
    }
    this.paletteVisible = false;
    
    // Refocus current window
    const currentWindow = this.windows[this.windowOrder[this.currentWindowIndex]];
    if (currentWindow) {
      currentWindow.widget.focus();
    }
    
    this.screen.render();
  }

  collectAllCommands() {
    const commands = [];

    // Add global commands
    if (this.config.globalCommands) {
      this.config.globalCommands.forEach(cmd => {
        commands.push({
          ...cmd,
          scope: 'global',
          window: null
        });
      });
    }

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

  updateCommandList(list, allCommands, query) {
    let filtered = allCommands;

    if (query && this.config.commandPalette?.fuzzySearch !== false) {
      // Simple fuzzy search
      filtered = allCommands.filter(cmd => {
        const searchText = `${cmd.label} ${cmd.description} ${cmd.key}`.toLowerCase();
        return query.toLowerCase().split('').every(char => searchText.includes(char));
      });
    } else if (query) {
      // Exact substring search
      filtered = allCommands.filter(cmd => {
        const searchText = `${cmd.label} ${cmd.description} ${cmd.key}`.toLowerCase();
        return searchText.includes(query.toLowerCase());
      });
    }

    this.filteredCommands = filtered;

    // Format command display
    const items = filtered.map(cmd => {
      const scope = cmd.scope === 'global' ? '[G]' : `[${cmd.window}]`;
      const key = cmd.key ? `(${cmd.key})` : '';
      return `${scope} ${cmd.label} ${key} - ${cmd.description || ''}`;
    });

    list.setItems(items);
    this.screen.render();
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
      if (cmd.action === 'killProcess') {
        this.killProcess(cmd.window);
      } else if (cmd.action === 'restartProcess') {
        this.restartProcess(cmd.window);
      } else if (cmd.command) {
        this.executeCommand(cmd.window, cmd.command, cmd.args);
      }
    }
  }

  handleResize() {
    // Recalculate positions for all windows
    Object.keys(this.windows).forEach(windowName => {
      const window = this.windows[windowName];
      const position = this.getAreaPosition(window.config.area);
      
      if (position && window.widget) {
        // Update widget position and size
        window.widget.top = position.top;
        window.widget.left = position.left;
        window.widget.width = position.width;
        window.widget.height = position.height;
      }
    });

    // Refresh the screen
    this.screen.render();
  }

  cleanup() {
    // Kill all processes
    Object.keys(this.processes).forEach(name => {
      this.killProcess(name);
    });
  }
}

// Main execution
if (require.main === module) {
  const configPath = process.argv[2] || path.join(__dirname, 'config.yaml');
  
  if (!fs.existsSync(configPath)) {
    console.error(`Config file not found: ${configPath}`);
    process.exit(1);
  }

  const tui = new TUIBuilder(configPath);
  tui.init();
}