#!/usr/bin/env node

const blessed = require('neo-blessed');
const { spawn } = require('child_process');

// Create screen
const screen = blessed.screen({
  smartCSR: true,
  title: 'Simple Grid TUI',
  fullUnicode: true
});

// Create 4 log widgets in a 2x2 grid
const widgets = [];
const processes = {};

// Widget configurations
const configs = [
  { name: 'vite', command: 'echo', args: ['Vite window started!'], continuous: false },
  { name: 'pail', command: 'ls', args: ['-la'], continuous: false },
  { name: 'stripe', command: 'echo', args: ['Stripe window started!'], continuous: false },
  { name: 'horizon', command: 'date', args: [], continuous: false }
];

// Create widgets
configs.forEach((config, index) => {
  const row = Math.floor(index / 2);
  const col = index % 2;
  
  const widget = blessed.log({
    top: row === 0 ? '0%' : '50%',
    left: col === 0 ? '0%' : '50%',
    width: '50%',
    height: '50%',
    border: {
      type: 'line'
    },
    label: ` ${config.name} `,
    scrollable: true,
    alwaysScroll: true,
    mouse: true,
    keys: true,
    vi: true,
    style: {
      fg: 'white',
      bg: 'black',
      border: {
        fg: index === 0 ? 'yellow' : '#666666'  // First widget focused
      }
    },
    tags: true
  });
  
  screen.append(widget);
  widgets.push({ widget, config });
  
  // Write initial message
  widget.log(`Initializing ${config.name}...`);
  
  // Start the process
  startProcess(index);
});

function startProcess(index) {
  const { widget, config } = widgets[index];
  
  widget.log(`Running: ${config.command} ${config.args.join(' ')}`);
  
  const proc = spawn(config.command, config.args, {
    shell: true
  });
  
  processes[config.name] = proc;
  
  // Capture stdout
  if (proc.stdout) {
    proc.stdout.on('data', (data) => {
      const lines = data.toString().trim().split('\n');
      lines.forEach(line => {
        widget.log(line);
      });
      screen.render();
    });
  }
  
  // Capture stderr
  if (proc.stderr) {
    proc.stderr.on('data', (data) => {
      widget.log(`{red-fg}${data.toString().trim()}{/red-fg}`);
      screen.render();
    });
  }
  
  // Handle close
  proc.on('close', (code) => {
    widget.log(`{yellow-fg}Process exited with code ${code}{/yellow-fg}`);
    delete processes[config.name];
    
    // For demo, restart after 2 seconds
    if (config.continuous) {
      setTimeout(() => startProcess(index), 2000);
    }
    screen.render();
  });
  
  // Handle error
  proc.on('error', (err) => {
    widget.log(`{red-fg}Error: ${err.message}{/red-fg}`);
    screen.render();
  });
}

// Add a continuous process to one widget for testing
setTimeout(() => {
  const horizonWidget = widgets[3].widget;
  horizonWidget.log('Starting continuous output...');
  
  let counter = 0;
  setInterval(() => {
    counter++;
    horizonWidget.log(`Status ${counter}: ${new Date().toLocaleTimeString()} - System OK`);
    screen.render();
  }, 2000);
}, 1000);

// Tab navigation
let currentFocus = 0;

function focusWidget(index) {
  // Unfocus all
  widgets.forEach((w, i) => {
    w.widget.style.border.fg = '#666666';
  });
  
  // Focus selected
  widgets[index].widget.style.border.fg = 'yellow';
  widgets[index].widget.focus();
  currentFocus = index;
  screen.render();
}

screen.key(['tab'], () => {
  currentFocus = (currentFocus + 1) % widgets.length;
  focusWidget(currentFocus);
});

screen.key(['S-tab'], () => {
  currentFocus = (currentFocus - 1 + widgets.length) % widgets.length;
  focusWidget(currentFocus);
});

// Window-specific commands
widgets.forEach((w, index) => {
  w.widget.key(['r'], () => {
    if (currentFocus === index) {
      w.widget.setContent('');
      w.widget.log('Restarting...');
      startProcess(index);
    }
  });
  
  w.widget.key(['c'], () => {
    if (currentFocus === index) {
      w.widget.setContent('');
      w.widget.log('Cleared!');
      screen.render();
    }
  });
});

// Quit
screen.key(['escape', 'q', 'C-c'], () => {
  // Kill all processes
  Object.values(processes).forEach(proc => {
    if (proc && proc.kill) proc.kill();
  });
  process.exit(0);
});

// Focus first widget
focusWidget(0);

// Initial render
screen.render();

// Show help
setTimeout(() => {
  widgets[0].widget.log('');
  widgets[0].widget.log('=== Controls ===');
  widgets[0].widget.log('[Tab] Switch windows');
  widgets[0].widget.log('[r] Restart process');  
  widgets[0].widget.log('[c] Clear window');
  widgets[0].widget.log('[q] Quit');
  screen.render();
}, 500);