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
    
    this.widget = blessed.log({
      top: this.position.top,
      left: this.position.left,
      width: this.position.width,
      height: this.position.height,
      label: this.config.border?.label || this.config.name,
      border: this.config.border || { type: 'line' },
      scrollable: this.config.scrollable !== false,
      alwaysScroll: this.config.autoScroll || false,
      mouse: true,
      keys: true,
      vi: true,
      scrollbar: this.config.scrollable !== false ? this.themeManager.getScrollbarStyle() : false,
      style: style,
      tags: true
    });

    return this.widget;
  }

  log(content) {
    if (this.widget) {
      this.widget.log(content);
      
      // Keep buffer size manageable
      if (this.outputBuffer.length > this.maxBufferSize) {
        this.outputBuffer = this.outputBuffer.slice(-this.maxBufferSize / 2);
      }
      this.outputBuffer.push(content);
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
    super.clear();
    this.outputBuffer = [];
  }

  getOutput() {
    return this.outputBuffer.join('\n');
  }

  setAutoScroll(enabled) {
    if (this.widget) {
      this.widget.alwaysScroll = enabled;
    }
  }
}

module.exports = TerminalWidget;