const blessed = require('neo-blessed');
const BaseWidget = require('./BaseWidget');

class TerminalWidget extends BaseWidget {
  constructor(config, position, themeManager) {
    super(config, position, themeManager);
    this.outputBuffer = [];
    this.maxBufferSize = 10000; // Maximum lines to keep in buffer
  }

  create() {
    const style = this.themeManager.getWindowStyle(this.config);
    
    // Use a box widget instead of log to have full control over scrolling
    this.widget = blessed.box({
      top: this.position.top,
      left: this.position.left,
      width: this.position.width,
      height: this.position.height,
      label: this.config.border?.label || this.config.name,
      border: this.config.border || { type: 'line' },
      padding: this.config.padding || 0,  // Add padding support
      scrollable: this.config.scrollable !== false,
      alwaysScroll: false,
      mouse: true,
      keys: true,
      vi: true,
      scrollbar: this.config.scrollable !== false ? this.themeManager.getScrollbarStyle() : false,
      style: style,
      tags: true,
      content: ''
    });

    // Store content lines for manual management
    this.lines = [];

    return this.widget;
  }

  getTerminalSize() {
    // Approximate cols/rows based on inner box size
    const pad = this.getPadding();
    const border = this.widget && this.widget.border ? 2 : 0;
    const width = typeof this.widget.width === 'number' ? this.widget.width : 0;
    const height = typeof this.widget.height === 'number' ? this.widget.height : 0;
    const cols = Math.max(2, width - border - pad.left - pad.right);
    const rows = Math.max(1, height - border - pad.top - pad.bottom);
    return { cols, rows };
  }

  log(content) {
    if (this.widget) {
      // Check if we're at the bottom before adding new content
      const wasAtBottom = this.isAtBottom();

      // Preserve ANSI sequences for colored output; just normalize our custom tags
      const raw = String(content);
      const processedContent = raw
        .replace(/{dim-fg}/g, '{#666-fg}')
        .replace(/{\/dim-fg}/g, '{/}');

      // Add new content to our lines array
      this.lines.push(processedContent);

      // Keep lines manageable
      if (this.lines.length > this.maxBufferSize) {
        this.lines = this.lines.slice(-this.maxBufferSize / 2);
      }

      // Update widget content
      this.widget.setContent(this.lines.join('\n'));

      // Only scroll to bottom if we were already there and autoScroll is enabled
      if (wasAtBottom && this.config.autoScroll !== false) {
        this.widget.setScrollPerc(100);
      }

      // Keep buffer for getOutput()
      if (this.outputBuffer.length > this.maxBufferSize) {
        this.outputBuffer = this.outputBuffer.slice(-this.maxBufferSize / 2);
      }
      this.outputBuffer.push(raw.replace(/\x1b\[[0-9;]*m/g, ''));
    }
  }

  logError(content) {
    this.log(this.themeManager.formatError(content));
  }

  logSuccess(content) {
    this.log(this.themeManager.formatSuccess(content));
  }

  logWarning(content) {
    this.log(this.themeManager.formatWarning(content));
  }

  logInfo(content) {
    this.log(this.themeManager.formatInfo(content));
  }

  scrollToTop() {
    if (this.widget && this.widget.scrollTo) {
      this.widget.scrollTo(0);
    }
  }

  scrollToBottom() {
    if (this.widget && this.widget.scrollTo) {
      this.widget.scrollTo(this.widget.getScrollHeight());
    }
  }

  scrollUp(lines = 1) {
    if (this.widget && this.widget.scroll) {
      this.widget.scroll(-lines);
    }
  }

  scrollDown(lines = 1) {
    if (this.widget && this.widget.scroll) {
      this.widget.scroll(lines);
    }
  }

  clear() {
    this.outputBuffer = [];
    this.lines = [];
    if (this.widget) {
      // Clear content and reset scroll position safely
      try { this.widget.setContent(''); } catch (_) {}
      if (this.widget.setScrollPerc) this.widget.setScrollPerc(0);
      if (this.widget.screen) this.widget.screen.render();
    }
  }

  getOutput() {
    return this.outputBuffer.join('\n');
  }

  setAutoScroll(enabled) {
    if (this.widget) {
      this.config.autoScroll = enabled;
    }
  }

  isAtBottom() {
    if (!this.widget) return true;
    
    // Get current scroll position
    const scrollPerc = this.widget.getScrollPerc();
    
    // Consider "at bottom" if we're at 100% or very close
    // Also check if there's no scrollable content (height >= content height)
    const contentHeight = this.widget.getScrollHeight();
    const pad = this.getPadding();
    const widgetHeight = this.widget.height - (this.widget.border ? 2 : 0) - pad.top - pad.bottom;
    
    return scrollPerc >= 100 || contentHeight <= widgetHeight;
  }

  stripAnsi(text) {
    // Basic ANSI escape sequence stripper
    return text.replace(/\x1b\[[0-9;]*m/g, '');
  }

  getPadding() {
    const p = this.widget.padding || 0;
    if (typeof p === 'number') return { top: p, bottom: p, left: p, right: p };
    return {
      top: p.top || 0,
      bottom: p.bottom || 0,
      left: p.left || 0,
      right: p.right || 0,
    };
  }
}

module.exports = TerminalWidget;
