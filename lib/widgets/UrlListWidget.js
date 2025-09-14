const blessed = require('neo-blessed');
const BaseWidget = require('./BaseWidget');

class UrlListWidget extends BaseWidget {
  constructor(config, position, themeManager) {
    super(config, position, themeManager);
    this.columns = [];
    this.items = Array.isArray(config.items) ? config.items : [];
    this._lastAutoColumnCount = null;
  }

  create() {
    const style = this.themeManager.getWindowStyle(this.config);

    // Container card
    this.widget = blessed.box({
      top: this.position.top,
      left: this.position.left,
      width: this.position.width,
      height: this.position.height,
      label: this.config.border?.label || this.config.name || ' URLs ',
      border: this.config.border || { type: 'line' },
      padding: this.config.padding || 0,
      style,
      tags: true,
    });

    this.buildColumns();
    this.renderItems();
    return this.widget;
  }

  setItems(items) {
    this.items = Array.isArray(items) ? items : [];
    this.renderItems();
  }

  renderItems() {
    if (!this.columns || this.columns.length === 0) return;

    const colCount = this.columns.length;
    const rows = Math.ceil((this.items.length || 0) / colCount) || 0;
    const cols = Array.from({ length: colCount }, (_, i) => this.items.slice(i * rows, (i + 1) * rows));

    const labelPosition = (this.config.labelPosition || 'left').toLowerCase();
    // Compute name width within a column for padding (left-positioned labels only)
    const nameWidth = labelPosition === 'left'
      ? Math.max(8, ...this.items.map(it => this.visibleLength(it.name || '')))
      : 0;

    const urlColor = this.config.urlColor || null; // e.g., 'cyan' | '#00ffff' | 'success'

    const formatLine = (it) => {
      const name = String(it.name || '');
      const url = String(it.url || '');
      const nameColor = it.color || this.config.nameColor || null; // semantic, named, or hex
      const urlTagged = urlColor ? this.themeManager.wrapColor(url, urlColor) : url;
      if (labelPosition === 'top') {
        const nameTagged = nameColor ? this.themeManager.wrapColor(name, nameColor) : name;
        return `${nameTagged}\n${urlTagged}`;
      } else {
        const padded = this.padRight(name, nameWidth);
        const nameTagged = nameColor ? this.themeManager.wrapColor(padded, nameColor) : padded;
        return `${nameTagged}  ${urlTagged}`;
      }
    };

    this.columns.forEach((box, i) => {
      const joiner = labelPosition === 'top' ? '\n\n' : '\n';
      const content = (cols[i] || []).map(formatLine).join(joiner);
      box.setContent(content);
    });
    if (this.widget && this.widget.screen) this.widget.screen.render();
  }

  updatePosition(position) {
    super.updatePosition(position);
    // Rebuild columns on any resize to keep borders intact
    this.buildColumns();
    this.renderItems();
  }

  buildColumns() {
    // Destroy existing columns
    this.columns.forEach(c => c.destroy());
    this.columns = [];

    const style = this.themeManager.getWindowStyle(this.config);
    const spec = this.config.columns; // undefined | number | array of widths

    let widthsPerc = [];
    if (this.config.autoColumns) {
      const count = this.computeAutoColumnCount();
      widthsPerc = Array.from({ length: count }, () => 100 / count);
      // Adjust last for rounding
      const base = Math.floor((100 / count) * 100) / 100;
      widthsPerc = widthsPerc.map(() => base);
      const remainder = 100 - base * (count - 1);
      widthsPerc[count - 1] = remainder;
      this._lastAutoColumnCount = count;
    } else if (Array.isArray(spec) && spec.length > 0) {
      // Normalize to percent strings
      let total = 0;
      widthsPerc = spec.map(w => {
        if (typeof w === 'string' && w.trim().endsWith('%')) {
          const n = parseFloat(w);
          total += n;
          return n;
        }
        const n = Number(w);
        total += n;
        return n;
      });
      // If total is not 100, normalize proportionally
      if (total !== 100) {
        widthsPerc = widthsPerc.map(n => (n / total) * 100);
      }
    } else {
      const count = typeof spec === 'number' && spec > 0 ? Math.floor(spec) : 1;
      widthsPerc = Array.from({ length: count }, () => 100 / count);
      // Adjust last to capture rounding
      const base = Math.floor(100 / count * 100) / 100; // 2 decimals
      widthsPerc = widthsPerc.map(() => base);
      const remainder = 100 - base * (count - 1);
      widthsPerc[count - 1] = remainder;
    }

    // Create boxes with computed numeric positions to avoid overlapping borders
    const dims = this.getInnerBox();
    let used = 0;
    widthsPerc.forEach((w, i) => {
      const isLast = i === widthsPerc.length - 1;
      const px = isLast ? Math.max(0, dims.innerWidth - used) : Math.floor(dims.innerWidth * (w / 100));
      const left = dims.leftOffset + used;
      used += px;
      const box = blessed.box({
        parent: this.widget,
        top: dims.topOffset,
        left: left,
        width: px,
        height: dims.innerHeight,
        align: 'left',
        valign: 'top',
        tags: true,
        border: { type: 'bg' },
        style: { fg: style.fg, bg: style.bg },
      });
      this.columns.push(box);
    });
  }

  computeAutoColumnCount() {
    const minW = Number(this.config.minColumnWidth) || 24;
    const inner = this.getInnerWidth();
    let count = Math.max(1, Math.floor(inner / minW));
    if (this.config.maxColumns) {
      const max = Math.max(1, Number(this.config.maxColumns));
      count = Math.min(count, max);
    }
    return count;
  }

  // Helpers
  stripTags(str) {
    return String(str).replace(/\{[^}]*\}/g, '');
  }

  getPadding() {
    const p = this.widget && this.widget.padding ? this.widget.padding : 0;
    if (typeof p === 'number') return { top: p, bottom: p, left: p, right: p };
    return {
      top: p.top || 0,
      bottom: p.bottom || 0,
      left: p.left || 0,
      right: p.right || 0,
    };
  }

  getInnerWidth() {
    const pad = this.getPadding();
    const border = this.widget && this.widget.border ? 2 : 0;
    const w = typeof this.widget.width === 'number' ? this.widget.width : 0;
    return Math.max(0, w - border - pad.left - pad.right - 2); // small fudge for spacing
  }

  getInnerBox() {
    const pad = this.getPadding();
    const border = this.widget && this.widget.border ? 2 : 0;
    const width = typeof this.widget.width === 'number' ? this.widget.width : 0;
    const height = typeof this.widget.height === 'number' ? this.widget.height : 0;
    const innerWidth = Math.max(0, width - border - pad.left - pad.right);
    const innerHeight = Math.max(0, height - border - pad.top - pad.bottom);
    const leftOffset = pad.left; // 1 for left border
    const topOffset = pad.top;   // 1 for top border
    return { innerWidth, innerHeight, leftOffset, topOffset };
  }

  visibleLength(str) {
    return this.stripTags(str).length;
  }

  padRight(str, width) {
    const s = String(str);
    const len = this.visibleLength(s);
    if (len >= width) return s;
    return s + ' '.repeat(width - len);
  }
}

module.exports = UrlListWidget;
