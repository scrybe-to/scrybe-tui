class GridLayoutEngine {
  constructor(layoutConfig) {
    this.template = layoutConfig.template;
    this.rows = layoutConfig.rows;
    this.columns = layoutConfig.columns;
    this.gap = layoutConfig.gap || 0;
    this.gridLayout = {};
    
    this.parseTemplate();
  }

  parseTemplate() {
    // Parse the template into a 2D array
    const lines = this.template.trim().split('\n').map(line => line.trim().split(/\s+/));
    
    // Find unique areas
    const areas = new Set();
    lines.forEach(line => line.forEach(area => areas.add(area)));
    
    // Calculate positions for each area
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
    
    // Parse and store grid dimensions
    this.parsedRows = this.parseUnits(this.rows);
    this.parsedCols = this.parseUnits(this.columns);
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
        // Use availableSize (after gaps) for percentage calculations
        const size = Math.floor(availableSize * unit.value / 100);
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

  getAreaPosition(area, screenWidth, screenHeight) {
    const layout = this.gridLayout[area];
    if (!layout) return null;
    
    const rowHeights = this.calculateDimensions(this.parsedRows, screenHeight, this.gap);
    const colWidths = this.calculateDimensions(this.parsedCols, screenWidth, this.gap);
    
    // Calculate cumulative positions
    const rowPositions = [0];
    const colPositions = [0];
    
    for (let i = 0; i < rowHeights.length; i++) {
      rowPositions[i + 1] = rowPositions[i] + rowHeights[i] + (i < rowHeights.length - 1 ? this.gap : 0);
    }
    
    for (let i = 0; i < colWidths.length; i++) {
      colPositions[i + 1] = colPositions[i] + colWidths[i] + (i < colWidths.length - 1 ? this.gap : 0);
    }
    
    // Calculate area dimensions
    const top = rowPositions[layout.row];
    const left = colPositions[layout.col];
    let height = 0;
    let width = 0;
    
    for (let i = 0; i < layout.rowSpan; i++) {
      height += rowHeights[layout.row + i];
      if (i > 0) height += this.gap;
    }
    
    for (let i = 0; i < layout.colSpan; i++) {
      width += colWidths[layout.col + i];
      if (i > 0) width += this.gap;
    }
    
    return { top, left, height, width };
  }

  getAreas() {
    return Object.keys(this.gridLayout);
  }

  hasArea(area) {
    return area in this.gridLayout;
  }

  recalculate(screenWidth, screenHeight) {
    // Returns positions for all areas
    const positions = {};
    for (const area of this.getAreas()) {
      positions[area] = this.getAreaPosition(area, screenWidth, screenHeight);
    }
    return positions;
  }
}

module.exports = GridLayoutEngine;