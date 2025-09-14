const blessed = require('neo-blessed');
const BaseWidget = require('./BaseWidget');

class StaticWidget extends BaseWidget {
  create() {
    const style = this.themeManager.getWindowStyle(this.config);
    
    this.widget = blessed.box({
      top: this.position.top,
      left: this.position.left,
      width: this.position.width,
      height: this.position.height,
      content: this.config.content || '',
      label: this.config.border?.label,
      border: this.config.border || { type: 'line' },
      padding: this.config.padding || 0,  // Add padding support
      align: this.config.align || 'left',
      valign: this.config.valign || 'top',
      wrap: this.config.wrap === undefined ? false : this.config.wrap,
      style: style,
      tags: true
    });

    return this.widget;
  }

  setAlign(horizontal, vertical) {
    if (this.widget) {
      if (horizontal) this.widget.align = horizontal;
      if (vertical) this.widget.valign = vertical;
    }
  }

  updateContent(content) {
    this.setContent(content);
  }
}

module.exports = StaticWidget;
