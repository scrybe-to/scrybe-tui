#!/usr/bin/env node

console.log('📋 Log monitor started\n');

let counter = 0;

setInterval(() => {
  counter++;
  const levels = ['INFO', 'DEBUG', 'WARN', 'ERROR'];
  const level = levels[Math.floor(Math.random() * levels.length)];
  
  const messages = [
    'Database connection established',
    'User authentication successful',
    'API request processed',
    'Cache invalidated',
    'Background job completed',
    'Memory usage checked',
    'Health check passed'
  ];
  
  const message = messages[Math.floor(Math.random() * messages.length)];
  const timestamp = new Date().toISOString();
  
  // Color based on level
  if (level === 'ERROR') {
    console.log(`\x1b[31m[${level}]\x1b[0m ${timestamp} - ${message}`);
  } else if (level === 'WARN') {
    console.log(`\x1b[33m[${level}]\x1b[0m ${timestamp} - ${message}`);
  } else if (level === 'DEBUG') {
    console.log(`\x1b[36m[${level}]\x1b[0m ${timestamp} - ${message}`);
  } else {
    console.log(`[${level}] ${timestamp} - ${message}`);
  }
}, 2000);