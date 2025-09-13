#!/usr/bin/env node

const blessed = require('neo-blessed');
const yaml = require('js-yaml');
const fs = require('fs');
const { spawn } = require('child_process');
const path = require('path');

// Load config
const configPath = path.join(__dirname, 'config.yaml');
const config = yaml.load(fs.readFileSync(configPath, 'utf8'));

// Create screen
const screen = blessed.screen({
  smartCSR: true,
  title: 'Fixed TUI',
  fullUnicode: true
});

// Parse grid layout
function parseGrid(layout) {
  const { template, rows, columns } = layout;
  const lines = template.trim().split('\n').map(line => line.trim().split(/\s+/));
  
  const areas = {};
  const uniqueAreas = new Set();
  lines.forEach(line => line.forEach(area => uniqueAreas.add(area)));
  
  uniqueAreas.forEach(area => {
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
    
    areas[area] = {
      row: minRow,
      col: minCol,
      rowSpan: maxRow - minRow + 1,
      colSpan: maxCol - minCol + 1
    };
  });
  
  return { areas, rows: rows.length, cols: columns.length };
}

// Calculate position
function getPosition(area, grid) {
  const { row, col, rowSpan, colSpan } = grid.areas[area];
  const rowHeight = 100 / grid.rows;
  const colWidth = 100 / grid.cols;
  
  return {
    top: `${row * rowHeight}%`,
    left: `${col * colWidth}%`,
    height: `${rowSpan * rowHeight}%`,
    width: `${colSpan * colWidth}%`
  };
}

// Parse layout
const grid = parseGrid(config.layout);

// Create windows
const windows = {};
const processes = {};
let currentWindow = 0;
const windowOrder = [];

config.windows.forEach((winConfig, index) => {
  const position = getPosition(winConfig.area, grid);
  
  const widget = blessed.log({
    top: position.top,
    left: position.left,
    width: position.width,
    height: position.height,
    label: winConfig.border?.label || ` ${winConfig.name} `,
    border: winConfig.border || { type: 'line' },
    scrollable: winConfig.scrollable !== false,
    alwaysScroll: winConfig.autoScroll || false,
    mouse: true,
    keys: true,
    vi: true,
    style: {
      fg: 'white',
      bg: 'black',
      border: {
        fg: index === 0 ? '#ff0080' : '#666677'
      }
    },
    tags: true
  });
  
  screen.append(widget);
  
  windows[winConfig.name] = {
    widget,
    config: winConfig
  };
  windowOrder.push(winConfig.name);
  
  // Write initial message
  widget.log(`Initializing ${winConfig.name}...`);
  
  // Start process if configured
  if (winConfig.command) {
    startProcess(winConfig.name, winConfig.command, winConfig.args || []);
  }
});

function startProcess(windowName, command, args) {
  const window = windows[windowName];
  if (!window) return;
  
  // Kill existing process
  if (processes[windowName]) {
    processes[windowName].kill();
  }
  
  window.widget.log(`Starting: ${command} ${args.join(' ')}`);
  
  const proc = spawn(command, args, { shell: true });
  processes[windowName] = proc;
  
  if (proc.stdout) {
    proc.stdout.on('data', (data) => {
      window.widget.log(data.toString().trim());
      screen.render();
    });
  }
  
  if (proc.stderr) {
    proc.stderr.on('data', (data) => {
      window.widget.log(`{red-fg}${data.toString().trim()}{/red-fg}`);
      screen.render();
    });
  }
  
  proc.on('close', (code) => {
    window.widget.log(`{yellow-fg}Process exited: ${code}{/yellow-fg}`);
    delete processes[windowName];
    screen.render();
  });
  
  proc.on('error', (err) => {
    window.widget.log(`{red-fg}Error: ${err.message}{/red-fg}`);
    screen.render();
  });
}

// Focus management
function focusWindow(index) {
  windowOrder.forEach((name, i) => {
    windows[name].widget.style.border.fg = i === index ? '#ff0080' : '#666677';
  });
  windows[windowOrder[index]].widget.focus();
  currentWindow = index;
  screen.render();
}

// Keybindings
screen.key(['tab'], () => {
  currentWindow = (currentWindow + 1) % windowOrder.length;
  focusWindow(currentWindow);
});

screen.key(['S-tab'], () => {
  currentWindow = (currentWindow - 1 + windowOrder.length) % windowOrder.length;
  focusWindow(currentWindow);
});

// Window commands
windowOrder.forEach(name => {
  const window = windows[name];
  const commands = window.config.commands || [];
  
  commands.forEach(cmd => {
    if (cmd.key) {
      window.widget.key(cmd.key, () => {
        if (windowOrder[currentWindow] === name) {
          if (cmd.action === 'restartProcess') {
            window.widget.setContent('');
            startProcess(name, window.config.command, window.config.args || []);
          } else if (cmd.action === 'clear') {
            window.widget.setContent('');
            screen.render();
          } else if (cmd.command) {
            window.widget.setContent('');
            startProcess(name, cmd.command, cmd.args || []);
          }
        }
      });
    }
  });
});

// Quit
screen.key(['escape', 'q', 'C-c'], () => {
  Object.values(processes).forEach(proc => {
    if (proc) proc.kill();
  });
  process.exit(0);
});

// Initialize
focusWindow(0);
screen.render();

// Add help message
setTimeout(() => {
  windows[windowOrder[0]].widget.log('');
  windows[windowOrder[0]].widget.log('=== Ready ===');
  windows[windowOrder[0]].widget.log('[Tab] Switch | [q] Quit');
  screen.render();
}, 100);