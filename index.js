#!/usr/bin/env node

const path = require('path');
const fs = require('fs');
const Application = require('./lib/Application');

// Parse command line arguments
const args = process.argv.slice(2);
let configPath = path.join(__dirname, 'config.yaml');

// Check for custom config path
if (args.length > 0) {
  if (args[0] === '--help' || args[0] === '-h') {
    console.log('Usage: node index.js [config.yaml]');
    console.log('       node index.js --help');
    console.log('\nA configurable TUI builder with CSS Grid-like layouts');
    process.exit(0);
  }
  
  configPath = path.resolve(args[0]);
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