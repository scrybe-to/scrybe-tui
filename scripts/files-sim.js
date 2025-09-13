#!/usr/bin/env node

const files = [
  'src/App.jsx',
  'src/main.js',
  'package.json',
  'vite.config.js',
  'README.md',
  'src/components/Header.jsx',
  'src/styles/main.css'
];

console.log('📁 File watcher started\n');
console.log('Watching files:');
files.forEach(f => console.log(`  • ${f}`));
console.log('');

setInterval(() => {
  const file = files[Math.floor(Math.random() * files.length)];
  const actions = ['changed', 'saved', 'compiled'];
  const action = actions[Math.floor(Math.random() * actions.length)];
  const time = new Date().toLocaleTimeString();
  
  console.log(`[${time}] ${file} ${action}`);
}, 4000);