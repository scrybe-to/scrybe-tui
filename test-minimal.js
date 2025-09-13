#!/usr/bin/env node

const blessed = require('neo-blessed');

// Create screen exactly like Application does
process.env.TERM = 'xterm-256color';

const screen = blessed.screen({
  smartCSR: true,
  title: 'Minimal Test',
  fullUnicode: true,
  dockBorders: false,
  ignoreDockContrast: true,
  terminal: 'xterm-256color',
  forceUnicode: true
});

// Create a simple log widget
const widget = blessed.log({
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  label: ' Test ',
  border: { type: 'line' },
  scrollable: true,
  alwaysScroll: false,
  mouse: true,
  keys: true,
  vi: true,
  style: {
    fg: 'white',
    bg: 'black',
    border: {
      fg: 'yellow'
    }
  },
  tags: true
});

screen.append(widget);

// Test logging
widget.log('Test 1: Direct log to widget');
screen.render();

setTimeout(() => {
  widget.log('Test 2: Delayed log after 1 second');
  screen.render();
}, 1000);

setTimeout(() => {
  widget.log('Test 3: Delayed log after 2 seconds');
  screen.render();
}, 2000);

// Quit
screen.key(['escape', 'q', 'C-c'], () => {
  process.exit(0);
});

widget.focus();
screen.render();

console.error('Script is running...'); // This goes to stderr so we know it's running