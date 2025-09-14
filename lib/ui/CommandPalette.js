const blessed = require('neo-blessed');

class CommandPalette {
  constructor(screen, themeManager, config = {}) {
    this.screen = screen;
    this.themeManager = themeManager;
    this.config = config;
    this.visible = false;
    this.container = null;
    this.input = null;
    this.list = null;
    this.commands = [];
    this.filtered = [];
    this.onSelectCallback = null;
  }

  show(commands, onSelect) {
    if (this.visible) return;

    this.commands = commands || [];
    this.onSelectCallback = onSelect;

    const paletteStyle = this.themeManager.getPaletteStyle();
    const itemStyle = this.themeManager.getPaletteItemStyle();
    const inputStyle = this.themeManager.getPaletteInputStyle();

    const width = typeof this.config.width === 'number' ? this.config.width : '80%';
    const height = typeof this.config.maxHeight === 'number' ? Math.min(this.config.maxHeight + 3, Math.floor(this.screen.height * 0.8)) : '60%';

    // Container
    this.container = blessed.box({
      parent: this.screen,
      top: 'center',
      left: 'center',
      width,
      height,
      border: { type: 'line' },
      label: ' Command Palette (ESC to close) ',
      style: paletteStyle,
    });

    // Input
    this.input = blessed.textbox({
      parent: this.container,
      top: 0,
      left: 1,
      right: 1,
      height: 1,
      inputOnFocus: true,
      keys: true,
      mouse: true,
      style: inputStyle,
    });

    // Ensure ESC closes the palette even while typing
    this.input.key(['escape'], () => this.hide());

    // List
    this.list = blessed.list({
      parent: this.container,
      top: 2,
      left: 1,
      right: 1,
      bottom: 1,
      keys: true,
      vi: true,
      mouse: true,
      border: { type: 'bg' },
      style: itemStyle,
      scrollbar: this.themeManager.getScrollbarStyle(),
    });

    this.filtered = this.filterCommands('');
    this.renderList();

    // Events
    this.list.on('select', (item, index) => {
      const cmd = this.filtered[index];
      if (cmd && cmd.type !== 'header') {
        this.hide();
        if (this.onSelectCallback) this.onSelectCallback(cmd);
      }
    });

    this.container.key(['escape', 'q'], () => this.hide());

    this.input.on('keypress', (ch, key) => {
      // Handle navigation with arrow keys while input is focused
      if (key && key.name === 'up') {
        this.moveSelection(-1);
        return;
      }
      if (key && key.name === 'down') {
        this.moveSelection(1);
        return;
      }

      // Slight delay so input value is updated; guard against palette closing
      const ref = this.input;
      setImmediate(() => {
        if (!this.visible || !this.input || this.input !== ref) return;
        const text = this.input.getValue() || '';
        this.filtered = this.filterCommands(text);
        this.renderList();
        this.screen.render();
      });
    });

    // Allow Enter from the input to run the selected command
    this.input.on('submit', () => {
      this.commitSelection();
    });

    // Up/Down handled in keypress above

    // Focus input and render
    this.input.focus();
    this.visible = true;
    this.screen.render();
  }

  filterCommands(query) {
    const q = this.config.caseSensitive ? query : query.toLowerCase();
    const items = [];

    // Group-aware filtering: include headers only if a following item matches until next header
    let bufferHeader = null;
    let bufferItems = [];
    const pushBuffer = () => {
      if (bufferHeader && bufferItems.length > 0) items.push(bufferHeader);
      items.push(...bufferItems);
      bufferHeader = null;
      bufferItems = [];
    };

    const matchFn = (text) => {
      const hay = this.config.caseSensitive ? text : text.toLowerCase();
      if (!q) return true;
      // Simple substring; upgrade to fuzzy later if needed
      return hay.includes(q);
    };

    for (const cmd of this.commands) {
      if (cmd.type === 'header') {
        // Close previous group
        pushBuffer();
        bufferHeader = cmd;
        continue;
      }
      const line = this.formatCommandLine(cmd);
      if (matchFn(line)) bufferItems.push(cmd);
    }
    // Flush last group
    pushBuffer();
    return items;
  }

  formatCommandLine(cmd) {
    const key = cmd.key ? `[${cmd.key}]`.padEnd(10) : ''.padEnd(10);
    const label = (cmd.label || '').padEnd(25);
    const desc = cmd.description || '';
    return `${key} ${label} ${desc}`;
  }

  renderList() {
    const items = this.filtered.map(cmd => {
      if (cmd.type === 'header') return `--- ${cmd.label} ---`;
      return this.formatCommandLine(cmd);
    });
    this.list.setItems(items);
    // Select first non-header
    for (let i = 0; i < this.filtered.length; i++) {
      if (this.filtered[i].type !== 'header') {
        this.list.select(i);
        break;
      }
    }
  }

  commitSelection() {
    if (!this.list) return;
    let idx = this.list.selected;
    // If selected is a header, move to next non-header
    if (this.filtered[idx] && this.filtered[idx].type === 'header') {
      let j = idx + 1;
      while (j < this.filtered.length && this.filtered[j].type === 'header') j++;
      if (j < this.filtered.length) idx = j;
    }
    const cmd = this.filtered[idx];
    if (cmd && cmd.type !== 'header') {
      this.hide();
      if (this.onSelectCallback) this.onSelectCallback(cmd);
    }
  }

  moveSelection(delta) {
    if (!this.list || !this.filtered || this.filtered.length === 0) return;
    let idx = typeof this.list.selected === 'number' ? this.list.selected : 0;
    const next = this.findNextSelectable(idx, delta);
    if (next !== -1) {
      this.list.select(next);
      if (this.list.scrollTo) this.list.scrollTo(next);
      this.screen.render();
    }
  }

  findNextSelectable(start, delta) {
    const n = this.filtered.length;
    if (n === 0) return -1;
    let i = start;
    for (let step = 0; step < n; step++) {
      i = (i + delta + n) % n;
      if (this.filtered[i] && this.filtered[i].type !== 'header') return i;
    }
    return -1;
  }

  hide() {
    if (!this.visible) return;
    if (this.container) {
      this.container.destroy();
      this.container = null;
      this.input = null;
      this.list = null;
    }
    this.visible = false;
    this.screen.render();
  }

  toggle(commands, onSelect) {
    if (this.visible) this.hide();
    else this.show(commands, onSelect);
  }

  isVisible() { return this.visible; }
}

module.exports = CommandPalette;
