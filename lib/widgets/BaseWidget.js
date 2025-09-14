class BaseWidget {
  constructor(config, position, themeManager) {
    this.config = config;
    this.position = position;
    this.themeManager = themeManager;
    this.widget = null;
  }

  create() {
    throw new Error('create() must be implemented by subclass');
  }

  updatePosition(position) {
    if (this.widget) {
      this.widget.top = position.top;
      this.widget.left = position.left;
      this.widget.width = position.width;
      this.widget.height = position.height;
    }
    this.position = position;
  }

  focus() {
    if (this.widget) {
      this.widget.focus();
      this.themeManager.applyFocus(this.widget);
    }
  }

  unfocus() {
    if (this.widget) {
      this.themeManager.removeFocus(this.widget);
    }
  }

  destroy() {
    if (this.widget) {
      this.widget.destroy();
      this.widget = null;
    }
  }

  getWidget() {
    return this.widget;
  }

  setContent(content) {
    if (this.widget && this.widget.setContent) {
      this.widget.setContent(content);
    }
  }

  clear() {
    if (this.widget) {
      // Clear content properly
      this.widget.setContent('');
      
      // Reset scroll position if scrollable
      if (this.widget.scrollable && this.widget.setScrollPerc) {
        this.widget.setScrollPerc(0);
      }
      
      // Force redraw
      if (this.widget.screen) {
        this.widget.screen.render();
      }
    }
  }

  hide() {
    if (this.widget) {
      this.widget.hide();
    }
  }

  show() {
    if (this.widget) {
      this.widget.show();
    }
  }

  on(event, handler) {
    if (this.widget) {
      this.widget.on(event, handler);
    }
  }

  key(keys, handler) {
    if (this.widget) {
      this.widget.key(keys, handler);
    }
  }
}

module.exports = BaseWidget;