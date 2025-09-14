const blessed = require('neo-blessed');
const BaseWidget = require('./BaseWidget');

class StatusBarWidget extends BaseWidget {
  constructor(config, position, themeManager) {
    super(config, position, themeManager);
    this.updateInterval = null;
    this.dynamicValues = {};
  }

  create() {
    const style = this.themeManager.getWindowStyle(this.config);
    
    this.widget = blessed.box({
      top: this.position.top,
      left: this.position.left,
      width: this.position.width,
      height: this.position.height,
      content: this.config.content || '',
      border: this.config.border || { type: 'line' },
      padding: this.config.padding || 0,  // Add padding support
      style: style,
      tags: true
    });

    // Start dynamic content updates if configured
    if (this.config.dynamicContent) {
      this.startDynamicUpdates();
    }

    return this.widget;
  }

  startDynamicUpdates() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }

    this.updateInterval = setInterval(() => {
      this.updateStatusBar();
    }, 1000);

    // Initial update
    this.updateStatusBar();
  }

  stopDynamicUpdates() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
  }

  updateStatusBar() {
    let content = this.config.content || '';
    
    if (!this.config.dynamicContent || !this.widget) {
      return;
    }

    const dynamicParts = {
      left: [],
      center: [],
      right: []
    };

    this.config.dynamicContent.forEach(item => {
      const position = item.position || 'left';
      let value = '';

      switch (item.type) {
        case 'time':
          value = this.getFormattedTime(item.format);
          break;
        case 'activeWindow':
          value = this.dynamicValues.activeWindow || '';
          if (value) value = `[${value}]`;
          break;
        case 'processStatus':
          value = this.dynamicValues.processStatus || '';
          break;
        case 'custom':
          value = this.dynamicValues[item.key] || '';
          break;
      }

      if (value) {
        dynamicParts[position].push(value);
      }
    });

    // Build the final content with proper spacing
    content = this.formatStatusBar(
      content,
      dynamicParts.left.join(' '),
      dynamicParts.center.join(' '),
      dynamicParts.right.join(' ')
    );

    this.widget.setContent(content);
  }

  formatStatusBar(baseContent, left, center, right) {
    const pad = this.getPadding();
    const width = this.widget.width - 2 - pad.left - pad.right; // Account for borders and padding
    
    // If we have all three sections
    if (left && center && right) {
      const leftLen = this.stripTags(left).length;
      const centerLen = this.stripTags(center).length;
      const rightLen = this.stripTags(right).length;
      
      const totalContent = leftLen + centerLen + rightLen;
      if (totalContent < width) {
        const leftPad = Math.floor((width - centerLen) / 2 - leftLen);
        const rightPad = width - leftLen - leftPad - centerLen - rightLen;
        
        return left + ' '.repeat(Math.max(0, leftPad)) + 
               center + ' '.repeat(Math.max(0, rightPad)) + 
               right;
      }
    }
    
    // If we have left and right
    if (left && right && !center) {
      const padding = width - this.stripTags(left).length - this.stripTags(right).length;
      if (padding > 0) {
        return left + ' '.repeat(padding) + right;
      }
    }
    
    // Simple cases
    if (left) return left + ' ' + (baseContent || '');
    if (right) {
      const padding = width - this.stripTags(right).length - this.stripTags(baseContent || '').length;
      return (baseContent || '') + ' '.repeat(Math.max(0, padding)) + right;
    }
    
    return baseContent || '';
  }

  stripTags(str) {
    // Remove blessed tags for length calculation
    return str.replace(/\{[^}]*\}/g, '');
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

  getFormattedTime(format) {
    const now = new Date();
    
    // Simple time formatting
    if (!format || format === 'HH:mm:ss') {
      return now.toLocaleTimeString('en-US', { 
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    }
    
    // Add more format options as needed
    return now.toLocaleTimeString();
  }

  setDynamicValue(key, value) {
    this.dynamicValues[key] = value;
    if (this.config.dynamicContent) {
      this.updateStatusBar();
    }
  }

  setActiveWindow(windowName) {
    this.setDynamicValue('activeWindow', windowName);
  }

  setProcessStatus(status) {
    this.setDynamicValue('processStatus', status);
  }

  destroy() {
    this.stopDynamicUpdates();
    super.destroy();
  }
}

module.exports = StatusBarWidget;
