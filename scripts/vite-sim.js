#!/usr/bin/env node

console.log('🚀 Vite dev server started');
console.log('  Local:   http://localhost:5173/');
console.log('  Network: http://192.168.1.100:5173/');
console.log('');

setInterval(() => {
  const updates = [
    'HMR update /src/App.jsx',
    'HMR update /src/components/Header.jsx',
    'HMR update /src/styles/main.css',
    'Page reload triggered',
    'New dependencies optimized'
  ];
  const update = updates[Math.floor(Math.random() * updates.length)];
  const time = new Date().toLocaleTimeString();
  console.log(`[${time}] ${update}`);
}, 3000);