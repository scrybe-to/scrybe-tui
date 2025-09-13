#!/usr/bin/env node

const blessed = require('neo-blessed');
const { spawn } = require('child_process');

// Create screen
const screen = blessed.screen({
  smartCSR: true,
  title: 'Simple TUI Test',
  fullUnicode: true
});

// Create a single log widget
const logBox = blessed.log({
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  border: {
    type: 'line'
  },
  label: ' Test Output ',
  scrollable: true,
  alwaysScroll: true,
  mouse: true,
  keys: true,
  vi: true,
  style: {
    fg: 'white',
    bg: 'black',
    border: {
      fg: 'cyan'
    }
  }
});

// Add widget to screen
screen.append(logBox);

// Write some direct test output first
logBox.log('=== Direct Output Test ===');
logBox.log('If you can see this, the widget is working!');
logBox.log('Now trying to run a command...');
logBox.log('');

// Run a simple command
const command = 'echo';
const args = ['Hello from echo command!'];

logBox.log(`Running: ${command} ${args.join(' ')}`);

// Spawn the process
const proc = spawn(command, args, {
  shell: true
});

// Capture stdout
if (proc.stdout) {
  proc.stdout.on('data', (data) => {
    logBox.log(`STDOUT: ${data.toString().trim()}`);
    screen.render();
  });
}

// Capture stderr
if (proc.stderr) {
  proc.stderr.on('data', (data) => {
    logBox.log(`STDERR: ${data.toString().trim()}`);
    screen.render();
  });
}

// Handle close
proc.on('close', (code) => {
  logBox.log(`Process exited with code: ${code}`);
  logBox.log('');
  logBox.log('Now running a continuous output test...');
  screen.render();
  
  // Run a second test with continuous output
  runContinuousTest();
});

// Handle error
proc.on('error', (err) => {
  logBox.log(`ERROR: ${err.message}`);
  screen.render();
});

function runContinuousTest() {
  let counter = 0;
  const interval = setInterval(() => {
    counter++;
    logBox.log(`Counter: ${counter} - Time: ${new Date().toLocaleTimeString()}`);
    screen.render();
    
    if (counter >= 10) {
      clearInterval(interval);
      logBox.log('');
      logBox.log('=== Test Complete ===');
      logBox.log('Press q or Ctrl+C to exit');
      screen.render();
    }
  }, 1000);
}

// Quit on q, escape, or Control-C
screen.key(['escape', 'q', 'C-c'], () => {
  process.exit(0);
});

// Focus the widget
logBox.focus();

// Initial render
screen.render();

// Also add some delayed output to test async
setTimeout(() => {
  logBox.log('=== Delayed output test (3 seconds) ===');
  screen.render();
}, 3000);