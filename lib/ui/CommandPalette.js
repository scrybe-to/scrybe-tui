const blessed = require('neo-blessed');

class CommandPalette {
  constructor(screen, themeManager, config = {}) {
    this.screen = screen;
    this.themeManager = themeManager;
    this.config = {
      fuzzySearch: config.fuzzySearch !== false,
      caseSensitive: config.caseSensitive || false,
      maxHeight: config.maxHeight || 20,
      width: config.width || 60,
      ...config
    };
    
    this.container = null;
    this.searchInput = null;
    this.commandList = null;
    this.commands = [];
    this.filteredCommands = [];
    this.visible = false;
    this.onSelectCallback = null;
  }

  show(commands, onSelect) {
    if (this.visible) return;
    
    this.commands = commands;
    this.onSelectCallback = onSelect;
    this.create();
    this.updateCommandList('');
    this.visible = true;
    this.searchInput.focus();
    this.screen.render();
  }

  hide() {
    if (!this.visible) return;
    
    if (this.container) {
      this.container.destroy();
      this.container = null;
      this.searchInput = null;
      this.commandList = null;
    }
    
    this.visible = false;
    this.screen.render();
  }

  create() {
    // Create the palette container
    this.container = blessed.form({
      parent: this.screen,
      top: 'center',
      left: 'center',
      width: this.config.width,
      height: Math.min(this.config.maxHeight + 4, this.screen.height - 4),
      label: ' Command Palette ',
      border: { type: 'line' },
      style: this.themeManager.getPaletteStyle(),
      keys: true
    });

    // Create search input
    this.searchInput = blessed.textbox({
      parent: this.container,
      top: 0,
      left: 1,
      right: 1,
      height: 1,
      inputOnFocus: true,
      style: this.themeManager.getPaletteInputStyle()
    });

    // Create command list
    this.commandList = blessed.list({
      parent: this.container,
      top: 2,
      left: 1,
      right: 1,
      bottom: 1,
      keys: true,
      vi: true,
      mouse: true,
      style: this.themeManager.getPaletteItemStyle()
    });

    this.setupEventHandlers();
  }

  setupEventHandlers() {
    // Handle search input
    this.searchInput.on('keypress', (ch, key) => {
      if (key.name === 'escape') {
        this.hide();
        return;
      }
      
      if (key.name === 'return' || key.name === 'enter') {
        this.selectCurrent();
        return;
      }

      if (key.name === 'down') {
        this.commandList.down();
        this.screen.render();
        return;
      }

      if (key.name === 'up') {
        this.commandList.up();
        this.screen.render();
        return;
      }

      // Update search after a short delay
      setTimeout(() => {
        const query = this.searchInput.getValue();
        this.updateCommandList(query);
      }, 50);
    });

    // Handle list selection with mouse
    this.commandList.on('select', (item, index) => {
      if (this.filteredCommands && this.filteredCommands[index]) {
        this.executeCommand(this.filteredCommands[index]);
      }
    });

    // Handle escape on list
    this.commandList.key('escape', () => {
      this.hide();
    });

    // Handle enter on list
    this.commandList.key(['enter', 'return'], () => {
      this.selectCurrent();
    });
  }

  updateCommandList(query) {
    let filtered = this.commands;

    if (query) {
      if (this.config.fuzzySearch) {
        filtered = this.fuzzyFilter(this.commands, query);
      } else {
        filtered = this.exactFilter(this.commands, query);
      }
    }

    this.filteredCommands = filtered;

    // Format command display
    const items = filtered.map(cmd => this.formatCommand(cmd));
    this.commandList.setItems(items);
    
    // Select first item if available
    if (items.length > 0 && this.commandList.selected === -1) {
      this.commandList.select(0);
    }
    
    this.screen.render();
  }

  fuzzyFilter(commands, query) {
    const searchQuery = this.config.caseSensitive ? query : query.toLowerCase();
    const queryChars = searchQuery.split('');
    
    return commands.filter(cmd => {
      const searchText = this.getSearchableText(cmd);
      const text = this.config.caseSensitive ? searchText : searchText.toLowerCase();
      
      let queryIndex = 0;
      for (let i = 0; i < text.length && queryIndex < queryChars.length; i++) {
        if (text[i] === queryChars[queryIndex]) {
          queryIndex++;
        }
      }
      
      return queryIndex === queryChars.length;
    }).sort((a, b) => {
      // Sort by relevance (prefer matches at the beginning)
      const aText = this.getSearchableText(a).toLowerCase();
      const bText = this.getSearchableText(b).toLowerCase();
      const aIndex = aText.indexOf(searchQuery);
      const bIndex = bText.indexOf(searchQuery);
      
      if (aIndex === -1 && bIndex === -1) return 0;
      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;
      
      return aIndex - bIndex;
    });
  }

  exactFilter(commands, query) {
    const searchQuery = this.config.caseSensitive ? query : query.toLowerCase();
    
    return commands.filter(cmd => {
      const searchText = this.getSearchableText(cmd);
      const text = this.config.caseSensitive ? searchText : searchText.toLowerCase();
      return text.includes(searchQuery);
    });
  }

  getSearchableText(cmd) {
    return `${cmd.label || ''} ${cmd.description || ''} ${cmd.key || ''}`;
  }

  formatCommand(cmd) {
    const parts = [];
    
    // Add scope indicator
    if (cmd.scope === 'global') {
      parts.push(this.themeManager.formatInfo('[G]'));
    } else if (cmd.window) {
      parts.push(this.themeManager.formatWarning(`[${cmd.window}]`));
    }
    
    // Add label
    if (cmd.label) {
      parts.push(cmd.label);
    }
    
    // Add key binding
    if (cmd.key) {
      parts.push(`(${cmd.key})`);
    }
    
    // Add description
    if (cmd.description) {
      parts.push('-', cmd.description);
    }
    
    return parts.join(' ');
  }

  selectCurrent() {
    const selected = this.commandList.selected;
    if (selected >= 0 && selected < this.filteredCommands.length) {
      this.executeCommand(this.filteredCommands[selected]);
    }
  }

  executeCommand(cmd) {
    this.hide();
    if (this.onSelectCallback) {
      this.onSelectCallback(cmd);
    }
  }

  isVisible() {
    return this.visible;
  }

  toggle(commands, onSelect) {
    if (this.visible) {
      this.hide();
    } else {
      this.show(commands, onSelect);
    }
  }
}

module.exports = CommandPalette;