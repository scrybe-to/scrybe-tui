#!/usr/bin/env node

const path = require('path');
const fs = require('fs');
const Application = require('./lib/Application');

function printHelp() {
  console.log('Usage: tui2 [options] [config.yaml]');
  console.log('');
  console.log('Options:');
  console.log('  -c, --config <path>   Path to config.yaml');
  console.log('  -h, --help            Show help');
  console.log('  -v, --version         Show version');
  console.log('');
  console.log('Examples:');
  console.log('  tui2');
  console.log('  tui2 -c ./config.yaml');
  console.log('  tui2 ./other.yaml');
  console.log('');
  console.log('A configurable TUI builder with CSS Grid-like layouts');
}

// Parse command line arguments
const args = process.argv.slice(2);
// Default to config in the current working directory
let configPath = path.join(process.cwd(), 'config.yaml');

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--help' || arg === '-h') {
    printHelp();
    process.exit(0);
  }
  if (arg === '--version' || arg === '-v') {
    try {
      const pkg = require('./package.json');
      console.log(pkg.version || '0.0.0');
    } catch (e) {
      console.log('0.0.0');
    }
    process.exit(0);
  }
  if (arg === '--config' || arg === '-c') {
    const next = args[i + 1];
    if (!next) {
      console.error('Error: --config requires a path argument');
      process.exit(1);
    }
    configPath = path.resolve(next);
    i++;
    continue;
  }
  // Positional config path
  if (!arg.startsWith('-')) {
    configPath = path.resolve(arg);
  }
}

// Verify config file exists
if (!fs.existsSync(configPath)) {
  console.error(`Error: Configuration file not found: ${configPath}`);
  console.error('Please create a config.yaml file or specify a valid path.');
  process.exit(1);
}

// Create and run the application
try {
  const app = new Application(configPath);
  app.run();
} catch (error) {
  console.error('Failed to start application:', error.message);
  process.exit(1);
}
